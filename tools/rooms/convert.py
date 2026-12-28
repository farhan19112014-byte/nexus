# rendered rooms -> public/rooms (jpg for the rooms, slightly out of focus; webp with alpha for the desks)
import sys,os; from PIL import Image,ImageEnhance,ImageFilter
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True)
for f in sorted(os.listdir(src)):
    n,_=os.path.splitext(f); im=Image.open(f'{src}/{f}')
    if 'desk' in n: im.convert('RGBA').save(f'{dst}/{n}.webp',quality=84,alpha_quality=88,method=6); continue
    im=im.convert('RGB')
    if n.endswith('day'): im=ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.1)).enhance(1.15)
    im.filter(ImageFilter.GaussianBlur(im.width/900)).save(f'{dst}/{n}.jpg',quality=80,optimize=True,progressive=True)
