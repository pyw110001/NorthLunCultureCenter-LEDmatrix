"""Build an editable, metric model of the Beilun Culture Center.
Blender 5.1: --background --factory-startup --python-exit-code 1 --python blender/build.py
Run extract.py and ribbons.py with system Python first. To export hand edits use export.py.
"""
import csv
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = ROOT / ".cache" / "rhino"
sys.path.insert(0, str(HERE))
from export import export

ORIGIN = np.array([-98.692, 104., 0.])
SOURCE = json.loads((CACHE / "model.json").read_text(encoding="utf-8"))
BASE = {
    "Plant": "596377", "Aluminium": "bcbfc4", "Bronze": "a57851",
    "Perforated": "bd9460", "Dark": "383c47", "Steel": "738094",
    "Glass": "577891", "Clerestory":"658697", "Lobby":"ffce88",
    "Stone":"c1b6a5", "GreenRoof":"415d36", "Crown":"b2b6ba",
    "CanopyLights":"ffe7b2", "Cladding":"ab9f89", "InteriorLights":"fff2c4",
    "Wall":"888380", "Slabs":"9f9689", "Ceiling":"b19e81", "Deck":"987453",
    "Plaster":"dad4c2", "Brass":"c39058", "Partitions":"67667d", "Frit":"b1b2b2",
    "Frames":"99a0b2", "Auditorium":"6f5b47", "Wood":"7a6555", "Fabric":"d39571",
    "SeatLights":"ffdb8c", "Street":"3a404e", "Walk":"8e9099", "Plaza":"a29c99",
    "Paving":"7c7e83", "Stairs":"79746d", "Parapet":"a09f9f", "Planting":"456832",
    "Lawn":"476a3f", "Pickets":"b9b5a4", "Gravel":"84848a", "Roof":"666975",
    "Bench":"73543a", "Blocks":"424b60", "Roads":"303849", "Islands":"35403e",
    "OuterFins":"a5adbd", "InnerFins":"697387", "CrownGlass":"263445",
    "Coping":"a4acba", "Steps":"b5afa2", "Bark":"604434", "Foliage":"587233",
    "PathLights":"ffdda2", "StreetLights":"ffdda2", "LED":"75e5ff",
    "Posts":"404653", "Backdrop":"273442", "DistrictTrunks":"3e3937",
}
EMIT = {"LED":1.8, "CanopyLights":4., "InteriorLights":2.2, "PathLights":4.,
        "Lobby":.55, "SeatLights":2.8, "StreetLights":6.}
SITE = {"Street","Walk","Plaza","Paving","Stairs","Parapet","Planting","Lawn",
        "Pickets","Gravel","Roof","Bench","Steps","Bark","Foliage","PathLights","StreetLights","Posts"}
CONTEXT = {"Blocks","Islands","Roads","Backdrop","DistrictTrunks","DistrictTrees"}
INNER = {"Slabs","Plant","Ceiling","Wall","Plaster","Brass","Partitions","Frames","Frit",
         "Auditorium","Deck","Fabric","Wood","InteriorLights","SeatLights"}
collections = {}


def collection(name):
    if name not in collections:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
        collections[name] = c
    return collections[name]


def color(hex):
    return tuple((int(hex[i:i+2], 16)/255.)**2.2 for i in (0,2,4)) + (1.,)


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = color(BASE[name])
    n = m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value = m.diffuse_color
    n.inputs['Roughness'].default_value = .34 if name in ("OuterFins","Coping","Bronze") else .72
    if name in EMIT:
        n.inputs['Emission Color'].default_value = m.diffuse_color
        n.inputs['Emission Strength'].default_value = EMIT[name]
    if name == "Foliage":
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(HERE / 'foliage.png'))
        tex.location = (-560,150)
        m.node_tree.links.new(tex.outputs["Color"], n.inputs['Base Color'])
        m.node_tree.links.new(tex.outputs["Alpha"], n.inputs['Alpha'])
        m.surface_render_method = 'DITHERED'
    return m


def make(name, vertices, faces, group=None, uv=None, optics=None):
    led = name.startswith("LED_")
    role = "LED" if led else name
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if uv is not None:
        for label, values in [("LED_Unwrap" if led else "UVMap", uv),("LED_Optics",optics)]:
            if values is None:
                continue
            layer = mesh.uv_layers.new(name=label)
            layer.data.foreach_set('uv', np.asarray(values, dtype='f4').ravel())
    if not led:
        mesh.validate()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material("Foliage" if role in ("DistrictTrees","Shrubs") else role))
    obj["role"] = name
    obj["videoSurface"] = led
    if not group:
        group = ("50 | District" if name in CONTEXT else "40 | Plaza" if name in SITE else
                 "30 | Interiors" if name in INNER else "20 | Building")
    collection(group).objects.link(obj)
    return obj


def geometry(name):
    with np.load(CACHE / (name + ".npz")) as a:
        vv, ff, ids = a["v"], a["f"], a["ids"]
    # Weld inside each original object only. Coincident edges at adjacent fins
    # must stay independent for linked selection and facade edits.
    labels = np.repeat(ids[:,0],ids[:,2]-ids[:,1])
    key = np.column_stack((labels, np.rint(vv*20000).astype('i4')))
    _, take, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    verts = vv[take]-ORIGIN
    faces = inv.reshape(-1)[ff]
    good = ((faces[:,0]!=faces[:,1]) & (faces[:,0]!=faces[:,2]) & (faces[:,1]!=faces[:,2]))
    polys = [f[:3] if f[3] in f[:3] else f for f in faces[good].tolist()]
    # Preserve a normalized distance from the roof so a single material can
    # distinguish parapets from floors, even on irregular district footprints.
    uv = None
    if name == 'Blocks':
        heights = np.repeat([vv[i:j,2].max() for _,i,j in ids],ids[:,2]-ids[:,1])[take]
        uv = [[float(heights[k]/100.),float((heights[k]-verts[k,2])/100.)]
              for face in polys for k in face]
    obj = make(name,verts.tolist(),polys,uv=uv)
    obj["sourceCount"] = len(ids)
    # Point attributes remain editable in Blender, outside the GLB render stream.
    indices = obj.data.attributes.new(name="rhino_index",type='INT',domain='POINT')
    indices.data.foreach_set('value', np.ascontiguousarray(labels[take], dtype='i4'))
    return obj


def led():
    with (HERE / "fins.csv").open(encoding="utf8") as f:
        allrows = list(csv.DictReader(f))
    assert len(allrows) == 1749
    top = max(float(r['topZ']) for r in allrows)
    for group in ('Crown', 'Terrace', 'Base'):
        verts, polys, uv, optics, source_ids = [], [], [], [], []
        for r in allrows:
            if r['group'] != group:
                continue
            x,y,z0,z1,nx,ny,w,u = [float(r[k]) for k in
                     ('xMetres','yMetres','baseZ','topZ','nx','ny','faceWidth','wrapU')]
            # The actual CAD strip is retained behind the virtual diffuser.
            # Inset ends to reveal caps, and offset it toward the outside by 18 mm.
            start = len(verts)
            radius = min(.052, w*.44)
            for side, z in [(-1,z0+.045),(1,z0+.045),(1,z1-.075),(-1,z1-.075)]:
                verts.append((x-ORIGIN[0]+.018*nx-side*ny*radius,
                              y-ORIGIN[1]+.018*ny+side*nx*radius,z))
                uv.append((u,(z-12)/(top-12)))
                optics.append((.5+.5*side, w))
                source_ids.append(int(r['objectIndex']))
            polys.append([start,start+1,start+2,start+3])
        obj = make("LED_"+group,verts,polys,"10 | LED mapping",uv,optics)
        obj['strips'] = len(polys)
        obj['closedLoop'] = group != 'Terrace'
        obj.data.attributes.new(name='rhino_index',type='INT',domain='POINT').data.foreach_set(
            "value", np.asarray(source_ids,dtype='i4'))


def beam(verts, faces, a, b, ra, rb, sides=5):
    a,b=Vector(a),Vector(b)
    d=(b-a).normalized()
    x=d.orthogonal().normalized()
    y=d.cross(x)
    start=len(verts)
    for j in range(sides):
        t=math.tau*j/sides
        normal=x*math.cos(t)+y*math.sin(t)
        verts.extend((tuple(a+normal*ra),tuple(b+normal*rb)))
        i=start+2*j
        k=start+2*((j+1)%sides)
        faces.append([i,k,k+1,i+1])


def landscape():
    plan=json.loads((CACHE/"district.json").read_text(encoding="utf-8"))
    rng=random.Random(220513)
    trunks, tf, leaf, lf, uv, lights, lightfaces, posts, pf, path, pathfaces = ([] for _ in range(11))
    for j,(lo,hi) in enumerate(SOURCE['trees']):
        x,y,h = .5*(np.array(lo)+hi)-ORIGIN
        z = lo[2]
        h = hi[2]-lo[2]
        radius = (hi[0]-lo[0]+hi[1]-lo[1])*.24
        base=Vector((x,y,z))
        beam(trunks,tf,base,base+Vector((0,0,h*.68)),h*.017,h*.0065,8)
        for k in range(19):
            angle = k*2.4+j
            span = .53+(.46*rng.random())
            level = .39+.47*(k/18)
            r = radius * span * math.sin(math.pi*(.15+.72*k/18))**.7
            p0=base+Vector((0,0,h*level*.56))
            p1=base+Vector((r*math.cos(angle),r*math.sin(angle),h*level))
            p2=p0.lerp(p1,.48)+Vector((0,0,h*.056))
            beam(trunks,tf,p0,p2,h*.006,h*.003)
            beam(trunks,tf,p2,p1,h*.003,h*.001)
            for n in range(4):
                a=angle+n*2.399
                p3=p1+Vector((math.cos(a)*radius*.16,math.sin(a)*radius*.16,radius*rng.uniform(-.16,.18)))
                axis=Vector((math.cos(a),math.sin(a),0.))
                elev=rng.uniform(.25,1.48)
                side=Vector((-math.sin(a)*math.cos(elev),math.cos(a)*math.cos(elev),math.sin(elev)))
                s=radius*rng.uniform(.28,.47)
                f=len(leaf)
                for u,v in [(0,0),(1,0),(1,1),(0,1)]:
                    leaf.append(tuple(p3+axis*((2*u-1)*s)+side*((2*v-1)*s)))
                    uv.append((u,v))
                lf.append([f,f+1,f+2,f+3])
    # Furniture is grouped separately from geometric and optical LED faces.
    for x,z,y,size in plan['beams']:
        beam(path,pathfaces,(x-.20,-z,y),(x+.20,-z,y),.073,.073)
    hot=[]
    for x,z,y,h in plan['poles']:
        w=.063 if h<4 else .095
        beam(posts,pf,(x,-z,y),(x,-z,y+h),w*1.4,w,8)
        beam(posts,pf,(x,-z,y),(x,-z,y+.12),w*2,w*2,8)
        if h<4:
            beam(lights,lightfaces,(x,-z,y+h),(x,-z,y+h+.32),.105,.105,8)
            beam(posts,pf,(x,-z,y+h+.32),(x,-z,y+h+.37),.13,.13,8)
            hot.extend([x,y+h+.16,z,1.45 if h>3 else 1.])
        else:
            sign=1 if x+z*.073<-110 else -1
            xx=x+sign*1.86
            beam(posts,pf,(x,-z,y+h-.51),(xx,-z,y+h+.06),.075,.054,6)
            beam(posts,pf,(xx-.38,-z,y+h),(xx+.38,-z,y+h),.14,.14,8)
            beam(lights,lightfaces,(xx-.28,-z,y+h-.105),(xx+.28,-z,y+h-.105),.11,.11,8)
            hot.extend([xx,y+h-.15,z,2.65])
    make("Bark",trunks,tf)
    make("Foliage",leaf,lf,uv=uv)
    make("Posts",posts,pf)
    make("PathLights",path,pathfaces)
    lamps=make("StreetLights",lights,lightfaces)
    lamps["pools"] = json.dumps([round(value,4) for value in hot],separators=(',',':'))
    district_planting(plan)
    make("Backdrop",[(-1600,-1600,-1.4),(1600,-1600,-1.4),(1600,1600,-1.4),(-1600,1600,-1.4)],[[0,1,2,3]])


def district_planting(plan):
    rng=random.Random(4021)
    trunks,tf=[],[]
    for key,role in [('canopy','DistrictTrees'),('shrubs','Shrubs')]:
        leaf,lf,uv=[],[],[]
        tree=key=='canopy'
        for x,z,y,h,r in plan[key]:
            centre=Vector((x,-z,y))
            if tree:
                beam(trunks,tf,centre,centre+Vector((0,0,h*.74)),.19,.085,4)
            for i in range(10 if tree else 3):
                phi=2.4*i+rng.uniform(0,1)
                level=rng.uniform(.41,.83) if tree else .45
                spread=rng.uniform(.08,.5) if tree else .27
                p=centre+Vector((math.cos(phi)*r*spread,math.sin(phi)*r*spread,h*level))
                angle=phi+rng.uniform(-.48,.48)
                base=Vector((math.cos(angle),math.sin(angle),0.))
                slope=rng.uniform(.12,1.54)
                side=Vector((-math.sin(angle)*math.cos(slope),math.cos(angle)*math.cos(slope),math.sin(slope)))
                width=r*rng.uniform(.53,.89)
                height=width if tree else h*.72
                k=len(leaf)
                for u,v in [(0,0),(1,0),(1,1),(0,1)]:
                    leaf.append(tuple(p+base*((2*u-1)*width)+side*((2*v-1)*height)))
                    uv.append((u,v))
                lf.append((k,k+1,k+2,k+3))
        make(role,leaf,lf,group='50 | District' if tree else '40 | Plaza',uv=uv)
    make('DistrictTrunks',trunks,tf)


def rig(scene):
    for name,pos,target,fov in [
        ("Overview", (-205,-162,83),(0,0,20),45),
        ("Street",(-197.10,-248.71,12),(0,0,23),40),
        ("Aerial",(-223,-138,167),(0,0,16),48)
    ]:
        cam = bpy.data.cameras.new(name)
        cam.angle = math.radians(fov)
        cam.clip_end = 3000
        obj = bpy.data.objects.new(name,cam)
        collection("60 | Views").objects.link(obj)
        obj.location=pos
        obj.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        if name=="Overview":
            scene.camera=obj
    sun = bpy.data.lights.new(name="Blue Hour",type="SUN")
    sun.energy=1.8
    sun.color=(.67,.75,1.)
    lamp=bpy.data.objects.new("Blue Hour",sun)
    collection("60 | Views").objects.link(lamp)
    lamp.rotation_euler=(.75,-.35,-.25)
    world=bpy.data.worlds.new('Evening')
    world.color=(.12,.17,.29)
    scene.world=world
    # Texture mode cuts out the packed foliage in solid view, too.
    scene.display.shading.color_type='TEXTURE'
    scene.display.shading.show_cavity=True
    scene.render.resolution_x=1600
    scene.render.resolution_y=980
    scene.render.resolution_percentage=100
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.clip_end=3000
            area.spaces.active.shading.color_type='TEXTURE'
            area.spaces.active.shading.show_cavity=True
            area.spaces.active.region_3d.view_perspective='CAMERA'


def main():
    target = HERE/'Beilun.blend'
    if target.exists() and '--replace' not in sys.argv:
        raise RuntimeError('Beilun.blend already exists. Use export.py for edits, or pass -- --replace to rebuild.')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene["model_id"]="Beilun_220513"
    scene["rhino_origin"]=ORIGIN.tolist()
    scene["source_file"]=SOURCE["source"]
    scene.unit_settings.system='METRIC'
    for name in sorted(SOURCE['groups']):
        geometry(name)
    led()
    landscape()
    rig(scene)
    bpy.context.view_layer.update()
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    export()


if __name__ == "__main__":
    main()
