from parse_archives import *
import base64
for name in ['18-0','18-2','20-3','20-4','17-3']:
 url=json.loads(Path(f'review/old-soc-{name}.json').read_text())['url']
 images=[]
 with pymupdf.open(stream=urllib.request.urlopen(url).read(),filetype='pdf') as doc:
  for page in doc:
   for i in page.get_image_info():
    if i['width']>100: images.append((page.number,i['bbox'],page.get_pixmap(matrix=pymupdf.Matrix(2,2),clip=i['bbox']).tobytes()))
   if name=='20-4':
    for r in page.search_for('Нормативный'):
     images.append((page.number,[],page.get_pixmap(matrix=pymupdf.Matrix(2,2),clip=(0,r.y0-5,590,r.y1+25)).tobytes()))
 Path(f'review/images-{name}.json').write_text(json.dumps([(n,b,base64.b64encode(data).decode()) for n,b,data in images]))
