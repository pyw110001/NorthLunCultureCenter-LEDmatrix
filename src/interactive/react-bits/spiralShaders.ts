/* React Bits | David Haz | 6d8aba2 | Studio adaptation, see ../../../public/licenses/react-bits.md */
// Line Spiral. The mixer handles transitions. LED sources are opaque against black.
export const MAX_PULSES = 3

export const SCENE = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec2 uLook;
uniform float uFocal;
uniform float uTravel;
uniform float uSpin;
uniform float uTwist;
uniform float uLines;
uniform float uLayers;
uniform float uWidth;
uniform float uWarp;
uniform float uWave;
uniform float uReach;
uniform float uBlur;
uniform float uSpread;
uniform float uHue;
uniform float uStreaks;
uniform float uStreakPhase;
const float uSeed = 0.0;
uniform vec3 uColors[3];
uniform float uColorCount;
uniform vec4 uPulses[${MAX_PULSES}];
uniform vec4 uCursor;
uniform vec2 uDrag;
uniform float uWrap;
out vec4 outColor;

const float TAU = 6.28318530718;

vec3 tint(float t) {
  float x = fract(t) * uColorCount;
  float i = floor(x);
  float f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  int a = int(i);
  int b = int(mod(i + 1.0, uColorCount));
  return mix(uColors[a], uColors[b], f);
}

float hash(float n) {
  return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453);
}

vec3 strand(float k, float d, float layer, float depth, float halfWidth, float edge, float lz) {
  float id = mod(k, uLines) + layer * 13.0;
  float h1 = hash(id);
  float h2 = hash(id + 41.0);
  halfWidth *= 0.7 + 0.6 * hash(id + 7.0);
  float w = max(halfWidth, edge * 0.5);
  float t = clamp((w + edge - d) / (2.0 * edge), 0.0, 1.0);
  float body = t * t * (3.0 - 2.0 * t) * min(1.0, halfWidth / w);
  if (body <= 0.0) return vec3(0.0);
  body *= 1.0 - 0.35 * smoothstep(0.0, w + edge, d);
  float world = depth + uTravel;
  float band = pow(0.5 + 0.5 * sin(world * 1.1 + h1 * TAU + uStreakPhase), 6.0);
  float streak = mix(1.0, 0.3 + 2.6 * band, uStreaks);
  float strength = 0.35 + 0.65 * h2;
  vec3 tone = tint(world * 0.06 * uSpread + uHue + h1 * 0.12);
  return tone * body * (strength * streak);
}

float pulses(float lz) {
  float lift = 0.0;
  for (int k = 0; k < ${MAX_PULSES}; k++) {
    vec4 pulse = uPulses[k];
    if (pulse.w <= 0.0) continue;
    float band = lz - pulse.x;
    lift += pulse.y * exp(-band * band / 0.05);
  }
  return lift;
}

void main() {
  float px = 1.0 / uRes.y;
  vec2 screen = (gl_FragCoord.xy - 0.5 * uRes) * px;
  vec2 toCursor = screen - uCursor.xy;
  toCursor.x -= uWrap * round(toCursor.x * uRes.y / uRes.x) * uRes.x / uRes.y;
  float spot = dot(toCursor, toCursor);
  float near = exp(-spot / 0.04);
  vec2 uv = screen - toCursor * uCursor.w * near - uDrag * exp(-spot / 0.08) - uLook;
  float r = max(length(uv), 1e-3);
  float angle = atan(uv.y, uv.x);
  float lr = log(r);
  float wave = uWarp * (0.55 * sin(lr * 1.9 + uWave) + 0.3 * sin(lr * 3.7 - uWave * 1.37 + 2.1));
  float slope = uWarp * (1.045 * cos(lr * 1.9 + uWave) + 1.11 * cos(lr * 3.7 - uWave * 1.37 + 2.1));
  float cursor = 1.0 + uCursor.z * near;
  vec3 light = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float layer = float(i);
    if (layer >= uLayers) break;
    float share = layer / max(uLayers - 1.0, 1.0);
    float radius = pow(1.8, layer);
    float depth = radius * uFocal / r;
    float far = 1.0 - smoothstep(uReach * 0.12, uReach, depth);
    if (far <= 0.0) continue;
    float lz = log(depth);
    float twist = uTwist * mix(1.0, 1.3, share);
    float bend = slope - twist;
    float gap = r * TAU / (uLines * sqrt(1.0 + bend * bend)) / px;
    float dense = smoothstep(2.5, 7.0, gap);
    float spin = uSpin * mix(1.0, 0.5, share) + hash(layer + 91.0) * TAU;
    float phase = (angle - twist * lz - spin - wave) * uLines / TAU;
    float nearest = floor(phase + 0.5);
    float offset = phase - nearest;
    float halfWidth = uWidth * r / radius / px;
    float soft = uBlur * 0.016 * max(log(1.6 / depth), 0.0) / px;
    float edge = sqrt(soft * soft + 0.36);
    float lift = pulses(lz);
    float weight = far * dense * mix(1.0, 0.55, share) * cursor;
    vec3 lit = strand(nearest, abs(offset) * gap, layer, depth, halfWidth, edge, lz);
    lit += strand(nearest + sign(offset), (1.0 - abs(offset)) * gap, layer, depth, halfWidth, edge, lz);
    light += (lit * (1.0 + lift) + vec3(dot(lit, vec3(0.3333))) * lift * 0.8) * weight;
  }
  outColor = vec4(light, 1.0);
}`

export const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uExposure;
out vec4 outColor;
vec3 pick(vec2 at) {
  vec3 c = texture(uSource, at).rgb * uExposure;
  float peak = max(max(c.r, c.g), c.b);
  return c * smoothstep(0.3, 1.4, peak);
}
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uTexel;
  vec3 c = pick(uv + vec2(-0.5, -0.5) * uTexel);
  c += pick(uv + vec2(0.5, -0.5) * uTexel);
  c += pick(uv + vec2(-0.5, 0.5) * uTexel);
  c += pick(uv + vec2(0.5, 0.5) * uTexel);
  outColor = vec4(c * 0.25, 1.0);
}`

export const SHRINK = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uTexel;
  vec3 c = texture(uSource, uv + vec2(-0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(-0.5, 0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, 0.5) * uTexel).rgb;
  outColor = vec4(c * 0.25, 1.0);
}`

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture(uSource, uv).rgb * 0.2270270;
  c += texture(uSource, uv + uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv - uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv + uStep * 3.2307692).rgb * 0.0702703;
  c += texture(uSource, uv - uStep * 3.2307692).rgb * 0.0702703;
  outColor = vec4(c, 1.0);
}`

export const UP = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uBase;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  outColor = vec4(texture(uBase, uv).rgb + texture(uSource, uv).rgb, 1.0);
}`

export const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uRes;
uniform float uExposure;
uniform float uGlow;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = texture(uScene, uv).rgb * uExposure + texture(uBloom, uv).rgb * uGlow;
  vec3 col = 1.0 - exp(-c);
  outColor = vec4(col, 1.0);
}`
