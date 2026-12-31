# The places of the law that NEXUS the lawyer visits, and the bench in front of him. Original work, drawn to explain; no real court, emblem or document.
# Run from the repository root:  python3 tools/law/law.py [--quick] [names]
import sys
QUICK='--quick' in sys.argv; NAMES=[a for a in sys.argv[1:] if not a.startswith('-')]
_t=open('tools/scientist/dest.py').read(); exec(_t[:_t.index('@scene')])
OUT='tools/law/out/'; os.makedirs(OUT,exist_ok=True); S.clear(); _out=out
def out(n,s_=48,alpha=False):
    r=bpy.context.scene.render
    if QUICK: r.resolution_percentage=45; s_=10
    _out(n,min(s_,24),alpha)
def view(name,loc=(0,-13,1.8),look=(0,0,1.8),lens=30,dof=None): cam(loc,look,lens,1600,900,dof); out(name,36)
def U(a,b): return random.uniform(a,b)
WOOD,DARK,GOLD='#7a4320','#4a2614','#f0b84a'; BOOKS=['#a3283a','#1f6a5c','#c8792c','#2c4a86','#6d2a5c','#d6a23c','#8a3a22','#2f7a4a']
def gold(e=0): return cm(GOLD,.24,.9,e)
def wood(c=WOOD): return cm(c,.42,coat=.5)
def lit(c,k=4): return cm(c,.4,0,k)
def floor(c1='#6b3a1e',c2='#4a2614',s_=2.4,y1=50):
    for i in range(-9,10):
        for j in range(int((y1+14)/s_)): box((s_*.985,s_*.985,.3),(i*s_,-12+j*s_,-3.35),cm(c1 if (i+j)%2 else c2,.2,coat=.7),b=.01)
def merged(boxes,m):
    """many boxes as one shape: (size, middle), all with one material"""
    V=[];F=[]
    for (w,d,h),(x,y,z) in boxes:
        n=len(V); V+=[(x+a*w/2,y+b*d/2,z+c*h/2) for a in(-1,1) for b in(-1,1) for c in(-1,1)]; F+=[(n,n+1,n+3,n+2),(n+4,n+6,n+7,n+5),(n,n+4,n+5,n+1),(n+2,n+3,n+7,n+6),(n,n+2,n+6,n+4),(n+1,n+5,n+7,n+3)]
    me=D.meshes.new('m'); me.from_pydata(V,[],F); me.update(); o=D.objects.new('m',me); bpy.context.collection.objects.link(o); me.materials.append(mat(m)); return o
def shelf(x,y,w,h,rot=0,z0=-3.2,rows=None,seed=0):
    """a tall case of books that looks towards -y (rot turns it)"""
    rn=random.Random(seed); rows=rows or int(h/1.7); dh=h/rows; L={}
    def add(k,size,loc): L.setdefault(k,[]).append((size,loc))
    add('back',(w,.5,h),(0,.55,z0+h/2))
    for s_ in(-1,1): add('wood',(.34,1.3,h),(s_*w/2,0,z0+h/2))
    for r_ in range(rows+1): add('wood',(w,1.25,.16),(0,0,z0+r_*dh))
    for r_ in range(rows):
        u=-w/2+.3
        while u<w/2-.5:
            n=rn.randint(2,5); c=rn.choice(BOOKS); bw=rn.uniform(.24,.42); bh=dh*rn.uniform(.62,.84)
            if rn.random()<.12: u+=rn.uniform(.3,.8); continue
            for q in range(n):
                if u+bw>w/2-.2: break
                add(c,(bw-.035,.85-.05*rn.random(),bh),(u+bw/2,-.12,z0+r_*dh+.08+bh/2)); [add('gold',(bw-.03,.87,.045),(u+bw/2,-.14,z0+r_*dh+.08+bh*k)) for k in(.2,.78)]; u+=bw
            u+=.05
    for k,b in L.items(): o=merged(b,wood(DARK) if k=='back' else wood() if k=='wood' else gold(.25) if k=='gold' else cm(k,.5,coat=.3)); o.location=(x,y,0); o.rotation_euler=(0,0,math.radians(rot))
def lantern(p,s=1,k=9): ball(.34*s,p,lit('#ffd58a',k)); tor(.42*s,.05*s,(p[0],p[1],p[2]+.3*s),gold()); tor(.42*s,.05*s,(p[0],p[1],p[2]-.3*s),gold()); cyl(.025*s,3*s,(p[0],p[1],p[2]+1.9*s),gold())
def paper(n,b=((-9,8),(4,30),(-1,11)),s=(.5,1)):
    for i in range(n): k=U(*s); box((.72*k,.02,1.0*k),(U(*b[0]),U(*b[1]),U(*b[2])),cm('#fff3da',.7,0,.35),(U(-70,70),U(-60,60),U(0,180)),b=.004)
def pillar(x,y,h=13,r_=.75,c='#efe2c8'):
    box((r_*3,r_*3,.5),(x,y,-3),cm(c,.5),b=.06); box((r_*3,r_*3,.55),(x,y,-3.2+h),cm(c,.5),b=.06); tor(r_*1.12,.17,(x,y,-2.6),cm(c,.5)); tor(r_*1.1,.15,(x,y,-3.7+h),gold(.1)); cyl(r_,h-.8,(x,y,-3+h/2),cm(c,.5),b=.02,v=40)
    for i in range(14): a=i*.4488; cyl(.075,h-1.4,(x+r_*math.cos(a),y+r_*math.sin(a),-3+h/2),cm('#cdbb98',.6),b=.01,v=10)
def scales(x,y,z,s=1,tilt=0):
    G=gold(); cyl(.13*s,4.6*s,(x,y,z+2.3*s),G); lathe(smoothpts([(0,.5),(.35,.45),(.6,.25),(1.25,.1),(1.35,0),(0,0)],5),(x,y,z),G,n=48,sc=s) ; ball(.3*s,(x,y,z+4.8*s),G); t=math.radians(tilt)
    for q in(-1,1):
        ex,ez=x+q*2.1*s*math.cos(t),z+4.5*s+q*2.1*s*math.sin(t); tube([(x,y,z+4.5*s),((x+ex)/2,y,(z+4.5*s+ez)/2+.16*s),(ex,y,ez)],.1*s,G,res=8)
        for d in(-.75,.75): tube([(ex,y,ez),(ex+d*s,y,ez-2.1*s)],.025*s,G,res=3)
        tube([(ex,y,ez),(ex,y-.7*s,ez-2.1*s)],.025*s,G,res=3); lathe(smoothpts([(0,-.32),(.55,-.22),(.92,0),(.98,.03),(.9,.04),(.5,-.14),(0,-.22)],5),(ex,y,ez-2.1*s),G,n=44,sc=s)
def lamps(a='#ffcf8a',b_='#4fc6c0',k=1.0): area((-8,-8,12),7,1500*k,a,(-2,10,0)); area((13,4,10),7,900*k,b_,(0,14,2)); area((-4,30,14),9,3000*k,a,(0,10,2))
@scene
def archive():
    # the hidden archive: books up to the sky, lamps, and files on their way
    random.seed(3); floor()
    for i in range(6): shelf(-8.6,1+i*7,6.6,17,90,seed=i); shelf(8.6,1+i*7,6.6,17,-90,seed=i+20)
    shelf(-3.2,42,7,20,0,seed=50); shelf(4,42,7,20,0,seed=51)
    for i,(x,y,z) in enumerate(((-4.6,8,7.2),(1.6,12,8.6),(-5.2,19,9),(3.4,22,6.6),(-1.4,28,9.6),(-4.8,33,6))): lantern((x,y,z),1.1)
    for i in range(3): tor(7.6,.28,(0,12+i*12,4.4),wood(DARK),(90,0,0)); tor(7.6,.09,(0,11.7+i*12,4.4),gold(.4),(90,0,0))
    for s_ in(-1,1): tube([(s_*.9,-12,-3.05),(s_*.9,10,-3.05),(s_*.9-1.6,24,-3.05),(s_*.9-2.4,40,-3.05)],.1,gold(),res=8)
    for i in range(22): box((2.6,.34,.12),(-.0-1.6*max(0,(i*2-22)/14) if i*2>22 else 0,-11+i*2,-3.12),wood(DARK),b=.03)
    paper(46); world('#1d5a58',.55); lamps(); view('archive')
@scene
def court():
    # a courtroom: the bench high above, the scales, and room for both sides
    random.seed(5); floor('#8a4a26','#6d3519'); X=-3.0
    box((40,.6,18),(0,31,5.6),wood('#6b3217'),b=.05)
    for i in range(12): box((2.7,.3,6.4),(-17+i*3.1,30.6,1.4),wood('#8a4524'),b=.12); box((2.0,.2,5.4),(-17+i*3.1,30.45,1.4),wood('#6b3217'),b=.1)
    box((11,3.6,5.2),(X,24,-.6),wood('#8f4a26'),b=.16); box((12.2,4.4,.5),(X,24,2.2),wood('#5e2c15'),b=.12); [box((2.6,.24,3.0),(X-3.6+i*3.6,22.1,-.6),wood('#6b3217'),b=.1) for i in range(3)]; tube([(X-6.1,21.75,2.2),(X+6.1,21.75,2.2)],.07,gold(.5),res=4)
    box((3.6,1,7.2),(X,28.6,5),cm('#8c1f33',.7),b=.4); box((4.2,1.3,.6),(X,28.6,8.8),wood('#5e2c15'),b=.14); ball(.42,(X,28.4,9.4),gold(.3)); [ball(.26,(X+q*1.9,28.4,9.2),gold(.3)) for q in(-1,1)]
    scales(X+.1,20.6,2.45,.78,7); cyl(.5,.34,(X+3.4,22.4,2.65),wood('#5e2c15')); cyl(.42,1.1,(X+3.5,22.3,3.3),wood('#7a3a1c'),(0,90,24)); tube([(X+3.5,22.3,3.3),(X+5.4,21.9,2.7)],.11,wood('#7a3a1c'),res=5)
    for q in(-1,1):
        box((6,2.4,.3),(X+q*7.2,11,-.6),wood('#8f4a26'),b=.08); box((5.6,2,2.4),(X+q*7.2,11,-2),wood('#6b3217'),b=.08); [box((1.0,1.4,.16+.1*k),(X+q*7.2-1.6+k*1.2,11,-.3),cm(random.choice(BOOKS),.5),(0,0,U(-20,20)),b=.05) for k in range(3)]
    for i in range(15): x=-14+i*2; cyl(.13,1.7,(x,16.6,-2.3),wood('#a85a30'),b=.03); 
    box((30,.4,.3),(0,16.6,-1.4),wood('#5e2c15'),b=.08)
    for q in(-13,8.5): box((4.2,.3,8.6),(q,30.2,6),lit('#ffe2ac',2.6),b=.1); [box((.2,.5,8.6),(q+d,30,6),wood(DARK),b=.03) for d in(-2,0,2)]; [box((4.2,.5,.2),(q,30,z),wood(DARK),b=.03) for z in(2,4.8,7.6,10.2)]
    for x,y in((-8.4,15),(2.6,15),(-3,9)): lantern((x,y,9),1.3)
    world('#8a6a58',1.0); lamps('#ffe6c0','#ffc08a',2.6); area((X,8,12),7,2600,'#fff0d8',(X,26,3)); view('court',(0,-13,2.6),(0,4,2.4))
@scene
def contract():
    # a promise on paper: the great scroll, the quill and the seal
    random.seed(8); floor('#3f5a4a','#2c4438'); X=-3.4; P=cm('#fff0d0',.7,0,.28)
    vs=[(X-4.2,y,z) for y,z in((22,12),(22,9),(21.8,6),(21.4,3),(20.4,.4),(18.4,-1.6),(15.4,-2.7),(12,-2.95),(8.4,-2.95))]; me=D.meshes.new('p'); V=[]; Fs=[]
    for i,(x,y,z) in enumerate(vs): V+= [(x,y,z),(x+8.4,y,z)]
    for i in range(len(vs)-1): Fs.append((2*i,2*i+1,2*i+3,2*i+2))
    me.from_pydata(V,[],Fs); o=D.objects.new('p',me); bpy.context.collection.objects.link(o); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.12; done(o,P,sub=2)
    cyl(.7,9.6,(X,22,12.2),P,(0,90,0)); cyl(.7,9.2,(X,8,-2.6),P,(0,90,0)); [ball(.55,(X+q*5.1,22,12.2),gold(.2)) for q in(-1,1)]; [ball(.5,(X+q*4.9,8,-2.6),gold(.2)) for q in(-1,1)]
    box((5,.1,.7),(X,21.55,9.9),cm('#8c1f33',.5,0,.3),b=.2)
    for i in range(9): z=8.6-i*.72; y=21.75-.02*i-(.03*max(0,i-5)**2); L_=U(4.6,7); box((L_,.08,.2),(X-3.6+L_/2,y-.12,z),cm('#5c4030',.8),b=.05)
    cyl(1.25,.4,(X+2.2,20.2,1.6),cm('#c0223a',.3,coat=.8),(72,0,0),b=.16); tor(.8,.1,(X+2.2,19.98,1.68),cm('#8c1428',.3,coat=.8),(72,0,0)); tube([(X+1.9,20.0,.6),(X+1.4,19.4,-.8)],.2,cm('#d8a93c',.5),res=3); tube([(X+2.5,20.0,.6),(X+2.9,19.4,-.9)],.2,cm('#d8a93c',.5),res=3)
    a=[(X+4.4,14,-2.6),(X+5.2,14.6,1.2),(X+6.6,15.2,5.2),(X+8.6,15.6,9)]; tube(a,.14,cm('#fff6e4',.5,0,.3),True,res=10)
    for i in range(34):
        t=.24+i*.022; x=a[0][0]+4.2*t*(.5+.5*t); z=-2.6+11.6*t; w=1.7*math.sin(min(1,(t-.2)*1.32)*math.pi)**.6; [box((w,.05,.3),(x+q*w*.5,14.6+t,z+.28),cm('#f6e9ff' if q>0 else '#d9efff',.6,0,.35),(0,q*-34-14,0),b=.04) for q in(-1,1)]
    cyl(1.1,1.7,(X+5.4,10.5,-2.4),cm('#1f3f7a',.12,.1,.12,coat=1),b=.3); cyl(.55,.5,(X+5.4,10.5,-1.3),gold(.2),b=.08)
    for x,y in((-9.4,14),(3.4,24),(-8.6,27)): lantern((x,y,7.6),1.2)
    for i in range(3): shelf(-13.5,10+i*8,7,15,90,seed=60+i); shelf(12.5,12+i*8,7,15,-90,seed=70+i)
    paper(14,((-10,8),(12,28),(3,12))); world('#1f5a4a',.6); lamps('#ffd9a0','#6fd8b0'); view('contract')
@scene
def rights():
    # the house of the first law: pillars, and one open book that is above everyone
    random.seed(11); floor('#e8d9b8','#c9b48c'); X=-3.2
    for i in range(6): pillar(-9.6,3+i*6.4); pillar(6.6 if i<9 else 0,3+i*6.4)
    box((26,40,.8),(X+1,20,10.6),cm('#f4e8cf',.6),b=.08)
    for k in range(5): box((13-k*1.9,7-k*.8,.7),(X,28,-2.9+k*.7),cm('#f4e8cf',.5),b=.06)
    box((3.4,2.6,2.4),(X,28,1.4),cm('#efe2c8',.5),b=.1); lit_=cm('#fff6dc',.6,0,.9)
    for q in(-1,1):
        for k in range(5): box((3.1-.05*k,3.4,.12),(X+q*(1.55),27-.02*k,3.5+.12*k+.02),lit_,(24,q*(-13+2*k),0),b=.05)
        box((3.4,3.7,.18),(X+q*1.65,27,3.25),cm('#8c1f33',.45,coat=.5),(24,q*-15,0),b=.06); [box((2.2-.3*(i%3),.1,.03),(X+q*1.6,26.2+i*.34-.6,3.75+i*.16),cm('#6a4a30',.8),(24,q*-7,0),b=.01) for i in range(6)]
    tor(5.0,.12,(X,31,6),gold(3),(90,0,0)); [tube([(X+4.9*math.cos(a),31,6+4.9*math.sin(a)),(X+(6.6 if i%2 else 5.8)*math.cos(a),31,6+(6.6 if i%2 else 5.8)*math.sin(a))],.08,gold(3),res=3) for i,a in enumerate([i*math.pi/12 for i in range(24)])]; cyl(4.8,.1,(X,31.6,6),lit('#ffe6b0',2.8),(90,0,0))
    for i in range(16): c=['#ff8a4a','#ffffff','#3fae6a','#5a8ae0'][i%4]; x=X-6+U(0,12); ball(.24,(x,U(17,23),-1.15),cm(['#8a5a3a','#c99a70','#5a3a28'][i%3],.6)); cyl(.34,1.5,(x,20,-2.35),cm(c,.7),b=.1,r2=.2) if False else None
    for i in range(18): x=X-7+i*.82+U(-.2,.2); y=U(15,22); c=['#e8743a','#3f9a68','#4a7ad0','#d8b03a','#b04a7a'][i%5]; lathe(smoothpts([(0,1.35),(.18,1.3),(.3,1.1),(.42,.5),(.5,0),(0,0)],4),(x,y,-3.2),cm(c,.7),n=20); ball(.27,(x,y,-1.6),cm(['#8a5a3a','#c99a70','#5a3a28','#a87850'][i%4],.6))
    world('#7cc4ee',.8); area((-9,-9,12),7,1300,'#fff0d0',(-2,10,0)); area((X,29,8),6,900,'#ffe2a0',(X,10,0)); view('rights',(0,-13,2.6),(0,4,2.6))
@scene
def home():
    # a street of small houses and one great key
    random.seed(14); floor('#54688a','#465a7c')
    def house(x,y,s,c,roof):
        w,d,h=3.6*s,3.2*s,3.4*s; z=-3.2; box((w,d,h),(x,y,z+h/2),cm(c,.7),b=.08); ext([(-w*.62,0),(w*.62,0),(0,w*.55)],d*1.16,(x,y-d*.0,z+h),cm(roof,.6),b=.06)
        box((w*.26,.2,h*.52),(x,y-d/2-.06,z+h*.26),wood('#6b3217'),b=.05); ball(.08*s,(x+w*.08,y-d/2-.22,z+h*.26),gold(.5))
        for q in(-1,1): box((w*.2,.16,h*.24),(x+q*w*.31,y-d/2-.05,z+h*.62),lit('#ffd98a',3.4),b=.03); box((w*.25,.2,.08),(x+q*w*.31,y-d/2-.09,z+h*.49),cm('#ffffff',.6),b=.02)
        box((.5*s,.5*s,1.3*s),(x+w*.28,y,z+h+w*.36),cm('#a8583a',.8),b=.04)
    for i,(x,y,s,c,r_) in enumerate(((-11,12,1.25,'#f2c69a','#b0453a'),(-5.6,20,1.35,'#a9d0c4','#3a6a7a'),(.4,22,1.3,'#f6dd9c','#c0603a'),(6.4,16,1.3,'#e8a8a0','#6a3a5a'),(12,11,1.4,'#b8c8ea','#3a4a8a'),(-13,26,1.5,'#d8c0e8','#5a3a7a'),(-2.4,33,1.6,'#f2c69a','#9a3a3a'),(5.4,32,1.6,'#a9d0c4','#3a5a6a'),(13,27,1.6,'#f6dd9c','#b0553a'))): house(x,y,s,c,r_)
    G=gold(.35); X,Y,Z=-3.6,15,5.2; tor(1.5,.36,(X,Y,Z+2.2),G,(90,0,0)); tor(.7,.22,(X,Y,Z+4.2),G,(90,0,0)); cyl(.33,5.6,(X,Y,Z-1.7),G,b=.05); [box((1.5-.35*k,.4,.55),(X+.8-.1*k,Y,Z-4.1+k*.95),G,b=.06) for k in range(3)]; tor(.5,.13,(X,Y,Z+.7),G)
    tor(3.8,.05,(X,Y+1,Z),lit('#ffe2a0',4),(90,0,0)); box((1.8,.12,1.2),(X+2.4,Y+.4,Z+1.4),cm('#fff0d0',.7,0,.5),(0,24,0),b=.12)
    for i in range(6): x=-9+i*4.2; y=6+(i%2)*1.5; cyl(.1,4.4,(x,y,-1.1),cm('#22304a',.4,.4)); ball(.36,(x,y,1.3),lit('#ffe0a0',9)); 
    cyl(3,.1,(5.5,56,17),lit('#fff4d8',3),(90,0,0)); stars(120,58,40); world('#2c3f7a',.8); lamps('#ffd9a8','#7a9aff',.8); view('home',(0,-13,2.4),(0,4,2.2))
@scene
def market():
    # a fair market: stalls, scales, and goods with a price on them
    random.seed(17); floor('#c98a58','#b0744a')
    def stall(x,y,c,s=1,rot=0):
        for q in(-1,1): 
            for d in(-1,1): cyl(.1*s,5*s,(x+q*2.3*s,y+d*1.2*s,-.7+(s-1)*2.5),wood(),b=.02)
        box((5*s,2.6*s,.24),(x,y,-1.6*s-.1),wood('#8f4a26'),b=.06); box((5*s,.2,1.5*s),(x,y-1.3*s,-2.4),cm(c,.8),b=.04)
        for i in range(8): box((.66*s,3.4*s,.12),(x-2.3*s+i*.66*s,y-.2,2.1*s+(s-1)*1.4),cm(c if i%2 else '#fff6e6',.8),(18,0,0),b=.04); lathe([(0,.0),(.33*s,.0),(.0,-.32*s)],(x-2.3*s+i*.66*s,y-1.85*s,1.55*s+(s-1)*1.4),cm(c if i%2 else '#fff6e6',.8),n=3) if False else ball(.3*s,(x-2.3*s+i*.66*s,y-1.85*s,1.5*s+(s-1)*1.4),cm(c if i%2 else '#fff6e6',.8))
        for i in range(16): ball(U(.2,.34)*s,(x-2+i%8*.56*s,y-.7+(i//8)*.8,-1.1*s),cm(random.choice(['#e2483a','#f0a030','#7ab83a','#e8c83a','#8a4ab0','#ff8a5a']),.35,coat=.6))
        box((.9,.08,.6),(x+1.2,y-1.55*s,-.75),cm('#fff6e0',.7),(0,8,0),b=.05)
    for x,y,c,s_ in((-10.4,13,'#d8433a',1.2),(6.4,13,'#2f8a8a',1.2),(-9,24,'#e0a030',1.3),(4.6,24,'#6a4ab0',1.3),(12.6,20,'#3f8a4a',1.3),(-15,30,'#d8433a',1.5),(11,33,'#2f6ab0',1.5)): stall(x,y,c,s_)
    cyl(2.6,.7,(-3.2,17,-2.9),cm('#e8d2a8',.6),b=.1); scales(-3.2,17,-2.55,1.75,-5); [box((.9,.9,.9),(-5.6+U(-.5,.5),17+U(-.4,.4),1.65+k*.8),cm(c,.6),(0,0,U(0,60)),b=.1) for k,c in enumerate(('#d8433a','#3f8ad0'))]; [cyl(.36,.12,(-1.3+U(-.3,.3)+1.6,17,1.9+k*.13),gold(.4),b=.03) for k in range(6)]
    for j in range(4): tube([(-16,6+j*9,9.4),(-3,6+j*9,7.6),(12,6+j*9,9.6)],.03,wood(DARK),res=10); [ext([(-.42,0),(.42,0),(0,-.95)],.04,(-15+i*1.5,6+j*9,9.3-1.7*(1-((-15+i*1.5+3)/13)**2)),cm(['#e2483a','#f0a030','#3f8a8a','#6a4ab0'][i%4],.8)) for i in range(18)]
    world('#7ccbea',.8); lamps('#fff0d0','#ffb070',.8); view('market',(0,-13,2.6),(0,4,2.2))
@scene
def family():
    # the family tree: everyone hangs on it, in a frame
    random.seed(20); floor('#5a7a4a','#4a6a40'); X=-3.4; B=cm('#6b4226',.8)
    tube([(X-.4,20,-3.4),(X+.1,20,0),(X-.2,20,3)],1.15,B,res=10); 
    for i in range(6): a=i*1.05; tube([(X,20,-2.4),(X+1.8*math.cos(a),20+1.2*math.sin(a),-3),(X+3.4*math.cos(a),20+2.2*math.sin(a),-3.3)],.4,B,res=6)
    TIPS=[(-9,3.6),(-6.2,6.6),(-3.2,8.4),(.4,7.4),(3.2,4.2),(-8,.8),(2,.9)]
    for tx,tz in TIPS: tube([(X-.2,20,2.2),((X+tx)/2,19.8,(2.4+tz)/2+.8),(tx,19.4,tz+.9)],.3,B,res=8)
    for i in range(230):
        a=U(0,6.283); q=math.sqrt(random.random()); x,z=X+9.4*q*math.cos(a),5+6.0*q*math.sin(a); lowball(U(.5,1.05),(x,22+U(-1.6,1.6)+q,z),cm(random.choice(['#4f9a4a','#6ab04a','#3f8450','#86bd52','#e8b04a']),.7),12)
    SK=['#c99a70','#8a5a3a','#e8c09a','#a87850','#5a3a28','#d8a880','#b88a60']; CL=['#d8433a','#3f8ad0','#e0a030','#6a4ab0','#2f8a8a','#e06a9a','#4a8a4a']; HR=['#2a1a14','#e8e4dc','#3a241a','#1a1210','#6a4228','#d8d4cc','#2a1a14']
    for i,(tx,tz) in enumerate(TIPS):
        y=17.6; tor(1.12,.17,(tx,y,tz),gold(.2),(90,0,0)); cyl(1.08,.12,(tx,y+.08,tz),cm('#fff2d8',.7,0,.35),(90,0,0)); ball(.4,(tx,y-.1,tz+.2),cm(SK[i],.6)); lowball(.43,(tx,y-.02,tz+.33),cm(HR[i],.8)); lathe(smoothpts([(0,.1),(.3,.0),(.6,-.45),(.62,-.6),(0,-.6)],4),(tx,y-.1,tz-.25),cm(CL[i],.7),n=24); [ball(.05,(tx+q*.14,y-.48,tz+.2),cm('#1a1210',.4)) for q in(-1,1)]; tube([(tx,y,tz+1.2),(tx,y+1,tz+2.2)],.04,gold(),res=3)
    for q in(-1,1): tor(1.0,.17,(X+q*.62+.2,14.6,-1.4+.0),gold(.4),(70,q*18,0))
    for i in range(60): x,y=U(-16,14),U(2,30); lathe([(0,.5),(.06,.0)],(x,y,-3.2),cm('#7ab84a',.8),n=5) ; ball(.13,(x,y,-2.65),cm(random.choice(['#ff8aa0','#ffd25a','#ffffff','#b09aff']),.6))
    for x,y in((-10,10),(5,12)): lantern((x,y,8.4),1.2)
    world('#8ad0ee',.8); lamps('#fff0d0','#ffd9a0',.8); view('family',(0,-13,2.6),(0,4,2.8))
@scene
def ideas():
    # a museum of ideas: each under its own glass, with the name of the one who had it
    random.seed(23); floor('#2f3f6a','#263458'); 
    def dome(x,y,s,what,c):
        cyl(1.35*s,2.2*s,(x,y,-3.2+1.1*s),cm('#efe2c8',.5),b=.08,v=48); tor(1.38*s,.1*s,(x,y,-3.2+2.2*s),gold(.3)); box((1.1*s,.1,.4*s),(x,y-1.36*s,-3.2+1.3*s),gold(.3),b=.04); z=-3.2+2.3*s
        lathe(smoothpts([(1.15,0),(1.15,1.6),(1.0,2.5),(.6,3.05),(0,3.25)],6),(x,y,z),cm('#e8fbff',.04,0,0,.96,coat=1),n=48,sc=s); ball(.14*s,(x,y,z+3.35*s),gold())
        if what=='bulb': ball(.62*s,(x,y,z+1.7*s),lit('#ffe08a',7)); cyl(.3*s,.5*s,(x,y,z+.95*s),cm('#9aa8c0',.3,.8)); [tube([(x+1.0*s*math.cos(a),y,z+1.7*s+1.0*s*math.sin(a)),(x+1.25*s*math.cos(a),y,z+1.7*s+1.25*s*math.sin(a))],.03*s,lit('#ffe08a',6),res=2) for a in [i*.785 for i in range(8)]] if s>1.2 else None
        if what=='note': [ball(.26*s,(x+d*s,y,z+.7*s),lit(c,2.4)) for d in(-.35,.35)]; [cyl(.05*s,1.4*s,(x+(d+.22)*s,y,z+1.4*s),lit(c,2.4)) for d in(-.35,.35)]; box((.8*s,.12*s,.2*s),(x+.22*s,y,z+2.1*s),lit(c,2.4),b=.02)
        if what=='gear': tor(.62*s,.2*s,(x,y,z+1.4*s),cm(c,.3,.8,.3),(90,0,0)); [box((.26*s,.34*s,.3*s),(x+.86*s*math.cos(a),y,z+1.4*s+.86*s*math.sin(a)),cm(c,.3,.8,.3),(0,-math.degrees(a),0),b=.03) for a in [i*.785 for i in range(8)]]
        if what=='book': [box((.75*s,.1*s,1.1*s),(x+q*.36*s,y+.1*s,z+1.3*s),cm('#fff6e0',.7,0,.8),(0,0,q*-22),b=.03) for q in(-1,1)]; [box((.8*s,.08*s,1.2*s),(x+q*.38*s,y+.22*s,z+1.3*s),cm(c,.5),(0,0,q*-22),b=.03) for q in(-1,1)]
        if what=='brush': box((1.1*s,.1*s,1.2*s),(x,y,z+1.4*s),cm('#fff6e0',.7,0,.5),b=.03); [ball(.2*s,(x+U(-.35,.35)*s,y-.08*s,z+(1.4+U(-.4,.4))*s),lit(k,1.6)) for k in('#ff5a6a','#3fb0ff','#ffd23f','#5ad08a')]
    for x,y,s,w_,c in((-3.4,16,1.75,'bulb',''),(-9.6,13,1.25,'note','#ff8ad4'),(4.4,14,1.25,'gear','#ffb52e'),(-10.8,24,1.4,'book','#c0223a'),(3.6,25,1.4,'brush',''),(11.4,18,1.4,'note','#6fe8ff'),(12.4,30,1.5,'bulb',''),(-3,32,1.5,'gear','#7de0c0')): dome(x,y,s,w_,c)
    for i in range(5): pillar(-15.5,6+i*8,15,.8,'#c9d4ee'); pillar(16.5,6+i*8,15,.8,'#c9d4ee')
    for i in range(4): tor(16,.3,(0,10+i*9,-.6),cm('#c9d4ee',.5),(90,0,0)); 
    for i in range(90): ball(U(.03,.08),(U(-13,12),U(8,34),U(1,12)),lit(random.choice(['#ffe08a','#bfe8ff','#ffc0e8']),8))
    world('#33488a',.8); lamps('#dfe8ff','#ffb0e0'); view('ideas',(0,-13,2.6),(0,4,2.2))
def bench(wd,lens,rw,rh,name,xs):
    """the edge of the bench: carved wood, a brass rail, and what a lawyer needs"""
    box((wd,2.7,.42),(0,.1,.16),wood('#8f4a26'),b=.12); box((wd,.5,.22),(0,-1.22,.1),wood('#6b3217'),b=.1); ext([(-wd/2,.0),(wd/2,.0),(wd/2,-2.6),(-wd/2,-2.6)],.6,(0,-1.0,-.05),wood('#6b3217'),b=.1); tube([(-wd/2,-1.44,-.12),(wd/2,-1.44,-.12)],.07,gold(.15),res=6)
    for i in range(int(wd/2.6)): box((2.2,.14,1.5),(-wd/2+1.3+i*2.6,-1.34,-1.3),wood('#8f4a26'),b=.09); ball(.09,(-wd/2+i*2.6,-1.4,-1.3),gold(.15))
    for x,k in xs:
        if k=='gavel': cyl(.52,.2,(x,-.1,.47),wood('#5e2c15'),b=.05); cyl(.3,.86,(x-.1,.0,.86),wood('#a5562c'),(0,90,18),b=.06); [tor(.31,.04,(x-.1+q*.26,.0+q*.08,.86),gold(),(0,90,18)) for q in(-1,1)]; tube([(x,.0,.86),(x+1.6,-.4,.52)],.09,wood('#a5562c'),res=5)
        if k=='books': [box((1.7-.12*j,1.15,.3),(x+.05*j,.1,.53+j*.31),cm(c,.5,coat=.4),(0,0,6*j-6),b=.06) for j,c in enumerate(('#8c1f33','#1f5a4c','#c8792c'))]; [box((1.6-.12*j,.05,.18),(x+.05*j,-.48,.53+j*.31),cm('#fff0d6',.8),(0,0,6*j-6),b=.01) for j in range(3)]
        if k=='lamp': cyl(.46,.12,(x,.2,.44),gold(),b=.03); cyl(.06,1.1,(x,.2,.95),gold()); ext([(-.8,0),(.8,0),(.62,.42),(-.62,.42)],.7,(x,.2,1.42),cm('#1f8a5c',.15,0,1.1,coat=1),b=.1); box((1.1,.4,.05),(x,.2,1.4),lit('#fff0c0',7),b=.02)
        if k=='quill': cyl(.26,.4,(x,.1,.55),cm('#1f3f7a',.15,.1,.1,coat=1),b=.08); tube([(x,.1,.7),(x+.3,.1,1.4),(x+.8,.1,2.0)],.03,cm('#ffffff',.5),True,res=8); [box((.4*math.sin((i+1)/11*3.1),.02,.09),(x+.12+i*.066,.1,1.02+i*.095),cm('#ffffff',.6),(0,-40,0),b=.01) for i in range(10)]
        if k=='file': [box((1.7,1.2,.04),(x+U(-.06,.06),.05,.4+.05*j),cm('#fff3da' if j<4 else '#d8a45a',.7),(0,0,U(-5,5)),b=.01) for j in range(5)]; box((.14,1.22,.05),(x+.3,.05,.66),cm('#c0223a',.5),b=.01); ball(.15,(x+.3,-.1,.7),cm('#c0223a',.3,coat=.8))
        if k=='scales': scales(x,.3,.38,.36,6)
    world('#c9a888',.65); area((0,-7,8),6,760,'#fff0dc',(0,0,0)); area((-9,-5,3),3,130,'#ffb060',(0,0,0)); area((9,-5,3),3,130,'#5fc0a8',(0,0,0)); cam((0,-12.2,3.6),(0,0,.3),lens,rw,rh); out(name,60,True)
@scene
def desk(): random.seed(4); bench(24,36,1920,640,'desk',((-9.4,'books'),(-6.9,'lamp'),(-2.6,'gavel'),(.9,'file'),(3.4,'quill'),(6.0,'books'),(8.8,'scales')))
@scene
def desk_m(): random.seed(4); bench(14,48,1000,560,'desk-m',((-4.0,'books'),(-1.9,'gavel'),(1.6,'quill'),(3.9,'lamp')))
if __name__=='__main__':
    for n in (NAMES or S): reset(); MATS.clear(); CM.clear(); S[n](); print('done',n,flush=True)
