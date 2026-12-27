import sys
_a=sys.argv; sys.argv=['x','none']; src=open('tools/scientist/lab.py').read(); exec(src[:src.index("if __name__=='__main__':")]); sys.argv=_a
S={}; W_,H_=1600,900
def view(name,samples=40,loc=(0,-13,1.5),look=(0,0,.6),lens=34,dof=None): cam(loc,look,lens,W_,H_,dof); out('d-'+name,samples)
def noise(o,s_,k,m='VORONOI'):
    t=D.textures.new('t','CLOUDS'); t.noise_scale=s_; t.noise_depth=4; q=o.modifiers.new('d','DISPLACE'); q.texture=t; q.strength=k; q.texture_coords='GLOBAL'; return o
def ground(sz,col,s_,k,z=0,n=160,rough=.9):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=n,y_subdivisions=n,size=sz); o=act(); o.location=(0,sz*.32,z); bpy.ops.object.transform_apply(location=True); done(o,cm(col,rough,coat=0)); return noise(o,s_,k)
def stars(n=260,y=60,sp=60):
    for i in range(n): ball(random.choice([.05,.07,.12]),(random.uniform(-sp,sp),y,random.uniform(-25,40)),cm(random.choice(['#ffffff','#bcd4ff','#ffe2b8']),.9,0,random.choice([3,6,12])))
def lowball(r_,loc,m,seg=32): bpy.ops.mesh.primitive_uv_sphere_add(radius=r_,segments=seg,ring_count=seg//2); return place(done(act(),m),loc)
@scene
def moon():
    random.seed(2); ground(60,'#a9adb8',3.4,1.5,-2.2); stars(200); ball(3.2,(8.5,30,9),cm('#2f7fe0',.5,0,.25)); 
    for i in range(16): a=random.uniform(0,6.3); x,y=random.uniform(-14,14),random.uniform(1,20); tor(random.uniform(.5,1.8),.22,(x,y,-2.0),cm('#b9bdc8',.95,coat=0),(0,0,0),(1,1,.5))
    world('#04050c',1); area((-14,-6,9),5,5200,'#fff4e0',(0,8,-1)); view('moon')
@scene
def planet():
    random.seed(3); stars(280); ball(5.6,(5.5,14,4.5),cm('#e07a4a',.6)); 
    for i,(z,c) in enumerate(((-2.6,'#c85f3c'),(-1.0,'#f0a06a'),(.7,'#d56f45'),(2.2,'#f5bd85'))): rr=math.sqrt(5.62**2-z*z); tor(rr-.24,.32,(5.5,14,4.5+z),cm(c,.65))
    for r_,w,c in((7.6,.35,'#e9cfa6'),(8.6,.5,'#b99a78'),(9.7,.28,'#f1ddbb')): tor(r_,w,(5.5,14,4.5),cm(c,.7),(68,-16,0),(1,1,.06))
    ball(1.1,(-8,18,8),cm('#8fb7e8',.6)); ball(.6,(-3.5,16,1.2),cm('#c9b3ff',.6)); world('#070a22',1); area((-16,-6,14),6,9000,'#fff1da',(4,14,4)); view('planet')
@scene
def ocean():
    random.seed(4); g=ground(60,'#c9b98a',3,1.1,-3); 
    for i in range(34):
        x,y=random.uniform(-14,14),random.uniform(2,17); c=random.choice(['#ff5f7e','#ff9a3c','#b14fd6','#ffcf4a','#2fd0b4']); h=random.uniform(.7,2.3)
        if i%2: 
            for k in range(6): a=random.uniform(-.5,.5); tube([(x,y,-2.7),(x+a*.7,y+random.uniform(-.2,.2),-2.7+h*.5),(x+a*1.6,y,-2.7+h)],.09+.05*random.random(),cm(c,.6),res=6)
        else: lathe(smoothpts([(.1,0),(.25,h*.4),(.7,h*.8),(.8,h),(.55,h*.9),(.12,h*.45)],5),(x,y,-2.8),cm(c,.6),n=28)
    def fish(x,y,z,s,c,c2): e=[ball(.5*s,(x,y,z),cm(c,.3),(1.5,.45,1)),ext([(0,0),(.6,.5),(.45,0),(.6,-.5)],.12,(x+.6*s,y,z),cm(c2,.4),b=.04,sc=s),ball(.08*s,(x-.45*s,y-.2*s,z+.12*s),cm('#101418',.2)),box((.5*s,.08*s,1.25*s),(x-.05,y,z),cm(c2,.4),(0,12,0),b=.03)]
    for i in range(12): fish(random.uniform(-11,9),random.uniform(4,13),random.uniform(-.6,6.5),random.uniform(.6,1.3),random.choice(['#ffb52e','#ff6b4a','#38b6ff']),random.choice(['#ffffff','#7a4fff','#ffe27a']))
    for i in range(50): ball(random.uniform(.04,.16),(random.uniform(-12,12),random.uniform(0,10),random.uniform(-2,8)),cm('#d8f6ff',.1,0,.8))
    world('#0b6fae',1.5); area((-4,4,16),7,5200,'#bff0ff',(0,8,-2)); area((8,-8,6),5,700,'#8fe6ff',(0,8,0)); view('ocean')
@scene
def cell():
    random.seed(6); J=cm('#ff9fc0',.25,0,.12); ball(2.7,(4.2,9,2.6),cm('#8b5cf6',.3)); ball(1.15,(3.1,6.7,3.1),cm('#ffcf4a',.3))
    for i in range(5): tube([(4.2+(3.2+i*.42)*math.cos(t),9-.6*i,2.6+(3.2+i*.42)*math.sin(t)) for t in [1.9+k*.22+i*.12 for k in range(12)]],.17,cm('#38b6ff',.35),res=8)
    for i in range(11):
        x,y,z=random.uniform(-11,-1) if i<8 else random.uniform(8,12),random.uniform(6,16),random.uniform(-3,8); a=random.uniform(0,180); o=ball(.75,(x,y,z),cm('#ff6b4a',.3),(1.9,1,1),(0,a,20)); 
        for k in(-.8,-.3,.2,.7): d=k; tor(.66*math.sqrt(max(.05,1-(k/1.45)**2)),.07,(x+k*math.cos(R(a)),y,z-k*math.sin(R(a))),cm('#ffd0b0',.4),(0,90+a,20))
    for i in range(130): ball(random.uniform(.06,.17),(random.uniform(-13,13),random.uniform(4,18),random.uniform(-5,10)),cm(random.choice(['#ffd6e4','#7be0c3','#ffcf4a']),.3))
    for i in range(26): ball(1.3,(-16+i*1.35,24,random.choice([-6,11])),J)
    world('#c93f78',.9); area((-8,-6,10),6,2600,'#fff0f4',(0,8,2)); area((9,4,-6),5,900,'#9b7bff',(2,9,2)); view('cell',dof=(20,1.2))
@scene
def neurons():
    random.seed(8); cs=['#38b6ff','#b06bff','#ff5fa8']
    N=[(random.uniform(-11,11),random.uniform(6,20),random.uniform(-4,8)) for _ in range(9)]
    for i,p in enumerate(N):
        c=cs[i%3]; ball(.62,p,cm(c,.35,0,.5)); 
        for k in range(8):
            d=Vector((random.uniform(-1,1),random.uniform(-.5,.5),random.uniform(-1,1))).normalized(); q=Vector(p); P=[q]; 
            for j in range(5): d=(d+Vector((random.uniform(-.5,.5),random.uniform(-.3,.3),random.uniform(-.5,.5)))).normalized(); q=q+d*random.uniform(.7,1.3); P.append(q)
            tube([tuple(v) for v in P],.08,cm(c,.4,0,.35),res=6); ball(.13,tuple(P[-1]),cm('#fff2b8',.3,0,5))
    for i in range(12):
        a,b=random.sample(N,2); m=(Vector(a)+Vector(b))/2+Vector((random.uniform(-1,1),0,random.uniform(-1.5,1.5))); tube([a,tuple(m),b],.05,cm('#7fd6ff',.4,0,1.0),res=5); ball(.12,tuple(m),cm('#ffffff',.3,0,9))
    world('#140c33',1.1); area((-8,-6,10),6,1500,'#c9d6ff',(0,10,2)); view('neurons',dof=(23,1.0))
@scene
def atoms():
    random.seed(9)
    for i in range(-5,6):
        for j in range(0,5):
            for k in range(-2,4):
                p=(i*2.6+(k%2)*.6,6+j*3.2,k*2.4+.5); ball(.52,p,cm(['#38b6ff','#ff5fa8','#ffcf4a'][(i+j+k)%3],.22))
                if i<5: cyl(.07,2.6,(p[0]+1.3,p[1],p[2]),cm('#c8d4ee',.3),(0,90,0),v=12,b=.004)
                if k<3: cyl(.07,2.4,(p[0],p[1],p[2]+1.2),cm('#c8d4ee',.3),v=12,b=.004)
    world('#1a2a6c',1.0); area((-9,-6,12),6,3200,'#ffffff',(0,10,0)); area((10,2,-4),5,900,'#7a5cff',(0,10,0)); view('atoms',loc=(2.2,-9,3.6),look=(0,8,1.2),dof=(17,1.4))
@scene
def dna_():
    random.seed(10)
    for ox,oy,rot,s_ in((5.0,9,24,1.5),(-7,15,-18,1.7),(-1,24,30,1.5)):
        e=D.objects.new('e',None); bpy.context.collection.objects.link(e); L=[]; n=64
        for i in range(n):
            t=i/(n-1); a=t*3.4*2*math.pi; z=-9+18*t; A,B=(1.7*math.cos(a),1.7*math.sin(a),z),(-1.7*math.cos(a),-1.7*math.sin(a),z); L+=[ball(.36,A,cm('#2f9bff',.25)),ball(.36,B,cm('#ff4f78',.25))]
            if i%2==0:
                for k,c in((.5,'#ffcf4a'),(-.5,'#3ddc97')): o=cyl(.12,1.5,(1.7*k*math.cos(a),1.7*k*math.sin(a),z),cm(c,.35),v=20,b=.01); o.rotation_euler=(R(90),0,a+R(90)); L.append(o)
        for o in L:o.parent=e
        e.location=(ox,oy,2); e.rotation_euler=(R(14),R(rot),0); e.scale=(s_*.72,)*3
    for i in range(60): ball(random.uniform(.05,.14),(random.uniform(-13,13),random.uniform(4,20),random.uniform(-5,9)),cm('#bfe6ff',.2,0,1))
    world('#0d3a66',1.1); area((-9,-6,12),6,2800,'#ffffff',(0,10,0)); area((10,2,-4),5,800,'#19c79a',(0,10,0)); view('dna',dof=(21,1.2))
@scene
def volcano():
    random.seed(11); ground(70,'#4a3a3c',4,1.6,-3); lathe(smoothpts([(1.5,7.2),(2.2,5.8),(3.8,3.0),(6.8,0),(9.5,-1.2)],8),(4.8,20,-2.4),noise and cm('#5a4448',.9,coat=0),n=60); noise(bpy.context.collection.objects[-1],1.6,.7)
    La=cm('#ff5a1a',.5,0,5); cyl(1.5,.3,(4.8,20,4.7),La)
    for a,l in((-1.9,1),(-1.45,.8),(-1.1,1)): tube([(4.8+r_*math.cos(a+.1*math.sin(r_*2)),20+r_*math.sin(a+.1*math.sin(r_*2)),z) for r_,z in((1.5,4.9),(2.5,3.5),(4.1,.7),(6.5,-1.9),(9.5*l,-2.6))],.3,La,res=6)
    for i in range(44): t=random.random(); a=random.uniform(0,6.3); ball(random.uniform(.08,.28),(4.8+t*4.5*math.cos(a),19+t*2*math.sin(a),5+random.uniform(.5,5.5)*(1-t*.5)),cm(random.choice(['#ff8a2a','#ffd23f']),.5,0,7))
    for i in range(30): t=i/30; ball(random.uniform(.9,1.7)*(1+t),(4.8+t*5+random.uniform(-1,1),23,6.5+t*7+random.uniform(-.6,.6)),cm(random.choice(['#6b5a66','#8a6a70','#55495a']),1,coat=0),(1,1,.9))
    for i in range(18): bpy.ops.mesh.primitive_ico_sphere_add(radius=random.uniform(.3,1),subdivisions=1); place(done(act(),cm('#3a2f33',.9,coat=0),smooth=False),(random.uniform(-14,14),random.uniform(0,10),-2.6))
    world('#e8683a',.75); area((-12,-6,9),7,2300,'#ffd9b0',(0,12,0)); area((4.8,17,9),3,1500,'#ff6a2a',(4.8,14,-2)); view('volcano')
@scene
def forest():
    random.seed(12); ground(70,'#4f9a4a',5,1.3,-3)
    for i in range(70):
        x,y=random.uniform(-20,20),random.uniform(4,34); h=random.uniform(2.2,4.4); cyl(.16,h*.5,(x,y,-2.6+h*.2),cm('#7a4f30',.8),v=10,b=.01); c=random.choice(['#2f8f4e','#3fae5c','#6cc24a','#1f7a55'])
        if i%3: 
            for k in range(3): cyl(h*(.36-.08*k),h*.45,(x,y,-2.5+h*(.5+.25*k)),cm(c,.7,coat=0),r2=.02,v=14,b=.03)
        else: 
            for k in range(4): ball(h*random.uniform(.2,.3),(x+random.uniform(-.5,.5),y,-2.6+h*random.uniform(.6,.95)),cm(c,.8,coat=0))
    tube([(3,-2,-2.4),(1,6,-2.5),(5,13,-2.4),(2,24,-2.3)],.9,cm('#4fb8ef',.05,coat=1),res=6)
    for i in range(26): x,y=random.uniform(-9,9),random.uniform(-1,7); ball(.13,(x,y,-1.85),cm(random.choice(['#ff5fa8','#ffd23f','#ffffff']),.5)); 
    for x,z,q in((-10,10,1.4),(-7.8,10.3,1.8),(6,12,1.6),(8.2,11.6,1.3)): ball(q,(x,38,z),cm('#ffffff',.9,0,1),(1.3,.4,.8))
    world('#a9dcff',1.0); l=D.lights.new('s','SUN'); l.energy=3.4; l.angle=.1; o=D.objects.new('s',l); bpy.context.collection.objects.link(o); o.rotation_euler=(R(48),R(-28),0); view('forest',loc=(0,-11,2.4),look=(0,8,.8))
@scene
def temple():
    random.seed(13); ground(80,'#dcb878',6,1.3,-3); C=cm('#e9d3a4',.8,coat=0); C2=cm('#cfa86a',.85,coat=0)
    for k,s_ in((0,1),(1,.62)): bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=11*s_,depth=9.5*s_); place(done(act(),C2,smooth=False),(-9+k*-9,30+k*6,1.2),(0,0,45))
    for i in range(4): box((13-i*1.0,7-i*.8,.5),(5.6,14,-2.6+i*.5),C,b=.05)
    for x in range(6):
        for y in(12,16): X=1.0+x*1.85; cyl(.42,4.3,(X,y,1.2),C,r2=.34,b=.03,v=20); box((1.05,1.05,.3),(X,y,3.45),C,b=.05); box((1.05,1.05,.25),(X,y,-.95),C,b=.05)
    box((11.2,5.6,.6),(5.6,14,3.9),C,b=.06); ext([(-5.8,0),(5.8,0),(0,2.2)],5.6,(5.6,14,4.2),cm('#c8643c',.7),b=.08)
    for i in range(9): x,y=random.uniform(-13,-1),random.uniform(1,12); cyl(.13,2.6,(x,y,-1.6),cm('#8a5a34',.8),(random.uniform(-6,6),random.uniform(-8,8),0),v=10); [tube([(x,y,-.35),(x+.8*math.cos(a),y+.8*math.sin(a),.05),(x+1.5*math.cos(a),y+1.5*math.sin(a),-.6)],.09,cm('#3f9a4a',.7),res=4) for a in [j*.9 for j in range(7)]]
    world('#ffcf9a',.9); l=D.lights.new('s','SUN'); l.energy=4; l.color=(1,.82,.6); l.angle=.05; o=D.objects.new('s',l); bpy.context.collection.objects.link(o); o.rotation_euler=(R(58),R(-38),0); view('temple',loc=(0,-11,1.4),look=(0,8,1.6))
@scene
def circuit():
    random.seed(14); box((70,70,.3),(0,22,-3.2),cm('#0c3b3a',.5),b=.01)
    for i in range(70):
        x,y=round(random.uniform(-17,17)),round(random.uniform(1,36)); w,d=random.choice([(1.6,1.6),(1,2.2),(2.4,1.2),(1,1)]); h=random.uniform(.5,6.5)*(.4+y/36); box((w,d,h),(x,y,-3+h/2),cm(random.choice(['#17233f','#22335c','#1b2b4c']),.3,.3),b=.05); c=random.choice(['#22d8ff','#ff4fae','#ffb52e','#4dff9a'])
        for k in range(int(h/.5)): 
            if random.random()<.75: box((w*random.uniform(.3,.8),.05,.12),(x,y-d/2-.02,-2.7+k*.5),cm(c,.4,0,3),b=.01)
    for i in range(40): x=random.uniform(-17,17); y0=random.uniform(-4,24); c=random.choice(['#22d8ff','#4dff9a','#ffb52e']); L_=random.uniform(3,10); q=random.choice([-2,2]); tube([(x,y0,-3.0),(x,y0+L_*.5,-3.0),(x+q,y0+L_*.5+2,-3.0),(x+q,y0+L_,-3.0)],.045,cm(c,.4,0,4),res=3); ball(.12,(x,y0,-3),cm(c,.4,0,6))
    world('#101a4a',1.0); area((-10,-6,14),6,2300,'#8fb0ff',(0,14,0)); area((12,10,10),5,1300,'#ff4fae',(0,16,0)); view('circuit',loc=(0,-10,4.2),look=(0,12,.2))
if __name__=='__main__':
    for n in (sys.argv[1:] or S): reset(); MATS.clear(); CM.clear(); S[n]()
