import type { Point, PointerEnvelope } from '../input'
import type { SceneSettings } from './settings'

export type Frame = SceneSettings & {
  dt: number
  point: ReturnType<PointerEnvelope['sample']>
  wrap: boolean
}

type Effect = {
  // A settled effect can keep the last frame without redrawing or re-uploading it.
  draw: (frame: Frame) => void | false
  press: (point: Point) => void
  reset: () => void
}

export type Target = {
  width: number
  height: number
  texel: number[]
  texture: WebGLTexture
  buffer: WebGLFramebuffer
}
type Values = Record<string, number | number[] | Float32Array | Target>

const vertex = `#version 300 es
out vec2 vUv;
void main() {
  vec2 uv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = uv;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

export function rgb(hex: string) {
  const color = parseInt(hex.slice(1), 16)
  return [color >> 16, (color >> 8) & 255, color & 255].map((v) => v / 255)
}

// An offscreen WebGL2 surface with no DOM listeners or clock of its own.
// The studio samples it from both the mixer and Three.js, even while paused.
export class Surface {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private targets = new Set<Target>()
  private programs = new Set<WebGLProgram>()
  private floating: boolean
  private parallel: KHR_parallel_shader_compile | null

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.canvas.width = width
    this.canvas.height = height
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
    })
    if (!gl) throw new Error('WebGL 2 unavailable')
    this.gl = gl
    this.floating = !!(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    )
    this.parallel = gl.getExtension('KHR_parallel_shader_compile')
    gl.disable(gl.DITHER)
  }

  ready() {
    const { gl, parallel } = this
    if (gl.isContextLost()) return false
    if (parallel) {
      for (const program of this.programs)
        if (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return false
      this.parallel = null
    }
    return true
  }

  target(width: number, height: number, format: 'color' | 'fluid' | 'grid' = 'color') {
    const gl = this.gl
    const texture = gl.createTexture()
    const buffer = gl.createFramebuffer()
    if (!texture || !buffer) throw new Error('Cannot allocate render target')
    const target = { width, height, texture, buffer, texel: [1 / width, 1 / height] }
    this.targets.add(target)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    const hdr = format !== 'grid' && this.floating
    gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, width, height)
    const filter = format === 'grid' ? gl.NEAREST : gl.LINEAR
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Incomplete render target')
    if (format === 'fluid') this.clearFlow(target)
    return target
  }

  pair(width: number, height: number, format: 'fluid' | 'color') {
    return {
      read: this.target(width, height, format),
      write: this.target(width, height, format),
      swap() {
        const next = this.write
        this.write = this.read
        this.read = next
      },
    }
  }

  wrap(target: Target, repeat: boolean) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, target.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  }

  clearFlow(target: Target) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer)
    const zero = this.floating ? 0 : 128 / 255
    gl.clearColor(zero, zero, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  clear(target: Target | null) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  free(target: Target) {
    this.targets.delete(target)
    this.gl.deleteTexture(target.texture)
    this.gl.deleteFramebuffer(target.buffer)
  }

  pass(fragment: string, vs = vertex, additive = false) {
    const gl = this.gl
    const program = gl.createProgram()
    if (!program) throw new Error('Cannot create WebGL program')
    this.programs.add(program)
    const attach = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Cannot create WebGL shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    attach(gl.VERTEX_SHADER, vs)
    if (!this.floating)
      fragment = fragment.replace('#version 300 es', '#version 300 es\n#define PACKED_FIELD')
    attach(gl.FRAGMENT_SHADER, fragment)
    gl.linkProgram(program)

    // Defer queries until all programs have linked, so compilation can run in parallel.
    const bindings: { key: string; loc: WebGLUniformLocation; type: number }[] = []
    return (target: Target | null, values: Values) => {
      if (!bindings.length) {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          const log = gl
            .getAttachedShaders(program)
            ?.map((s) => gl.getShaderInfoLog(s))
            .join('\n')
          throw new Error(log || gl.getProgramInfoLog(program) || 'Shader link failed')
        }
        const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
        for (let i = 0; i < count; i++) {
          const { name, type } = gl.getActiveUniform(program, i)!
          const loc = gl.getUniformLocation(program, name)!
          bindings.push({ key: name.replace(/\[0\]$/, ''), loc, type })
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null)
      gl.viewport(0, 0, target?.width ?? this.width, target?.height ?? this.height)
      gl.useProgram(program)
      let unit = 0
      for (const { key, loc, type } of bindings) {
        const value = values[key]
        if (value === undefined) throw new Error('Missing shader uniform ' + key)
        if (typeof value === 'number') gl.uniform1f(loc, value)
        else if ('texture' in value) {
          gl.activeTexture(gl.TEXTURE0 + unit)
          gl.bindTexture(gl.TEXTURE_2D, value.texture)
          gl.uniform1i(loc, unit++)
        } else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, value)
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, value)
        else gl.uniform4fv(loc, value)
      }
      if (additive) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (additive) gl.disable(gl.BLEND)
    }
  }

  dispose() {
    for (const t of this.targets) this.free(t)
    for (const p of this.programs) this.gl.deleteProgram(p)
    this.programs.clear()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export function createScene(width: number, height: number, build: (gpu: Surface) => Effect) {
  const gpu = new Surface(width, height)
  try {
    return { ...build(gpu), gpu }
  } catch (error) {
    gpu.dispose()
    throw error
  }
}
export type LiveScene = ReturnType<typeof createScene>
