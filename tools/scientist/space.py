import numpy as np,cv2
W,H=1600,900
def tone(im,ex=1.0,bloom=.35):
    im=im*ex; b=np.maximum(im-.75,0); g=sum(cv2.GaussianBlur(b,(0,0),s) for s in(4,14,42))/3; im=im+bloom*3*g; im=1-np.exp(-im*1.25); return (np.clip(im,0,1)**(1/2.0)*255).astype(np.uint8)
def save(n,im): cv2.imwrite(f'tools/scientist/out/d-{n}.png',im)
for n,ex in(('blackhole',1.25),('sun',.95),('galaxy',1.15)): save(n,tone(np.fromfile('tools/scientist/out/'+n+'.raw',np.float32).reshape(H,W,3)[...,::-1],ex))
# the Earth: NASA's Blue Marble on a ball, seen over India
import glob
t=cv2.imread('tools/scientist/earth-blue-marble.jpg').astype(np.float32)/255; t=t**2.2; th,tw=t.shape[:2]; ss=2; yy,xx=np.mgrid[0:H*ss,0:W*ss].astype(np.float32); fx=(xx/ss-W*.235)/(H/2); fy=-(yy/ss-H*.47)/(H/2); R=.80; r2=(fx*fx+fy*fy)/(R*R); m=r2<1; nz=np.sqrt(np.clip(1-r2,0,1)); nx,ny=fx/R,fy/R
lat0,lon0=np.radians(17),np.radians(74); y1=ny*np.cos(lat0)+nz*np.sin(lat0); z1=-ny*np.sin(lat0)+nz*np.cos(lat0); lat=np.arcsin(np.clip(y1,-1,1)); lon=np.arctan2(nx,z1)+lon0
u=((lon/(2*np.pi)+.5)%1)*(tw-1); v=(.5-lat/np.pi)*(th-1); tex=cv2.remap(t,u.astype(np.float32),v.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
L=np.array([-.55,.42,.72]); L/=np.linalg.norm(L); d=np.clip(nx*L[0]+ny*L[1]+nz*L[2],0,1); water=(tex[...,0]>tex[...,2]*1.3); hz=nz*2; sp=np.clip(nx*L[0]+ny*L[1]+nz*L[2],0,1); hv=np.array([L[0],L[1],L[2]+1]); hv/=np.linalg.norm(hv); s=np.clip(nx*hv[0]+ny*hv[1]+nz*hv[2],0,1)**60*water*.5
rim=(1-nz)**2.6; c=tex*(d**.8*1.9+.02)[...,None]+s[...,None]+np.array([1.0,.55,.22])[None,None]*(rim*(d+.05)*1.5)[...,None]
rr=np.sqrt(r2); halo=np.exp(-np.clip(rr-1,0,9)*16)*(np.clip((nx*L[0]+ny*L[1])*.6+.55,0,1))*(~m); im=np.where(m[...,None],c,np.array([1.0,.5,.18])[None,None]*halo[...,None]*.9)
rng=np.random.default_rng(5); st=np.zeros((H*ss,W*ss),np.float32); k=1500; st[rng.integers(0,H*ss,k),rng.integers(0,W*ss,k)]=rng.random(k)**3*9; st=cv2.GaussianBlur(st,(0,0),1.1); im=im+(st*(rr>1.05))[...,None]*1.6; im=cv2.resize(im.astype(np.float32),(W,H),interpolation=cv2.INTER_AREA); save('earth',tone(im,1.15,.12))
