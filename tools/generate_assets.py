"""Rebuild precise LED alpha and neutralized background from the unmodified photo.

Requires Python 3 + Pillow, numpy, opencv-python. No generative image processing.
The manual envelope/seams in mask-config.json are expressed at 1824x1368.
"""
import argparse
import json
import hashlib
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from stripe_tracing import trace_strips
from manual_corrections import apply_manual_corrections
from edge_refinements import refine_edges

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'scene'


def ramp(a, low, high):
    x = np.clip((a - low) / (high - low), 0, 1)
    return x * x * (3 - 2 * x)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=OUT / 'original.jpg')
    args = parser.parse_args()
    config = json.loads((ROOT / 'tools' / 'mask-config.json').read_text(encoding='utf-8'))
    rgb = np.array(Image.open(args.source).convert('RGB'))
    h, w = rgb.shape[:2]
    sx, sy = w / config['referenceSize'][0], h / config['referenceSize'][1]

    def points(poly):
        return np.round(np.array(poly) * [sx, sy]).astype(np.int32)

    envelope = np.zeros((h, w), np.uint8)
    cv2.fillPoly(envelope, [points(config['facade'])], 255)
    for polygon in config['exclude']:
        cv2.fillPoly(envelope, [points(polygon)], 0)
    tree = config['treeBoundary'] + [[1652,640],[1505,640]]
    cv2.fillPoly(envelope, [points(tree)], 0)
    repair_clip = envelope.copy()
    # The hand outline is a guide, not a hard staircase through real roof tips.
    # A tiny native-pixel search margin lets actual ridge evidence find the edge.
    envelope = cv2.dilate(envelope, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
    for polygon in config['exclude']:
        cv2.fillPoly(envelope, [points(polygon)], 0)
    aperture = envelope.copy()
    for seam in config['horizontalSeams']:
        cv2.polylines(aperture, [points(seam)], False, 0, max(1,round(config['seamWidth']*sx)), cv2.LINE_AA)

    # Crop processing to the facade; the native-resolution photo stays untouched.
    yy, xx = np.nonzero(envelope)
    x0, x1, y0, y1 = xx.min()-8, xx.max()+9, yy.min()-8, yy.max()+9
    crop = rgb[y0:y1, x0:x1].astype(np.float32)
    lum = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    # Horizontal white top-hat finds bright vertical emitters, including their
    # anti-aliased edges. Broadly lit windows are rejected rather than filled.
    floor = cv2.morphologyEx(lum, cv2.MORPH_OPEN, np.ones((1, 11), np.uint8))
    contrast = lum - floor
    ridge = ramp(contrast, config['ridgeContrastLow'], config['ridgeContrastHigh'])
    intensity = ramp(lum, config['luminanceLow'], config['luminanceHigh'])
    # The LEDs in this exposure are white/blue; exclude warm indoor fixtures.
    cool = ramp(crop[:,:,2] - crop[:,:,0] * 0.8, -1, 24)
    core = ridge * intensity * cool
    # Reject isolated reflections and leaf speckles; keep seam interruptions.
    support = cv2.boxFilter((core > 0.3).astype(np.float32), -1, (3, 17))
    core *= ramp(support, 0.12, 0.34)
    alpha = np.zeros((h, w), np.uint8)
    alpha[y0:y1, x0:x1] = np.round(core * 255).astype(np.uint8)
    physical_emitters = np.minimum(alpha, envelope)
    traced, trace_stats = trace_strips(crop, envelope[y0:y1,x0:x1], config['tracing'], envelope[y0:y1,x0:x1] > aperture[y0:y1,x0:x1])
    alpha = np.zeros((h,w),np.uint8)
    alpha[y0:y1,x0:x1] = traced
    alpha = np.minimum(alpha, aperture)
    alpha, correction_stats = apply_manual_corrections(alpha, aperture, config, sx, sy, repair_clip)
    alpha, edge_cleanup = refine_edges(rgb,alpha,aperture,config.get('edgeRefinements',[]),sx,sy)
    # Newly recovered tips/caps also need their original white emission removed;
    # otherwise screen blending would leave an unmapped white roof fringe.
    physical_emitters = np.maximum(physical_emitters,alpha)

    OUT.mkdir(parents=True, exist_ok=True)
    rgba = np.full((h, w, 4), 255, np.uint8)
    rgba[:,:,3] = alpha
    Image.fromarray(rgba).save(OUT / 'led-mask.png', optimize=True)

    # Suppress original emitters and their photographed halo without replacing
    # the facade/gaps. Strong suppression is controllable at runtime.
    spread = cv2.GaussianBlur(physical_emitters.astype(np.float32)/255, (0,0), 3.0)
    spread = np.clip(spread * 2.8, 0, 1)
    suppression = np.maximum(physical_emitters.astype(np.float32)/255, spread)
    suppression *= envelope.astype(np.float32)/255
    clean = rgb.astype(np.float32) * (1 - suppression[:,:,None] * 0.965)
    edge_cleanup *= envelope.astype(np.float32)/255
    clean = np.minimum(clean,rgb.astype(np.float32)*(1-edge_cleanup[:,:,None]*0.995))
    Image.fromarray(np.round(clean).clip(0,255).astype(np.uint8)).save(OUT / 'neutral.jpg', quality=97, subsampling=0)
    # Binary roof/occlusion envelope clips the very small glow separately.
    silhouette = np.full((h,w,4),255,np.uint8)
    silhouette[:,:,3] = envelope
    Image.fromarray(silhouette).save(OUT / 'facade-clip.png', optimize=True)
    bx,by,bw,bh = [round(v*s) for v,s in zip(config['mappingBounds'],[sx,sy,sx,sy])]
    ay,ax = np.nonzero(alpha)
    # Corrected tips must never be clipped out by the renderer's ROI cache.
    right,bottom=max(bx+bw,int(ax.max())+3),max(by+bh,int(ay.max())+3)
    bx,by=min(bx,int(ax.min())-2),min(by,int(ay.min())-2)
    revision=hashlib.sha256()
    revision.update(alpha)
    revision.update(envelope)
    revision.update(np.round(clean).clip(0,255).astype(np.uint8))
    metadata = {
        'width':w, 'height':h,
        'bounds': [bx,by,right-bx,bottom-by],
        'revision': revision.hexdigest()[:16],
        'litPixels': int(np.count_nonzero(alpha)),
        'coverageWithinFacade': round(float(np.sum(alpha/255) / np.count_nonzero(envelope)),4),
        'tracing': trace_stats,
        'manualCorrections': correction_stats,
        'refinedEdges':len(config.get('edgeRefinements',[])),
    }
    (OUT / 'scene.json').write_text(json.dumps(metadata, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(metadata, indent=2))


if __name__ == '__main__':
    main()
