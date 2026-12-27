// Colours in this pass are display-referred. All atmosphere, paving, glass
// and canopy lighting are world anchored. The moving signal is a separate pass.
uniform sampler2D horizon;
uniform sampler2D groundData;
uniform sampler2D districtData;
uniform float night;
uniform sampler2D foliage;
uniform vec3 paint;
uniform int kind;
varying vec3 vWorld;
varying vec3 vN;
varying vec2 vUv;
float random2(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
  vec2 f=fract(p);
  vec2 i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(random2(i),random2(i+vec2(1,0)),f.x),
             mix(random2(i+vec2(0,1)),random2(i+vec2(1,1)),f.x),f.y);
}
vec3 sky(vec3 dir) {
  float u=atan(dir.x,-dir.z)*.63661977+.18;
  float v=.828-dir.y*1.90;
  vec2 coord=vec2(u,clamp(v,.001,.999));
  vec2 gx=dFdx(coord),gy=dFdy(coord);
  gx.x-=4.*round(gx.x*.25);
  gy.x-=4.*round(gy.x*.25);
  vec3 skyColor=textureGrad(horizon,coord,gx,gy).rgb;
  skyColor=mix(skyColor, vec3(.037,.086,.182), smoothstep(.405,.9,dir.y));
  float lamps=smoothstep(.30,.82,skyColor.r)*smoothstep(.67,.85,v);
  vec3 deep=skyColor*vec3(.07,.086,.132)+vec3(.006,.008,.012);
  return mix(skyColor,mix(deep,skyColor,lamps),night);
}
float joint(vec2 grid,float size){
  vec2 dd=max(fwidth(grid),vec2(.0001));
  vec2 d=abs(fract(grid+.5)-.5);
  vec2 seam=(1.-smoothstep(vec2(0.),dd*1.2+size,d))*min(vec2(1.),size/dd);
  return max(seam.x,seam.y);
}
void main() {
  vec3 p=vWorld;
  vec3 view=normalize(cameraPosition-p);
  if(kind==20){gl_FragColor=vec4(sky(-view),1.);return;}
  vec3 n=normalize(vN)*(gl_FrontFacing ? 1.:-1.);
  float elevation=max(0.,n.y);
  float fres=pow(1.-clamp(dot(n,view),0.,1.),3.);
  float key=.5+.5*dot(n,vec3(-.35,.72,.60));
  float radius=length(p.xz);
  vec2 at=p.xz/256.+.5;
  vec3 bake=texture2D(groundData,at).rgb;
  if(any(greaterThan(abs(at-.5),vec2(.5))))bake=vec3(0.);
  vec3 city=texture2D(districtData,p.xz/768.+.5).rgb;
  if(any(greaterThan(abs(p.xz),vec2(383.9))))city=vec3(0.);
  float y=p.y;
  vec2 wall=vec2(p.x*n.z-p.z*n.x,y);
  vec2 tex=abs(n.y)>.62?p.xz:wall;
  vec3 warm=vec3(1.,.684,.354);
  vec3 moon=vec3(.52,.66,.96);
  vec3 light=mix(vec3(.14,.16,.23),vec3(.42,.50,.65),key);
  vec3 col=paint*light;
  vec3 refl=reflect(-view,n);
  vec3 reflected=sky(refl);
  float grain=random2(floor(tex*19.));
  float low=1.-smoothstep(8.,17.,y);
  float pool=bake.r*low;
  // Default anodized metal and structural material.
  col*=.79+.21*elevation;
  col+=.045*moon*fres;
  col+=warm*pool*(.14+.26*max(0.,-n.y));
  if(kind==1){ // Dark metallic support fins, recessed behind the LED axis.
    float shade=.82+.18*noise2(floor(p.xz*1.74));
    col=(paint*(.095+.24*key)*moon+.12*reflected)*shade;
    col+=.052*fres*moon+.072*warm*exp(-abs(y-12.)*.6);
    col+=max(0.,n.y)*moon*.084;
    col+=vec3(.026,.025,.021)*pow(key,5.);
    col*=1.-.54*night;
  } else if(kind==2){ // Reflective crown glazing and the interior screens.
    col=vec3(.032,.052,.091)+reflected*(.24+.27*fres);
    col*=.84+.16*key;
    vec2 pane=wall/vec2(2.26,4.6);
    col+=vec3(.013,.016,.022)*(random2(floor(pane))-.5);
    col*=1.-.48*joint(pane,.026);
    col+=vec3(.094,.053,.017)*exp(-abs(y-12.5)*.9);
    col*=1.-.55*night;
  } else if(kind==3){ // Bronze folded cladding, lit from the soffit below.
    float foot=exp(-abs(y-4.6)*.87);
    float band=exp(-abs(y-9.52)*2.1);
    col=paint*vec3(.56,.50,.44)*(.39+.53*key)+reflected*.14;
    col+=warm*(foot*.18+band*.26+pool*.09+max(0.,-n.y)*(.19+.25*pool));
    col*=1.-joint(wall/vec2(2.25,3.),.012)*.35;
    col+=.024*(grain-.5);
    col*=.84+.15*max(0.,-n.y);
    col+=vec3(.25,.17,.075)*exp(-abs(y-10.5)*8.);
    col*=1.-.41*night;
  } else if(kind==4){ // Foyer with deep mullions and warm layered interior.
    vec2 pane=wall/vec2(2.26,5.2);
    float fixture=pow(max(0.,cos(wall.x*2.79+.5)),7.);
    float level=smoothstep(4.3,5.,y)*(1.-smoothstep(9.8,10.6,y));
    float lit=.54+.44*random2(floor(pane.x)*vec2(1.,12.));
    // The second row of interior lights sits behind the exterior mullions.
    float oblique=dot(vec3(n.z,0.,-n.x),view);
    float through=wall.x+oblique*3.0;
    float upright=smoothstep(.017,.050,abs(fract(through/4.53)-.5));
    float detail=.55+.34*noise2(vec2(through*.54,floor(y*.71)));
    float horizonLine=exp(-abs(8.79-y)*8.)+.48*exp(-abs(5.13-y)*11.);
    col=mix(vec3(.23,.172,.150),vec3(1.,.65,.33),.53+.44*level)*lit*detail;
    col+=warm*(.13*fixture+.34*exp(-abs(y-9.18)*2.8)+.10*exp(-abs(y-4.58)));
    col*=.38+.62*upright;
    col+=vec3(1.,.81,.50)*horizonLine*.56;
    col+=reflected*.43;
    col*=1.-joint(pane,.029)*.84;
    col+=vec3(.26,.215,.13)*pow(max(0.,cos(through*1.394)),8.)*smoothstep(4.52,8.94,y);
    col*=1.-.16*night;
  } else if(kind==5){ // Perforated metal & secondary glass.
    vec2 window=tex/vec2(2.27,4.4);
    float lum=.25+.75*noise2(vec2(floor(window.x),floor(window.y)*1.46));
    col=paint*(.20+.21*key)+reflected*.26;
    col+=warm*(.29*pool+lum*(.12+.38*low))*mix(.32,1.,step(.08,fract(window.x)));
    col*=1.-.35*joint(window,.026);
    float inner=wall.x+1.6*dot(vec3(n.z,0.,-n.x),view);
    float rib=abs(fract(inner/5.6)-.5);
    float lamps=pow(max(0.,cos(inner*2.2)),6.);
    col*=.56+.19*noise2(vec2(p.x-p.z,p.y)*1.04)+.15*smoothstep(.03,.08,rib);
    col+=vec3(1.,.74,.42)*(.42*lamps+.33*exp(-abs(y-9.83)*5.))*low*lum;
    col*=1.-.39*night;
  } else if(kind==6 || kind==7){ // Paving and the actual stair treads.
    vec2 tiles=vec2(dot(tex,vec2(.894427,.447214)),dot(tex,vec2(-.447214,.894427)))/vec2(2.4,1.2);
    float slabs=random2(floor(tiles));
    float shade=(.91+.11*slabs+.048*(grain-.5))*(1.-joint(tiles,.019)*.61);
    col=paint*(.53+.32*elevation)*moon*(.46+.49*key);
    col*=shade*(1.-bake.g*.83)*(1.-night*.63);
    col+=warm*(.36*pool*pool+.29*pool+.12*exp(-abs(y-4.5)*6.)*pool)*shade;
    col+=reflected*(.032+.20*fres)+city.r*warm*.27*low;
    // The central apron picks up a cool fill and a little reflected foyer light.
    vec2 stairs=vec2(dot(p.xz,vec2(-.894427,.447214)),dot(p.xz,vec2(.447214,.894427)));
    float nightFill=1.-.53*night;
    float openPlaza=exp(-dot((stairs-vec2(73.,45.))/vec2(13.,32.),(stairs-vec2(73.,45.))/vec2(13.,32.)));
    col+=vec3(.13,.106,.084)*openPlaza*shade*nightFill;
    if(y>18.&&y<24.5) {
      float spot=length((p.xz-vec2(14.,46.))/vec2(22.,13.));
      col+=vec3(1.,.79,.54)*(.91*exp(-spot*spot)+.087)*shade;
    }
    if(kind==7){
      col+=vec3(1.,.788,.47)*bake.b*1.37;
      col+=vec3(.043,.032,.022)*elevation*nightFill;
    }
  } else if(kind==8){ // Planted ledges.
    float bush=noise2(tex*1.82)*.39+noise2(tex*6.8)*.34+grain*.27;
    col=mix(vec3(.019,.044,.044),vec3(.116,.227,.133),bush)*(.7+.35*key);
    col+=warm*vec3(.72,.95,.4)*pool*bush*.55;
    col*=1.-.47*night;
  } else if(kind==9){ // Roof materials and timber.
    vec2 tiles=tex/(y>29.?vec2(3.24,4.5):vec2(1.8,.21));
    col=paint*(light+.045*moon)*(.92+.10*random2(floor(tiles)));
    col*=1.-.38*joint(tiles,.022);
    if(y<24.) col+=warm*(.064+.18*max(0.,n.y));
    col*=1.-.41*night;
    if(y>18.&&y<24.2){
      float source=length((p.xz-vec2(11.,44.))/vec2(23.,12.));
      col+=vec3(1.,.73,.43)*(.52*exp(-source*source)+.045);
      col+=warm*.042*cos(y*12.8);
    }
  } else if(kind==10){ // Emissive architectural fixtures.
    col=paint*1.23;
  } else if(kind==11 || kind==17 || kind==18){ // Planted foliage.
    vec4 leaf=texture2D(foliage,vUv);
    if(leaf.a<.42) discard;
    float lit=pow(bake.r,2.)*exp(-max(0.,y-3.5)*.192);
    float shade=.64+.36*noise2(p.xz+vec2(y));
    vec3 pigment=leaf.rgb*vec3(.35,.36,.40)+vec3(.018,.035,.072);
    col=pigment*(.42+.58*key)*shade*(1.-.58*night);
    if(kind==17){
      col=mix(col*.87,vec3(.036,.064,.092)*(1.-.65*night),.46);
      col+=city.r*leaf.rgb*vec3(.49,.37,.18);
    }else if(kind==18){
      col*=.68;
      col+=leaf.rgb*vec3(.69,.42,.19)*pool*pool;
      if(y>10.) col+=vec3(.166,.153,.069)*noise2(p.xz*.37)*leaf.rgb;
    }else{
      col+=leaf.rgb*vec3(1.98,1.19,.23)*lit*1.46*shade;
      col+=vec3(.038,.047,.073)*key*key*shade*(1.-night);
    }
  } else if(kind==12){
    float roof=vUv.x*100.;
    float top=(1.-vUv.y)*100.;
    float high=smoothstep(23.,45.,roof);
    vec2 cells=wall/vec2(2.91,mix(3.65,3.08,high));
    vec2 w=abs(fract(cells+vec2(.0,.17))-.5);
    vec2 aa=fwidth(cells)*.68;
    float row=floor(cells.x);
    vec2 bounds=vec2(.284,.21);
    vec2 shape=1.-smoothstep(bounds-aa,bounds+aa,w);
    float room=random2(floor(cells+vec2(0.,.17))+floor(p.xz*.008));
    float glass=shape.x*shape.y*(1.-abs(n.y));
    float bay=mod(row+.5,5.);
    float core=smoothstep(.0,.7,bay)*(1.-smoothstep(1.4,2.1,bay));
    float depth=1.-.32*core;
    float lightOn=smoothstep(.804,.986,room);
    vec3 lit=mix(vec3(.92,.56,.29),vec3(.84,.925,1.),random2(vec2(row,floor(y*.15))));
    col=(vec3(.046,.071,.122)+.13*reflected)*(.39+.60*key);
    col*=depth*(.82+.22*random2(floor(vec2(cells.x*.5,0.))));
    col+=vec3(.036,.047,.068)*joint(cells*vec2(.5,1.),.04);
    col+=vec3(.065,.070,.082)*step(.5,bay)*joint(vec2(cells.x/5.,.5),.023);
    col+=.042*elevation;
    col*=1.-.64*night;
    col+=glass*mix(vec3(.012,.029,.043)*(1.-night),lit,lightOn)*(.57-.20*core);
    col+=lit*lightOn*.027;
    col+=vec3(.49,.42,.31)*exp(-abs(top-1.15)*1.84)*high*(.72+.28*sin(wall.x*.16));
    col+=warm*.28*city.r*exp(-y*.29);
  } else if(kind==13 || kind==14){
    float k=noise2(p.xz*.22)+.35*grain;
    col=(kind==13?vec3(.103,.126,.178):vec3(.047,.094,.109))*(.69+.35*k);
    col*=1.-.52*night;
    col+=.16*reflected*fres+warm*pool*.4;
    if(kind==13){
      col+=vec3(.38,.38,.41)*city.b;
      col+=.16*vec3(.98,.84,.7)*city.r;
      col*=.96+.07*noise2(p.xz*.49);
    }else{
      col+=city.r*vec3(.13,.112,.06)*k;
      col*=.81+.35*noise2(p.xz*.48);
    }
    col*=1.-city.g;
  } else if(kind==15 || kind==19){
    col+=vec3(.97,.65,.30)*pow(pool,3.)*.64;
    col*=.62+.31*grain;
    col*=1.-.30*night;
    if(kind==19)col*=.40;
  } else if(kind==16){
    col=paint*light*(.93+.13*noise2(p.xz*2.));
    col*=1.-.29*joint(tex/vec2(3.5,3.5),.023);
    col+=.06*reflected;
  }
  if(kind==0 || kind==16)col*=1.-.47*night;
  float farView=smoothstep(135.,705.,radius);
  vec3 fog=mix(mix(vec3(.167,.23,.35),vec3(.019,.025,.044),night),sky(-view),smoothstep(350.,855.,radius));
  col=mix(col,fog,farView*.71);
  gl_FragColor=vec4(col,1.);
}
