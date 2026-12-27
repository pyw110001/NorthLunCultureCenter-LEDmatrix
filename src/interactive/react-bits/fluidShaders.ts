/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
// Shared by Micro Slats and Glow Cursor.
export const fluidVertex = `#version 300 es
uniform vec2 uTexel;
out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;
void main() {
  vUv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vL = vUv - vec2(uTexel.x, 0.0);
  vR = vUv + vec2(uTexel.x, 0.0);
  vT = vUv + vec2(0.0, uTexel.y);
  vB = vUv - vec2(0.0, uTexel.y);
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`

// Encode two signed values in RGBA8 when half-float render targets are unavailable.
// The affine unpack also works with the bilinear samples used by advection.
export const fluidData = `
vec2 readField(sampler2D src, vec2 uv) {
  vec4 texel = texture(src, uv);
#ifdef PACKED_FIELD
  return (texel.xy * 255.0 - 128.0 + texel.zw) * 16.0;
#else
  return texel.xy;
#endif
}
vec4 writeField(vec2 value) {
#ifdef PACKED_FIELD
  vec2 data = clamp(value / 16.0 + 128.0, 0.0, 255.0);
  return vec4(floor(data) / 255.0, fract(data));
#else
  return vec4(value, 0.0, 1.0);
#endif
}`

export const fluidHead = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
out vec4 fragColor;
${fluidData}`

export const divergenceFragment = `${fluidHead}
uniform float uWrap;
uniform sampler2D uVelocity;
void main() {
  vec2 middle = readField(uVelocity, vUv).xy;
  float left = uWrap < 0.5 && vL.x < 0.0 ? -middle.x : readField(uVelocity, vL).x;
  float right = uWrap < 0.5 && vR.x > 1.0 ? -middle.x : readField(uVelocity, vR).x;
  float top = vT.y > 1.0 ? -middle.y : readField(uVelocity, vT).y;
  float bottom = vB.y < 0.0 ? -middle.y : readField(uVelocity, vB).y;
  fragColor = writeField(vec2(0.5 * (right - left + top - bottom), 0.0));
}`

export const pressureFragment = `${fluidHead}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float left = readField(uPressure, vL).x;
  float right = readField(uPressure, vR).x;
  float top = readField(uPressure, vT).x;
  float bottom = readField(uPressure, vB).x;
  float divergence = readField(uDivergence, vUv).x;
  fragColor = writeField(vec2((left + right + top + bottom - divergence) * 0.25, 0.0));
}`

export const projectFragment = `${fluidHead}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main() {
  float left = readField(uPressure, vL).x;
  float right = readField(uPressure, vR).x;
  float top = readField(uPressure, vT).x;
  float bottom = readField(uPressure, vB).x;
  vec2 velocity = readField(uVelocity, vUv).xy - vec2(right - left, top - bottom);
  fragColor = writeField(velocity);
}`

export const advectFragment = `${fluidHead}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDt;
uniform float uFade;
void main() {
  vec2 from = vUv - uDt * readField(uVelocity, vUv).xy * uTexel;
  fragColor = writeField(readField(uSource, from) / (1.0 + uFade * uDt));
}`

export const scaleFragment = `${fluidHead}
uniform sampler2D uSource;
uniform float uValue;
void main() {
  fragColor = writeField(readField(uSource, vUv) * uValue);
}`
