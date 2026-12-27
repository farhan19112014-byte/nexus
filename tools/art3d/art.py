import bpy, math, sys, os
from mathutils import Vector
OUT='tools/art3d/out/'
D=bpy.data; R=math.radians
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
MATS={}
IDC={'A':(1,0,0,1),'B':(0,1,0,1),'C':(0,0,1,1),'K':(0,0,1,1)}
def mat(m):
    if m in MATS: return MATS[m]
    x=D.materials.new(m); x.use_nodes=True; b=next(n for n in x.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    v={'A':.62,'B':.62,'C':.86,'K':.025}[m]
    b.inputs['Base Color'].default_value=(v,v,v,1); b.inputs['Roughness'].default_value=.32
    b.inputs['Coat Weight'].default_value=.5; b.inputs['Coat Roughness'].default_value=.08
    MATS[m]=x; return x
def done(o,m,bevel=0,sub=0,smooth=True,seg=4):
    o.data.materials.clear(); o.data.materials.append(mat(m))
    if bevel: q=o.modifiers.new('b','BEVEL'); q.width=bevel; q.segments=seg; q.limit_method='ANGLE'; q.angle_limit=R(35)
    if sub: q=o.modifiers.new('s','SUBSURF'); q.levels=sub; q.render_levels=sub
    if smooth:
        for f in o.data.polygons: f.use_smooth=True
        q=o.modifiers.new('w','WEIGHTED_NORMAL') if bevel else None
    return o
def act(): return bpy.context.object
def place(o,loc,rot=(0,0,0),sc=(1,1,1)): o.location=loc; o.rotation_euler=[R(a) for a in rot]; o.scale=sc if hasattr(sc,'__len__') else (sc,)*3; return o
def ball(r,loc,m,sc=(1,1,1),rot=(0,0,0)): bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=96,ring_count=48); return place(done(act(),m),loc,rot,sc)
def box(s,loc,m,rot=(0,0,0),b=.12): 
    bpy.ops.mesh.primitive_cube_add(size=1); o=act(); o.scale=s; bpy.ops.object.transform_apply(scale=True); return place(done(o,m,min(b,min(s)*.49),seg=8),loc,rot)
def cyl(r,h,loc,m,rot=(0,0,0),r2=None,b=.05,v=96): bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r if r2 is None else r2,depth=h,vertices=v); return place(done(act(),m,b,seg=6),loc,rot)
def tor(R1,r,loc,m,rot=(0,0,0),sc=(1,1,1)): bpy.ops.mesh.primitive_torus_add(major_radius=R1,minor_radius=r,major_segments=128,minor_segments=40); return place(done(act(),m),loc,rot,sc)
def lathe(pts,loc,m,rot=(0,0,0),n=128,sc=1):
    vs=[];fs=[];k=len(pts)
    for i in range(n):
        a=2*math.pi*i/n
        for r,z in pts: vs.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(n):
        for j in range(k-1): p=i*k+j; q=((i+1)%n)*k+j; fs.append((p,q,q+1,p+1))
    me=D.meshes.new('l'); me.from_pydata(vs,[],fs); me.validate(); o=D.objects.new('l',me); bpy.context.collection.objects.link(o); return place(done(o,m),loc,rot,sc)
def smoothpts(p,n=12):   # catmull-rom through the profile
    o=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for k in range(n):
            t=k/n; o.append(tuple(.5*((2*b[q])+(-a[q]+c[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(-a[q]+3*b[q]-3*c[q]+d[q])*t**3) for q in (0,1)))
    return [(max(0,x),z) for x,z in o]+[p[-1]]
def ext(pts,h,loc,m,rot=(0,0,0),b=.08,sc=1,smooth=False):   # flat outline (x,z) given a thickness along y
    n=len(pts); vs=[(x,-h/2,z) for x,z in pts]+[(x,h/2,z) for x,z in pts]
    fs=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    me=D.meshes.new('e'); me.from_pydata(vs,[],fs); me.validate(); o=D.objects.new('e',me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    return place(done(o,m,b,seg=6),loc,rot,sc)
def tube(pts,r,m,cyc=False,loc=(0,0,0),rot=(0,0,0),res=16):
    c=D.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=res; c.use_fill_caps=True; c.resolution_u=24
    s=c.splines.new('NURBS'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p,1)
    s.use_cyclic_u=cyc; s.use_endpoint_u=not cyc; s.order_u=3; o=D.objects.new('c',c); c.materials.append(mat(m)); bpy.context.collection.objects.link(o); return place(o,loc,rot)
def star(n,r1,r2,a0=90): return [((r1 if i%2==0 else r2)*math.cos(R(a0+i*180/n)),(r1 if i%2==0 else r2)*math.sin(R(a0+i*180/n))) for i in range(2*n)]
def heartpts(s=1,n=80): return [(s*16*math.sin(t)**3/16,s*(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/16) for t in [2*math.pi*i/n for i in range(n)]]
def light(loc,size,e,target=(0,0,0)):
    l=D.lights.new('l','AREA'); l.size=size; l.energy=e; o=D.objects.new('l',l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def setup(cam=(0,-11,3.2),look=(0,0,0),lens=70,px=720):
    s=bpy.context.scene; w=D.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.3
    light((-5,-5,7),4,680); light((6,-4,3),3,170); light((2,6,6),4,420)
    c=D.cameras.new('c'); c.lens=lens; o=D.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=cam; o.rotation_euler=(Vector(look)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); s.camera=o
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=48; s.cycles.use_denoising=True; s.cycles.max_bounces=6; s.render.film_transparent=True; s.render.resolution_x=s.render.resolution_y=px; s.view_settings.view_transform='Standard'
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='16'
def shoot(name):
    # frame everything: move the camera so that the objects fill the picture
    s=bpy.context.scene; bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); co=[]
    for o in s.objects:
        if o.type in('MESH','CURVE'):
            e=o.evaluated_get(dg); me=e.to_mesh(); co+=[o.matrix_world@v.co for v in me.vertices]; e.to_mesh_clear()
    flat=[c for v in co for c in v]; loc,_=s.camera.camera_fit_coords(dg,flat); d=(s.camera.rotation_euler.to_matrix()@Vector((0,0,1))); s.camera.location=loc+d*.35
    s.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True)
    for m,x in MATS.items():
        t=x.node_tree; e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=IDC[m]; t.links.new(e.outputs[0],next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL').inputs[0])
    s.cycles.samples=8; s.cycles.use_denoising=False; s.render.filepath=OUT+name+'.id.png'; bpy.ops.render.render(write_still=True)
S={}
def scene(f): S[f.__name__]=f; return f
exec(open('tools/art3d/scenes.py').read())
for n in (sys.argv[1:] or S):
    reset(); MATS.clear(); setup(); S[n](); shoot(n)
