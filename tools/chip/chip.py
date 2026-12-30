# The places inside the computer that NEXUS the developer visits, and the desk of light in front of him. Original work, drawn to explain, not to scale.
# Run from the repository root:  python3 tools/chip/chip.py [--quick] [names]
import sys
QUICK='--quick' in sys.argv; NAMES=[a for a in sys.argv[1:] if not a.startswith('-')]
_t=open('tools/scientist/dest.py').read(); exec(_t[:_t.index('@scene')])
OUT='tools/chip/out/'; os.makedirs(OUT,exist_ok=True); S.clear(); _out=out
def out(n,s_=48,alpha=False):
    r=bpy.context.scene.render
    if QUICK: r.resolution_percentage=45; s_=10
    _out(n,min(s_,24),alpha)
def view(name,loc=(0,-13,1.8),look=(0,0,1.4),lens=30,dof=None): cam(loc,look,lens,1600,900,dof); out(name,36)
def U(a,b): return random.uniform(a,b)
C,P,O,G,V,W='#22d8ff','#ff4fc0','#ff9a2e','#4dff9a','#9a6bff','#eaf6ff'
def lit(c,k=4): return cm(c,.4,0,k)
def dark(c='#141c38',m=.35): return cm(c,.3,m,coat=.4)
def floor(col='#0b1128',grid=C,step=2,y1=60,k=1.4):
    box((90,90,.3),(0,30,-3.35),cm(col,.16,.4,coat=.6),b=.01)
    for i in range(-14,15): box((.035,80,.02),(i*step,32,-3.18),lit(grid,k),b=.003)
    for j in range(0,34): box((70,.035,.02),(0,-6+j*step,-3.18),lit(grid,k),b=.003)
def trace(pts,c,r=.06,k=5): tube([(x,y,-3.12) for x,y in pts],r,lit(c,k),res=3); ball(r*2.6,(*pts[-1],-3.1),lit(c,k*1.4))
def sky(n,cols,y=(20,60),x=26,z=(4,22),s=(.05,.16)):
    for i in range(n): box((U(*s),)*3,(U(-x,x),U(*y),U(*z)),lit(random.choice(cols),6),b=.01)
def lamps(a='#8fb0ff',b_=P,k=1.0): area((-9,-8,13),7,1900*k,a,(-2,10,0)); area((13,6,9),6,1500*k,b_,(0,14,1)); area((-5,40,12),9,3600*k,a,(0,10,2))
@scene
def code():
    # a canyon whose walls are lines of a program, and a pair of brackets as a gate
    random.seed(4); floor('#0d1030',V)
    for s_ in(-1,1):
        for row in range(13):
            z=-2.5+row*1.05; y=0; ind=random.choice([0,1.2,1.2,2.4,3.6]); x=s_*(8.2+.55*row*.35)
            y=1+ind
            while y<44:
                L_=U(1.2,5); c=random.choice([C,C,P,O,G,V,W]); box((.7,L_,.52),(x+U(-.1,.35)*s_,y+L_/2,z),lit(c,U(.9,3.4)) if random.random()<.72 else dark('#26315e'),b=.24); y+=L_+.55
                if random.random()<.12: y+=U(3,9)
        box((.5,60,16),(s_*(11.2),24,4),dark('#10173a'),b=.05)
    for s_ in(-1,1):   # { }
        q=[(s_*2.9,0,8.6),(s_*3.9,0,8.4),(s_*4.4,0,7.5),(s_*4.4,0,5.2),(s_*4.75,0,4.1),(s_*5.6,0,3.4),(s_*4.75,0,2.7),(s_*4.4,0,1.6),(s_*4.4,0,-.8),(s_*3.9,0,-1.8),(s_*2.9,0,-2.0)]; tube([(x-1.4,17,z) for x,_,z in q],.42,lit(O if s_<0 else P,4.2),res=12)
    for i in range(26): box((U(.5,1.6),.12,.2),(U(-7,6),U(14,44),U(-1,11)),lit(random.choice([C,P,G,W]),3),b=.05)
    world('#1b1c5a',.7); lamps('#a9a4ff'); view('code')
@scene
def cpu():
    # the processor: a great chip in the middle of its city, all roads lead to it
    random.seed(9); floor('#0b2030',C,2,60,.5); X,Y=-3.4,19
    box((12,12,1.2),(X,Y,-2.5),dark('#1b2d4e',.6),b=.15); box((10,10,1.2),(X,Y,-1.4),dark('#22386a',.7),b=.15); box((7.4,7.4,1.6),(X,Y,-.1),dark('#101a3a',.5),b=.2); box((6,6,.12),(X,Y,.76),lit(O,3.2),b=.03)
    for i in range(9): box((.34,6.6,4.8-abs(i-4)*.42),(X-3.2+i*.8,Y,2.6),cm('#c6d6ff',.3,.6,.12),b=.06); box((.36,6.62,.09),(X-3.2+i*.8,Y,5.0-abs(i-4)*.21),lit(C,6),b=.02)
    for i in range(13):
        for (dx,dy) in((-6+i,-6.4),(-6+i,6.4)): box((.4,1.1,.3),(X+dx,Y+dy,-2.9),cm('#ffcf6a',.25,.9),b=.04)
        for (dx,dy) in((-6.4,-6+i),(6.4,-6+i)): box((1.1,.4,.3),(X+dx,Y+dy,-2.9),cm('#ffcf6a',.25,.9),b=.04)
    for i in range(12):
        x=X-5.5+i; k=(i-5.5)*.95; trace([(X+k*2.6,-9),(X+k*2.6,3-abs(k)*.5),(x,8),(x,12.4)][::1],random.choice([C,G,O,C]),.07)
    for i in range(54):
        s_=random.choice([-1,1]); x=X+s_*U(9.5,24); y=U(3,46); w,d=U(1.2,2.8),U(1.2,2.8); h=U(1,7.5); box((w,d,h),(x,y,-3.1+h/2),dark(random.choice(['#17254a','#1d2f60','#141d3e'])),b=.07); c=random.choice([C,C,O,P,G])
        for q in range(int(h/.6)):
            if random.random()<.7: box((w*U(.3,.8),.06,.13),(x,y-d/2-.02,-2.7+q*.6),lit(c,3.4),b=.01)
    sky(50,[C,W,O]); world('#123066',.75); lamps('#9cc8ff',O); view('cpu',(0,-13,3.6),(0,4,1.4))
@scene
def memory():
    # shelves without end: every cell holds one thing, or nothing yet
    random.seed(12); floor('#0a1a2c',C,2,60,.45)
    for s_ in(-1,1):
        for y in range(0,46,3):
            box((.5,.24,15),(s_*8.4,y-.2,4),cm('#7f93c8',.25,.8),b=.05)
            for r_ in range(9):
                z=-2.6+r_*1.6; box((1.3,2.8,.16),(s_*8.8,y+1.3,z-.72),dark('#2a3a72',.6),b=.04)
                if random.random()<.68: box((.95,random.choice([1.0,2.2,2.2]),1.05),(s_*8.7,y+1.3,z),lit(random.choice([C,C,G,V,O]),U(.8,3.2)),b=.16)
        box((.4,60,18),(s_*9.8,24,4),dark('#0d1734'),b=.05)
    for i,(x,y,z,c) in enumerate(((-5.2,14,2.2,O),(-1.4,17,4.6,C),(-3.6,24,7.2,G),(2.2,22,2.4,P),(-6,30,5.2,V),(1.4,34,6.6,C))): box((1.9,1.9,1.9),(x,y,z),lit(c,2),(12*i,20+17*i,8*i),b=.34); tor(1.9,.05,(x,y,z-1.7),lit(c,6),b if False else (0,0,0)) if False else None; cyl(.95,.05,(x,y,z-1.75),lit(C,6),b=.01)
    for i in range(5): tor(8.2-.2*i,.08,(0,8+i*8,2.6),lit(C,4),(90,0,0))
    world('#12386a',.7); lamps('#a4d0ff',V); view('memory')
@scene
def net():
    # the network: cables of glass that meet in a globe of light, and parcels on their way
    random.seed(21); floor('#0c1438',V,3,60,.4); X,Y,Z=-3.2,27,5.2
    lowball(3.3,(X,Y,Z),cm('#123a8a',.25,.1,.5,coat=.6),64)
    for i in range(6): tor(3.5,.05,(X,Y,Z),lit(C,6),(90,0,i*30))
    for i in range(-2,3): r_=3.5*math.cos(i*.5); tor(r_,.05,(X,Y,Z+3.5*math.sin(i*.5)),lit(C,5))
    tor(5.4,.09,(X,Y,Z),lit(P,5),(74,16,0)); tor(6.3,.06,(X,Y,Z),lit(O,5),(100,-22,0))
    for i in range(34):
        a=i/34*6.283; R_=U(9,17); x0,z0=X*.4+R_*math.cos(a),2+R_*.72*math.sin(a); c=random.choice([C,C,P,O,G,V]); pts=[(x0,-12,z0),(x0*.86,4,z0*.8+.6),(X+4.4*math.cos(a)*1.3,16,Z+4.2*math.sin(a)),(X+2.6*math.cos(a),Y-1,Z+2.6*math.sin(a))]; tube(pts,U(.1,.24),lit(c,U(.8,2.8)),res=8)
        if i%2: y=U(1,14); k=(y+12)/16 if y<4 else 1; q=pts[1]; box((.75,1.1,.75),(q[0]*(1.0),4+U(-1,1),q[2]),lit(W,3),(0,0,a*30),b=.12)
    sky(80,[C,P,W],(24,60),30,(-2,24)); world('#1a1d62',.75); lamps('#9fb4ff',P); view('net')
@scene
def data():
    # a hall of drums: everything that must not be forgotten
    random.seed(8); floor('#0b1c30',C,2,60,.45)
    def drum(x,y,r_,n,c):
        for k in range(n):
            z=-2.6+k*1.75; cyl(r_,1.35,(x,y,z+.1),cm('#33508f',.24,.6,coat=.5),b=.16); cyl(r_*1.02,.14,(x,y,z+.86),lit(c,4.5),b=.02); cyl(r_*.97,.2,(x,y,z+1.0),dark(),b=.02)
            for i in range(9): a=-1.571+(i-4)*.21; box((.2,.1,.2),(x+r_*1.0*math.cos(a),y+r_*1.0*math.sin(a),z+.1),lit(G if random.random()<.75 else O,7),(0,0,math.degrees(a)+90),b=.03)
    drum(-3.6,17,3.2,5,C)
    for x,y,r_,n,c in((-10.5,12,2.2,4,P),(-11.5,24,2.6,6,C),(4.6,22,2.4,4,O),(9.6,13,2.4,5,C),(12,26,3,6,V),(-3,36,3,7,V),(-19,32,3.2,7,O),(20,36,3.4,7,P),(5.5,40,3,8,C)): drum(x,y,r_,n,c)
    for i in range(16): x=U(-14,14); trace([(x,-10),(x,U(2,6)),(x+random.choice([-2,2]),U(8,12))],random.choice([C,G,O]),.05)
    for i in range(18): box((.9,.06,.5),(U(-9,6),U(8,26),U(0,9)),lit(random.choice([W,C]),3),(U(-20,20),0,U(-30,30)),b=.05)
    sky(40,[C,W,V]); world('#13336c',.75); lamps('#a4c8ff',V); view('data',(0,-13,3),(0,4,1.9))
@scene
def screen():
    # behind the glass: a wall of small lamps, and the parts of a page hang in front of it
    random.seed(17); floor('#150f36',P,2,60,.4); n=0
    for i in range(46):
        for j in range(25):
            x,z=-21+i*.93,-2.4+j*.78; q=math.sin(i*.21)+math.cos(j*.3+i*.08)+U(-.35,.35); c=[V,P,O,C][int(clampq((q+2)/4)*3.99)]; box((.74,.3,.6),(x,31,z),lit(c,.6+1.1*random.random()),b=.12)
    def card(x,y,z,w,h,c,ry=0):
        box((w,.25,h),(x,y,z),cm('#eef3ff',.35,coat=.4,emit=.35) if False else cm('#e6ecff',.4,0,.45),(0,0,ry),b=.24); box((w,.3,.7),(x,y-.02,z+h/2-.35),lit(c,1.3),(0,0,ry),b=.2)
        for k in range(3): ball(.14,(x-w/2+.45+k*.42,y-.22,z+h/2-.36),lit(W,2))
        for k in range(int((h-1.4)/.62)): L_=w*U(.4,.82); box((L_,.12,.24),(x-w/2+.45+L_/2,y-.2,z+h/2-1.3-k*.62),cm(random.choice(['#8f9cd6','#b7c0ea',c]),.5,0,.4),(0,0,ry),b=.1)
    card(-6.4,18,3.8,6.4,6.2,P,10); card(.6,22,6.6,5.4,4.0,C,-6); card(-1.2,15,.2,3.8,2.6,O,4); card(7.6,17,3.4,5.8,6.6,V,-12); card(-12.6,24,7,5,4.4,C,14)
    ext([(0,0),(0,-3.1),(.75,-2.45),(1.25,-3.6),(1.85,-3.35),(1.36,-2.2),(2.3,-2.1)],.4,(-3.4,12.4,4.2),cm('#ffffff',.25,0,.9),b=.09)
    world('#3a1a6a',.7); lamps('#d0b4ff',O); view('screen')
@scene
def vault():
    # the great door: open just far enough
    random.seed(23); floor('#201324',O,2,60,.45); X,Y,Z=-3.4,24,4.2; M=cm('#a9b8e6',.34,.6,.06); D2=cm('#4a5a9a',.4,.5,.05)
    tor(7.0,1.0,(X,Y,Z),D2,(90,0,0)); cyl(6.4,.6,(X,Y+2.4,Z),lit('#ffc36a',2.6),(90,0,0),b=.05)
    cx,cy=X-5.4,Y-4.4; R3=(90,0,-52)
    cyl(5.7,1.3,(cx+2.1,cy+1.0,Z),M,R3,b=.25); a0=math.radians(-52); nx_,ny_=math.sin(-a0)*-1,-math.cos(a0)
    def onto(u,v,d): return (cx+2.1+u*math.cos(a0)+nx_*d,cy+1.0+u*math.sin(a0)+ny_*d,Z+v)
    for r_,t,c in((4.6,.16,C),(2.7,.12,O)): tor(r_,t,onto(0,0,.72),lit(c,4),R3)
    cyl(1.1,.7,onto(0,0,.9),D2,R3,b=.1)
    for i in range(5): a=i*1.2566; tube([onto(.4*math.cos(a),.4*math.sin(a),1.2),onto(2.2*math.cos(a),2.2*math.sin(a),1.2)],.16,cm('#ffcf6a',.22,.9),res=6); ball(.34,onto(2.3*math.cos(a),2.3*math.sin(a),1.2),cm('#ffcf6a',.22,.9))
    for i in range(16): a=i*.3927; cyl(.3,.5,onto(5.1*math.cos(a),5.1*math.sin(a),.6),D2,R3,b=.06)
    for i in range(12): a=i*.5236; cyl(.42,1.1,(X+7*math.cos(a),Y-.8,Z+7*math.sin(a)),cm('#ffcf6a',.25,.9),(90,0,0),b=.08)
    for s_ in(-1,1):
        for y in range(2,40,3):
            for r_ in range(6):
                x=s_*11.6; z=-2+r_*2.3; box((.6,2.6,2.0),(x,y,z),dark(random.choice(['#27305c','#2f3a70']),.6),b=.14); c=random.choice([G,G,C,O]); box((.1,.5,.42),(x-s_*.36,y,z-.1),lit(c,5),b=.05); tor(.2,.055,(x-s_*.36,y,z+.22),lit(c,5),(0,90,0))
    for i in range(7): x=X-6+i*2; trace([(x*1.4+1,-9),(x*1.3+.8,4),(x,12),(x,17)],random.choice([O,C,G]),.06)
    world('#3a2050',.65); lamps('#ffd0a0',C); view('vault',(0,-13,2.6),(0,4,2.4))
@scene
def mind():
    # a net that learns: layer behind layer, every knot joined to the next
    random.seed(31); floor('#180f38',V,2,60,.5); L_=[]
    for k,(y,n) in enumerate(((8,7),(15,9),(22,9),(30,7))):
        row=[]
        for i in range(n):
            a=i/n*6.283+k*.35; r_=5.2+(i%2)*1.7+k*.5; row.append((-1.8+r_*1.25*math.cos(a),y+U(-1,1),4+r_*.82*math.sin(a)))
        row.append((-3.2+U(-1,1),y,4.6+U(-1,1))) if k>1 else None; L_.append(row)
    for k,row in enumerate(L_):
        for (x,y,z) in row: c=random.choice([P,V,C,O]); ball(U(.5,.85),(x,y,z),lit(c,U(1.4,3))); tor(U(1.0,1.3),.045,(x,y,z),lit(c,5),(U(0,180),U(0,180),0))
        if k:
            for q in row:
                for w in random.sample(L_[k-1],3): m_=((q[0]+w[0])/2,(q[1]+w[1])/2,(q[2]+w[2])/2+.5); tube([q,m_,w],.045 if random.random()<.8 else .12,lit(random.choice([V,P,C]),U(1.2,4)),res=5)
    lowball(2.1,(-3.2,40,5),lit('#ffd9ff',5),40); sky(110,[P,V,W],(14,50),24,(-2,20),(.05,.13)); world('#3a1470',.8); lamps('#d9b0ff',P); view('mind')
def clampq(x): return max(0,min(1,x))
def deck(wd,lens,rw,rh,name,xs):
    """the edge of his desk inside the machine: a keyboard as wide as the room, lit from below"""
    B=cm('#1b2347',.3,.5,coat=.6); box((wd,2.7,.42),(0,.1,.12),B,b=.2); ext([(-wd/2,.0),(wd/2,.0),(wd/2,-2.6),(-wd/2,-2.6)],.6,(0,-1.0,-.05),cm('#141a38',.35,.4,coat=.6),b=.12); tube([(-wd/2,-1.36,-.36),(wd/2,-1.36,-.36)],.05,lit(C,4),res=6); tube([(-wd/2,-1.36,-.95),(wd/2,-1.36,-.95)],.03,lit(P,4),res=6); random.seed(5)
    x=-wd/2+.35
    for r_ in range(3):
        x=-wd/2+.2+r_*.28
        while x<wd/2-.4:
            w=random.choice([.8,.8,.8,.8,1.3,2.0]) if r_ else random.choice([.8,.8,1.4,3.6]); c=random.choices(['#2b366c','#313d7a','#f0f4ff',O,C,P],[9,9,3,1,1,1])[0]
            if x+w>wd/2: break
            box((w-.1,.72,.34),(x+w/2,-.62+r_*.82,.5+r_*.05),cm(c,.35,0,.0 if c in('#2b366c','#313d7a','#f0f4ff') else .9,coat=.5),(-4,0,0),b=.1); x+=w
        box((wd-.3,.06,.05),(0,-.21+r_*.82,.36),lit(random.choice([C,V]),7),b=.01)
    for i in range(int(wd/2.4)): cyl(.09,.05,(-wd/2+1.2+i*2.4,-1.33,-.65),lit([G,O,C][i%3],5),(90,0,0),b=.02)
    world('#5560a8',.7); area((0,-7,8),6,760,'#dfe6ff',(0,0,0)); area((-9,-5,3),3,190,C,(0,0,0)); area((9,-5,3),3,190,P,(0,0,0)); cam((0,-12.2,3.9),(0,0,.25),lens,rw,rh); out(name,60,True)
@scene
def desk(): deck(24,36,1920,640,'desk',())
@scene
def desk_m(): deck(14,48,1000,560,'desk-m',())
if __name__=='__main__':
    for n in (NAMES or S): reset(); MATS.clear(); CM.clear(); S[n](); print('done',n,flush=True)
