# Renders -> the app's images. usage: python export.py <dir with the PNG renders>   (needs Pillow, numpy)
# Objects are cropped to one square size, and the shadow's faint edge is faded out
# so no box shows around it. desk-*.webp are drawn here from themes.js' DESK colours.
import json, os, subprocess, sys
import numpy as np
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); APP=os.path.join(HERE,'../../../app'); OUT=os.path.join(APP,'assets/art')
SRC=sys.argv[1]; os.makedirs(OUT,exist_ok=True)

def fade(im,edge):
    a=np.asarray(im.convert('RGBA')).astype(float); h,w=a.shape[:2]
    x=np.minimum(np.arange(w),np.arange(w)[::-1])/(w*edge); y=np.minimum(np.arange(h),np.arange(h)[::-1])/(h*edge)
    f=np.clip(np.minimum.outer(y,x),0,1); f=f*f*(3-2*f)
    al=a[...,3]; soft=np.clip((al-10)/245,0,1)*255*f   # shadow: drop the haze, fade at the edge
    a[...,3]=np.where(al>235,al,soft); return Image.fromarray(a.astype('uint8'))

for f in sorted(os.listdir(SRC)):
    name=f[:-4]
    if not f.endswith('.png'): continue
    im=Image.open(os.path.join(SRC,f)).convert('RGBA')
    if name.startswith('tag-'):
        x0,y0,x1,y1=im.getchannel('A').point(lambda v:255*(v>200)).getbbox()
        side=max(x1-x0,y1-y0)*1.34; cx,cy=(x0+x1)/2+side*.03,(y0+y1)/2+side*.02
        im=im.crop([round(v) for v in (cx-side/2,cy-side/2,cx+side/2,cy+side/2)]).resize((400,400),Image.LANCZOS)
        im=fade(im,.24)
    elif name in ('prints','done'): im=fade(im,.1).resize((770,630),Image.LANCZOS)
    im.save(os.path.join(OUT,name.replace('tag-','obj-')+'.webp'),quality=84,method=6)

desk=json.loads(subprocess.check_output(['node','--input-type=module','-e',
  'import(process.argv[1]).then(m=>console.log(JSON.stringify(m.DESK)))','file://'+os.path.abspath(os.path.join(APP,'src/collection/themes.js'))]))
rgb=lambda h: np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
W,H=540,1200; yy,xx=np.mgrid[0:H,0:W]; rng=np.random.default_rng(7)
for scheme,(hi,lo) in desk.items():
    # Light from the top left, falling off across the desk; a fine woven grain keeps
    # the slope from banding. Everything stays between the two DESK colours.
    k=np.clip(np.hypot(xx/W-.15,(yy/H-.05)*1.25)/1.35,0,1)
    weave=rng.normal(0,.02,(H,1))+rng.normal(0,.02,(1,W))+rng.normal(0,.05,(H,W))
    k=np.clip(k+weave,0,1)[...,None]
    Image.fromarray(np.round(rgb(hi)*(1-k)+rgb(lo)*k).astype('uint8')).save(os.path.join(OUT,f'desk-{scheme}.webp'),quality=90,method=6)
