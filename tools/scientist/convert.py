# rendered pictures -> public/scientist (jpg for backgrounds, webp with alpha for the parts in front)
import sys,os; from PIL import Image,ImageEnhance,ImageFilter
src,dst=sys.argv[1],sys.argv[2]
for f in sorted(os.listdir(src)):
    n,_=os.path.splitext(f)
    if n=='ship': continue
    im=Image.open(f'{src}/{f}')
    if n in('hull','seat','table','table-m','console','console-m'):
        im=im.convert('RGBA'); im.save(f'{dst}/{n}.webp',quality=84,alpha_quality=88,method=6)
    else:
        im=im.convert('RGB'); 
        if n=='lab-day': im=ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.16)).enhance(1.32)
        if n.startswith('lab'): im=im.filter(ImageFilter.GaussianBlur(im.width/900))   # out of focus behind him
        if im.width>1600: im=im.resize((1600,round(im.height*1600/im.width)),Image.LANCZOS)
        im.save(f'{dst}/{n}.jpg',quality=80,optimize=True,progressive=True)
