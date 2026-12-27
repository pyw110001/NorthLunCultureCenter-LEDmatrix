"""Landscape and luminaires for the preview.

This secondary layer is illustrative. The 33 large trees on the site stay on
their Rhino block centres. New planting is clipped to the existing green lots.
All positions here are in the local, Y-up web coordinates (x, z, elevation).
"""
import json
import math
import random
from pathlib import Path

import cv2
import numpy as np

CACHE = Path(__file__).resolve().parents[1] / '.cache' / 'rhino'
centre = np.array([-98.692,104.,0.])


def coords(p):
    return (p-centre)*[1,-1,1]


def pixels(p, scale, size):
    return np.rint(p[..., :2]*scale+size/2).astype('i4')


def surface(names, h0, h1, scale, size):
    mask = np.zeros((size, size), np.uint8)
    for name in names:
        with np.load(CACHE/(name+'.npz')) as data:
            v, f = coords(data['v']), data['f']
        levels = v[f, 2]
        polygons = f[(levels.min(1)>=h0) & (levels.max(1)<=h1)]
        for poly in pixels(v,scale,size)[polygons]:
            cv2.fillConvexPoly(mask, poly, 1)
    return mask


def fixtures():
    rows = json.loads((CACHE/'model.json').read_text(encoding='utf-8'))['trees']
    poles, beams, trees = [], [], []
    for i,(lo,hi) in enumerate(rows):
        x,z,y=coords(.5*(np.array(lo)+hi))
        trees.append([x,z,lo[2],hi[2]-lo[2]])
        # Place uplights under the handrail side of each tree crown.
        beams.append([x-.38,z+.38,lo[2]+.10,.33])
    # Bollards along the stone edging of the sunken walkways and entrance.
    for x,z in [(-78,35),(-73,53),(-74,69),(-58,101),(-43,109),(-29,105),
                (15,111),(43,100),(-74,-1),(-73,-40),(-72,-67),
                (58,-88),(-41,-99),(3,-99),(72,-40),(73,29)]:
        poles.append([x,z,-.22,3.5])
    for u in (10,24,59,73):
        x=(-2*71+u)/math.sqrt(5)
        z=(71+2*u)/math.sqrt(5)
        poles.append([x,z,-.1,1.27])
    # Street lighting along the two narrow dividers is separate from the
    # building. They share the survey's bearing with the lane markings below.
    for z in range(-241,300,32):
        if 83<z<156 or -148<z<-75:continue
        for x in (-122.18,-91.9):
            poles.append([x-.073*z,z,-.38,8.65])
    for x in range(-74,90,32):
        poles.extend([[x,130.,-.38,7.5],[x,-103.,-.38,7.5]])
    for z in range(-88,118,30):
        poles.append([101-.137*z,z,-.38,7.5])
    return trees,poles,beams


def planting():
    rng=random.Random(2446)
    scale,size=2,1536
    green=surface(['Islands'],-.48,.05,scale,size)
    block=surface(['Blocks'],3.,180.,scale,size)
    # Wider park areas outside the project belong to low-detail scenery.
    green[:380,690:940] = 1
    green[80:482,1040:1180] = 1
    green[680:933,40:155] = 1
    green[:510,:420] = 1
    safe=cv2.distanceTransform((green & ~block),cv2.DIST_L2,5)/scale
    canopy=[]
    for x in np.arange(-380.,380.,12.):
        for z in np.arange(-380.,380.,12.):
            xx=x+rng.uniform(-5,5)
            zz=z+rng.uniform(-5,5)
            if (abs(xx)<94 and abs(zz)<127) or (zz>145 and -224<xx<-175):
                continue
            if (xx+199)**2+(zz-248)**2<32**2 or (xx+92)**2+(zz-132)**2<24**2:continue
            a,b=pixels(np.array([xx,zz]),scale,size)
            if not 0<=a<size or not 0<=b<size:continue
            d=safe[b,a]
            if d<4.1 or (d>20 and rng.random()<.28):continue
            h=rng.uniform(6.,14.)
            canopy.append([xx,zz,-.43,h,min(h*.48,float(d)+.45)])
    # Leave the forecourt and the actual night-recording sight line open.
    # Filter only after sampling, so neighbouring scenery is stable on rebuild.
    def clear(row):
        x,z = row[:2]
        lateral = .784*(x+197.1)+.621*(z-248.71)
        distance = .621*(x+197.1)-.784*(z-248.71)
        return not (0<distance<189 and abs(lateral) < distance*.38+7)
    canopy=list(filter(clear,canopy))
    shrubs=[]
    # Planted beds in the model have explicit table tops. Random samples are
    # eroded away from the parapet to keep both paths and air gaps clear.
    scale,size=5,1280
    for names,level,h in [(['Planting'],0.03,.74),(['Planting'],12.61,.57),
                          (['GreenRoof'],12.9,.44),(['GreenRoof'],24.25,.62)]:
        allowed=surface(names,level-.08,level+.08,scale,size)
        safe=cv2.distanceTransform(allowed,cv2.DIST_L2,3)/scale
        y,x=np.where(safe>.32)
        for i in rng.sample(range(len(x)),len(x)//40):
            shrubs.append([float((x[i]-size/2)/scale),float((y[i]-size/2)/scale),
                           level,rng.uniform(h*.42,h*1.15),rng.uniform(.42,1.13)])
    return canopy,shrubs


def main():
    trees,poles,beams=fixtures()
    canopy,shrubs=planting()
    print('Trees / nearby lights / distance trees / shrubs:',len(trees),len(poles),len(canopy),len(shrubs))
    layout=dict(trees=trees,poles=poles,beams=beams,canopy=canopy,shrubs=shrubs)
    (CACHE/"district.json").write_text(json.dumps(layout),encoding='utf-8')


if __name__=='__main__':
    main()
