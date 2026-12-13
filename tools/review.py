from PIL import Image,ImageDraw
from pathlib import Path
import sys
start,limit,stride,w,n=map(int,sys.argv[1:6])
h=w*9//16
indices=range(start,limit,stride)
out=Image.new("RGB",(w*n,((len(indices)+n-1)//n)*h))
for j,i in enumerate(indices):
 f=Path('render/frames')/f'{i:05d}.png'
 if not f.exists():continue
 im=Image.open(f).convert('RGB').resize((w,h),Image.Resampling.BILINEAR)
 ImageDraw.Draw(im).text((3,2),f'{i/60:.2f}',fill="#fff",stroke_fill="#111",stroke_width=1)
 out.paste(im,(w*(j%n),h*(j//n)))
out.save("previews/review"+str(start)+".jpg",quality=91)
