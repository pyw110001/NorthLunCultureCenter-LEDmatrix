import {
  DepthTexture,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

const vertexShader = 'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}'
const blur =
  'varying vec2 v; uniform sampler2D tex; uniform vec2 stepSize;' +
  'void main(){vec3 s=.227027*texture2D(tex,v).rgb;' +
  's+=.316216*(texture2D(tex,v+1.384615*stepSize).rgb+texture2D(tex,v-1.384615*stepSize).rgb);' +
  's+=.070270*(texture2D(tex,v+3.230769*stepSize).rgb+texture2D(tex,v-3.230769*stepSize).rgb);' +
  'gl_FragColor=vec4(s,1.);}'
// Filter both axes before decimation. A single downsampled tap creates a
// visible low-frequency interference pattern on a curtain of narrow lines.
const reduce = `
  varying vec2 v;
  uniform sampler2D tex;
  uniform vec2 footprint;
  void main(){
    vec2 p=footprint;
    vec2 q=vec2(p.x,-p.y);
    vec3 c=texture2D(tex,v-p).rgb+texture2D(tex,v+p).rgb;
    c+=texture2D(tex,v-q).rgb+texture2D(tex,v+q).rgb;
    gl_FragColor=vec4(c*.25,1.);
  }`
const finalPass = [
  'varying vec2 v;',
  'uniform sampler2D architecture;',
  'uniform sampler2D strip;',
  'uniform sampler2D soft;',
  'uniform sampler2D halo;',
  'uniform float glow;',
  'uniform bool enabled;',
  'void main(){',
  '  vec3 bg=texture2D(architecture,v).rgb;',
  '  vec3 signal=enabled ? texture2D(strip,v).rgb : vec3(0.);',
  '  vec3 light=signal*1.26;',
  '  if(glow>0.)light+=glow*(texture2D(soft,v).rgb*2.25+texture2D(halo,v).rgb*1.48);',
  '  vec3 sum=bg+light*(1.-.61*bg);',
  '  vec3 knee=clamp(sum-.82,0.,3.);',
  '  gl_FragColor=vec4(sum-knee+.18*(1.-exp(-knee*5.55556)),1.);',
  '}',
].join('\n')

export function depthTarget(w = 1, h = 1) {
  const target = new WebGLRenderTarget(w, h)
  target.depthTexture = new DepthTexture(w, h)
  target.depthTexture.minFilter = target.depthTexture.magFilter = NearestFilter
  return target
}
const flat = () => new WebGLRenderTarget(1, 1, { depthBuffer: false })

/** Cache the CAD colour and depth passes while the camera is still.
 * Only the emissive signal enters the separable blur. Glass and steps stay sharp. */
export class Composite {
  readonly base = depthTarget()
  readonly light = new WebGLRenderTarget(1, 1)
  private tmp = flat()
  private near = flat()
  private far = flat()
  private quad: Mesh<PlaneGeometry, ShaderMaterial>
  private screen = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private blur = new ShaderMaterial({
    vertexShader,
    fragmentShader: blur,
    depthWrite: false,
    depthTest: false,
    uniforms: { tex: { value: this.light.texture }, stepSize: { value: new Vector2() } },
  })
  private reduce = new ShaderMaterial({
    vertexShader,
    fragmentShader: reduce,
    depthWrite: false,
    depthTest: false,
    uniforms: { tex: { value: this.light.texture }, footprint: { value: new Vector2() } },
  })
  private finish = new ShaderMaterial({
    vertexShader,
    fragmentShader: finalPass,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      architecture: { value: this.base.texture },
      strip: { value: this.light.texture },
      soft: { value: this.near.texture },
      halo: { value: this.far.texture },
      glow: { value: 0.4 },
      enabled: { value: true },
    },
  })
  constructor() {
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.finish)
    this.quad.frustumCulled = false
    this.screen.add(this.quad)
  }
  resize(w: number, h: number, samples: number) {
    for (const f of [this.base, this.light]) {
      if (f.samples !== samples) {
        f.dispose()
        f.samples = samples
      }
      f.setSize(w, h)
    }
    for (const f of [this.near, this.tmp, this.far])
      f.setSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)))
    this.reduce.uniforms.footprint.value.set(0.51 / w, 0.51 / h)
  }
  draw(r: WebGLRenderer, power: number, enabled: boolean) {
    this.finish.uniforms.enabled.value = enabled
    if (power > 0) {
      const { width: w, height: h } = this.near
      this.quad.material = this.reduce
      r.setRenderTarget(this.near)
      r.render(this.screen, this.camera)
      this.quad.material = this.blur
      const pass = (from: WebGLRenderTarget, to: WebGLRenderTarget, dx: number, dy: number) => {
        this.blur.uniforms.tex.value = from.texture
        this.blur.uniforms.stepSize.value.set(dx / w, dy / h)
        r.setRenderTarget(to)
        r.render(this.screen, this.camera)
      }
      // The near pass starts from an already filtered full-resolution LED read.
      pass(this.near, this.tmp, 0.78, 0)
      pass(this.tmp, this.near, 0, 0.87)
      pass(this.near, this.tmp, 4.2, 0)
      pass(this.tmp, this.far, 0, 4.2)
    }
    this.quad.material = this.finish
    this.finish.uniforms.glow.value = power
    r.setRenderTarget(null)
    r.render(this.screen, this.camera)
  }
  dispose() {
    for (const f of [this.base, this.light, this.near, this.tmp, this.far]) f.dispose()
    this.reduce.dispose()
    this.blur.dispose()
    this.finish.dispose()
    this.quad.geometry.dispose()
  }
}
