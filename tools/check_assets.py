"""Check the delivered alpha preserves individual LED gaps and exterior transparency."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'scene'
original = Image.open(ROOT / 'original.jpg')
mask = np.asarray(Image.open(ROOT / 'led-mask.png'))
clip = np.asarray(Image.open(ROOT / 'facade-clip.png'))[:, :, 3]
meta = json.loads((ROOT / 'scene.json').read_text(encoding='utf-8'))
assert original.size == (5712, 4284), 'Unexpected source dimensions'
assert mask.shape == (4284, 5712, 4), 'Mask must be native RGBA'
assert np.all(mask[:, :, :3] == 255), 'Mask RGB must be white'
alpha = mask[:, :, 3]
assert not np.any(alpha[clip == 0]), 'LED pixels extend outside facade/occlusion clip'
assert np.count_nonzero((alpha > 0) & (alpha < 255)) > 10000, 'Anti-aliased edges missing'
coverage = np.sum(alpha / 255) / np.count_nonzero(clip)
assert 0.12 < coverage < 0.36, 'Emitter cores widened into facade reflections'
scanlines = []
for y, start, end in [(1100,2500,3900),(1300,2000,3900),(1500,1300,4900),(1770,1300,4800)]:
    lit = alpha[y, start:end] > 128
    runs = np.diff(np.r_[False,lit,False].astype('int8'))
    count = int(np.count_nonzero(runs == 1))
    widths = np.flatnonzero(runs == -1)-np.flatnonzero(runs == 1)
    assert count > (end-start)/28, f'Scanline {y} lost separated LED strips'
    assert np.mean(~lit) > 0.25, f'Scanline {y} no longer has transparent gaps'
    assert 1 <= float(np.median(widths)) <= 4.5, f'Scanline {y} selected broad reflected fins'
    assert np.quantile(widths,0.95) <= 5, f'Scanline {y} has oversized/merged emitters'
    scanlines.append({'y':y,'separateLitRuns':count,'medianCoreWidth':float(np.median(widths)),'transparentFraction':round(float(np.mean(~lit)),3)})
assert meta['width'] == original.width and meta['height'] == original.height
ys,xs=np.nonzero(alpha)
bx,by,bw,bh=meta['bounds']
assert xs.min()>=bx and xs.max()<bx+bw and ys.min()>=by and ys.max()<by+bh, 'Renderer bounds clip corrected LED tips'
assert meta.get('revision'), 'Missing asset cache revision'
# User-marked regression checks: restore the rear triangular rise (latest
# preference) and keep the previously completed dark-band emitter cores.
cfg=json.loads((ROOT.parents[1]/'tools'/'mask-config.json').read_text(encoding='utf-8'))
sx,sy=original.width/cfg['referenceSize'][0],original.height/cfg['referenceSize'][1]
trim=cfg['manualCorrections'].get('roofTrim')
triangle_lit=0
if trim:
    points=np.array(trim['polyline'])*[sx,sy]
    for x in range(int(np.ceil(points[0,0]))+1,int(np.floor(points[-1,0]))):
        cut=int(np.floor(np.interp(x,points[:,0],points[:,1])-0.5))
        assert not np.any(alpha[:cut,x]), 'Disabled triangular roof rise returned'
else:
    for x in range(round(503*sx),round(545*sx)):
        limit=round(np.interp(x,[500.5*sx,546.5*sx],[424*sy,413*sy]))
        triangle_lit+=np.count_nonzero(alpha[round(403*sy):limit,x]>128)
    assert triangle_lit>300, 'Requested triangular LED section was not restored'
repaired_samples=[(3147,1100),(3148,1200),(3149,1300),(4247,1470),(4248,1560),(4250,1740),(4251,1850)]
for x,y in repaired_samples:
    assert alpha[y,x]>=240, f'User-marked strip is missing at {x},{y}'
for x,y in [(3153,1100),(4258,1560),(4280,1740)]:
    assert alpha[y,x]==0, 'Local strip repair filled a transparent gap'
neutral=np.asarray(Image.open(ROOT/'neutral.jpg').convert('RGB'))
edge_samples=[(3420,834),(3500,847),(3600,862),(3700,880),(3800,900),(3900,921),(3950,945),(4800,1423),(4900,1454),(5000,1480),(5100,1514),(5120,1520),(5150,1531)]
for x,y in edge_samples:
    assert alpha[y,x]>=240, f'Luminous roof/end rim is unmapped at {x},{y}'
    assert neutral[y,x].max()<=20, f'Photographed white rim remains at {x},{y}'
assert not np.any(alpha[1600,5067:5094]), 'End-wall correction filled the physical gap'
print(json.dumps({'passed':True,'maskSize':list(original.size),'coverage':round(float(coverage),4),'triangleRestoredPixels':int(triangle_lit),'repairedSamples':len(repaired_samples),'refinedEdgeSamples':len(edge_samples),'scanlines':scanlines},indent=2))
