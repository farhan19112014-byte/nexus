# colour, glow and framing of the rendered places: the subject belongs on the left, where the board does not cover it
import sys,cv2,numpy as np
src,dst=sys.argv[1],sys.argv[2]; FLIP={'planet','volcano','cell','neurons'}
def bloom(im,t,k,s=(6,20,60)):
    b=np.maximum(im-t,0); return im+k*sum(cv2.GaussianBlur(b,(0,0),x) for x in s)
for n in sys.argv[3:]:
    im=cv2.imread(f'{src}/d-{n}.png').astype(np.float32)/255; h,w=im.shape[:2]
    if n in FLIP: im=im[:,::-1].copy()
    y=np.linspace(0,1,h,dtype=np.float32)[:,None,None]
    if n=='volcano':
        sky=(np.abs(im-im[int(h*.3),8]).sum(2)<.05).astype(np.float32); sky=cv2.GaussianBlur(sky,(0,0),1)[...,None]
        t=np.clip(y/.52,0,1); g=np.array([.10,.04,.13])*(1-t)+np.array([.10,.36,.98])*t; g=np.where(t>.6,g*(1-(t-.6)*.3)+np.array([.25,.6,1.])*(t-.6)*.5,g)
        r=np.random.default_rng(4); c=np.zeros((h,w),np.float32)
        for o in range(5): k=4*2**o; c+=cv2.resize(r.random((max(2,k//2),k)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)/2**(o+1)
        g=g*(.72+.62*np.clip(c[...,None]-.18,0,1)); im=im*(1-sky)+g*sky
        lava=np.clip((im[...,2]-.85)*8,0,1)*np.clip((im[...,1]-.35)*4,0,1)*(1-sky[...,0]); im=im*(1-lava[...,None])+np.array([.12,.55,1.3])*lava[...,None]; im=bloom(im,.8,1.1)
        im*=1+.35*np.clip((y-.5)*3,0,1)
    elif n in('forest','temple'):
        sky=((np.abs(im-im[int(h*.05),8]).sum(2)<(.09 if n=='forest' else .045))&(y[:,:,0]<.64)).astype(np.uint8); sky=cv2.morphologyEx(sky,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); sky=cv2.GaussianBlur(sky.astype(np.float32),(0,0),1)[...,None]
        t=np.clip(y/.62,0,1); im=(im*1.06)*(1-sky)+(np.array([.93,.66,.30])*(1-t)+np.array([.97,.91,.78])*t)*sky
    elif n=='ocean': im=im*(1.25-.55*y); im=bloom(im*1.12,.8,.4)
    elif n in('neurons','atoms','dna','circuit'): im=bloom(im*1.12,.5,.45)
    else: im=bloom(im*1.1,.82,.3)
    im=np.where(im>.8,1-.2*np.exp(-(im-.8)/.2),im); cv2.imwrite(f'{dst}/d-{n}.png',(np.clip(im,0,1)*255).astype(np.uint8))
