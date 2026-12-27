"""Reproject light from the supplied street recording onto the front LED envelope.

Uses the bundled, silent 1280 x 720 transcode. It retains the recorded timing and
visible colours, not a controller signal. Landmarks refer to frame 24 of this clip.
No pixels from the street, sky, or rear of the building are used as media.
"""
import csv
from pathlib import Path
import subprocess

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 1440, 396
LEFT, TOP, RIGHT, BOTTOM = 288, 152, 1030, 374


def stabilized():
    video = cv2.VideoCapture(str(ROOT / 'public/reference/street.mp4'))
    fps = video.get(cv2.CAP_PROP_FPS)
    if abs(fps - 30) > .01:
        raise ValueError("Expected the 30 fps street reference")
    first = []
    for _ in range(25):
        ok, frame = video.read()
        if not ok or frame.shape[:2] != (720, 1280):
            raise ValueError("Expected the bundled street reference")
        first.append(frame)
    ref = cv2.cvtColor(first[-1], cv2.COLOR_BGR2GRAY)
    # Ground, lobby, fixed buildings and background towers. Exclude traffic
    # and the changing content. Use distributed points, not a single alignment.
    mask = np.zeros_like(ref)
    for x, y, x1, y1 in [(76, 142, 282, 416), (308, 380, 913, 443),
                          (824, 182, 1110, 260), (1033, 243, 1194, 403),
                          (365, 190, 464, 212), (683, 433, 940, 464)]:
        mask[y:y1, x:x1] = 255
    pts = cv2.goodFeaturesToTrack(ref, 280, .002, 7, mask=mask)
    seed = pts.copy()

    def align(bgr):
        nonlocal seed
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        cur, status, error = cv2.calcOpticalFlowPyrLK(
            ref, gray, pts, seed, flags=cv2.OPTFLOW_USE_INITIAL_FLOW,
            winSize=(19, 19), maxLevel=2)
        good = (status[:, 0] == 1) & (error[:, 0] < 16)
        matrix, inlier = cv2.findHomography(pts[good], cur[good], cv2.RANSAC, 1.3)
        if matrix is None or inlier.sum() < 50:
            raise ValueError("Tracked too few stationary points")
        seed = cv2.perspectiveTransform(pts, matrix)
        shifted = matrix @ np.array([[1, 0, LEFT], [0, 1, TOP], [0, 0, 1.]])
        return cv2.warpPerspective(bgr, shifted, (RIGHT - LEFT, BOTTOM - TOP),
                                   flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)

    results = [align(f) for f in reversed(first)][::-1]
    seed = pts.copy()
    while True:
        ok, frame = video.read()
        if not ok:
            break
        results.append(align(frame))
    video.release()
    if len(results) != 212:
        raise ValueError("Unexpected street reference length")
    return np.stack(results)


def envelope():
    # Same eye, principal point and 0.5% margin as src/scene/projection.ts.
    eye = np.array([-197.1, 12., 248.71])
    front = np.array([0., 23., 0.]) - eye
    front /= np.linalg.norm(front)
    right = np.cross(front, [0, 1, 0])
    right /= np.linalg.norm(right)
    down = np.cross(front, right)
    groups = {}
    with (ROOT / 'blender/fins.csv').open('r', encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            x = float(r['xMetres']) + 98.692 + .018 * float(r['nx'])
            z = 104. - float(r['yMetres']) - .018 * float(r['ny'])
            segment = []
            for h in (float(r['baseZ']) + .045, float(r['topZ']) - .075):
                v = [x, h, z] - eye
                segment.append([v.dot(right) / v.dot(front), v.dot(down) / v.dot(front)])
            groups.setdefault(r['group'], []).append(segment)
    points = np.concatenate(list(groups.values())).reshape(-1, 2)
    origin, scale = points.min(0), np.ptp(points, axis=0)
    mask = np.zeros((HEIGHT, WIDTH), np.uint8)
    for name, segments in groups.items():
        uv = .005 + .99 * (np.array(segments) - origin) / scale
        xy = np.round(uv * [WIDTH, HEIGHT]).astype('int32')
        for i, a in enumerate(xy):
            if i == len(xy) - 1 and name == 'Terrace':
                break
            b = xy[(i+1) % len(xy)]
            if b[0, 0] >= a[0, 0]:
                cv2.fillConvexPoly(mask, np.vstack((a, b[::-1])), 255)
    # Subpixel seam padding at the top and bottom insets of adjoining panels.
    return cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), 'uint8'))



def correspondence():
    mask = envelope()
    # Tie the two silhouettes at the crown's abrupt drop and its right edge.
    # The CAD and the visible installation have slightly different elevations.
    top = mask.argmax(0)
    bottom = HEIGHT - 1 - mask[::-1].argmax(0)
    jump = WIDTH // 2 + np.diff(top[WIDTH // 2:WIDTH * 4 // 5]).argmax()
    assert .69 < jump / WIDTH < .72, "Check the front silhouette and resurvey the image anchors"
    left, right = np.flatnonzero(mask.max(0))[[0, -1]]
    xx, yy = np.meshgrid(np.arange(WIDTH), np.arange(HEIGHT))
    x = np.interp(xx, [left + 1, jump, jump + 1, right - 1], [304, 802, 806, 1013])
    y0 = np.interp(
        x, [304, 311, 336, 373, 402, 455, 510, 589, 642, 664, 680,
            699, 725, 777, 796, 802, 806, 877, 907, 923, 946, 972, 1000, 1013],
        [278, 274, 265, 255, 247, 232, 217, 193, 176, 171, 170,
         171, 175, 186, 191, 198, 273, 274, 275, 277, 282, 291, 301, 305])
    y1 = np.interp(x, [304, 442, 630, 782, 1013], [359, 358, 355, 355, 355])
    y = y0 + (y1 - y0) * np.clip((yy - top) / np.maximum(1, bottom - top), 0, 1)
    # Leave the known tree and pole occlusions unlit, without painting them.
    tree = np.interp(x, [934, 952, 964, 976, 986, 998, 1016],
                     [375, 355, 352, 345, 339, 335, 334])
    mask[(y > tree) | ((x > 995) & (x < 1005))] = 0
    return (x - LEFT).astype('f4'), (y - TOP).astype('f4'), mask


def content(frames):
    # Horizontal integration removes the camera's sampling of the actual
    # slats before replay on the new geometry. Attenuate time-invariant warm
    # windows and housing via the temporal floor of each colour channel.
    mx, my, mask = correspondence()
    def blur(bgr):
        return cv2.GaussianBlur(bgr, (11, 5), 1.75, sigmaY=.71)
    samples = np.stack([blur(f) for f in frames[::3]])
    floor = np.percentile(samples, 4, axis=0).astype('f4')
    floor[:, :, 2] = np.minimum(floor[:, :, 2], floor[:, :, 1] + 9)
    floor[:, :, 0] = np.minimum(floor[:, :, 0], floor[:, :, 1] + 57)
    floor = np.maximum(0, floor - [51, 9, 13]).astype('f4')
    baseline = np.percentile(samples[:, :, :, 2], 15, axis=0) - floor[:, :, 2]
    gain = np.clip(150 / np.maximum(70, cv2.GaussianBlur(baseline, (15, 9), 2.8)), .92, 1.67)
    gain = np.power(gain, .65)[:, :, None].astype('f4')
    scale = np.array([1.19, 1.13, 1.23], 'f4')
    for frame in frames:
        color = (blur(frame).astype('f4') - floor) * gain * scale
        # The glass lobby shines through the lower strips. In the warm
        # background compensate for its limited channel headroom.
        color[:, :, 2] += np.minimum(73, .61 * floor[:, :, 1]) * np.clip(
            (color[:, :, 2] - color[:, :, 0] + 86) / 75, 0, 1)
        # Reduce the blue spill visible during red frames while leaving the
        # cooler finale intact. This is camera matching, not photometry.
        warm = np.clip((color[:, :, 2] - color[:, :, 0]) / 95, 0, 1)
        color[:, :, 0] *= 1.04 - .19 * warm
        projected = cv2.remap(color, mx, my, cv2.INTER_LINEAR)
        projected[mask == 0] = 0
        yield np.clip(projected, 0, 255).astype('uint8')


if __name__ == '__main__':
    path = ROOT / 'public/shows/Onsite.mp4'
    temp = path.with_suffix('.tmp.mp4')
    frames = stabilized()
    encoder = subprocess.Popen([
        'ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
        '-s', f'{WIDTH}x{HEIGHT}', '-r', '30', '-i', 'pipe:0', '-an',
        '-vcodec', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', str(temp)], stdin=subprocess.PIPE)
    try:
        with encoder.stdin:
            for image in content(frames):
                encoder.stdin.write(image.tobytes())
        if encoder.wait():
            raise RuntimeError("Site sample encoding failed")
        temp.replace(path)
        print(f'{path.name}  {len(frames)} frames, {path.stat().st_size:,} bytes')
    finally:
        if encoder.poll() is None:
            encoder.kill()
            encoder.wait()
        temp.unlink(missing_ok=True)
