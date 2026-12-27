/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
import { fluidData } from './fluidShaders'

// Dye stores light, heat and diffuse gas. Use a square-root encoding to retain the
// dim tail on RGBA8 devices. Velocity uses the shared signed-field encoding.
const header = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
${fluidData}
#ifdef PACKED_FIELD
const float BLOOM_SCALE = 0.0625;
vec3 readDye(sampler2D dye, vec2 uv) {
  vec3 packedDye = texture(dye, uv).rgb;
  return 16.0 * packedDye * packedDye;
}
vec4 writeDye(vec3 dye) {
  return vec4(sqrt(max(dye, vec3(0.0)) * 0.0625), 1.0);
}
#else
const float BLOOM_SCALE = 1.0;
vec3 readDye(sampler2D dye, vec2 uv) { return texture(dye, uv).rgb; }
vec4 writeDye(vec3 dye) { return vec4(dye, 1.0); }
#endif
`

export const SPLAT = `${header}
uniform sampler2D uTarget;
uniform float uAspect;
uniform float uWrap;
uniform vec2 uA;
uniform vec2 uB;
uniform float uRadius;
uniform float uWide;
uniform vec3 uValue;
uniform float uMode;
uniform float uStrength;
float erf(float x) {
  float x2 = x * x;
  float a = 0.147;
  return sign(x) * sqrt(1.0 - exp(-x2 * (1.2732395 + a * x2) / (1.0 + a * x2)));
}
float sweep(float along, float length, float across, float radius) {
  return exp(-across * across / (radius * radius)) * 0.5 * (erf(along / radius) - erf((along - length) / radius));
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 a = vec2(uA.x * uAspect, uA.y);
  vec2 ab = vec2(uB.x * uAspect, uB.y) - a;
  float len = length(ab);
  vec2 dir = len > 1e-6 ? ab / len : vec2(1.0, 0.0);
  vec2 ap = p - a;
  ap.x -= uWrap * round((ap.x - 0.5 * ab.x) / uAspect) * uAspect;
  bool velocity = uMode == 1.0 || uMode == 3.0;
  vec3 base = velocity ? vec3(readField(uTarget, vUv), 0.0) : readDye(uTarget, vUv);
  if (uMode > 1.5) {
    float along = dot(ap, dir);
    float across = dot(ap, vec2(-dir.y, dir.x));
    if (uMode > 2.5) {
      fragColor = writeField(mix(base.xy, uValue.xy, sweep(along, len, across, uRadius) * uStrength));
      return;
    }
    vec3 add = vec3(uValue.xy * sweep(along, len, across, uRadius), uValue.z * sweep(along, len, across, uWide));
    fragColor = writeDye(base + add);
    return;
  }
  float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
  vec2 d = ap - ab * h;
  float r2 = dot(d, d);
  float falloff = exp(-r2 / (uRadius * uRadius));
  float wide = exp(-r2 / (uWide * uWide));
  vec3 result = uMode > 0.5 ? mix(base, uValue, falloff * uStrength) : base + vec3(uValue.xy * falloff, uValue.z * wide);
  fragColor = velocity ? writeField(result.xy) : writeDye(result);
}`

export const ADVECT = `${header}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uVelocityTexel;
uniform float uDt;
uniform vec4 uDecay;
void main() {
  vec2 coord = vUv - uDt * readField(uVelocity, vUv) * uVelocityTexel;
  fragColor = writeDye(readDye(uSource, coord) * uDecay.rgb);
}`

export const MACCORMACK = `${header}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform sampler2D uForward;
uniform sampler2D uBack;
uniform vec2 uVelocityTexel;
uniform vec2 uSourceTexel;
uniform float uDt;
uniform vec4 uDecay;
void main() {
  vec2 coord = vUv - uDt * readField(uVelocity, vUv) * uVelocityTexel;
  vec3 forward = readDye(uForward, vUv);
  vec3 corrected = forward + 0.5 * (readDye(uSource, vUv) - readDye(uBack, vUv));
  vec2 base = (floor(coord / uSourceTexel - 0.5) + 0.5) * uSourceTexel;
  vec3 a = readDye(uSource, base);
  vec3 b = readDye(uSource, base + vec2(uSourceTexel.x, 0.0));
  vec3 c = readDye(uSource, base + vec2(0.0, uSourceTexel.y));
  vec3 d = readDye(uSource, base + uSourceTexel);
  vec3 low = min(min(a, b), min(c, d));
  vec3 high = max(max(a, b), max(c, d));
  fragColor = writeDye(clamp(corrected, low, high) * uDecay.rgb);
}`

const SHADE = `
uniform vec3 uColor;
uniform vec3 uSecondary;
uniform float uIntensity;
uniform float uHotspot;
vec3 shade(vec3 dye) {
  float energy = max(dye.x, 0.0);
  float heat = clamp(dye.y, 0.0, energy);
  float gas = max(dye.z, 0.0);
  float fresh = heat / max(energy, 0.0001);
  vec3 tint = mix(uSecondary, uColor, fresh);
  return (tint * energy + uSecondary * gas + vec3(heat * heat * 0.3 * uHotspot)) * uIntensity;
}
`

export const PREFILTER = `${header}${SHADE}
uniform sampler2D uDye;
uniform vec2 uDyeTexel;
void main() {
  vec2 o = uDyeTexel * 0.5;
  vec3 light = shade(readDye(uDye, vUv + vec2(-o.x, -o.y)));
  light += shade(readDye(uDye, vUv + vec2(o.x, -o.y)));
  light += shade(readDye(uDye, vUv + vec2(-o.x, o.y)));
  light += shade(readDye(uDye, vUv + vec2(o.x, o.y)));
  fragColor = vec4(light * 0.25 * BLOOM_SCALE, 1.0);
}`

export const DOWN = `${header}
uniform sampler2D uSource;
uniform vec2 uSourceTexel;
void main() {
  vec2 o = uSourceTexel;
  vec3 color = texture(uSource, vUv).rgb * 4.0;
  color += texture(uSource, vUv + vec2(-o.x, -o.y)).rgb;
  color += texture(uSource, vUv + vec2(o.x, -o.y)).rgb;
  color += texture(uSource, vUv + vec2(-o.x, o.y)).rgb;
  color += texture(uSource, vUv + vec2(o.x, o.y)).rgb;
  fragColor = vec4(color / 8.0, 1.0);
}`

export const UP = `${header}
uniform sampler2D uSource;
uniform vec2 uSourceTexel;
void main() {
  vec2 o = uSourceTexel;
  vec3 color = texture(uSource, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
  color += texture(uSource, vUv + vec2(o.x * 2.0, 0.0)).rgb;
  color += texture(uSource, vUv + vec2(0.0, -o.y * 2.0)).rgb;
  color += texture(uSource, vUv + vec2(0.0, o.y * 2.0)).rgb;
  color += texture(uSource, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
  color += texture(uSource, vUv + vec2(o.x, -o.y)).rgb * 2.0;
  color += texture(uSource, vUv + vec2(-o.x, o.y)).rgb * 2.0;
  color += texture(uSource, vUv + vec2(o.x, o.y)).rgb * 2.0;
  fragColor = vec4(color / 12.0, 1.0);
}`

export const DISPLAY = `${header}${SHADE}
uniform sampler2D uDye;
uniform sampler2D uBloom;
uniform float uGlow;
uniform float uGrain;
uniform float uTime;
uniform float uWrap;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec3 dye = readDye(uDye, vUv);
  vec3 light = shade(dye);
  vec3 bloom = texture(uBloom, vUv).rgb * uGlow / BLOOM_SCALE;
  float edge = smoothstep(0.0, 0.02, min(min(vUv.x, 1.0 - vUv.x) + uWrap, min(vUv.y, 1.0 - vUv.y)));
  float grain = 1.0 + (hash(gl_FragCoord.xy + fract(uTime * 13.7) * 97.0) - 0.5) * uGrain * 2.0;
  vec3 color = 1.0 - exp(-(light + bloom) * grain);
  fragColor = vec4(color * edge, 1.0);
}`
