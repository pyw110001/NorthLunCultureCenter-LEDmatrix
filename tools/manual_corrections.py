"""Reviewed local repairs, expressed in the source photo's reference coordinates.

These are geometric emitter paths, independent of the brightness of the photo.
They deliberately fill the user-marked dark areas without filling their gaps.
"""
import cv2
import numpy as np


def apply_manual_corrections(alpha, aperture, config, sx, sy, repair_clip):
    corrections = config.get('manualCorrections', {})
    result = alpha.copy()
    repaired_guides = 0
    h, w = alpha.shape
    for repair in corrections.get('fillRegions', []):
        polygon = np.round(np.array(repair['polygon']) * [sx, sy]).astype(np.int32)
        xa, ya = np.maximum(polygon.min(axis=0)-2, 0)
        xb, yb = np.minimum(polygon.max(axis=0)+3, [w, h])
        domain = np.zeros((yb-ya, xb-xa), np.uint8)
        cv2.fillPoly(domain, [polygon-[xa, ya]], 255)
        strokes = np.zeros_like(domain, dtype=np.float32)
        width = repair['lineWidth'] * sx
        for guide in repair['guides']:
            points = np.array(guide, dtype=float) * [sx, sy]
            rows = np.arange(ya, yb)
            # The two anchors lie on the same real strip at different heights.
            # Extrapolation reaches the roof/base; the facade aperture clips it.
            xs = points[0, 0]+(rows-points[0, 1])*(points[-1, 0]-points[0, 0])/(points[-1, 1]-points[0, 1])
            for row, x in enumerate(xs):
                left, right = x-width/2, x+width/2
                start, end = max(xa, int(np.floor(left))-1), min(xb, int(np.ceil(right))+2)
                if start >= end:
                    continue
                pixels = np.arange(start, end)
                coverage = np.clip(np.minimum(pixels+0.5, right)-np.maximum(pixels-0.5, left), 0, 1)
                strokes[row, start-xa:end-xa] = np.maximum(strokes[row, start-xa:end-xa], coverage)
            repaired_guides += 1
        # Replace only the reviewed patch. Max-combining with noisy old paths
        # would create doubled/widened strips in the same lane.
        target = result[ya:yb, xa:xb]
        selection = domain > 0
        clipped_strokes = np.minimum(np.round(strokes*255).astype(np.uint8),repair_clip[ya:yb,xa:xb])
        target[selection] = clipped_strokes[selection]
    result = np.minimum(result, aperture)

    trim = corrections.get('roofTrim')
    if trim:
        points = np.array(trim['polyline'], dtype=float) * [sx, sy]
        columns = np.arange(int(np.ceil(points[0, 0])), int(np.floor(points[-1, 0]))+1)
        limits = np.interp(columns, points[:, 0], points[:, 1])
        for x, boundary in zip(columns, limits):
            end = min(h, int(np.ceil(boundary))+1)
            coverage = np.clip(np.arange(end)+0.5-boundary, 0, 1)
            result[:end, x] = np.round(result[:end, x]*coverage).astype(np.uint8)
    return result, {'repairedGuides':repaired_guides,'repairedRegions':len(corrections.get('fillRegions', []))}
