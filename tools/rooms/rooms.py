# The rooms of the specialist modes: classroom, clinic, law library, server den; each by day and by night, and its desk.
# Original work. Run from the repository root:  python3 tools/rooms/rooms.py [names] [--quick]
import sys
exec(open('tools/scientist/lab.py').read().split("if __name__=='__main__'")[0])
OUT='tools/rooms/out/'; S.clear(); QUICK='--quick' in sys.argv
from fontTools.ttLib import TTFont
import tempfile
_f=TTFont('public/scientist/kalam-Bold.woff2'); _f.flavor=None; FONT=tempfile.gettempdir()+'/kalam.ttf'; _f.save(FONT)
def text(t,loc,size,m,rot=(90,0,0),font=True,align='LEFT'):
    c=D.curves.new('t','FONT'); c.body=t; c.size=size; c.extrude=.004; c.align_x=align
    if font: c.font=D.fonts.load(FONT,check_existing=False)
    o=D.objects.new('t',c); c.materials.append(m); bpy.context.collection.objects.link(o); return place(o,loc,rot)
def line(pts,r,m): return tube(pts,r,m,res=4)
def shell(wall,floor,skirt,h=4.2):
    box((24,.2,13),(0,4,h),cm(wall,.85,coat=0),b=.01); box((24,12,.2),(0,-1,-1.1),cm(floor,.45),b=.01); box((24,.12,.5),(0,3.86,-.8),cm(skirt,.6),b=.03)
def window(x,z,w,h,night,frame,arch=False,sill=True,view=None):
    F=cm(frame,.5); sky=cm('#bfe6ff',.9,0,2.6) if not night else cm('#0d1c46',.9,0,1.0)
    box((w,.05,h),(x,3.9,z),sky,b=.01)
    if arch: cyl(w/2,.05,(x,3.912,z+h/2),sky,(90,0,0),b=.002)
    top=z+h/2+(w/2 if arch else 0)
    if night:
        ball(.36,(x+w*.22,3.84,z+h*.28),cm('#fff4cf',.9,0,5),(1,.1,1))
        for i in range(20): ball(random.uniform(.012,.026),(random.uniform(x-w*.46,x+w*.46),3.85,random.uniform(z-h*.4,z+h*.48)),cm('#ffffff',.9,0,8))
    else:
        for dx,dz,r_ in((-.24,-.2,.36),(-.1,-.17,.46),(.06,-.2,.34)): ball(r_,(x+dx*w,3.86,z+dz*h),cm('#ffffff',.9,0,3.2),(1,.06,1))
    if view: view(x,z,w,h)
    for k in(-.5,0,.5): box((.13,.2,h+(.1 if not arch or k else w*.5)),(x+k*w,3.8,z+(0 if not arch or k else w*.25)),F,b=.03)
    for k in((-.5,0,.5) if not arch else (-.5,.0,.5)): box((w+.2,.17,.12),(x,3.79,z+k*h),F,b=.03)
    if arch: tube([(x+w/2*math.cos(R(a)),3.8,z+h/2+w/2*math.sin(R(a))) for a in range(0,181,12)],.085,F,res=6)
    if sill: box((w+.6,.5,.13),(x,3.65,z-h/2-.05),F,b=.03)
def plant(x,y,z,pot='#d2693c',s=1,n=11,leaf='#3fae5c'):
    lathe(smoothpts([(.3,.5),(.27,.12),(.2,0),(0,0)],5),(x,y,z),cm(pot,.6),sc=s); ball(.25*s,(x,y,z+.46*s),cm('#3a2a1e',.9),(1,1,.25))
    for i in range(n): a=i*2.4; t=.25+.55*(i%4)/3; o=ball(.3*s,(x+math.cos(a)*t*.62*s,y+math.sin(a)*t*.35*s,z+(.75+.42*(1-t)+.12*(i%3))*s),cm(leaf,.5),(.42,.12,1.15)); o.rotation_euler=(R(20*math.sin(a)),R(62*t*(1 if math.cos(a)>0 else -1)),a*.2)
def globe(x,y,z,s=1):
    cyl(.34*s,.08*s,(x,y,z+.04*s),cm('#6d4326',.45)); cyl(.045*s,.3*s,(x,y,z+.2*s),cm('#c9963c',.25,.9)); ball(.5*s,(x,y,z+.92*s),cm('#2f86d8',.3,coat=.6)); tor(.6*s,.03*s,(x,y,z+.92*s),cm('#c9963c',.25,.9),(90,0,18))
    for a,b_,r_ in((-.5,.3,.2),(-.2,.05,.16),(.35,.35,.22),(.28,-.12,.18),(-.38,-.35,.13),(.02,.62,.12)):
        d=Vector((a,-math.sqrt(max(.05,1-a*a-b_*b_)),b_)); q=Vector((x,y,z+.92*s))+d*.492*s; o=ball(r_*s*.62,q,cm('#54b867',.45),(1,1,.16)); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def pendant(x,c,night,z=7.0,y=1.6,glow='#ffe7ad',w=.62): cyl(.02,2.6,(x,y,z+1.7),cm('#1d2733')); lathe(smoothpts([(.12,.5),(w*.5,.42),(w,.0),(w-.04,.0)],6),(x,y,z),cm(c,.35,.3)); ball(.2,(x,y,z+.02),cm(glow,.5,0,14 if night else 6))
def shoot(name,warm,night,sun=1.0):
    world('#cfe8ff' if not night else '#22345f',.55 if not night else .34)
    if not night: area((-3,-6,9),6,860*sun,'#fff3df',(0,3,3)); area((8,-5,7),5,380,'#dff1ff',(2,3,3))
    else: area((-3,-6,9),6,200,'#9fc4ff',(0,3,3))
    cam((0,-12.2,3.9),(0,3,3.75),36,640 if QUICK else 1600,360 if QUICK else 900,(15.4,1.6)); out(name+('-night' if night else '-day'),12 if QUICK else 30)

# ---- Educational: a classroom
def classroom(n):
    random.seed(11); shell('#f1d9a8' if not n else '#5d5468','#c08a55','#fff6e4' if not n else '#8d8797'); W=cm('#b97a45',.5); C=cm('#f7f7ee',.9,0,.55 if not n else .28); Y=cm('#ffe27a',.9,0,.6 if not n else .3); P=cm('#ff9fb4',.9,0,.6 if not n else .3); B=cm('#8fdcff',.9,0,.6 if not n else .3)
    # the chalkboard, behind him
    box((5.5,.1,3.5),(-4.95,3.84,5.05),cm('#1f5c48' if not n else '#174535',.8,coat=0),b=.01)
    for z in(3.24,6.86): box((5.9,.2,.2),(-4.95,3.8,z),W,b=.05)
    for x in(-7.8,-2.1): box((.2,.2,3.8),(x,3.8,5.05),W,b=.05)
    box((5.4,.36,.1),(-4.95,3.62,3.1),W,b=.03); [cyl(.045,.34,(x,3.55,3.19),cm(c,.8),(0,90,random.uniform(-20,20)),b=.01) for x,c in((-7.2,'#ffffff'),(-6.7,'#ffe27a'),(-2.9,'#ff9fb4'))]; box((.5,.22,.16),(-2.5,3.55,3.22),cm('#3a4a63',.7),b=.05)
    y=3.765; text('a² + b² = c²',(-7.45,y,6.2),.42,C); line([(-7.35,y,4.35),(-6.35,y,4.35),(-7.35,y,5.55),(-7.35,y,4.35)],.017,Y) if False else None
    for p in([(-7.3,4.3),(-6.4,4.3)],[(-6.4,4.3),(-7.3,5.5)],[(-7.3,5.5),(-7.3,4.3)],[(-7.3,4.46),(-7.14,4.46)],[(-7.14,4.46),(-7.14,4.3)]): line([(p[0][0],y,p[0][1]),((p[0][0]+p[1][0])/2,y,(p[0][1]+p[1][1])/2),(p[1][0],y,p[1][1])],.02,Y)
    tor(.3,.02,(-3.0,y,6.1),Y,(90,0,0)); [line([(-3.0+.4*math.cos(R(a)),y,6.1+.4*math.sin(R(a))),(-3.0+.48*math.cos(R(a)),y,6.1+.48*math.sin(R(a))),(-3.0+.56*math.cos(R(a)),y,6.1+.56*math.sin(R(a)))],.018,Y) for a in range(0,360,45)]
    text('A B C',(-3.35,y,4.95),.46,P); text('7 × 8 = 56',(-3.6,y,4.2),.34,B)
    # bunting
    for i in range(17):
        x=-8.6+i*.98; z=7.95-.28*math.sin(math.pi*((i%6)/6)); ext([(-.3,.3),(.3,.3),(0,-.3)],.03,(x,3.6,z),cm(['#ff5f6d','#ffb52e','#28b6f6','#19c79a','#8b5cf6'][i%5],.7),b=.01)
    line([(-9+i,3.62,8.25-.18*math.sin(math.pi*((i%6)/6))) for i in range(19)],.018,cm('#ffffff',.6))
    window(.4,5.1,2.7,3.6,n,'#fff6e4')
    for k,c in((-1.65,1),(2.45,1)): [cyl(.13,4.4,(k+i*.2,3.55,5.2),cm('#ff8f5a',.9),b=.05,v=24) for i in range(3)]
    cyl(.05,5.2,(.4,3.5,7.35),W,(0,90,0))
    for z in(3.0,4.75,6.5): box((5.2,1.0,.14),(5.9,3.35,z),W,b=.03); shelfbooks(3.6,8.4,3.3,z+.08,1.1)
    # low cupboard
    box((24,1.4,.16),(0,3.0,1.55),cm('#e8b878',.4),b=.04)
    for x in range(-11,12,2): box((1.92,1.25,2.5),(x,3.05,.2),cm(['#5fb7a8','#f3a65a','#6aa6de'][((x+11)//2)%3] if not n else ['#3b6f74','#96684c','#46628f'][((x+11)//2)%3],.6),b=.05); ball(.07,(x+.7,2.38,.7),cm('#fff6e4',.4))
    globe(-7.3,2.6,1.63,.95); stack(-2.4,2.7,1.63,['#ff5f6d','#28b6f6','#ffb52e'],[5,-8,4],1.3,.9); plant(-1.2,2.7,1.63,'#fff1d8',.9)
    for i,c in enumerate(['#ff5f6d','#ffb52e','#28b6f6','#19c79a']): box((.34,.34,.34),(-6.2+i*.4,2.55,1.8),cm(c,.5),(0,0,i*13),b=.05); 
    if n:
        for x in(-7.0,-1.6,5.2): pendant(x,'#ff8f5a',n); area((x,1.4,6.8),.9,210,'#ffc873',(x,2.8,3))
    else: [pendant(x,'#ff8f5a',n) for x in(-7.0,-1.6,5.2)]; area((.4,2.5,6.5),2,160,'#fff0c0',(-4,-1,0))
@scene
def education_day(): classroom(False); shoot('education',1,False)
@scene
def education_night(): classroom(True); shoot('education',1,True)

# ---- Medical: a clinic
def clinic(n):
    random.seed(5); shell('#d5efec' if not n else '#2c5566','#cfd9df' if not n else '#6f818f','#ffffff' if not n else '#7f97a5'); Wh=cm('#fbfdfe',.3,coat=.5); T=cm('#14b8b0',.4); St=cm('#c3ced8',.25,.9); G=lambda c,k:cm(c,.4,0,k)
    box((24,.13,1.9),(0,3.86,.6),cm('#8fd6cf' if not n else '#1f4353',.7,coat=0),b=.02); box((24,.16,.09),(0,3.82,1.6),cm('#14b8b0',.4),b=.02)
    # curtain on its rail, far left
    tube([(-9,3.2,7.6),(-7.4,3.2,7.6),(-6.2,3.3,7.6)],.04,St)
    for i in range(12): cyl(.15,5.6,(-8.7+i*.21,3.25+.07*(i%2),4.7),cm('#6fd3cb' if not n else '#3f8f93',.85),b=.03,v=24)
    # monitor with a heartbeat, on an arm
    box((2.5,.16,1.65),(-4.55,3.45,6.55),cm('#26344a',.35),b=.08); box((2.3,.05,1.45),(-4.55,3.35,6.55),cm('#06131f',.15,coat=1),b=.03); line([(-5.6,3.3,6.6),(-5.1,3.3,6.6),(-4.95,3.3,6.75),(-4.8,3.3,6.6),(-4.7,3.3,6.6),(-4.6,3.3,6.4),(-4.45,3.3,7.12),(-4.3,3.3,6.2),(-4.2,3.3,6.6),(-3.95,3.3,6.6),(-3.8,3.3,6.72),(-3.65,3.3,6.6),(-3.5,3.3,6.6)],.024,G('#3dffb0',5)); text('72',(-3.95,3.3,6.95),.26,G('#3dffb0',4),font=False); box((.12,.5,.12),(-4.55,3.7,6.5),St)
    # eye chart
    box((1.5,.08,2.4),(-2.15,3.84,5.5),Wh,b=.04)
    for t,s,z in(('E',.62,6.05),('F P',.4,5.6),('T O Z',.28,5.25),('L P E D',.2,4.96),('P E C F D',.14,4.74),('N E X U S',.1,4.56)): text(t,(-2.15,3.78,z),s,cm('#17243a',.8),font=False,align='CENTER')
    window(.55,5.3,2.5,3.2,n,'#ffffff')
    # glass cabinet
    box((4.6,.9,4.3),(5.7,3.4,4.9),cm('#e9f4f6',.3),b=.06); box((4.3,.3,4.0),(5.7,2.9,4.9),cm('#a9dbe0' if not n else '#4b8894',.5),b=.03)
    for z in(3.0,4.3,5.6): box((4.3,.7,.08),(5.7,2.8,z),Wh,b=.02); [lathe(smoothpts([(.2,.62),(.24,.5),(.24,.05),(0,0)],5),(3.9+i*.55,2.75,z+.05),cm(random.choice(['#7fd8e8','#ffd08a','#ffb0b8','#b5e6a8','#e8eef4']),.2,coat=.7)) for i in range(7)]
    # worktop with sink
    box((24,1.5,.16),(0,2.95,1.35),cm('#ffffff',.2,coat=.6),b=.05)
    for x in range(-11,12,2): box((1.94,1.3,2.2),(x,3.05,.15),cm('#ffffff' if not n else '#8ba3b2',.4),b=.05); box((.7,.05,.06),(x,2.36,.95),T,b=.02)
    # torso model of the heart, jars, first-aid box, plant
    lathe(smoothpts([(.34,.1),(.34,0),(0,0)],3),(-6.75,2.6,1.43),cm('#26344a',.4)); cyl(.04,.4,(-6.75,2.6,1.7),St)
    H=cm('#ff5a6e',.25,coat=.8); o=ext(heartpts(.52),.42,(-6.75,2.6,2.45),H,b=.18); tube([(-6.8,2.6,2.75),(-6.85,2.55,3.1),(-6.6,2.5,3.2)],.07,cm('#ff8a98',.3)); tube([(-6.6,2.6,2.75),(-6.45,2.6,3.05)],.055,cm('#6a8dff',.3)) if False else None
    box((1.25,.7,.85),(-2.2,2.6,1.88),Wh,b=.12); box((.5,.04,.15),(-2.2,2.23,1.9),T,b=.02); box((.15,.05,.5),(-2.2,2.225,1.9),T,b=.02); tube([(-2.45,2.6,2.3),(-2.4,2.6,2.48),(-2.0,2.6,2.48),(-1.95,2.6,2.3)],.04,St)
    for i,c in enumerate(['#ffffff','#7fd8e8','#ffd08a']): lathe(smoothpts([(.0,.75),(.17,.75),(.2,.62),(.22,.05),(0,0)],4),(-3.95+i*.45,2.65,1.43),cm(c,.25,coat=.7)); cyl(.19,.12,(-3.95+i*.45,2.65,2.2),St,b=.03)
    plant(-1.1,2.7,1.43,'#14b8b0',.95); box((1.5,.12,1.2),(-7.55,3.8,0) ,Wh) if False else None
    for x in(-6.6,-1.4,4.6): box((2.6,.5,.12),(x,1.6,8.05),cm('#ffffff',.5,0,3.5 if not n else 7),b=.05)
    if n:
        for x in(-6.6,-1.4,4.6): area((x,1.4,7.6),1.6,190,'#d9fbff',(x,2.8,3))
@scene
def medical_day(): clinic(False); shoot('medical',0,False,.86)
@scene
def medical_night(): clinic(True); shoot('medical',0,True)

# ---- Legal: a law library
def lawbooks(x0,x1,y,z,h=1.15):
    x=x0; cs=['#7a1f22','#54301c','#1f3f33','#6b2a1a','#22314f','#8a5a22']; g=cm('#d9ae55',.3,.8); run=0
    while x<x1-.14:
        if run<=0: c=random.choice(cs); run=random.randint(4,8); w=random.uniform(.15,.2); hh=h*random.uniform(.86,1)
        run-=1; box((w*.95,.75,hh),(x+w/2,y,z+hh/2),cm(c,.45,coat=.4),b=.03); [box((w*.97,.76,.028),(x+w/2,y-.004,z+hh*k),g,b=.004) for k in(.16,.74,.84)]; x+=w
def scales(x,y,z,s=1):
    g=cm('#e0b04a',.22,.95); lathe(smoothpts([(.0,.34),(.07,.3),(.12,.2),(.42,.1),(.44,0),(0,0)],6),(x,y,z),g,sc=s); cyl(.05*s,1.7*s,(x,y,z+1.05*s),g); ball(.1*s,(x,y,z+1.95*s),g); tube([(x-.85*s,y,z+1.72*s),(x-.4*s,y,z+1.84*s),(x,y,z+1.8*s),(x+.4*s,y,z+1.84*s),(x+.85*s,y,z+1.72*s)],.035*s,g)
    for k in(-1,1):
        px=x+k*.85*s; [line([(px,y,z+1.72*s),(px+a*.18*s,y+b_*.12*s,z+1.3*s),(px+a*.36*s,y+b_*.24*s,z+.88*s)],.009*s,g) for a,b_ in((1,0),(-1,0),(0,-1))]; lathe(smoothpts([(.4,.12),(.3,.03),(0,0)],5),(px,y,z+.76*s),g,sc=s)
def library(n):
    random.seed(9); shell('#3f5a4a' if not n else '#24382f','#5b3420','#5e351e'); W=cm('#7c4526' if not n else '#6a3b20',.38,coat=.5); W2=cm('#935531' if not n else '#7a4526',.38,coat=.5); g=cm('#d9ae55',.25,.9)
    # panelling, bookcase bays between columns
    box((24,.3,2.6),(0,3.75,.35),W,b=.02)
    for x in range(-11,12,2): box((1.6,.12,1.7),(x,3.58,.5),W2,b=.07)
    for x0,x1 in((-8.7,-2.45),(2.7,8.8)):
        box((x1-x0,1.0,7.2),((x0+x1)/2,3.6,5.2),cm('#4a2715',.6),b=.02)
        for z in(1.75,3.3,4.85,6.4,7.95): box((x1-x0,1.15,.15),((x0+x1)/2,3.25,z),W2,b=.03)
        for z in(1.83,3.38,4.93,6.48):
            for a,b_ in(((x0+.15),(x0+x1)/2-.1),((x0+x1)/2+.1,x1-.15)): lawbooks(a,b_,3.25,z,1.22)
        for x in(x0,(x0+x1)/2,x1): box((.26,1.3,7.4),(x,3.2,5.1),W,b=.06); box((.42,1.42,.24),(x,3.15,8.0),W2,b=.05); box((.42,1.42,.3),(x,3.15,1.7),W2,b=.05); cyl(.05,5.4,(x,2.52,4.9),g,b=.01,v=20)
    window(.1,4.9,2.5,3.0,n,'#e9dcc0',arch=True)
    for k in(-1.75,1.95): [cyl(.14,5.2,(k+i*.2-.2,3.35,4.7),cm('#8c2430',.8),b=.05,v=24) for i in range(3)]
    # rail ladder and side table with the scales
    for k in(-.32,.32): box((.1,.1,6.6),(-7.55+k,1.95,4.0),W2,(-8,0,0),b=.03)
    for i in range(9): cyl(.045,.64,(-7.55,2.33-.098*(8-i)*.9+.0,1.0+i*.72),W2,(0,90,0),b=.01,v=20)
    box((2.3,1.1,.16),(-1.85,2.2,1.5),W2,b=.05); box((2.0,.8,2.5),(-1.85,2.3,.2),W,b=.05); scales(-1.95,2.1,1.58,1.0)
    for x in(-6.0,-1.2,4.8):
        cyl(.022,2.2,(x,1.5,8.4),g); tor(.55,.04,(x,1.5,7.3),g); [ (cyl(.05,.22,(x+.55*math.cos(R(a)),1.5+.55*math.sin(R(a)),7.42),cm('#fff6e0',.5)), ball(.1,(x+.55*math.cos(R(a)),1.5+.55*math.sin(R(a)),7.62),cm('#ffd98f',.5,0,18 if n else 7),(.7,.7,1.3))) for a in range(0,360,60)]
        area((x,1.3,7.2),1.0,230 if n else 90,'#ffbf6b',(x,3,3.5))
@scene
def legal_day(): library(False); shoot('legal',1,False,1.15)
@scene
def legal_night(): library(True); shoot('legal',1,True)

# ---- IT: a den of servers and screens
def rackcab(x,z0,w,h,n,cols):
    box((w,1.1,h),(x,3.35,z0+h/2),cm('#1a2233' if n else '#2b3750',.35,.3),b=.05); box((w-.2,.1,h-.2),(x,2.8,z0+h/2),cm('#0b101c',.3),b=.03); k=int((h-.4)/.34)
    for i in range(k):
        z=z0+.32+i*.34; box((w-.32,.08,.27),(x,2.75,z),cm('#25304a',.35,.4),b=.03)
        for j in range(int((w-.9)/.13)): cyl(.034,.02,(x-w/2+.35+j*.13,2.7,z+.0),cm('#0b101c',.5),(90,0,0),b=.002,v=12) if (i+j)%7 else None
        for j in range(4): box((.07,.03,.07),(x+w/2-.32-j*.13,2.7,z),cm(random.choice(cols),.4,0,random.choice([.3,4,6,6])),b=.015)
def codescreen(x,z,w,h,lines=9,y=3.3):
    box((w+.18,.14,h+.18),(x,y,z),cm('#141b2a',.3),b=.06); box((w,.05,h),(x,y-.07,z),cm('#081024',.15,0,.0,coat=1),b=.02); c=['#5df2ff','#ff7ad1','#ffd36a','#7dffb0','#a992ff','#cfe0ff']
    for i in range(lines):
        cx=x-w/2+.14+.16*random.choice([0,1,1,2]); zz=z+h/2-.17-i*(h-.28)/(lines-1 or 1)
        for _ in range(random.randint(1,4)):
            l=random.uniform(.14,.5)
            if cx+l>x+w/2-.1: break
            box((l,.02,.055),(cx+l/2,y-.11,zz),cm(random.choice(c),.4,0,3.2),b=.012); cx+=l+.08
def den(n):
    random.seed(21); shell('#7f95bd' if not n else '#1b2140','#3b4560' if not n else '#20263c','#2b3550'); K=cm('#1a2233',.35); cols=['#33e1ff','#4dff9a','#ffb52e','#ff4fae']
    # acoustic hexagons, some of them lamps
    for i in range(7):
        for j in range(3):
            x=-7.6+i*.93; z=6.35+j*.81+(.4 if i%2 else 0)
            if z>8.6: continue
            lit=(i*3+j*5)%6==0; c=random.choice(['#33e1ff','#8b5cff','#ff4fae']) if lit else random.choice(['#33416a','#3d4c78','#2a3658'] if n else ['#5f76a8','#6d85b8','#4f6596'])
            o=cyl(.5,.12,(x,3.8,z),cm(c,.6,0,(2.6 if n else 1.6) if lit else 0),(90,0,0),b=.05,v=6); o.rotation_euler=(R(90),R(30),0)
    rackcab(-7.3,-1,2.0,6.9,n,cols); codescreen(-4.5,4.9,2.7,1.7,9); codescreen(-4.5,3.0,2.7,1.5,7); rackcab(-1.95,-1,1.35,6.9,n,cols)
    # window on the city
    def city(x,z,w,h):
        r=random.Random(4); 
        for i in range(9): bw=w/9; bh=r.uniform(.25,.62)*h; bx=x-w/2+bw*(i+.5); box((bw*.92,.04,bh),(bx,3.84,z-h/2+bh/2),cm('#16224a' if n else '#8fb2dc',.8,0,.35 if n else .9),b=.005); [box((.07,.02,.09),(bx+r.uniform(-.09,.09),3.81,z-h/2+r.uniform(.1,.9)*bh),cm(r.choice(['#ffd98a','#8fe6ff']),.5,0,5),b=.005) for _ in range(9 if n else 0)]
    window(.75,5.2,3.0,3.2,n,'#27314a',view=city)
    rackcab(4.2,-1,2.2,7.6,n,cols); rackcab(6.6,-1,2.2,7.6,n,cols)
    for x,c in((-8.62,'#8b5cff'),(-6.12,'#33e1ff'),(-2.8,'#ff4fae'),(-1.1,'#33e1ff')): box((.07,.07,7.4),(x,2.95,3.6),cm(c,.4,0,7 if n else 4),b=.02)
    box((24,.08,.08),(0,3.7,8.35),cm('#8b5cff',.4,0,7 if n else 3),b=.02)
    # bench
    box((24,1.5,.14),(0,2.6,1.25),cm('#20293d',.3,coat=.6),b=.04); box((24,.05,.05),(0,1.84,1.2),cm('#33e1ff',.4,0,5),b=.015); box((24,1.2,2.2),(0,2.8,.1),cm('#2b3550' if n else '#4b5c84',.5),b=.03)
    for i in range(5): tube([(-3.3+i*.08,2.9,1.35),(-3.2+i*.05,2.7,1.9),(-2.9+i*.1,2.85,2.3)],.028,cm(cols[i%4],.5))
    plant(-6.0,2.3,1.32,'#ffb52e',.72,9,'#3fbf7a'); box((.55,.5,.75),(-2.95,2.2,1.7),K,b=.08); tor(.17,.022,(-2.95,1.94,1.7),cm('#ff4fae',.4,0,6),(90,0,0))
    if n: area((0,-6,8),7,300,'#6f8dff',(0,3,3.5)); area((-7,-1,5),2,260,'#8b5cff',(-6,3,4)); area((-1,-1,3),2,150,'#33e1ff',(-3,3,3)); area((6,-1,6),3,240,'#ff4fae',(5,3,4)); area((-4.4,1.5,4),1.2,60,'#9fdcff',(-4.4,-3,2))
@scene
def it_day(): den(False); shoot('it',0,False,.9)
@scene
def it_night(): den(True); shoot('it',0,True)

# ---- the desks in front of him. The same camera and edge as the lab's table, so that the page needs one layout.
def desk(w,top,front,panel,items,trim=None,coat=.5,rough=.42):
    random.seed(3); box((w,3.4,.26),(0,0,-.13),cm(top,rough,coat=coat),b=.06); box((w-.3,.12,2.6),(0,-1.45,-1.5),cm(front,.5),b=.03)
    for x in range(-int(w/2)+1,int(w/2),2): box((1.9,.06,2.0),(x,-1.53,-1.45),cm(panel,.5,coat=.3),b=.05)
    if trim: box((w,.06,.07),(0,-1.71,-.13),trim,b=.02)
    items(); world('#dcecff',.5); area((-5,-6,8),5,760,'#fff1da',(0,0,0)); area((7,-3,6),4,360,'#d8ecff',(0,0,0)); area((0,5,5),4,260,'#bfe2ff',(0,0,1))
def dshoot(name,m):
    if m: cam((0,-12.2,2.6),(0,0,.5),48,1000//(2 if QUICK else 1),560//(2 if QUICK else 1)); out(name+'-desk-m',14 if QUICK else 48,True)
    else: cam((0,-12.2,2.6),(0,0,.42),36,1920//(2 if QUICK else 1),640//(2 if QUICK else 1)); out(name+'-desk',14 if QUICK else 48,True)
def pencup(x,y,z,c,s=1):
    lathe([(.24,0),(.26,.6),(.22,.6),(.2,.05),(0,.05)],(x,y,z),cm(c,.4,coat=.6),sc=s)
    for i,(k,cc) in enumerate(((-.1,'#ffb52e'),(.02,'#ff5f6d'),(.12,'#28b6f6'),(.0,'#19c79a'))): a=k*70; cyl(.035*s,.85*s,(x+k*1.1*s,y+.05*(i%2),z+.62*s),cm(cc,.5),(0,a,0),b=.008,v=12); cyl(.035*s,.12*s,(x+k*1.1*s+math.sin(R(a))*.48*s,y+.05*(i%2),z+(.62+.47)*s),cm('#f1d7ae',.6),(0,a,0),r2=.006,b=0,v=12)
def e_items(m):
    def it():
        if m: globe(-3.55,.1,0,.95); pencup(-2.45,-.35,0,'#6aa6de',.95); stack(3.4,.1,0,['#ff5f6d','#28b6f6','#ffb52e'],[-6,5,-3],1.6,1.1); 
        else:
            globe(-5.35,.15,0,.92); pencup(-4.45,-.55,0,'#6aa6de',.8); stack(-1.7,.15,0,['#ff5f6d','#28b6f6','#ffb52e','#19c79a'],[6,-5,8,-3],1.5,1.1)
            bookat(.95,-.5,0,.85,1.05,.09,'#fff6e4',8); bookat(1.8,-.5,0,.85,1.05,.09,'#fff6e4',8); [cyl(.045,.36,(3.0+i*.34,-.7+.1*(i%2),.045),cm(c,.8),(0,90,20*i-15),b=.01) for i,c in enumerate(('#ffffff','#ffe27a','#ff9fb4'))]
            o=ext([(-.75,0),(.75,0),(-.75,1.05)],.05,(5.15,.1,.02),cm('#7fd0ff',.15,coat=.8),(-68,0,14),b=.01); bookat(5.2,-.35,.05,1.5,.95,.15,'#8b5cf6',-10)
    return it
def m_items(m):
    Wh=cm('#ffffff',.25,coat=.7); T=cm('#14b8b0',.35); St=cm('#c3ced8',.22,.95); Dk=cm('#1d2b3f',.35)
    def clip(x,y,r): bookat(x,y,0,1.15,1.35,.05,'#14b8b0',r); box((1.0,1.15,.02),(x,y-.04,.065),cm('#ffffff',.7),(0,0,r),b=.004); box((.42,.14,.09),(x-.0*math.sin(R(r)),y+.58,.09),St,(0,0,r),b=.03); [box((.72,.03,.006),(x,y+.32-i*.17,.08),cm('#9db4c4' if i else '#14b8b0',.7),(0,0,r),b=.002) for i in range(5)]
    def heart(x,y,s): cyl(.3*s,.09*s,(x,y,.045*s),Dk); cyl(.035*s,.3*s,(x,y,.22*s),St); ext(heartpts(.44*s),.36*s,(x,y,.82*s),cm('#ff5a6e',.22,coat=.9),b=.16*s)
    def steth(x,y): 
        tube([(x-.7,y+.2,.06),(x-.4,y-.25,.06),(x+.1,y-.3,.06),(x+.45,y,.06),(x+.2,y+.35,.06),(x-.2,y+.3,.06),(x-.25,y+.05,.1),(x+.25,y-.02,.1),(x+.95,y-.25,.06)],.045,Dk); cyl(.2,.09,(x+1.0,y-.28,.05),St,b=.03); cyl(.14,.03,(x+1.0,y-.28,.105),T,b=.01); 
    def it():
        if m: heart(-3.6,.1,1.0); lathe(smoothpts([(.0,.7),(.17,.7),(.2,.58),(.22,.05),(0,0)],4),(-2.6,-.3,0),Wh); plant(3.7,.2,0,'#14b8b0',.75); clip(2.4,-.45,-10)
        else: heart(-5.4,.1,1.0); lathe(smoothpts([(.0,.7),(.17,.7),(.2,.58),(.22,.05),(0,0)],4),(-4.5,-.55,0),Wh); cyl(.18,.1,(-4.5,-.55,.73),T,b=.03); plant(-1.75,.25,0,'#14b8b0',.72); clip(.9,-.35,7); steth(3.0,-.35); box((1.35,.85,.6),(5.3,-.1,.3),Wh,b=.1); box((.44,.03,.13),(5.3,-.53,.32),T,b=.02); box((.13,.04,.44),(5.3,-.535,.32),T,b=.02); tube([(5.0,-.1,.6),(5.05,-.1,.78),(5.55,-.1,.78),(5.6,-.1,.6)],.035,St)
    return it
def l_items(m):
    g=cm('#e0b04a',.22,.95); W=cm('#6b3318',.3,coat=.8)
    def gavel(x,y,s=1): cyl(.42*s,.12*s,(x,y,.06*s),W,b=.04); tor(.38*s,.025*s,(x,y,.12*s),g); o=cyl(.2*s,.62*s,(x,y-.02,.34*s),W,(0,90,24),b=.05); [cyl(.212*s,.05*s,(x+k*.2*s*math.cos(R(24)),y-.02+k*.2*s*math.sin(R(24)),.34*s),g,(0,90,24),b=.01) for k in(-1,1)]; cyl(.05*s,1.3*s,(x+.3*s,y-.68*s,.3*s),W,(82,0,24),b=.02)
    def lamp(x,y,s=1): lathe(smoothpts([(.04,.3),(.1,.16),(.34,.08),(.36,0),(0,0)],5),(x,y,0),g,sc=s); cyl(.035*s,1.0*s,(x,y,.7*s),g); o=cyl(.28*s,1.15*s,(x,y-.05,1.25*s),cm('#1f8a5a',.15,0,.9,coat=1),(0,90,0),b=.06); o.scale=(1,.8,1); box((1.05*s,.3*s,.03),(x,y-.05,1.03*s),cm('#fff0c0',.5,0,5),b=.01); ball(.05*s,(x,y,1.55*s),g)
    def pile(x,y,r): 
        z=0
        for c,a in zip(['#7a1f22','#1f3f33','#54301c'],r): bookat(x,y,z,1.6,1.1,.3,c,a); [box((.012,1.0,.26),(x-.81*math.cos(R(a)),y-.81*math.sin(R(a)),z+.15),g,(0,0,a),b=.002)]; z+=.305
    def it():
        if m: lamp(-3.6,.1,.95); gavel(-2.5,-.25,.8); pile(3.3,.2,[5,-6,4])
        else: lamp(-5.35,.15,1.0); gavel(-4.3,-.45,.62); scales(-1.75,.2,0,.72); box((1.25,.95,.02),(1.0,-.45,.012),cm('#f4e9cf',.8),(0,0,6),b=.004); [box((.85,.025,.006),(1.0,-.12-i*.13,.026),cm('#6b5636',.8),(0,0,6),b=.002) for i in range(5)]; o=cyl(.04,.95,(1.75,-.5,.06),cm('#16202e',.25,coat=.8),(0,90,32),b=.012); cyl(.18,.3,(2.55,-.35,.15),cm('#1d2b4a',.1,coat=1),b=.05); cyl(.1,.1,(2.55,-.35,.34),g,b=.02); pile(5.15,0,[-8,5,-3])
    return it
def i_items(m):
    K=cm('#141b2a',.3); cy=cm('#33e1ff',.4,0,3); pk=cm('#ff4fae',.4,0,3)
    def keyb(x,y,w,r=0):
        n=int(w/.17); box((w+.1,.75,.09),(x,y,.045),K,(0,0,r),b=.04); cs=['#33e1ff','#8b5cff','#ff4fae','#4dff9a']
        for i in range(n):
            for j in range(4): dx=-w/2+.09+i*.17; dy=-.26+j*.17; box((.14,.14,.07),(x+dx*math.cos(R(r))-dy*math.sin(R(r)),y+dx*math.sin(R(r))+dy*math.cos(R(r)),.115),cm('#2c3854',.4) if (i*3+j)%5 else cm(cs[(i+j)%4],.4,0,1.2),(0,0,r),b=.025)
    def laptop(x,y,r): bookat(x,y,0,1.7,1.1,.07,'#5b6a8a',r,'#5b6a8a'); q=R(r); box((1.7,.06,1.1),(x-.62*math.sin(q),y+.62*math.cos(q),.6),cm('#5b6a8a',.3,.5),(-14,0,r),b=.03); box((1.56,.02,.96),(x-.575*math.sin(q),y+.575*math.cos(q),.6),cm('#0a1430',.2,coat=1),(-14,0,r),b=.01); [box((random.uniform(.3,1.0),.015,.05),(x-.35,y+.545+.02*i,.95-.14*i),cm(c,.4,0,3),(-14,0,r),b=.01) for i,c in enumerate(['#5df2ff','#ff7ad1','#ffd36a','#7dffb0','#a992ff'])]
    def mug(x,y,s=1): lathe([(.24,0),(.26,.55),(.22,.55),(.21,.06),(0,.06)],(x,y,0),cm('#ff8a2b',.3,coat=.8),sc=s); tor(.15*s,.04*s,(x+.3*s,y,.3*s),cm('#ff8a2b',.3,coat=.8),(90,0,0)); cyl(.21*s,.02,(x,y,.46*s),cm('#3a2115',.3))
    def phones(x,y): tor(.42,.05,(x,y+.1,.5),K,(80,0,0)); [ (cyl(.2,.14,(x+k*.42,y+.05,.24),K,(0,90,0),b=.05), tor(.14,.02,(x+k*.5,y+.05,.24),cy if k<0 else pk,(0,90,0))) for k in(-1,1)]
    def it():
        if m: laptop(-3.4,-.1,14); mug(-2.1,-.5,.85); phones(3.7,0); plant(2.6,-.2,0,'#8b5cff',.7,9,'#3fcf86')
        else: phones(-5.35,0); mug(-4.4,-.55,.8); plant(-1.75,.15,0,'#8b5cff',.72,9,'#3fcf86'); keyb(1.6,-.45,2.6,3); mug_=None; box((.36,.55,.14),(3.5,-.5,.07),K,(0,0,-8),b=.08); box((.04,.2,.03),(3.52,-.62,.14),cy,(0,0,-8),b=.01); laptop(5.1,-.35,-12)
    return it
DESKS={'education':('#d99a5b','#b4743e','#c6854a',e_items,None),'medical':('#f4f9fb','#dfeaef','#ffffff',m_items,('#14b8b0',0)),'legal':('#5e2d17','#45200f','#5a2b16',l_items,('#d9ae55',1)),'it':('#1d2538','#141b2b','#232d45',i_items,('#33e1ff',2))}
def mk(n,m):
    def f():
        t,fr,p,it,tr=DESKS[n]; T=None if not tr else cm(tr[0],.25,.95 if tr[1]==1 else 0,6 if tr[1]==2 else 0); desk(12 if m else 21,t,fr,p,it(m),T,.8 if n in('legal','medical') else .5,.25 if n in('legal','medical','it') else .42)
        if n=='legal': box((8 if not m else 6,1.7,.02),(0 if m else 1.2,-.35,.006),cm('#1f4a38',.6,coat=.2),b=.005)
        dshoot(n,m)
    f.__name__=f'{n}_desk'+('_m' if m else ''); return scene(f)
for _n in DESKS: mk(_n,False); mk(_n,True)
for k in ([a for a in sys.argv[1:] if not a.startswith('--')] or S): reset(); MATS.clear(); CM.clear(); S[k](); print('done',k,flush=True)
