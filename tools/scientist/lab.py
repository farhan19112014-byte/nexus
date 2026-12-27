import sys, random
exec(open('tools/scientist/base.py').read())
CM={}
def cm(c,rough=.45,metal=0,emit=0,trans=0,coat=.2,alpha=1):
    k=(c,rough,metal,emit,trans,coat,alpha)
    if k in CM: return CM[k]
    h=c.lstrip('#'); lin=lambda v:(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4); rgb=[lin(int(h[j:j+2],16)/255) for j in(0,2,4)]
    x=D.materials.new('m'); x.use_nodes=True; b=next(n for n in x.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); I=b.inputs
    I['Base Color'].default_value=(*rgb,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.1
    if emit: I['Emission Color'].default_value=(*rgb,1); I['Emission Strength'].default_value=emit
    if trans: I['Transmission Weight'].default_value=trans; I['IOR'].default_value=1.3
    I['Alpha'].default_value=alpha; CM[k]=x; return x
_m=mat
def mat(m): return m if not isinstance(m,str) else _m(m)
GL=lambda: cm('#e8f6ff',.03,0,0,.96,0)
def liq(c): return cm(c,.12,0,.35,.0,.6)
def flask(x,y,z,c,s=1):
    lathe(smoothpts([(.2,1.5),(.2,.95),(.24,.85)],6)+smoothpts([(.24,.85),(.72,.12),(.68,.0),(0,0)],8),(x,y,z),GL(),sc=s); lathe(smoothpts([(0,.42),(.48,.42),(.5,.4)],3)+smoothpts([(.5,.4),(.66,.13),(.62,.04),(0,.04)],6),(x,y,z),liq(c),sc=s); tor(.21*s,.035*s,(x,y,z+1.5*s),GL())
def roundf(x,y,z,c,s=1):
    lathe(smoothpts([(.16,1.55),(.16,1.02),(.2,.95),(.5,.6),(.52,.35),(.35,.06),(0,0)],8),(x,y,z+.08*s),GL(),sc=s); lathe(smoothpts([(0,.5),(.46,.5),(.47,.36),(.31,.1),(0,.05)],8),(x,y,z+.08*s),liq(c),sc=s); tor(.3*s,.05*s,(x,y,z+.05*s),cm('#3a4a63',.5))
def tube_(x,y,z,c,h=1.1): cyl(.1,h,(x,y,z+h/2),GL(),b=.04,v=32); cyl(.08,h*.5,(x,y,z+h*.28),liq(c),b=.03,v=32)
def rack(x,y,z,cols,rot=0):
    n=len(cols); w=.32*n+.2; box((w,.42,.1),(x,y,z+.05),cm('#c98b52',.6),(0,0,rot)); box((w,.42,.07),(x,y,z+.72),cm('#c98b52',.6),(0,0,rot))
    for k in(-1,1): box((.08,.42,.75),(x+k*(w/2-.05)*math.cos(R(rot)),y+k*(w/2-.05)*math.sin(R(rot)),z+.37),cm('#c98b52',.6),(0,0,rot))
    for i,c in enumerate(cols): o=(i-(n-1)/2)*.32; tube_(x+o*math.cos(R(rot)),y+o*math.sin(R(rot)),z+.08,c)
def bookat(x,y,z,w,d,h,c,rot=0,page='#f6efdf'):
    M=lambda a,b_: (x+a*math.cos(R(rot))-b_*math.sin(R(rot)),y+a*math.sin(R(rot))+b_*math.cos(R(rot)))
    for k in(-1,1): px,py=M(0,0); box((w,d,.05),(px,py,z+h/2+k*(h/2-.025)),cm(c,.55),(0,0,rot),b=.02)
    px,py=M(-w/2+.03,0); box((.06,d,h),(px,py,z+h/2),cm(c,.55),(0,0,rot),b=.025); px,py=M(.02,0); box((w-.1,d-.1,h-.08),(px,py,z+h/2),cm(page,.8),(0,0,rot),b=.01)
    px,py=M(-w/2-.005,0); 
def stack(x,y,z,cols,rots,w=1.7,d=1.2):
    for c,r in zip(cols,rots): h=random.choice([.24,.3,.34]); bookat(x,y,z,w*random.uniform(.88,1),d,h,c,r); z+=h+.004
    return z
def shelfbooks(x0,x1,y,z,h=1.0):
    x=x0; cs=['#c8442f','#1f5f8b','#e0a02b','#2c7a58','#6a4ea0','#d9d2c1','#274060','#b8562e']
    while x<x1-.12: w=random.uniform(.1,.22); hh=h*random.uniform(.72,1); box((w*.94,.7,hh),(x+w/2,y,z+hh/2),cm(random.choice(cs),.6),(0,random.choice([0,0,0,0,4]),0),b=.02); x+=w
def microscope(x,y,z,s=1,rot=0):
    e=D.objects.new('e',None); bpy.context.collection.objects.link(e); W=cm('#f1f4f8',.3); K=cm('#1d2733',.4); S=cm('#b9c4d0',.25,.9)
    os=[box((1.0,1.25,.18),(0,0,.09),W,b=.08),box((.32,.34,1.5),(0,.42,.85),W,(-6,0,0),b=.12),box((.95,.85,.09),(0,-.12,.78),K,b=.03),box((.36,.95,.3),(0,.02,1.62),W,b=.12),cyl(.17,.75,(0,-.36,1.88),W,(28,0,0),b=.04),cyl(.13,.2,(0,-.56,2.24),K,(28,0,0),b=.03),cyl(.2,.16,(0,-.24,1.4),K,b=.03),cyl(.075,.34,(0,-.27,1.18),S,b=.02),cyl(.065,.28,(.14,-.2,1.24),S,(0,28,0),b=.02),cyl(.16,.1,(0,-.15,.62),cm('#fff2c8',.3,0,3)),cyl(.15,.12,(.24,.42,.62),K,(0,90,0),b=.03),cyl(.15,.12,(-.24,.42,.62),K,(0,90,0),b=.03)]
    for o in os:o.parent=e
    e.location=(x,y,z); e.scale=(s,)*3; e.rotation_euler=(0,0,R(rot))
def dna(x,y,z,h=2.6,r=.42,turns=1.6):
    A,B,C=cm('#ff4f78',.3),cm('#28b6f6',.3),cm('#f3f5fa',.4); cyl(.5,.12,(x,y,z+.06),cm('#26344a',.4),b=.04); n=34
    for i in range(n):
        t=i/(n-1); a=t*turns*2*math.pi; zz=z+.25+t*h; p=[(x+k*r*math.cos(a),y+k*r*math.sin(a),zz) for k in(1,-1)]; ball(.085,p[0],A); ball(.085,p[1],B)
        if i%2==0: o=cyl(.03,2*r,(x,y,zz),C,(90,0,0),v=16,b=.005); o.rotation_euler=(R(90),0,a+R(90))
def molecule(x,y,z,s=1):
    P=[((0,0,0),.34,'#2b3a52'),((.75,.1,.35),.24,'#ff4f4f'),((-.7,-.05,.42),.24,'#ff4f4f'),((.1,.2,-.82),.2,'#f4f6fa'),((.05,-.55,.55),.2,'#28b6f6')]
    for p,r_,c in P:
        q=Vector(p)*s; ball(r_*s,(x+q.x,y+q.y,z+q.z),cm(c,.25))
        if q.length>0: o=cyl(.06*s,q.length,(x+q.x/2,y+q.y/2,z+q.z/2),cm('#cdd5df',.3),v=20,b=.005); o.rotation_euler=q.to_track_quat('Z','Y').to_euler()
def world(c,k):
    s=bpy.context.scene; w=D.worlds.new('w'); s.world=w; w.use_nodes=True; h=c.lstrip('#'); w.node_tree.nodes['Background'].inputs[0].default_value=(*[(int(h[j:j+2],16)/255)**2.2 for j in(0,2,4)],1); w.node_tree.nodes['Background'].inputs[1].default_value=k
def area(loc,size,e,c='#ffffff',target=(0,0,0)): light(loc,size,e,target); l=bpy.context.collection.objects[-1].data; h=c.lstrip('#'); l.color=[(int(h[j:j+2],16)/255)**2.2 for j in(0,2,4)]; bpy.context.collection.objects[-1].visible_camera=False
def cam(loc,look,lens,w,h,dof=None):
    s=bpy.context.scene; c=D.cameras.new('c'); c.lens=lens; o=D.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); s.camera=o
    if dof: c.dof.use_dof=True; c.dof.focus_distance=dof[0]; c.dof.aperture_fstop=dof[1]
    s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.use_denoising=True; s.cycles.max_bounces=8; s.cycles.transparent_max_bounces=12; s.cycles.caustics_refractive=False; s.cycles.caustics_reflective=False; s.render.resolution_x=w; s.render.resolution_y=h; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Punchy' 
def out(name,samples=64,clear=False):
    s=bpy.context.scene; s.cycles.samples=samples; s.render.film_transparent=clear; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA' if clear else 'RGB'; s.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True)
S={}
def scene(f): S[f.__name__]=f; return f
def room(night):
    random.seed(7); wall=cm('#2f6f7a' if not night else '#1b3c4c',.85,coat=0); box((24,.2,11),(0,4,4.2),wall,b=.01); box((24,12,.2),(0,-1,-1.1),cm('#7a5a42',.5),b=.01)
    box((24,.1,1.9),(0,3.86,0),cm('#e9e4d8',.7,coat=0),b=.02); box((24,.16,.12),(0,3.82,1.0),cm('#f6f2e8',.6),b=.02)
    wood=cm('#a86f42',.55)
    # shelves on the left wall and right wall, clear in the middle right for the board
    for z in(3.0,4.75,6.5): box((6.4,1.0,.14),(-6.6,3.35,z),wood,b=.03); box((3.0,1.0,.14),(9.0,3.35,z),wood,b=.03)
    for x in(-9.8,-3.4): box((.16,1.0,5.2),(x,3.35,4.9),wood,b=.03)
    shelfbooks(-9.6,-7.6,3.3,3.08); flask(-6.9,3.2,3.07,'#19c79a',.75); roundf(-5.9,3.2,3.07,'#ff6b9a',.8); rack(-4.7,3.15,3.07,['#ffb52e','#28b6f6','#ff4f78','#8b5cf6'])
    molecule(-8.9,3.2,5.55,.85); shelfbooks(-7.8,-5.6,3.3,4.83); flask(-4.7,3.2,4.82,'#8b5cf6',.8); 
    ball(.52,(-9.0,3.2,7.15),cm('#2f9bff',.4)); tor(.62,.03,(-9.0,3.2,7.15),cm('#e0a02b',.25,.9),(90,0,20)); shelfbooks(-7.9,-6.4,3.3,6.58,.9); flask(-5.6,3.2,6.57,'#ffb52e',.7); roundf(-4.5,3.2,6.57,'#28b6f6',.7)
    for z in(3.07,4.82,6.57): shelfbooks(7.7,9.0,3.3,z,.95); flask(9.5,3.2,z,random.choice(['#ff4f78','#19c79a','#ffb52e']),.7)
    # window
    sky=cm('#bfe6ff',.9,0,2.6) if not night else cm('#0d1c46',.9,0,1.0); box((3.3,.05,3.6),(-1.2,3.9,5.1),sky,b=.01)
    if night:
        ball(.42,(-.6,3.84,5.9),cm('#fff4cf',.9,0,5),(1,.1,1))
        for i in range(26): ball(random.uniform(.012,.03),(random.uniform(-2.7,.3),3.85,random.uniform(3.6,6.8)),cm('#ffffff',.9,0,8))
    else:
        for x,z,r_ in((-2.1,4.4,.42),(-1.6,4.5,.55),(-1.05,4.38,.4)): ball(r_,(x,3.86,z),cm('#ffffff',.9,0,3.2),(1,.06,1))
    F=cm('#f6f2e8',.5)
    for x in(-2.95,-1.2,.55): box((.14,.2,3.8),(x,3.8,5.1),F,b=.03)
    for z in(3.2,5.1,7.0): box((3.6,.17,.14),(-1.2,3.79,z),F,b=.03)
    box((3.9,.5,.14),(-1.2,3.65,3.12),F,b=.03); lathe(smoothpts([(.22,.36),(.2,.1),(.15,0),(0,0)],5),(-2.2,3.55,3.2),cm('#d2693c',.7)); 
    for a in range(7): ball(.14,(-2.2+.17*math.cos(a),3.55+.1*math.sin(a),3.68+.1*(a%3)),cm('#3fae5c',.6),(1,.5,1.5),(0,a*24-70,0))
    # back bench
    box((24,1.5,.16),(0,2.95,1.35),cm('#eef1f4',.25),b=.04)
    for x in range(-11,12,2): box((1.94,1.3,2.2),(x,3.05,.15),cm('#3f8794' if not night else '#28566a',.6),b=.04); box((.5,.05,.06),(x,2.36,.95),cm('#e0a02b',.25,.9),b=.02)
    microscope(-7.4,2.7,1.43,.8,20); rack(-5.4,2.6,1.43,['#ff4f78','#28b6f6','#ffb52e']); flask(-9.4,2.7,1.43,'#28b6f6',.95); roundf(1.4,2.7,1.43,'#ffb52e',.8); dna(9.8,2.6,1.43,2.0,.34); flask(7.6,2.6,1.43,'#8b5cf6',.8)
    for x in(-7.5,-1.2,5.2): cyl(.02,2.2,(x,1.6,8.5),cm('#1d2733')); lathe(smoothpts([(.12,.5),(.3,.42),(.62,.0),(.58,.0)],6),(x,1.6,7.0),cm('#e0a02b',.35,.3)); ball(.2,(x,1.6,7.02),cm('#ffe7ad',.5,0,14 if night else 6))
@scene
def lab_day(): room(False); world('#cfe8ff',.55); area((-3,-6,9),6,900,'#fff3df',(0,3,3)); area((8,-5,7),5,420,'#dff1ff',(2,3,3)); cam((0,-12.2,3.9),(0,3,3.75),36,1920,1080,(15.4,1.6)); out('lab-day',44)
@scene
def lab_night():
    room(True); world('#22345f',.32); area((-3,-6,9),6,190,'#9fc4ff',(0,3,3))
    for x in(-7.5,-1.2,5.2): area((x,1.4,6.8),.9,190,'#ffc873',(x,2.6,2))
    area((9,-2,5),3,120,'#7a5cff',(6,3,3)); cam((0,-12.2,3.9),(0,3,3.75),36,1920,1080,(15.4,1.6)); out('lab-night',44)
def tabletop(w,items,name,rw,rh,camz=3.4):
    random.seed(3); box((w,3.4,.26),(0,0,-.13),cm('#9a6238',.42,coat=.5),b=.06); box((w-.3,.12,2.6),(0,-1.45,-1.5),cm('#7d4c2a',.5),b=.03)
    for x in range(-int(w/2)+1,int(w/2),2): box((1.9,.06,2.0),(x,-1.53,-1.45),cm('#8d5932',.5),b=.05)
    items(); world('#dcecff',.5); area((-5,-6,8),5,760,'#fff1da',(0,0,0)); area((7,-3,6),4,360,'#d8ecff',(0,0,0)); area((0,5,5),4,260,'#bfe2ff',(0,0,1))
@scene
def table():
    def it():
        z=stack(-5.35,.2,0,['#1f5f8b','#c8442f','#e0a02b','#2c7a58'],[4,-7,10,-3],1.5,1.1); ball(.27,(-5.35,.15,z+.26),cm('#d8342c',.25,coat=.8)); tube([(-5.35,.15,z+.5),(-5.33,.15,z+.61),(-5.26,.15,z+.68)],.022,cm('#4a2f1c'))
        flask(-4.42,-.75,0,'#28b6f6',.62); microscope(-1.75,.2,0,.92,-24); flask(-2.35,-.8,0,'#ff4f78',.45)
        bookat(.6,-.55,0,1.5,.95,.14,'#6a4ea0',9); o=cyl(.045,1.2,(.7,-.55,.2),cm('#ffb52e',.4),(0,90,18),b=.01); bookat(5.1,-.35,0,1.6,1.0,.16,'#c8442f',-12); bookat(5.05,-.35,.17,1.35,.9,.13,'#2c7a58',5)
        for px,py,pc in((2.3,-.3,'#19c79a'),(3.0,-.75,'#ff4f78'),(3.35,-.1,'#28b6f6')): cyl(.27,.09,(px,py,.045),cm('#e9f4fb',.12,coat=.8),b=.02); cyl(.235,.02,(px,py,.095),cm(pc,.2,coat=.6),b=.004)
    tabletop(21,it,'table',1920,620); cam((0,-12.2,2.6),(0,0,.42),36,1920,640); out('table',72,True)
@scene
def table_m():
    def it():
        z=stack(-3.6,.1,0,['#1f5f8b','#c8442f','#e0a02b'],[4,-7,10],1.5,1.1); ball(.28,(-3.6,.05,z+.27),cm('#d8342c',.25,coat=.8)); flask(-2.35,-.2,0,'#28b6f6',.8); microscope(3.5,.25,0,.85,-28); rack(2.3,-.45,0,['#ffb52e','#19c79a','#ff4f78'],8); bookat(-1.9,-1.0,0,1.2,.8,.14,'#6a4ea0',14)
    tabletop(12,it,'t',1000,560); cam((0,-12.2,2.6),(0,0,.5),48,1000,560); out('table-m',72,True)
@scene
def seat():
    M=cm('#46557a',.45); A=cm('#22d8ff',.3,0,1.6); box((2.7,.6,3.6),(0,0,1.4),M,(8,0,0),b=.3); box((1.7,.55,1.0),(0,.3,3.8),M,(8,0,0),b=.28); box((2.0,.2,2.6),(0,-.32,1.4),cm('#e07a2f',.6),(8,0,0),b=.1); box((1.3,.2,.6),(0,-.05,3.8),cm('#e07a2f',.6),(8,0,0),b=.1)
    for k in(-1,1): tube([(k*1.15,-.36,-.1),(k*1.15,-.2,1.6),(k*1.0,-.02,3.0)],.04,A)
    world('#8fa6dc',.7); area((-4,-6,7),4,640,'#eef3ff',(0,0,1)); area((5,3,5),3,300,'#8b7bff',(0,0,1)); cam((0,-12,2.2),(0,0,1.95),70,640,760); out('seat',56,True)
def hullmat(): return cm('#5b6d92',.38,.25),cm('#7d8fb5',.4,.2)
@scene
def hull():
    H,L=hullmat(); random.seed(5)
    # a wall with three rounded windows, seen from inside
    def rr(x0,x1,z0,z1,r_,n=10): 
        P=[]
        for cx,cz,a in((x1-r_,z1-r_,0),(x0+r_,z1-r_,90),(x0+r_,z0+r_,180),(x1-r_,z0+r_,270)): P+=[(cx+r_*math.cos(R(a+90*i/n)),cz+r_*math.sin(R(a+90*i/n))) for i in range(n+1)]
        return P
    wall=box((30,.7,16),(0,.6,3.6),H,b=.01)
    for x0,x1 in((-13.2,-8.9),(-8.2,8.2),(8.9,13.2)):
        c=ext(rr(x0,x1,.9,7.5,1.1),2.0,(0,.6,0),H,b=0); q=wall.modifiers.new('x','BOOLEAN'); q.object=c; q.operation='DIFFERENCE'; q.solver='EXACT'; c.hide_render=True
        P=rr(x0-.02,x1+.02,.88,7.52,1.1); tube([(x,.16,z) for x,z in P],.17,L,True,res=8); tube([(x,.02,z) for x,z in rr(x0-.25,x1+.25,.65,7.75,1.25)],.045,cm('#22d8ff',.3,0,1.5),True,res=6)
        for x,z in P[::4]: ball(.07,(x+(x-(x0+x1)/2)*.0,.02,z),cm('#c5d0e4',.3,.7))
    for x in(-8.55,8.55):
        for z in(1.6,2.4,3.2,5.4,6.2): box((.34,.1,.16),(x,.18,z),cm(random.choice(['#ffb52e','#ff4fae','#5dff9b','#22d8ff']),.4,0,1.3),b=.04)
    for x in(-4,4): box((6.0,.12,.28),(x,.15,8.25),cm('#dff3ff',.4,0,1.6),b=.06)
    for x in range(-12,13,3): box((2.6,.14,.62),(x,.2,.0),L,b=.08)
    world('#5a6fb0',.7); area((0,-7,8),6,820,'#dfe9ff',(0,0,3)); area((-9,-4,3),3,260,'#ff4fae',(-6,0,3)); area((9,-4,3),3,260,'#22d8ff',(6,0,3)); cam((0,-12.2,3.9),(0,0,3.6),30,1600,900); out('hull',56,True)
def console(wd,xs,name,lens,rw,rh,look=(0,0,.15)):
    H,L=hullmat(); K=cm('#141c2e',.3); W=cm('#e6ebf4',.35); random.seed(8); scr=['#22d8ff','#ff4fae','#ffb52e','#4dff9a','#8b7bff']
    pr=[(-2.0,-3.2),(-2.05,-.75),(-1.75,-.55),(-.55,.42),(.9,.5),(.9,-3.2)]
    n=len(pr); vs=[(x,y,z) for x in(-wd/2,wd/2) for y,z in pr]; fs=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    me=D.meshes.new('e'); me.from_pydata(vs,[],fs); me.validate(); o=D.objects.new('e',me); bpy.context.collection.objects.link(o); done(o,L,.07); A=math.degrees(math.atan2(.97,1.2))
    def on(x,t,sz,m,lift=.03): return box(sz,(x,-1.75+1.2*t-.6*lift,-.55+.97*t+.8*lift),m,(A,0,0),b=min(.06,sz[2]*.45))
    for i,x in enumerate(xs):
        c=scr[i%5]; on(x,.5,(1.7,1.12,.07),K); on(x,.5,(1.56,.98,.09),cm('#0b1226',.15,0,.0,coat=1),.02)
        if i%3==0:
            for j in range(5): w=random.uniform(.5,1.2); on(x-.68+w/2,.2+j*.15,(w,.05,.13),cm(c,.4,0,1.3))
        elif i%3==1:
            for j in range(7): h_=random.uniform(.15,.75); on(x-.6+j*.2,.14+h_/2*.62,(.12,h_,.13),cm(scr[(i+j//3)%5],.4,0,1.3))
        else:
            for r_ in(.42,.28,.12): t=tor(r_,.022,(x,-1.75+.6-.05,-.55+.485+.07),cm(c,.4,0,1.5),(A,0,0))
    mids=[(a+b)/2 for a,b in zip(xs,xs[1:])]
    for i,x in enumerate(mids):
        if abs(xs[i+1]-xs[i])<2.2: continue
        for t in(.2,.42,.64,.86):
            for k in(-.24,0,.24): ball(.085,(x+k,-1.75+1.2*t,-.55+.97*t+.05),cm(random.choice(scr),.3,0,random.choice([.15,1.4,1.4])))
    tube([(-wd/2,-2.08,-.76),(0,-2.08,-.76),(wd/2,-2.08,-.76)],.05,cm('#22d8ff',.3,0,1.8))
    for x in range(-int(wd/2)+1,int(wd/2),3): box((2.7,.08,1.5),(x+.5,-2.04,-1.75),H,b=.06); box((1.2,.1,.07),(x+.5,-2.09,-1.25),cm('#ffb52e',.4,0,1.2),b=.02)
    return W
@scene
def console_w():
    W=console(24,(-8.9,-6.9,-4.0,-1.2,.8,3.6,5.6,8.6),'c',36,1920,640)
    for x in(-5.4,7.1): cyl(.3,.12,(x,.1,.5),cm('#141c2e',.3)); cyl(.06,.75,(x,.1,.9),W); ball(.18,(x,.1,1.32),cm('#ff3d4f',.25,coat=.8))
    bookat(-2.6,.2,.46,1.2,.85,.2,'#c8442f',12); bookat(-2.55,.2,.665,1.05,.8,.16,'#1f5f8b',-6); molecule(9.6,.2,1.1,.6)
    world('#6b80c4',.7); area((0,-7,8),6,760,'#e6eeff',(0,0,0)); area((-9,-5,3),3,170,'#ff4fae',(0,0,0)); area((9,-5,3),3,170,'#22d8ff',(0,0,0)); cam((0,-12.2,3.4),(0,0,.3),36,1920,640); out('console',64,True)
@scene
def console_m():
    W=console(14,(-3.9,-1.0,1.0,3.9),'c',48,1000,560); cyl(.3,.12,(-2.45,.1,.5),cm('#141c2e',.3)); cyl(.06,.75,(-2.45,.1,.9),W); ball(.18,(-2.45,.1,1.32),cm('#ff3d4f',.25,coat=.8)); flask(2.5,.25,.46,'#19c79a',.62)
    world('#6b80c4',.7); area((0,-7,8),6,760,'#e6eeff',(0,0,0)); area((-9,-5,3),3,170,'#ff4fae',(0,0,0)); area((9,-5,3),3,170,'#22d8ff',(0,0,0)); cam((0,-12.2,3.4),(0,0,.3),48,1000,560); out('console-m',64,True)
if __name__=='__main__':
    for n in (sys.argv[1:] or S): reset(); MATS.clear(); CM.clear(); S[n]()
