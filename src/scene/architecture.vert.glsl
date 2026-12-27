varying vec3 vWorld;
varying vec3 vN;
varying vec2 vUv;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.)).xyz;
  vN = normalize(vec3(vec4(normalMatrix * normal,0.) * viewMatrix));
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
