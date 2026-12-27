uniform sampler2D signalMap;
uniform sampler2D baseDepth;
uniform sampler2D projectorDepth;
uniform vec2 viewport;
uniform vec2 mediaScale;
uniform vec2 offset;
uniform vec2 clipping;
uniform float power;
uniform bool wrapMode;
uniform bool tileU;
varying vec2 ribbon;
varying vec4 projected;
varying float crossStrip;
varying float face;
varying float halfWidth;
float distanceToEye(float z){return clipping.x*clipping.y / (clipping.y-z*(clipping.y-clipping.x));}
void main(){
  float depth = texture2D(baseDepth,gl_FragCoord.xy/viewport).r;
  if(distanceToEye(gl_FragCoord.z)>distanceToEye(depth)+.094)discard;
  vec2 st=ribbon;
  if(!wrapMode){
    vec3 q=projected.xyz/projected.w*.5+.5;
    if(face<.015 || q.z>texture2D(projectorDepth,q.xy).r+.00065)discard;
    st=vec2(q.x,1.-q.y);
  }
  st=(st-.5-offset)/mediaScale+.5;
  if(tileU)st.x=fract(st.x);
  if(any(lessThan(st,vec2(0.))) || any(greaterThan(st,vec2(1.)))) discard;
  vec3 source=texture2D(signalMap,st).rgb;
  // Integrate the thin diffuser over the screen-pixel footprint. Bound the
  // energy for a grazing or subpixel fin so the pattern resolves to its mean.
  float span=max(fwidth(crossStrip),.002);
  float d=abs(crossStrip);
  float w=halfWidth;
  float aa=max(.012,span*.52);
  float core=clamp((min(w,d+aa)-max(-w,d-aa))/(2.*aa),0.,1.);
  float blurWidth=sqrt(.093+span*span*.095);
  float skirt=.305/blurWidth*exp(-.5*d*d/(blurWidth*blurWidth));
  float outVal=1.02*core+.41*skirt;
  vec3 color=source*power*outVal;
  gl_FragColor=vec4(color,1.);
}
