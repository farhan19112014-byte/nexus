# rendered places -> public/law (jpg: lamps glow, colours are warm; webp with alpha for the bench)
import sys,os; from PIL import Image,ImageEnhance,ImageFilter,ImageChops
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True)
def glow(im,k=.55,r=1/70):
    lights=im.point(lambda v:max(0,v-90)*1.5); a=lights.filter(ImageFilter.GaussianBlur(im.width*r)); b=lights.filter(ImageFilter.GaussianBlur(im.width*r*3)); return ImageChops.screen(ImageChops.screen(im,a.point(lambda v:v*k)),b.point(lambda v:v*k*.6))
for f in sorted(os.listdir(src)):
    n,_=os.path.splitext(f); im=Image.open(f'{src}/{f}')
    if n.startswith('desk'): im=im.convert('RGBA'); a=im.getchannel('A'); c=ImageEnhance.Color(glow(im.convert('RGB').point(lambda v:min(255,int(v*1.35))),.4)).enhance(1.35); c.putalpha(a); c.save(f'{dst}/{n}.webp',quality=84,alpha_quality=88,method=6); continue
    im=ImageEnhance.Color(im.convert('RGB')).enhance(1.45); im=glow(ImageEnhance.Brightness(im).enhance(1.12),.42); im.filter(ImageFilter.GaussianBlur(im.width/1700)).save(f'{dst}/{n}.jpg',quality=80,optimize=True,progressive=True)
