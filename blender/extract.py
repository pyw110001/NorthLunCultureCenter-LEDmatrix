"""Read Rhino's *trimmed render meshes*. Never tessellate a Brep as an untrimmed surface.
Run from the project root.  The table indices are specific to the supplied 220513 file.
"""
from collections import defaultdict
from pathlib import Path
import json
import numpy as np
import shapely
import rhino3dm as rh

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache" / "rhino"
SOURCE = ROOT / "input" / "220513_北仑建筑模型.3dm"
# Names describe rendering functions, not just layer names. The outer fins and
# crown edge beams are in the architect's *interior* layer.
LAYERS = {
    1: "Plant", 2: "Aluminium", 3: "Bronze", 4: "Perforated", 5: "Dark",
    6: "Steel", 7: "Glass", 8: "Clerestory", 9: "Lobby", 10: "Stone",
    11: "GreenRoof", 12: "Crown", 14: "CanopyLights", 15: "Cladding",
    19: "InteriorLights", 20: "Wall", 21: "Slabs", 22: "Ceiling",
    23: "Deck", 24: "Plaster", 25: "Brass", 26: "Partitions", 27: "Frit",
    28: "Frames", 29: "Auditorium", 31: "Wood", 33: "Fabric",
    35: "SeatLights", 36: "Street", 37: "Walk", 38: "Plaza", 39: "Paving",
    40: "Stairs", 41: "Parapet", 42: "Planting", 43: "Lawn", 44: "Pickets",
    45: "Gravel", 46: "Roof", 47: "Bench", 104: "Blocks", 105: "Roads",
}


def classify(k, i, box):
    if k == 28:
        if 143033 <= i <= 144781:
            return "OuterFins"
        if 140968 <= i < 143033:
            return "InnerFins"
        if 140958 <= i <= 140967:
            return "Coping"
    if k == 12 and i == 110866:
        return "Coping"
    if k == 7 and box[1, 2] > 17:
        return "CrownGlass"
    if k == 10 and 129841 <= i <= 129875:
        return "Steps"
    if k == 104:
        if i == 126433:  # far-off terrain, not part of this site
            return None
        if box[1, 2] < 1:
            return "Islands"
    return LAYERS[k]


def xyz(v):
    return v.X, v.Y, v.Z


def render_parts(g):
    if isinstance(g, rh.Brep):
        for face in g.Faces:
            yield face.GetMesh(rh.MeshType.Render)
    elif isinstance(g, rh.Extrusion):
        yield g.GetMesh(rh.MeshType.Render)
    elif isinstance(g, rh.Mesh):
        yield g


def extrude(g):
    """Recover uncached surroundings with all original profile loops, including holes."""
    if not isinstance(g, rh.Extrusion) or not g.IsSolid:
        raise ValueError("Expected a solid extrusion")
    delta = np.subtract(xyz(g.PathEnd), xyz(g.PathStart))
    if np.linalg.norm(delta[:2]) > 1e-5 or delta[2] <= 0:
        raise ValueError("Expected a vertical profile in this master plan")
    rings = []
    for i in range(g.ProfileCount):
        poly = g.Profile3d(i,0).TryGetPolyline()
        if not poly or len(poly) < 4:
            raise ValueError("Missing polygon on district extrusion")
        ring = np.asarray([xyz(p) for p in poly])
        assert np.linalg.norm(ring[0]-ring[-1]) < 1e-5
        rings.append(ring[:-1])
    v0 = np.concatenate(rings)
    assert np.ptp(v0[:,2]) < 1e-5
    shape = shapely.Polygon(rings[0][:,:2], [r[:,:2] for r in rings[1:]])
    assert shape.is_valid
    tri = shapely.constrained_delaunay_triangles(shape)
    assert abs(tri.area - shape.area) < .0001
    count = len(v0)
    key = {tuple(v[:2]):i for i, v in enumerate(v0)}
    faces = []
    for polygon in tri.geoms:
        poly = polygon.exterior
        a,b,c = [key[pt] for pt in list(poly.coords)[:3]]
        if not poly.is_ccw:
            a,b=b,a
        faces.extend([(c,b,a,a),(a+count,b+count,c+count,c+count)])
    start = 0
    for i,ring in enumerate(rings):
        flip = shapely.LinearRing(ring[:,:2]).is_ccw != (i==0)
        for j in range(len(ring)):
            a,b=start+j,start+(j+1)%len(ring)
            if flip: a,b=b,a
            faces.append((a,b,b+count,a+count))
        start += len(ring)
    return np.vstack((v0,v0+delta)).tolist(), faces


def main():
    CACHE.mkdir(exist_ok=True, parents=True)
    m = rh.File3dm.Read(str(SOURCE))
    if not m or m.Settings.ModelUnitSystem != rh.UnitSystem.Meters or len(m.Objects) != 146847:
        raise RuntimeError("Expected the 220513 model, 146847 objects in metres.")
    data = defaultdict(lambda: ([], [], [], []))
    trees, extrusions, missing, degenerate = [], [], [], []
    for i, obj in enumerate(m.Objects):
        a = obj.Attributes
        k = a.LayerIndex
        if k not in LAYERS and k != 48:
            continue
        if not a.Visible or a.IsInstanceDefinitionObject or not m.Layers[k].Visible:
            continue
        g = obj.Geometry
        b = g.GetBoundingBox()
        box = np.array([xyz(b.Min), xyz(b.Max)])
        if k == 48 and isinstance(g, rh.InstanceReference):
            trees.append(box.tolist())
            continue
        if not isinstance(g, (rh.Mesh, rh.Brep, rh.Extrusion)):
            continue
        label = classify(k, i, box)
        if not label:
            continue
        vv, ff, ids, uuids = data[label]
        start = len(vv)
        for part in render_parts(g):
            if not part or not len(part.Faces):
                continue
            off = len(vv)
            vv.extend(xyz(v) for v in part.Vertices)
            ff.extend((off+x, off+y, off+z, off+w) for x,y,z,w in part.Faces)
        if start == len(vv):
            if k == 104 and box[1, 2] >= 1:
                # Some far-off massing extrusions have no cached render mesh.
                v, f = extrude(g)
                vv.extend(v)
                ff.extend(tuple(start + j for j in face) for face in f)
                extrusions.append(i)
            elif np.linalg.norm(box[1] - box[0]) < 0.003:
                # 119975 is a sub-millimetre terrace fragment with zero faces.
                degenerate.append(i)
                continue
            else:
                missing.append(i)
                continue
        ids.append([i, start, len(vv)])
        uuids.append(str(a.Id))
    counts = {}
    for label, (vv, ff, ids, uuids) in data.items():
        counts[label] = [len(ids), len(vv), len(ff)]
        np.savez(CACHE / (label + ".npz"), v=np.array(vv, "f4"), f=np.array(ff, "i4"),
                 ids=np.array(ids, "i4"), guids=np.array(uuids))
    stats = dict(source=SOURCE.name, layers=len(m.Layers), objects=len(m.Objects),
                 units="m", groups=counts, trees=trees, extrudedProfiles=extrusions,
                 degenerate=degenerate, missing=missing)
    (CACHE / "model.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(len(counts), "groups,", sum(c[0] for c in counts.values()), "objects,",
          sum(c[2] for c in counts.values()), "faces,", len(trees), "tree blocks,",
          len(extrusions), "recovered district extrusions,", len(missing), "uncached objects")
    if counts["OuterFins"][0] != 1749 or missing:
        raise RuntimeError("Inspect the supplied Rhino file and model.json before proceeding.")


if __name__ == "__main__":
    main()
