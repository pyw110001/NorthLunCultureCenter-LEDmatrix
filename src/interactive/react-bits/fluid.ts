/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
import type { Surface, Target } from './surface'
import * as shader from './fluidShaders'

type Pair = ReturnType<Surface['pair']>

// Both simulations use Jacobi pressure iterations followed by gradient subtraction.
export function projection(gpu: Surface, iterations: number) {
  const divergence = gpu.pass(shader.divergenceFragment, shader.fluidVertex)
  const scale = gpu.pass(shader.scaleFragment, shader.fluidVertex)
  const pressure = gpu.pass(shader.pressureFragment, shader.fluidVertex)
  const subtractGradient = gpu.pass(shader.projectFragment, shader.fluidVertex)
  function project(flow: Pair, pressureMap: Pair, divergenceMap: Target, dt: number, wrap: boolean) {
    const uTexel = flow.read.texel
    divergence(divergenceMap, { uTexel, uVelocity: flow.read, uWrap: +wrap })
    scale(pressureMap.write, { uTexel, uSource: pressureMap.read, uValue: Math.pow(0.8, dt * 60) })
    pressureMap.swap()
    for (let i = 0; i < iterations; i++) {
      pressure(pressureMap.write, { uTexel, uPressure: pressureMap.read, uDivergence: divergenceMap })
      pressureMap.swap()
    }
    subtractGradient(flow.write, { uTexel, uPressure: pressureMap.read, uVelocity: flow.read })
    flow.swap()
  }
  return { project, scale }
}
