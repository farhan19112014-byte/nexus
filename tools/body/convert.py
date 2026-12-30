# rendered places -> public/body (jpg, slightly out of focus, a little brighter and more colourful; webp with alpha for the capsule)
import sys,os; from PIL import Image,ImageEnhance,ImageFilter
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True)
for f in sorted(os.listdir(src)):
    n,_=os.path.splitext(f); im=Image.open(f'{src}/{f}')
    if n in('dome','panel','panel-m'): im.convert('RGBA').save(f'{dst}/{n}.webp',quality=84,alpha_quality=88,method=6); continue
    im=ImageEnhance.Color(ImageEnhance.Brightness(im.convert('RGB')).enhance(1.24)).enhance(1.12); im.filter(ImageFilter.GaussianBlur(im.width/1500)).save(f'{dst}/{n}.jpg',quality=80,optimize=True,progressive=True)
