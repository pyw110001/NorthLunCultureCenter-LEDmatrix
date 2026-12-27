"""Locate the outside face of each physical fin. Keep its Rhino GUID for auditing."""
import csv
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "rhino"
# Rhino site frame: XY is horizontal, +Z is up. Use a common local origin in Blender.
ORIGIN = [-98.692, 104.0, 0.0]


def arrays():
    data = np.load(CACHE / "OuterFins.npz")
    v = data["v"].astype(float)
    ids = data["ids"]
    assert np.all(ids[:, 0] == np.arange(143033, 144782))
    return [v[a:b] for _, a, b in ids], data["guids"]


def length(p):
    return np.linalg.norm(p, axis=-1)


def normal(t):
    return np.stack([t[:, 1], -t[:, 0]], axis=1) / length(t)[:, None]


def trace(parts, guids, start, stop, crown=False, closed=True):
    # The crown is convex, but consists of short, differently ordered CAD runs.
    # Both of the other rows are already in physical arc order in the file.
    xy = np.array([(p[:, :2].min(0) + p[:, :2].max(0)) / 2 for p in parts[start:stop]])
    order = np.arange(stop-start)
    if crown:
        order = np.argsort(np.arctan2(xy[:, 1] - 128, xy[:, 0] + 98.69))
    xy = xy[order]
    tangent = np.roll(xy, -1, axis=0) - np.roll(xy, 1, axis=0)
    if not closed:
        tangent[0], tangent[-1] = xy[1]-xy[0], xy[-1]-xy[-2]
    rows = []
    for j, approx in zip(order + start, normal(tangent)):
        pts = parts[j]
        corners = np.unique(pts[:, :2].round(5), axis=0)
        hull = corners[ConvexHull(corners).vertices]
        edges = np.roll(hull, -1, axis=0) - hull
        ns = normal(edges)
        k = np.argmax(ns @ approx - 10 * (length(edges) < .01))
        n = ns[k]
        t = edges[k] / length(edges[k])
        # Some front faces have a few small collinear edges running around the
        # fillet. Span the entire face, not just its largest tessellated edge.
        front = pts[(pts[:, :2] @ n) >= (pts[:, :2] @ n).max() - .002]
        along = front[:, :2] @ t
        w = np.ptp(along)
        assert n @ approx > .94 and (.098 < w < .102 or .198 < w < .202), (j, w, n)
        p = (front[:, :2] @ n).max() * n + .5 * (along.max()+along.min()) * t
        rows.append(dict(id=int(j)+143033, guid=str(guids[j]), p=p, n=n, w=w,
                         lo=float(front[:, 2].min()), hi=float(front[:, 2].max())))
    centers = np.array([r["p"] for r in rows])
    steps = length(np.diff(centers, axis=0, append=centers[:1] if closed else centers[:0]))
    assert steps.min() > .46 and steps.max() < .62
    return rows, centers, np.r_[0, np.cumsum(steps)]


def main():
    parts, guids = arrays()
    high, hp, hd = trace(parts, guids, 0, 608, crown=True)
    mid, mp, md = trace(parts, guids, 608, 979, closed=False)
    low, lp, ld = trace(parts, guids, 979, 1749)
    # Common UV at both forks. The outer and inner faces of the fork use their
    # respective arc lengths in between, then join the same run along the back.
    def junction(p):
        return np.argmin(length(p-mp[0])), np.argmin(length(p-mp[-1]))
    l0, l1 = junction(lp)
    h0, h1 = junction(hp)
    assert l0 < l1 and h0 < h1
    phase = ld[np.argmin(length(lp - [-127, 60]))] / ld[-1] - .5
    def arc(x, y, row):
        return np.interp(row, x, y) / ld[-1] - phase
    lu = ld[:-1] / ld[-1] - phase
    mu = arc([0, md[-1]], [ld[l0], ld[l1]], md)
    scale = (ld[-1]-ld[l1]+ld[l0]) / (hd[-1]-hd[h1]+hd[h0])
    hu = arc([0, hd[h0], hd[h1], hd[-1]],
             [ld[l0]-hd[h0]*scale, ld[l0], ld[l1], ld[l1]+(hd[-1]-hd[h1])*scale], hd[:-1])
    root = ROOT / "blender"
    rows = []
    for group, fins, u, d in [('Crown',high,hu,hd),('Terrace',mid,mu,md),('Base',low,lu,ld)]:
        print(group, len(fins), "fin centres;", round(float(d[-1]), 3), "m")
        assert len(fins)==len(u) and np.all(np.diff(u)>0)
        for i,(r,xx) in enumerate(zip(fins,u)):
            rows.append([group, i+1, r['id'], r['guid'], *r['p'], r['lo'], r['hi'],
                         *r['n'], r['w'], xx%1, d[i]])
    with (root / 'fins.csv').open('w', encoding='utf8', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['group','sequence','objectIndex','rhinoGUID','xMetres','yMetres',
                         'baseZ','topZ','nx','ny','faceWidth','wrapU','arcMetres'])
        for r in rows:
            writer.writerow(r[:4]+[f'{value:.7f}' for value in r[4:]])
    print("Fork matches", (l0,l1), (h0,h1), "height range", min(r[6] for r in rows),max(r[7] for r in rows))


if __name__ == "__main__":
    main()
