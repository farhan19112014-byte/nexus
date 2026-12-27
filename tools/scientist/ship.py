# NEXUS's research ship seen from outside, from behind (take-off) and from the front (arrival); original design
import sys; W=sys.argv[1:] or ['ship_back','ship_front']; sys.argv=['x']
exec(open('tools/scientist/lab.py').read().split("if __name__")[0])
def craft():
    cream=cm('#f3ead8',.28,0,0,0,.8); navy=cm('#25355c',.32,.2,0,0,.6); teal=cm('#18a99c',.3,.1,0,0,.7); coral=cm('#ff6f4d',.32,0,0,0,.7); brass=cm('#d9a441',.25,.9); glow=cm('#35e6ff',.4,0,3); lamp=cm('#ffd98a',.4,0,5)
    ax=(-90,0,0)   # the axis points forward along +y
    lathe(smoothpts([(0,2.9),(.35,2.8),(.95,2.2),(1.32,1.2),(1.38,.2),(1.2,-1.0),(.86,-1.9),(.74,-2.1)],12),(0,0,0),cream,ax)
    lathe(smoothpts([(1.335,1.12),(1.4,.9),(1.41,.5),(1.395,.28)],6),(0,0,0),teal,ax); 
    for y in(1.14,.26,-1.05): tor({1.14:1.345,.26:1.4,-1.05:1.2}[y],.035,(0,y,0),brass,(90,0,0))
    # the glass dome he sits under, with a warm light inside
    ball(.86,(0,.95,.82),cm('#8fe0ff',.04,0,.12,0,1,.26),(1,1.3,.98)); ball(.55,(0,.8,.86),cm('#ffcf7a',.4,0,2.2),(1.2,1.5,.3)); tor(.86,.07,(0,.95,.86),brass,(0,0,0),(1.0,1.25,1)); ball(.3,(0,1.0,1.28),cm('#eef3fa',.3,0,0,0,.8),(1.15,.85,.85)); box((.44,.1,.28),(0,1.25,1.29),cm('#0a1a3a',.15),b=.08); 
    for x in(-.1,.1): box((.07,.03,.1),(x,1.31,1.3),glow,b=.02)
    # portholes
    for s in(-1,1):
        for y in(-.1,-.62): r=1.36 if y>-.3 else 1.3; cyl(.2,.1,(s*r*.985,y,.12),brass,(0,90,0),b=.03); cyl(.15,.12,(s*r*.99,y,.12),lamp,(0,90,0),b=.03)
    # three broad fins
    for a in(90,210,330):
        pts=[(1.0,-.7),(1.75,-1.35),(2.2,-2.35),(2.05,-2.6),(1.35,-2.25),(.75,-1.95)]; F=[(x,z) for x,z in smoothpts(pts+[pts[0]],6)]
        o=ext(F,.2,(0,0,0),coral,b=.07,smooth=True); o.rotation_mode='QUATERNION'
        from mathutils import Matrix
        o.rotation_quaternion=(Matrix.Rotation(R(-a),4,'Y')@Matrix.Rotation(R(-90),4,'X')).to_quaternion()
        d=(math.cos(R(a)),math.sin(R(a))); ball(.14,(2.16*d[0],-2.42,2.16*d[1]),lamp)
    # the ring engine
    tor(.78,.2,(0,-2.16,0),navy,(90,0,0)); tor(.6,.09,(0,-2.3,0),glow,(90,0,0)); cyl(.55,.1,(0,-2.16,0),cm('#8ff2ff',.4,0,4),(90,0,0))
    # two flasks full of fuel on arms
    for s,c in((-1,'#ff4fa8'),(1,'#7ad52c')):
        tube([(s*1.2,.1,-.35),(s*1.75,0,-.55),(s*2.02,-.05,-.55)],.1,navy)
        lathe(smoothpts([(.0,-.62),(.42,-.58),(.5,-.2),(.4,.18),(.17,.5),(.15,.78)],8),(s*2.25,-.1,-.55),cm('#dff5ff',.05,0,0,0,.9,.22),ax); lathe(smoothpts([(0,-.56),(.38,-.52),(.45,-.2),(.36,.14),(0,.16)],8),(s*2.25,-.1,-.55),cm(c,.15,0,.7,0,.6),ax); tor(.17,.05,(s*2.25,.66,-.55),brass,(90,0,0)); tor(.5,.045,(s*2.25,-.3,-.55),brass,(90,0,0))
def shot(name,camera,look,lens,key,rim):
    craft(); world('#5a74b8',.9); area(key,6,2100,'#fff0d8'); area(rim,5,1500,'#6fd0ff'); area((camera[0],camera[1],-6),6,520,'#9a86ff'); cam(camera,look,lens,1000,1000); out(name,56,True)
@scene
def ship_back(): shot('ship-back',(-8.2,-7.4,3.4),(0,-.15,.1),58,(-9,-3,8),(7,4,5))
@scene
def ship_front(): shot('ship-front',(-8.4,6.8,2.9),(0,-.1,.1),58,(-9,5,8),(7,-5,5))
for w in W: reset(); CM.clear(); MATS.clear(); S[w]()
