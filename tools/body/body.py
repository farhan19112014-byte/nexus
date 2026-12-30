# The places inside the body that NEXUS the doctor visits, and the capsule he sits in. Original work, drawn to explain, not to scale.
# Run from the repository root:  python3 tools/body/body.py [--quick] [names]
import sys
QUICK='--quick' in sys.argv; NAMES=[a for a in sys.argv[1:] if not a.startswith('-')]
_t=open('tools/scientist/dest.py').read(); exec(_t[:_t.index('@scene')])
OUT='tools/body/out/'; os.makedirs(OUT,exist_ok=True); S.clear(); _out=out
def out(n,s_=48,alpha=False):
    r=bpy.context.scene.render
    if QUICK: r.resolution_percentage=45; s_=8
    _out(n,s_ if alpha else 16,alpha)
def view(name,samples=40,loc=(0,-13,1.5),look=(0,0,.6),lens=34,dof=None): cam(loc,look,lens,1600,900,dof); out(name,samples)
def U(a,b): return random.uniform(a,b)
RED=['#d3202f','#c4182a','#e2343c']
def rbc(p,s=1,rot=None,c=None): return lathe(smoothpts([(0,.09),(.25,.11),(.55,.24),(.8,.27),(.98,.12),(1,0),(.98,-.12),(.8,-.27),(.55,-.24),(.25,-.11),(0,-.09)],4),p,cm(c or random.choice(RED),.32,coat=.6),rot or (U(0,180),U(0,180),U(0,180)),n=40,sc=s)
def wall(col,r=9,y0=-16,y1=46,bend=6,ridge=.5,rib=5,rough=.45):
    """the inside of a tube that curves away to the left"""
    n,m=120,96; vs=[]; fs=[]
    for i in range(n):
        y=y0+(y1-y0)*i/(n-1); t=max(0,(y-4)/42); cx=-bend*t*t*2; cz=1+3*t*t
        for j in range(m):
            a=2*math.pi*j/m; q=r*(1-.18*t)+ridge*.5*math.sin(y*rib/6)+ridge*.5*math.sin(a*7+y*.25)+.25*math.sin(a*13-y*.6); vs.append((cx+q*math.cos(a),y,cz+q*.86*math.sin(a)))
    for i in range(n-1):
        for j in range(m): fs.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
    me=D.meshes.new('w'); me.from_pydata(vs,[],fs); o=D.objects.new('w',me); bpy.context.collection.objects.link(o); return noise(done(o,cm(col,rough,coat=.5)),1.4,.35)
def stream(n,seed,box_=((-7,6),(1,34),(-4.5,7)),s=(.5,.95),clear=1.2):
    for i in range(n): rbc((U(*box_[0]),U(*box_[1]),U(*box_[2])),U(*s))
def leuko(p,s=1,c='#f1ecff'):
    o=lowball(1.5*s,p,cm(c,.42,0,.1,coat=.4),80); noise(o,.42*s,.5*s); return o
def drops(n,cols,r=(.05,.16),b=((-12,12),(1,20),(-4,9)),e=0):
    for i in range(n): ball(U(*r),(U(*b[0]),U(*b[1]),U(*b[2])),cm(random.choice(cols),.25,0,e))
@scene
def blood():
    random.seed(3); wall('#d8424a'); stream(70,3); leuko((-7.2,13,3.2),1.15); leuko((5,24,-1),1.3)
    drops(26,['#ffd98a','#ffc65c'],(.12,.2),((-7,7),(3,24),(-4,6)))
    world('#ff8f80',.6); area((-5,-9,7),6,1700,'#fff0e4',(-2,10,1)); area((-9,34,5),6,5200,'#ffd0b0',(0,6,1)); view('blood',dof=(17,1.3))
@scene
def heart():
    # a chamber: walls of crossing muscle, a valve that stands open at the back, held by its strings
    random.seed(5); wall('#b8283a',11,-16,30,1,.9,6)
    for i in range(46):
        a=U(0,6.28); y=U(-2,22); a2=a+U(-.9,.9); y2=y+U(3,9); r_=9.2; f=lambda a_,y_,q:(q*math.cos(a_),y_,1+q*.84*math.sin(a_)); tube([f(a,y,10),f(a+(a2-a)*.3,y+(y2-y)*.3,r_-U(0,.9)),f(a+(a2-a)*.7,y+(y2-y)*.7,r_-U(0,.9)),f(a2,y2,10)],U(.25,.62),cm(random.choice(['#c93348','#d8505c','#b02438']),.38,coat=.6),res=8)
    noise(cyl(16,.4,(0,29,2),cm('#8f1c2c',.5,coat=.4),(90,0,0)),2,1.2); V=(-3.6,24,2.6); tor(4.3,.55,V,cm('#ffd9c4',.35,coat=.6),(90,0,0)); cyl(4.2,.2,(V[0],25.6,V[2]),cm('#ffb08c',.8,0,2.4),(90,0,0))
    for k in range(3):
        a0=k*2.094+.52; P=[(4.1*math.cos(a0+d),4.1*math.sin(a0+d)) for d in [x*.16-.96 for x in range(13)]]
        vs=[];fs=[]
        for j in range(9):
            t=j/8
            for (x,z) in P: q=1-.62*t; ang=math.atan2(z,x); w=a0+(ang-a0+math.pi)%(2*math.pi)-math.pi; w=a0+(w-a0)*(1-.55*t); vs.append((V[0]+4.1*q*math.cos(w),24-3.4*t**.8,V[2]+4.1*q*math.sin(w)))
        for j in range(8):
            for i in range(12): fs.append((j*13+i,j*13+i+1,(j+1)*13+i+1,(j+1)*13+i))
        me=D.meshes.new('v'); me.from_pydata(vs,[],fs); o=D.objects.new('v',me); bpy.context.collection.objects.link(o); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.16; done(o,cm('#ffe3d2',.4,coat=.5),sub=1)
        for i in range(0,13,3): p=vs[8*13+i]; tube([p,(p[0]*1.1-.2,14,p[2]*1.4-1),(U(-9,3),6,-6.4)],.07,cm('#fff0e6',.4),res=5)
    stream(26,5,((-6,3),(6,23),(-3,6)),(.4,.75)); world('#ff7a72',.55); area((-5,-9,8),7,2300,'#fff0e4',(-3,12,1)); area((-3,22,3),4,1500,'#ffc9a0',(-3,4,1)); view('heart',dof=(20,1.4))
@scene
def lungs():
    # air sacs like bunches of grapes, each in a net of fine blood vessels, blue on the way in and red on the way out
    random.seed(6); wall('#e88790',17,-16,60,2,1.6,4,.6)
    for (cx,cy,cz,n,r_) in((-6.4,13,3.6,17,1.75),(6.2,14,2.4,18,2.0),(-.6,24,5.4,15,2.2),(-9.5,22,-2.6,12,2.1),(1.4,19,-4.6,13,1.9)):
        L=[]
        for i in range(n):
            a=i*2.4; h=1-2*(i+.5)/n; q=math.sqrt(max(0,1-h*h)); p=(cx+q*math.cos(a)*r_*1.45,cy+q*math.sin(a)*r_*1.25,cz+h*r_*1.4); ball(r_*U(.62,.8),p,cm(random.choice(['#ffb3b0','#ffa3a8','#ffc4b8']),.28,coat=.8)); L.append(p)
        for i in range(22):
            a,h=U(0,6.28),U(-.8,.8); pts=[]
            for k in range(7): a+=U(.12,.42); h=max(-.95,min(.95,h+U(-.24,.24))); q=math.sqrt(1-h*h); pts.append((cx+q*math.cos(a)*r_*2.12,cy+q*math.sin(a)*r_*1.95,cz+h*r_*2.12))
            tube(pts,.09,cm('#3f74d8' if i%2 else '#d8283a',.3,coat=.6),res=5)
        tube([(cx,cy,cz+r_*1.6),(cx+.4,cy+1.4,cz+r_*2.8),(cx+1.4,cy+4,cz+r_*4.6),(cx+1.2,cy+7,cz+12)],.62,cm('#ffd3cc',.35,coat=.5),res=10)
    drops(70,['#d9f4ff','#bfeaff'],(.05,.15),e=.8); world('#f08d96',.95); area((-9,-7,11),7,2900,'#fff6f2',(0,12,2)); area((9,4,-6),6,800,'#8fb0ff',(0,14,2)); view('lungs',dof=(19,1.3))
@scene
def brain():
    # nerve cells reaching for each other over the folds of the brain; sparks where a signal jumps
    random.seed(9); 
    for i in range(22): x=-15+i*1.4; tube([(x+U(-.6,.6),-3+k*4.6,-4.4+.7*math.sin(k*1.1+i)+U(-.2,.2)) if k%2 else (x+U(-1.4,1.4),-3+k*4.6,-4.2) for k in range(9)],1.05,cm(random.choice(['#ff9fb0','#f58ea6','#ffb0b4']),.5,coat=.4),res=10)
    N=[(-7.5,11,4.2),(-2.2,17,6.4),(3.8,12,1.2),(8.5,18,5.2),(-10.5,20,.2),(1.2,25,1.4),(11,11,-1)]
    for i,p in enumerate(N):
        c=['#ffc27a','#ffa7d1','#ffd9a0'][i%3]; o=lowball(.95,p,cm(c,.35,0,.35,coat=.5),40); noise(o,.8,.4)
        for k in range(8):
            a=k*.785+U(-.2,.2); d=Vector((math.cos(a),U(-.4,.4),math.sin(a))).normalized(); q=Vector(p); P=[tuple(q)]
            for j in range(5): d=(d+Vector((U(-.45,.45),U(-.3,.3),U(-.45,.45)))).normalized(); q=q+d*U(.7,1.15); P.append(tuple(q))
            tube(P[:3],.2,cm(c,.35,0,.3,coat=.4),res=7); tube(P[1:],.09,cm(c,.35,0,.3),res=6); ball(.15,P[-1],cm('#fff0b0',.3,0,6))
    for a,b in((0,1),(1,3),(1,5),(2,3),(4,0),(2,6),(4,5)):
        A,B=Vector(N[a]),Vector(N[b]); M=(A+B)/2+Vector((U(-1,1),0,U(-1.4,1.4))); tube([tuple(A),tuple(M),tuple(B)],.13,cm('#ffe4b8',.35,0,.6),res=7)
        for t in(.3,.5,.68): q=A.lerp(M,t*2) if t<.5 else M.lerp(B,(t-.5)*2); ball(.2,tuple(q),cm('#9fe8ff',.3,0,9))
    [ball(U(2.4,4.2),(U(-22,22),U(34,44),U(-4,14)),cm(random.choice(['#8a4a9c','#75408f','#9c5aa6']),.8,coat=0)) for _ in range(40)]; world('#7a3a86',.9); area((-8,-7,11),6,2100,'#ffe6f0',(0,12,1)); area((9,4,8),5,1100,'#8f9bff',(0,14,2)); view('brain',dof=(19,1.2))
@scene
def gut():
    # the wall of the small intestine: a forest of little fingers that take in food; good bacteria among them
    random.seed(12)
    for i in range(230):
        y=U(1,34); x=U(-17,17); z=-4.4+.02*x*x+.5*math.sin(x*.5+y*.3); h=U(2.2,4.0); b=U(-.7,.7); tube([(x,y,z-1),(x+b*.3,y,z+h*.4),(x+b,y+U(-.3,.3),z+h)],U(.42,.6),cm(random.choice(['#ff9d86','#f98a7a','#ffb296']),.38,coat=.6),res=9); ball(.56,(x+b,y,z+h),cm('#ffb9a0',.35,coat=.6))
    for i in range(60): x,y=U(-16,16),U(16,36); tube([(x,y,13),(x+U(-.6,.6),y,10.5),(x+U(-1,1),y,U(7.5,9))],.6,cm('#f58a78',.4,coat=.5),res=8)
    for i in range(34):
        p=(U(-10,10),U(3,19),U(0,7)); c=random.choice(['#6fce5a','#ffd24a','#c66bff','#ff7f3f']); [ball(U(.16,.4),p,cm(c,.35),(1,1,1)),ball(.24,p,cm(c,.35),(2.1,1,1),(U(0,180),U(0,180),0))][0]
    for i in range(12): p=(U(-9,9),U(5,18),U(1,6.5)); o=ball(.28,p,cm('#3fc7a8',.35,coat=.6),(2.3,1,1),(0,U(0,180),U(-40,40))); 
    drops(60,['#fff1c4','#ffe08a'],(.04,.12)); world('#e8705c',.8); area((-7,-7,12),7,2700,'#fff2e2',(0,12,0)); area((8,16,9),5,900,'#ffb46a',(0,10,-2)); view('gut',loc=(0,-13,2.6),look=(0,2,1.2),dof=(18,1.3))
@scene
def bone():
    # inside a bone: a light net of beams, red marrow in the holes, new blood cells leaving
    random.seed(14); G={}
    for i in range(-5,6):
        for j in range(0,7):
            for k in range(-2,4): G[i,j,k]=(i*3.1+U(-.9,.9),3+j*4+U(-1.1,1.1),k*2.9+1+U(-.8,.8))
    B=['#f3e6cc','#eadabb','#fbf1dc']
    for (i,j,k),p in G.items():
        if j<2 and -4<i<3 and k in(0,1): continue
        ball(.62,p,cm(random.choice(B),.55,coat=.25))
        for d in((1,0,0),(0,1,0),(0,0,1)):
            q=G.get((i+d[0],j+d[1],k+d[2]))
            if q and random.random()<.86 and not (j+d[1]<2 and -4<i+d[0]<3 and k+d[2] in(0,1)): m=tuple((a+b)/2+U(-.3,.3) for a,b in zip(p,q)); tube([p,m,q],U(.3,.5),cm(random.choice(B),.55,coat=.25),res=9)
    for i in range(120): p=(U(-15,15),U(9,31),U(-6,11)); ball(U(.3,.75),p,cm(random.choice(['#c92f3f','#e2545c','#ffcf8a']),.4,coat=.5))
    stream(20,14,((-9,7),(4,18),(-3,7)),(.35,.6)); leuko((-7.6,10,4.4),.6); world('#b04a4a',.85); area((-8,-7,11),6,3100,'#fff4e2',(0,12,1)); area((8,20,2),6,1500,'#ff7a6a',(0,8,1)); view('bone',dof=(18,1.3))
@scene
def kidney():
    # a filter of the kidney: a ball of fine vessels in its cup, and the tube that carries the water away
    random.seed(16); wall('#c4525e',17,-16,60,2,1.8,4,.6); C=(-5.4,15,2.6)
    for i in range(26):
        a,h=U(0,6.28),U(-.9,.9); P=[]
        for k in range(9): a+=U(.35,.8); h=max(-.92,min(.92,h+U(-.4,.4))); q=math.sqrt(1-h*h); r_=3.0*U(.86,1); P.append((C[0]+q*math.cos(a)*r_,C[1]+q*math.sin(a)*r_,C[2]+h*r_))
        tube(P,.36,cm(random.choice(['#e0303f','#ee5a55','#c9203a']),.3,coat=.7),res=9)
    lathe(smoothpts([(.9,5.2),(2.4,4.4),(3.9,2.4),(4.4,0),(3.9,-2.4),(2.2,-4.2),(1.0,-5.4)],8),(C[0]+.8,C[1]+2.6,C[2]),cm('#ffd79a',.4,coat=.5),(100,0,-14),n=80)
    tube([(-8,15,12),(-7.4,14.6,8),(-6.4,14.6,5.6)],.75,cm('#d8283a',.3,coat=.7),res=12); tube([(-3.6,14.6,5.4),(-2.4,15,8),(-1.8,16,12)],.55,cm('#8a3fb0',.3,coat=.7),res=12)
    T=cm('#ffc978',.35,coat=.6); tube([(-1.4,17,1.8),(1,16,3.6),(3,15,1.4),(4.6,15,4.6),(6.6,16,2),(5.4,16,-1.4),(7.6,16,-3),(9.6,17,1),(9.4,18,8),(11.4,19,9),(12.4,19,-8)],.85,T,res=14); tube([(1.6,14.8,5.2),(4,13.8,5.8),(7.8,14.6,3.4),(8.8,15,-1.6),(11,16,-2)],.2,cm('#d8283a',.3),res=8)
    for i in range(9): o=lowball(U(1.6,2.6),(U(-14,14),U(26,33),U(-6,10)),cm('#e88a70',.45,coat=.4),40); noise(o,1,.6)
    drops(64,['#ffe27a','#fff0b0'],(.07,.22),e=.5); world('#b5465a',.9); area((-9,-7,11),6,2900,'#fff0e2',(-2,14,2)); area((10,4,-5),5,900,'#ffd06a',(2,14,1)); view('kidney',dof=(20,1.2))
@scene
def eye():
    # inside the eye: the lens lets the light in at the front, the retina with its vessels at the back catches it
    random.seed(18); bpy.ops.mesh.primitive_uv_sphere_add(radius=15,segments=96,ring_count=64); place(done(act(),cm('#e2603a',.5,coat=.4)),(0,10,1.5))
    f=lambda a,h,r_=14.7:(r_*math.sin(a)*math.cos(h),10+r_*math.cos(a)*math.cos(h),1.5+r_*math.sin(h)); O=(-.32,.06); ball(1.5,f(*O,14.6),cm('#ffe0a0',.5,0,1.1),(1,.2,1.1))
    def branch(a,h,d,l,r_,n):
        P=[f(a,h)]
        for k in range(l): d+=U(-.32,.32); a+=.085*math.cos(d); h+=.085*math.sin(d); P.append(f(a,h))
        tube(P,r_,cm(random.choice(['#b3182c','#8f1530']),.4,coat=.6),res=7)
        if n: [branch(a,h,d+s_*U(.4,.8),l-1,r_*.66,n-1) for s_ in(-1,1)]
    for k in range(8): branch(*O,k*.785+.2,6,.17,3)
    ball(.8,f(.12,-.02,14.7),cm('#a83a22',.6),(1.4,.2,1))
    for i in range(7): t=i/6; tube([(-7+t*5.5,-4,9-t*1.2),(-4.6+t*.6,23.6,3.2-t*.5)],.045,cm('#fff3c4',.4,0,5),res=4)
    drops(44,['#fff0c0'],(.03,.09),e=2.5); world('#ff9a5a',.45); area((-5,-2,6),5,5200,'#fff2d0',(-2,24,2)); area((6,0,-4),5,1500,'#ffb070',(2,20,1)); view('eye',loc=(0,-3.6,2),look=(-.4,12,1.8),lens=24)
@scene
def skin():
    # a cut through the skin: the tough top, the soft layer with roots of hair and glands, and the fat below
    random.seed(20)
    for (z,h,c) in((6.3,1.3,'#d99a6c'),(4.9,1.6,'#f2b48a'),(1.1,6.2,'#ff9f94'),(-5,6.2,'#ffcf6e')): o=box((44,8,h),(0,21,z),cm(c,.6,coat=.25),b=.3); noise(o,2.4,.2)
    for i in range(120): ball(U(.75,1.25),(U(-20,20),16.8,U(-7,-2.3)),cm(random.choice(['#ffdc84','#ffcb5e','#ffe5a4']),.35,coat=.6))
    for i in range(80): ball(.42,(-20+i*.5,16.9,5.0+.35*math.sin(i*.6)),cm(random.choice(['#ffc79c','#f5a877']),.4,coat=.4),(1,.6,1))
    for x in(-10.5,-3.4,3.2,10.4): tube([(x+1.7,16.2,11),(x+.9,16.3,6.5),(x,16.4,1.2),(x-.2,16.4,-1.4)],.24,cm('#4a2a1c',.4,coat=.6),res=8); tube([(x+.9,16.7,6.4),(x,16.7,1.4),(x-.2,16.7,-1.2)],.66,cm('#ffd9b4',.45),res=10); ball(.86,(x-.2,16.4,-1.7),cm('#ffb48c',.4)); [ball(.42,(x+1.2+U(-.2,.4),16.3,2.8+k*.4),cm('#ffe39a',.35)) for k in range(4)]
    for x in(-7,6.8): P=[(x,16.3,7),(x+.3,16.3,4.4),(x-.2,16.3,2)]+[(x+.75*math.cos(t),16.2+.3*math.sin(t*1.7),.2+.75*math.sin(t*1.3)) for t in [k*.7 for k in range(16)]]; tube(P,.2,cm('#7fc4ef',.3,coat=.6),res=8); ball(.3,(x,15.9,7.4),cm('#d9f4ff',.05,0,.4))
    for c,dz in(('#d8283a',0),('#3f6fd0',-.6)): tube([(-20,16,-1.9+dz),(-12,16,-1.2+dz),(-5,16,-2.2+dz),(2,16,-1.4+dz),(9,16,-2.1+dz),(20,16,-1.5+dz)],.27,cm(c,.3,coat=.7),res=8); [tube([(x,16,-1.7+dz),(x+.5,16,.6),(x+U(-.4,.9),16.1,3.2)],.12,cm(c,.3,coat=.6),res=6) for x in(-13,-5.4,.8,8,13.6)]
    tube([(-14,15.9,-3),(-8.6,15.9,-.4),(-8.8,15.9,3.4)],.13,cm('#ffe84a',.4,0,.5),res=6); world('#ffc8a8',.9); area((-9,-6,13),7,3600,'#fff6ea',(0,16,1)); view('skin',lens=30)
@scene
def cells():
    # the defence of the body: a white cell, spiky viruses, and antibodies that hold on to them
    random.seed(22); wall('#c94a6a',17,-16,60,2,1.4,4,.6); leuko((-7.4,14,3.4),2.1); [ball(1.05,p,cm('#8a63e8',.4,0,.15)) for p in((-6.3,10.9,3.9),(-7.9,10.8,2.9))]; leuko((8.6,21,6),1.7); leuko((2.6,30,-1.5),2.2,'#dfe6ff')
    def virus(p,s):
        ball(s,p,cm('#7bd14a',.4,coat=.4)); n=26
        for i in range(n): h=1-2*(i+.5)/n; q=math.sqrt(1-h*h); a=i*2.4; d=Vector((q*math.cos(a),q*math.sin(a),h)); tube([tuple(Vector(p)+d*s*.95),tuple(Vector(p)+d*s*1.38)],.055*s,cm('#5a9e30',.4),res=5); ball(.15*s,tuple(Vector(p)+d*s*1.42),cm('#ff5a7a',.35))
    V=[((-1.2,13,6.2),.95),((3.8,13,.2),1.25),((-3.8,18,-2.4),1.1),((9.6,14,-2.4),.95),((-11.6,20,-1.8),1.0),((4.6,22,8.2),1.0)]
    for p,s in V: virus(p,s)
    Y=cm('#ffd23f',.35,0,.25)
    def anti(p,d,s=.7):
        d=Vector(d).normalized(); u=d.cross(Vector((0,1,0))).normalized(); p=Vector(p); tube([tuple(p),tuple(p-d*s)],.1*s*1.4,Y,res=6); [tube([tuple(p),tuple(p+(d+u*k*.8)*s*.8)],.1*s*1.4,Y,res=6) for k in(-1,1)]
    for p,s in V:
        for k in range(4): a=k*1.6+U(0,.7); d=Vector((math.cos(a),-.5,math.sin(a))).normalized(); anti(tuple(Vector(p)+d*(s*1.42+.75)),tuple(-d))
    for i in range(16): anti((U(-11,11),U(8,20),U(-4,8)),(U(-1,1),U(-1,1),U(-1,1)),.55)
    stream(12,22,((-11,11),(16,30),(-5,9)),(.6,.9)); drops(50,['#ffd6e4','#ffe9a8']); world('#c0476a',.95); area((-9,-7,11),6,2900,'#fff4f0',(0,14,2)); area((9,4,-5),5,900,'#a58bff',(2,14,2)); view('cells',dof=(20,1.3))

# ---- the capsule: a glass bubble with a white rim, and its board of instruments
def white(): return cm('#eef3f6',.3,coat=.7),cm('#13b5aa',.3,coat=.6),cm('#c9d6de',.35)
@scene
def dome():
    W,T,G=white()
    # the rim of the bubble: a wide ring that runs round the picture, two slim ribs that curve away over his head
    E=[(7.35*(abs(math.cos(a))**.5)*(1 if math.cos(a)>0 else -1),0,3.6+4.12*(abs(math.sin(a))**.5)*(1 if math.sin(a)>0 else -1)) for a in [i*2*math.pi/72 for i in range(72)]]
    tube(E,.42,W,True,res=14); tube([(x*.95,-.3,3.6+(z-3.6)*.905) for x,_,z in E],.085,cm('#19e0d0',.3,0,3.4),True,res=8); tube([(x*.965,-.5,3.6+(z-3.6)*.945) for x,_,z in E],.05,cm('#8a9aa6',.4),True,res=6)
    for i in range(0,72,6): x,_,z=E[i]; cyl(.13,.12,(x*.995,-.66,3.6+(z-3.6)*.995),G,(90,0,0),b=.03)
    for s_ in(-1,1): tube([(s_*2.4,-.1,8.1),(s_*2.75,1.8,7.7),(s_*3.0,4,7.0)],.1,G,res=8)
    world('#cfe6ee',.8); area((0,-8,9),6,700,'#ffffff',(0,0,3)); area((-9,-4,2),3,190,'#19e0d0',(-6,0,3)); cam((0,-12.2,3.9),(0,0,3.6),30,1600,900); out('dome',56,True)
def board(wd,lens,rw,rh,name,xs):
    W,T,G=white(); K=cm('#0f2a36',.2,coat=.8)
    box((wd,2.6,.42),(0,.1,.2),W,b=.2); box((wd,.5,.16),(0,-1.24,.36),T,b=.07); ext([(-wd/2,.0),(wd/2,.0),(wd/2,-2.6),(-wd/2,-2.6)],.6,(0,-1.0,.05),cm('#dbe6eb',.35,coat=.6),b=.12); tube([(-wd/2,-1.36,-.28),(wd/2,-1.36,-.28)],.05,cm('#19e0d0',.3,0,3.2),res=6)
    for i in range(int(wd/1.7)): cyl(.07,.05,(-wd/2+.8+i*1.7,-1.33,-.62),G,(90,0,0),b=.02)
    for x,k in xs:
        if k=='beat':
            box((2.7,.16,1.15),(x,.35,1.0),W,(-14,0,0),b=.07); box((2.45,.05,.92),(x,.25,1.0),K,(-14,0,0),b=.02); P=[(-1.1,0),(-.6,0),(-.45,.1),(-.3,0),(-.15,-.12),(.02,.36),(.16,-.26),(.3,.04),(.45,.14),(.6,0),(1.1,0)]; tube([(x+a,.21+b*.24,1.0+b*.97) for a,b in P],.026,cm('#4dffd8',.3,0,7),res=4)
        if k=='wheel':
            tor(.62,.09,(x,.1,1.0),cm('#1c3947',.35,coat=.6),(62,0,0)); cyl(.1,.9,(x,.35,.7),G,(-28,0,0)); ball(.17,(x,.02,1.0),T); [tube([(x,.05,1.0),(x+.6*math.cos(a),.1-.6*math.sin(a)*.47,1.0+.6*math.sin(a)*.88)],.045,G,res=5) for a in(.2,2.94,4.71)]
        if k=='lever': [(cyl(.17,.08,(x+d,.1,.45),K,b=.02),cyl(.045,.62,(x+d,.05,.78),G,(12*q,0,0),b=.01),ball(.13,(x+d,.05-.1*q,1.1),cm(c,.25,coat=.8))) for d,q,c in((-.3,1,'#ff5a5a'),(.3,-1,'#ffc23f'))]
        if k=='tank': [(cyl(.24,.95,(x+d,.35,.88),cm(c,.12,0,.55,coat=1),b=.08),cyl(.27,.12,(x+d,.35,1.4),W,b=.04),cyl(.27,.12,(x+d,.35,.44),W,b=.04)) for d,c in((-.38,'#ff5d73'),(.38,'#22c7f0'))]
        if k=='dots': [cyl(.12,.1,(x+(i%3)*.42-.42,-.1+(i//3)*.44,.46),cm(c,.3,0,1.6),b=.03) for i,c in enumerate(('#19e0d0','#ffc23f','#ff5a7a','#ffffff','#22c7f0','#7de06a'))]
        if k=='lamp': cyl(.3,.1,(x,.3,.45),G,b=.03); tube([(x,.3,.45),(x,.3,1.2),(x-.4,.1,1.5)],.05,G,res=6); cyl(.2,.26,(x-.5,.05,1.5),T,(0,60,0),r2=.12,b=.03); ball(.12,(x-.6,.03,1.44),cm('#fff2c0',.3,0,8))
    world('#d5e8ef',.75); area((0,-7,8),6,720,'#ffffff',(0,0,0)); area((-9,-5,3),3,120,'#19e0d0',(0,0,0)); area((9,-5,3),3,120,'#ff9a8a',(0,0,0)); cam((0,-12.2,3.4),(0,0,.3),lens,rw,rh); out(name,60,True)
@scene
def panel(): board(24,36,1920,640,'panel',((-9,'tank'),(-7.1,'dots'),(-2.9,'wheel'),(.9,'beat'),(3.8,'lever'),(6.1,'dots'),(8.6,'lamp')))
@scene
def panel_m(): board(14,48,1000,560,'panel-m',((-3.7,'tank'),(-2.1,'dots'),(2.0,'lever'),(3.7,'lamp')))
if __name__=='__main__':
    for n in (NAMES or S): reset(); MATS.clear(); CM.clear(); S[n](); print('done',n,flush=True)
