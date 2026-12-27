uniform mat4 projector;
uniform vec3 eye;
uniform float pixel;
varying vec2 ribbon;
varying vec4 projected;
varying float crossStrip;
varying float face;
varying float halfWidth;
void main(){
  vec3 n = normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  vec3 p = (modelMatrix*vec4(position,1.)).xyz;
  float dir = uv1.x*2.-1.;
  float w = min(.052,(1.-uv1.y)*.44);
  vec3 side = normalize(cross(vec3(0.,1.,0.),n));
  vec3 axis = p-side*w*dir;
  // Enlarge only the optical support. The fragment profile integrates
  // sub-pixel cores, keeping a narrow vertical fin legible at a distance.
  float meters = max(0., -(viewMatrix*vec4(axis,1.)).z)*pixel;
  float normalView = abs(dot(n,normalize(cameraPosition-axis)));
  float support = meters/max(.23,normalView);
  float optical = min(.279,.094+.94*support);
  vec3 spread = axis+side*optical*dir;
  gl_Position=projectionMatrix*viewMatrix*vec4(spread,1.);
  face=dot(n,normalize(eye-axis));
  ribbon=uv;
  projected=projector*vec4(axis,1.);
  crossStrip=dir;
  halfWidth=w/optical;
}
