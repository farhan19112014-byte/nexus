import numpy as np, cv2, zlib, struct, glob, os, sys
# index: 0 clear · 1-72 colour A · 73-144 colour B · 145-216 white and black parts · 217-255 soft edges (3 x 13)
OUT='public/art3d/'; os.makedirs(OUT,exist_ok=True); N=560; tot=0
def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
for f in sorted(x for x in glob.glob('tools/art3d/out/*.png') if '.id.' not in x):
    n=os.path.basename(f)[:-4].rstrip('_'); a=cv2.imread(f,-1).astype(np.float32)/65535; i=cv2.imread(f.replace('.png','.id.png'),-1).astype(np.float32)/65535
    al=a[...,3]; ys,xs=np.where(al>.02); x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1; w=max(x1-x0,y1-y0)+6; cx,cy=(x0+x1)//2,(y0+y1)//2; pad=w
    def crop(m): m=cv2.copyMakeBorder(m,pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0) if m.ndim==2 else np.dstack([cv2.copyMakeBorder(m[...,k],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0) for k in range(m.shape[2])]); return cv2.resize(m[cy-w//2+pad:cy-w//2+pad+w,cx-w//2+pad:cx-w//2+pad+w],(N,N),interpolation=cv2.INTER_AREA)
    P=crop(a[...,:3].mean(2)*al); A=np.clip(crop(al),0,1); I=crop(i[...,:3]*i[...,3:]); v=np.clip(P/np.maximum(A,1e-3),0,1); g=np.argmax(I[...,::-1],2)
    ix=1+g*72+np.clip(np.round(v*71),0,71).astype(int); e=217+g*13+np.clip(np.round(A*14)-1,0,12).astype(int); ix=np.where(A>.96,ix,np.where(A<.04,0,e)).astype(np.uint8)
    tr=bytes([0]+[255]*216+[round(255*(k+1)/14) for _ in range(3) for k in range(13)]); best=None
    for flt in(0,1,2):
        if flt==0: raw=b''.join(b'\0'+r.tobytes() for r in ix)
        elif flt==1: d=np.diff(ix.astype(int),axis=1,prepend=0).astype(np.uint8); raw=b''.join(b'\1'+r.tobytes() for r in d)
        else: d=np.diff(ix.astype(int),axis=0,prepend=0).astype(np.uint8); raw=b''.join(b'\2'+r.tobytes() for r in d)
        z=zlib.compress(raw,9); best=z if best is None or len(z)<len(best) else best
    # a neutral palette, so the file is an ordinary picture too
    pl=bytes(sum(([round(255*k/71)]*3 for _ in range(3) for k in range(72)),[0,0,0])+[150]*39*3)
    b=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',N,N,8,3,0,0,0))+chunk(b'PLTE',pl)+chunk(b'tRNS',tr)+chunk(b'IDAT',best)+chunk(b'IEND',b''); open(OUT+n+'.png','wb').write(b); tot+=len(b)
print(len(os.listdir(OUT)),'files',tot//1024,'KB')
