"""Subpixel, hysteresis-linked tracing of photographed vertical LED emitters.

Strong, locally dominant ridges seed a track. Dim segments can continue a seeded
track but unrelated reflections cannot create a new track. Alpha encodes physical
coverage rather than the brightness of the particular photographed video frame.
"""
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks, peak_widths


def smoothstep(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def trace_strips(rgb, envelope, options, structural_seams=None):
    h, w = envelope.shape
    luminance = cv2.cvtColor(rgb.astype(np.float32), cv2.COLOR_RGB2GRAY)
    denoised = cv2.GaussianBlur(luminance, (0, 0), 0.55, sigmaY=1.0)
    floor = cv2.morphologyEx(denoised, cv2.MORPH_OPEN, np.ones((1, 21), np.uint8))
    response = cv2.GaussianBlur(denoised - floor, (0, 0), 0.45, sigmaY=2.2)
    nearby_max = cv2.dilate(response, np.ones((1, 17), np.uint8))
    relative = response / np.maximum(nearby_max, 1)

    candidates = np.zeros((h, w), np.uint8)
    strong = np.zeros((h, w), np.uint8)
    widths = np.zeros((h, w), np.float32)
    edge_band = (envelope > 0) & (cv2.erode(envelope,np.ones((49,1),np.uint8)) == 0)
    if structural_seams is not None:
        edge_band |= cv2.dilate(structural_seams.astype(np.uint8),np.ones((27,5),np.uint8)) > 0
    for y in range(h):
        peaks, _ = find_peaks(response[y], prominence=options['weakProminence'], distance=4)
        peaks = peaks[(envelope[y, peaks] > 0) & (relative[y, peaks] >= 0.38)]
        if not len(peaks):
            continue
        # FWHM is measured before alpha reconstruction, not by a fixed grid.
        measured = peak_widths(response[y], peaks, rel_height=0.5)[0]
        candidates[y, peaks] = 1
        widths[y, peaks] = measured
        is_strong = ((relative[y, peaks] >= options['seedDominance']) &
                     (response[y, peaks] >= options['seedContrast']) &
                     (luminance[y, peaks] >= options['seedLuminance']))
        strong[y, peaks[is_strong]] = 1

    support = cv2.boxFilter(candidates.astype(np.float32), -1, (3, 13))
    candidates[support < 0.15] = 0
    strong *= candidates
    # Link only tiny vertical gaps/one-pixel drift. Never merge whole panels.
    linked = cv2.dilate(candidates, np.ones((11, 3), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(linked, 8)
    alpha = np.zeros((h, w), np.float32)
    track_count = 0
    rejected_fragments = 0
    tracked_widths = []
    for label in range(1, count):
        x0, y0, rw, rh, _ = stats[label]
        if rh < options['minimumSpan'] or rw > max(32, rh * 0.15):
            continue
        region = labels[y0:y0+rh, x0:x0+rw] == label
        observations = region & (candidates[y0:y0+rh, x0:x0+rw] > 0)
        yy, xx = np.nonzero(observations)
        if not len(yy):
            continue
        seeds = np.count_nonzero(region & (strong[y0:y0+rh, x0:x0+rw] > 0))
        if seeds < max(options['minimumSeeds'], rh * options['minimumSeedFraction']):
            continue
        row_sum = np.bincount(yy, minlength=rh)
        present = np.flatnonzero(row_sum)
        if len(present) < rh * 0.55:
            continue
        centres = np.bincount(yy, weights=xx, minlength=rh)[present] / row_sum[present] + x0
        # A reflection can briefly branch off a real emitter. Fit a robust guide
        # and choose one observed ridge per row, rather than averaging branches.
        t = (yy-rh/2)/max(rh,1)
        guide = np.polyfit((present-rh/2)/max(rh,1),centres,2)
        for _ in range(3):
            residual = xx+x0-np.polyval(guide,t)
            weight = np.sqrt(np.maximum(response[yy+y0,xx+x0],1))/(1+(residual/1.8)**2)
            guide = np.polyfit(t,xx+x0,2,w=weight)
        chosen = []
        for row in present:
            idx = np.flatnonzero(yy == row)
            distance = np.abs(xx[idx]+x0-np.polyval(guide,(row-rh/2)/max(rh,1)))
            score = distance-0.007*response[row+y0,xx[idx]+x0]
            chosen.append(idx[int(np.argmin(score))])
        chosen = np.array(chosen)
        centres = xx[chosen]+x0
        observed_width = widths[present+y0,xx[chosen]+x0]
        median_width = float(np.median(observed_width))
        if median_width > 9:
            continue
        rows = np.arange(present[0], present[-1]+1)
        cx = gaussian_filter1d(np.interp(rows, present, centres), options['centreSmoothing'])
        # Window reflections form short dangling ridges inside a panel. Actual
        # short emitters terminate at an edge, metal seam or foreground occluder.
        if len(rows) < options['fragmentSpan']:
            anchored=[]
            for index in [0,-1]:
                iy,ix=int(rows[index]+y0),int(round(cx[index]))
                at_boundary=bool(edge_band[iy,ix])
                anchored.append(at_boundary)
            if not all(anchored):
                rejected_fragments+=1
                continue
        fw = gaussian_filter1d(np.interp(rows, present, observed_width), 6)
        # Remove the photographed halo, retain a stable but locally measured core.
        fw = np.clip(fw, median_width*0.7, median_width*1.3) * options['coreFraction']
        fw = np.clip(fw, options['minimumWidth'], options['maximumWidth'])
        # Recover the real photographed tips lost by the coherence window. Extend
        # only while a cool luminous ridge still exists, never past a dark edge.
        for direction in [-1,1]:
            edge = 0 if direction < 0 else -1
            slope = (cx[min(5,len(cx)-1)]-cx[0])/max(1,min(5,len(cx)-1)) if direction < 0 else (cx[-1]-cx[max(0,len(cx)-6)])/max(1,min(5,len(cx)-1))
            slope = np.clip(slope,-0.08,0.08)
            extension = []
            for step in range(1,options['tipExtension']+1):
                row = int(rows[edge]+direction*step)
                x = float(cx[edge]+slope*direction*step)
                ix, iy = int(round(x)),row+y0
                if not (0<=iy<h and 0<=ix<w and envelope[iy,ix]>0):break
                if luminance[iy,ix]<55 or response[iy,ix]<8:break
                extension.append((row,x,fw[edge]))
            if extension:
                if direction<0:
                    extension.reverse()
                    rows=np.r_[np.array([p[0] for p in extension]),rows]
                    cx=np.r_[np.array([p[1] for p in extension]),cx]
                    fw=np.r_[np.array([p[2] for p in extension]),fw]
                else:
                    rows=np.r_[rows,np.array([p[0] for p in extension])]
                    cx=np.r_[cx,np.array([p[1] for p in extension])]
                    fw=np.r_[fw,np.array([p[2] for p in extension])]
        for i, row in enumerate(rows+y0):
            left, right = cx[i]-fw[i]/2, cx[i]+fw[i]/2
            start, end = max(0, int(np.floor(left))-1), min(w, int(np.ceil(right))+2)
            pixels = np.arange(start, end)
            # Exact intersection with each pixel cell = subpixel anti-aliasing.
            coverage = np.clip(np.minimum(pixels+0.5, right)-np.maximum(pixels-0.5, left), 0, 1)
            alpha[row, start:end] = np.maximum(alpha[row, start:end], coverage)
        track_count += 1
        tracked_widths.append(float(np.median(fw)))

    # Real fin tips turn into short luminous caps at the roof, separated by dark
    # gaps. Find those in the photograph in a narrow band around the roof guide.
    # This also removes the old fixed-white fringe during video compositing.
    roof_luma = cv2.GaussianBlur(luminance,(0,0),1.0,sigmaY=0.5)
    vertical_edge = np.roll(roof_luma,-1,axis=0)-np.roll(roof_luma,2,axis=0)
    for x in range(w):
        occupied=np.flatnonzero(envelope[:,x])
        if not len(occupied):continue
        prior=int(occupied[0])
        search=np.arange(max(2,prior-12),min(h-3,prior+19))
        if not len(search):continue
        score=vertical_edge[search,x]-0.2*np.abs(search-prior)
        edge=int(search[int(np.argmax(score))])
        if vertical_edge[edge,x]<12 or np.max(luminance[edge:edge+4,x])<80:continue
        for row in range(max(0,edge-1),min(h,edge+4)):
            coverage=max(0,min(row+0.5,edge+options['roofBandWidth'])-max(row-0.5,edge-0.2))
            brightness=float(smoothstep(luminance[row,x],48,170))
            alpha[row,x]=max(alpha[row,x],coverage*brightness)

    # Black structural bars and foreground foliage must still occlude a track.
    visibility = smoothstep(luminance, 18, 48)
    cool_visibility = smoothstep(rgb[:, :, 2].astype(float)-rgb[:, :, 0]*0.72, -8, 10)
    alpha *= visibility * cool_visibility * (envelope.astype(np.float32)/255)
    return np.round(alpha*255).astype(np.uint8), {
        'trackCount':track_count,
        'rejectedReflectionFragments':rejected_fragments,
        'medianCoreWidth':round(float(np.median(tracked_widths)),3) if tracked_widths else 0,
    }
