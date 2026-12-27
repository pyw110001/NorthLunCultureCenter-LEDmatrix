"""Render an original, silent, seamless 20 s test animation to an ordinary MP4.
Requires Python moderngl plus ffmpeg with libx264. Neither is needed to play the simulator.
"""
import argparse
from pathlib import Path
import subprocess
import sys
import math

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".cache" / "python"))
import moderngl

WIDTH, HEIGHT, FPS, SECONDS = 2038, 800, 30, 20
VERTEX = '''
#version 330
out vec2 v;
void main(){
    v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(2.*v-1.,0.,1.);
}
'''
FRAGMENT = '''
#version 330
in vec2 v;
uniform float t;
out vec4 frag;
const float tau = 6.28318530718;
float sq(float x){return x*x;}
float gauss(float x){return exp(-x*x);}
vec3 strand(float x, float y, float phase, float seed, float band) {
    float s = seed*tau;
    float a = x*2.-phase+s;
    float b = x*3.+phase+.67*s;
    float bend = .44*sin(x-t*2.)+.3*sin(x*2.+t+s);
    float center = .506 + (.186+.058*sin(x+t)) * sin(a+bend)
                      + .089*sin(b+.9*sin(x-t)) + band;
    float spread = .035+.13*(.5+.5*sin(a+.4*sin(b)+s));
    float twist = sin(x*3.-t*2.+s+.71*cos(a));
    float ridge = .012*twist;
    float width = (.03+.13*abs(twist)) * (.60+.4*sin(b+.1*s));
    float d = y-center;
    float f = (d-ridge)/(spread+.02);
    float thread = (.44+.4*sq(sin(f*46.+x*2.-phase))+.26*sq(sin(f*79.+sin(a)+s)));
    float fog = .22*gauss(d/(.11+.58*spread)) +.09*gauss(d/.32);
    float silk = 0.;
    for (int i=0;i<14;i++) {
      float u = float(i)/13.;
      float yy = (u-.5)*spread*1.65 + .075*sin(3.2*u+s+cos(a))*twist;
      float yy2 = yy + .012*sin(x*3.+t*2.+u*5.+s) +.01*cos(19.*u+x+phase);
      float size = (.002+.014*sq(sin(u*7.+s+x-t)));
      float stroke = gauss((d-yy2)/size) + .4*gauss((d-yy2)/.032);
      silk += stroke*(.046+.08*(1.-abs(2.*u-1.)));
    }
    float satin = .28*gauss(f)*thread*thread;
    float highlight = .9*gauss((d-ridge)/(.004+.013*abs(sin(b+t)))) + .14*gauss(d/.036);
    float k = .5+.5*cos(x*2.-t-.65*s+1.2*sin(x+t));
    float pulse = .6+.52*sq(cos(2.*x-t+s));
    vec3 c = mix(vec3(.006,.079,.57),vec3(.005,.92,1.),smoothstep(.14,.8,k));
    float pink = smoothstep(.63,.995,.5+.5*cos(2.*x-2.*t+s+.41*sin(x-t)));
    c=mix(c,vec3(1.,.19,.52),pink);
    float core=(highlight+silk+satin)*pulse;
    return (fog+core)*c + vec3(.69,.80,.97)*sq(core)*.43 + vec3(.24,.41,.92)*.08*gauss(d/.29);
}
void main(){
    float x=v.x*tau;
    float y=v.y;
    vec3 col = vec3(.001,.006,.023);
    col+=strand(x,y,t,.09,0.);
    col+=strand(x,y,t,.18,.026)*.54;
    col+=strand(x,y,-t,.7,-.04)*.26;
    col = 1.-exp(-col*1.48);
    frag=vec4(pow(col,vec3(.69)),1.);
}
'''


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--still", type=int)
    args = parser.parse_args()
    ctx = moderngl.create_standalone_context()
    print("Renderer",ctx.info["GL_RENDERER"],flush=True)
    buf = ctx.simple_framebuffer((WIDTH,HEIGHT),components=3)
    buf.use()
    program=ctx.program(vertex_shader=VERTEX,fragment_shader=FRAGMENT)
    vao=ctx.vertex_array(program,[])
    def frame(i):
        program['t'].value=math.tau*i/(FPS*SECONDS)
        vao.render(mode=moderngl.TRIANGLES,vertices=3)
        return buf.read(components=3,alignment=1)
    if args.still is not None:
        from PIL import Image
        Image.frombytes("RGB",(WIDTH,HEIGHT),frame(args.still)).save(ROOT/".cache"/"tide.png")
        return
    output = ROOT / "public" / "shows"
    output.mkdir(exist_ok=True,parents=True)
    process=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-y','-f','rawvideo',
        '-pix_fmt','rgb24','-s',f'{WIDTH}x{HEIGHT}','-r',str(FPS),'-i','-','-an',
        '-c:v','libx264','-preset','medium','-threads','6','-pix_fmt','yuv420p','-crf','17',
        '-g','60','-movflags','+faststart',str(output/'Tide.mp4')],stdin=subprocess.PIPE)
    for i in range(FPS*SECONDS):
        process.stdin.write(frame(i))
    process.stdin.close()
    if process.wait():
        raise RuntimeError("FFmpeg failed.")


if __name__=='__main__':
    main()
