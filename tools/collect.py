from parse_archives import *
import base64
for idx in (0,2,4):
 url=json.loads(Path(f'review/old-soc-19-{idx}.json').read_text())['url']
 with pymupdf.open(stream=urllib.request.urlopen(url).read(),filetype='pdf') as doc:
  images=[]
  for page in doc:
   for i in page.get_image_info():
    if i['width']>100:
     pix=page.get_pixmap(matrix=pymupdf.Matrix(2,2),clip=i['bbox'])
     images.append((page.number,i['bbox'],base64.b64encode(pix.tobytes()).decode()))
  Path(f'review/images-19-{idx}.json').write_text(json.dumps(images))
