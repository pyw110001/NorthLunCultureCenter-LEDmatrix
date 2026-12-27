import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  MirroredRepeatWrapping,
} from 'three'
import vertexShader from './architecture.vert.glsl?raw'
import fragmentShader from './architecture.frag.glsl?raw'

const roles = [
  [],
  ['OuterFins', 'InnerFins', 'Coping'],
  ['CrownGlass', 'Clerestory', 'Partitions', 'Frit'],
  ['Bronze', 'Brass'],
  ['Lobby'],
  ['Perforated', 'Glass'],
  ['Plaza', 'Walk', 'Paving', 'Stairs', 'Stone', 'Slabs'],
  ['Steps'],
  ['Planting', 'GreenRoof', 'Lawn'],
  ['Bench', 'Deck', 'Wood', 'Roof', 'Gravel'],
  ['CanopyLights', 'StreetLights', 'SeatLights', 'PathLights', 'InteriorLights'],
  ['Foliage'],
  ['Blocks'],
  ['Street', 'Roads'],
  ['Islands', 'Backdrop'],
  ['Bark', 'Posts'],
  ['Plant'],
  ['DistrictTrees'],
  ['Shrubs'],
  ['DistrictTrunks'],
]

// Small glare discs sit on the actual luminaires and are depth-tested against
// the cached architecture. They are never part of the programmable LED signal.
function lampGlare(centres: number[]) {
  const position = [],
    size = []
  for (let i = 0; i < centres.length; i += 4) {
    position.push(centres[i], centres[i + 1], centres[i + 2])
    size.push(centres[i + 3])
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('diameter', new Float32BufferAttribute(size, 1))
  const material = new ShaderMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    uniforms: { screen: { value: 1000 } },
    vertexShader: `
      uniform float screen;
      attribute float diameter;
      varying float intensity;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.xyz-=normalize(p.xyz)*.28;
        gl_Position=projectionMatrix*p;
        float px=diameter*screen*projectionMatrix[1][1]/max(.5,-p.z);
        gl_PointSize=clamp(1.25*px,9.,148.);
        intensity=smoothstep(0.,6.,px);
      }`,
    fragmentShader: `
      varying float intensity;
      void main(){
        vec2 v=abs(gl_PointCoord*2.-1.);
        float r=length(v);
        float k=1.38*exp(-r*r*250.)+.60*exp(-r*8.5)+.09*exp(-r*r*3.8);
        k+=.10*(exp(-v.x*63.)+exp(-v.y*63.))*exp(-r*3.);
        gl_FragColor=vec4(vec3(1.,.685,.34)*k*intensity,1.);
      }`,
  })
  return new Points(geometry, material)
}

export function building(horizon: Texture, groundData: Texture, districtData: Texture) {
  const night = { value: 0 }
  const trees: Mesh[] = [],
    blocks: Mesh[] = []
  let glare: ReturnType<typeof lampGlare> | undefined
  districtData.flipY = false
  districtData.colorSpace = NoColorSpace
  horizon.colorSpace = NoColorSpace
  horizon.flipY = false
  horizon.wrapS = MirroredRepeatWrapping
  groundData.flipY = false
  groundData.colorSpace = NoColorSpace
  function surface(kind: number, paint = new Color(), foliage: Texture | null = null) {
    if (foliage) foliage.colorSpace = NoColorSpace
    return new ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: kind === 20 ? BackSide : DoubleSide,
      depthWrite: kind !== 20,
      uniforms: {
        kind: { value: kind },
        paint: { value: paint },
        horizon: { value: horizon },
        groundData: { value: groundData },
        districtData: { value: districtData },
        night,
        foliage: { value: foliage },
      },
    })
  }
  const sky = new Mesh(new SphereGeometry(2250, 48, 24), surface(20))
  sky.renderOrder = -10
  sky.frustumCulled = false
  return {
    sky,
    get glare() {
      return glare
    },
    environment(options: { night: boolean; trees: boolean; blocks: boolean }) {
      night.value = options.night ? 1 : 0
      for (const m of trees) m.visible = options.trees
      for (const m of blocks) m.visible = options.blocks
    },
    finish(mesh: Mesh) {
      const { role, pools } = mesh.userData
      if (role === 'StreetLights' && pools) glare = lampGlare(JSON.parse(pools))
      if (['Bark', 'Foliage', 'Shrubs', 'DistrictTrees', 'DistrictTrunks'].includes(role))
        trees.push(mesh)
      if (role === 'Blocks') blocks.push(mesh)
      const material = mesh.material as MeshStandardMaterial
      const index = roles.findIndex((group) => group.includes(mesh.userData.role))
      mesh.material = surface(
        Math.max(0, index),
        material.color.clone().convertLinearToSRGB(),
        material.map,
      )
      material.dispose()
    },
    release() {
      horizon.dispose()
      groundData.dispose()
      districtData.dispose()
      glare?.geometry.dispose()
      glare?.material.dispose()
    },
  }
}
