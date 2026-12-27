"""Project ground-floor occluders, lighting and planting to a packed WebGL lookup.
Coordinates are the XZ plane of the exported scene. RGB holds data, not display colour.
"""
import json
from pathlib import Path
import cv2
import numpy as np
from district import pixels, surface

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "rhino"
S = 8  # samples per metre
SIZE = 256 * S
centre = np.array([-98.692,104.])


def uv(p):
    return np.rint((p[..., :2] - centre) * [S, -S] + SIZE/2).astype('i4')


def raster(names, z0, z1):
    r = np.zeros((SIZE, SIZE), np.uint8)
    for name in names:
        data = np.load(CACHE / (name + ".npz"))
        v, f = data['v'], data['f']
        h = v[f, 2]
        for poly in uv(v)[f[(h.min(axis=1) <= z1) & (h.max(axis=1) >= z0)]]:
            cv2.fillConvexPoly(r, poly, 255)
    return r.astype('f4')/255


def blur(im, sigma):
    # Decimate the low-frequency passes to make large penumbrae inexpensive.
    factor = max(1, 2**int(np.floor(np.log2(max(1, S*sigma/5)))))
    x = cv2.resize(im,(SIZE//factor,SIZE//factor),interpolation=cv2.INTER_AREA)
    x = cv2.GaussianBlur(x,(0,0),S*sigma/factor)
    return cv2.resize(x,(SIZE,SIZE),interpolation=cv2.INTER_LINEAR)


def spread(mask, r):
    dist = cv2.distanceTransform((mask<=0).astype('uint8'),cv2.DIST_L2,5)/S
    return np.exp(-(dist/r)**2)


def city(plan):
    # A wider pass for AO under the master-plan blocks, streetlights and paint.
    scale, size = 4, 3072
    def dot(p):
        return pixels(np.asarray(p),scale,size)
    blocks = surface(['Blocks'],3.,180.,scale,size)
    trees = np.zeros_like(blocks)
    bulbs = np.zeros_like(blocks)
    markings = np.zeros_like(blocks)
    for x,z,y,h,r in plan['canopy']:
        cv2.circle(trees,dot((x,z)),int(r*.91*scale),1,-1)
    for x,z,y,h in plan['poles']:
        if h>6: cv2.circle(bulbs,dot((x,z)),int(scale*.41),1,-1)
    def stripe(a,b,dash=False,tone=180,width=1):
        a,b=np.array(a),np.array(b)
        delta=b-a
        n=max(1,round(np.linalg.norm(delta)/6.4)) if dash else 1
        for j in range(n):
            cv2.line(markings,dot(a+delta*j/n),dot(a+delta*(j+(.50 if dash else 1))/n),
                     tone,width,cv2.LINE_AA)
    def road(u,z):
        return u-z*.073,z
    for a,b in [(-365,-139),(-86,90),(165,292)]:
        for x in (-119.7,-115.8,-111.95,-102.15,-98.35,-94.35):
            stripe(road(x,a),road(x,b),x in (-115.8,-98.35))
    for v in (97,144,-93,-130):
        for x in np.arange(-126,-88.,1.25):
            if -112<x<-102:continue
            stripe(road(x,v),road(x,v+4.2),False,196,2)
    for x in (-136.,-82.):
        for v in np.arange(114,135,1.2):
            stripe(road(x,v),road(x+4,v),False,203,2)
    for z in (-117,123):
        for offset in (-3.5,0,3.5):
            stripe((-78,z+offset),(65,z+offset),offset!=0)
        for x in np.arange(-64,52,1.15):
            if -48<x<40:continue
            stripe((x,z-4.55),(x,z+4.55),False,190,2)
    for x in (86.,90.,94.):
        stripe((x+.137*78,-78),(x-.137*86,86),x!=90.)
    dist = lambda mask: cv2.distanceTransform(1-mask,cv2.DIST_L2,5)/scale
    poles = dist(bulbs)
    ao = .61*np.exp(-dist(blocks)/7.)+.65*np.exp(-(dist(trees)/4.)**2)
    glow = .77*np.exp(-(poles/9.5)**2)+.23*np.exp(-(poles/21.)**2)
    out = np.stack([markings,np.uint8(ao.clip(0,1)*255),np.uint8(glow*255)],axis=-1)
    target=ROOT/'public'/'models'/'context-data.png'
    cv2.imwrite(str(target),out,[cv2.IMWRITE_PNG_COMPRESSION,9])
    print("Context lookup",out.shape,"size",target.stat().st_size)


def main():
    canopy = raster(["Ceiling","Bronze","Cladding"], 8.5,11)
    lobby = raster(["Lobby","CanopyLights"],4,11)
    doors = raster(["Glass","Perforated"],0,8)
    greenery = raster(["Planting","Lawn"],-.4,2)
    trees = np.zeros_like(lobby)
    trunk = trees.copy()
    path = trees.copy()
    poles = trees.copy()
    plan=json.loads((CACHE/'district.json').read_text(encoding='utf-8'))
    for x,z,y,h in plan['trees']:
        p = pixels(np.array([x,z]),S,SIZE)
        cv2.circle(trees,p,int(h*.26*S),1,-1)
        cv2.circle(trunk,p,int(.4*S),1,-1)
    for x,z,y,h in plan['beams']:
        cv2.circle(path,pixels(np.array([x,z]),S,SIZE),int(.19*S),1,-1)
    for x,z,y,h in plan['poles']:
        if h<6:cv2.circle(poles,pixels(np.array([x,z]),S,SIZE),int(.18*S),1,-1)
    stair=raster(['Steps'],0.,4.5)
    warm = (.46*spread(lobby,9) + .36*spread(lobby,2.8)
           + .34*spread(doors,5) + .28*spread(doors,1.2) + .64*spread(path,3.15)
           + .73*spread(poles,4.3) + .29*spread(trunk,1.38) + .15*blur(stair,2.8))
    occlusion = (.52*blur(canopy,4.1)+.48*blur(trees,2.4) + .14*blur(greenery,1.)
                 + .75*spread(trunk,.67)+.18*blur(doors,.85))
    # Locate the exposed edge of each 3 m deep overlapping tread, ordered by
    # actual height. Positions are not tied to the Rhino object enumeration.
    a = np.load(CACHE/"Steps.npz")
    v = (a["v"] - [-98.692,104.,0.])*[1,-1,1]
    axis = np.array([1.,2.])/np.sqrt(5.)
    normal = np.array([-2.,1.])/np.sqrt(5.)
    flights=[]
    for _,i,j in a['ids']:
        part=v[i:j]
        top=part[:,2].max()
        points=part[part[:,2]>top-.004,:2]
        t=points@axis
        front=np.percentile((points@normal)[(t>25)&(t<65)],99)
        flights.append((top,front))
    marks=np.zeros_like(warm)
    rng=np.random.default_rng(510)
    for k,(_,edge) in enumerate(sorted(flights)):
        if k%3==1:continue
        start = (edge-.19)*normal
        mid=rng.uniform(34.,52.)
        span=rng.uniform(4.,14.)
        def plot(u):
            return pixels(start+u*axis,S,SIZE)
        cv2.line(marks,plot(mid-span),plot(mid+span),1,1)
        if k%4==0:cv2.line(marks,plot(mid-span-6),plot(mid-span-2),1,1)
    values = [warm,occlusion,marks+.60*blur(marks,.20)+.55*blur(marks,1.1)]
    target = ROOT / 'public' / 'models' / 'light-data.png'
    target.parent.mkdir(parents=True,exist_ok=True)
    packed = np.stack(values, axis=-1).clip(0,1)
    cv2.imwrite(str(target),np.uint8(packed[:,:,::-1]*255+.5),[cv2.IMWRITE_PNG_COMPRESSION,9])
    city(plan)
    print("Ground lookup",packed.shape,"max:",packed.max((0,1)), 'line samples',np.count_nonzero(marks))


if __name__=="__main__":
    main()
