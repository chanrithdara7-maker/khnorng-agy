from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import sys
name=sys.argv[1]
files=sorted(Path("previews").glob(name+"[0-9]*.jpg"))
if len(sys.argv)>4:files=files[int(sys.argv[4]):int(sys.argv[5])]
w=int(sys.argv[2]) if len(sys.argv)>2 else 400
h=w*9//16
n=int(sys.argv[3]) if len(sys.argv)>3 else 3
out=Image.new("RGB",(w*n,((len(files)+n-1)//n)*h))
for i,f in enumerate(files):
 im=Image.open(f).resize((w,h),Image.Resampling.LANCZOS)
 ImageDraw.Draw(im).text((3,2),f.stem[len(name):],fill="#fff",stroke_fill="#111",stroke_width=1)
 out.paste(im,(w*(i%n),h*(i//n)))
out.save("previews/"+name+"sheet.jpg",quality=92)
