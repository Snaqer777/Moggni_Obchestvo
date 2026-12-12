from parse_archives import *
import re,base64
from urllib.parse import quote
queue=[]
s=json.loads(Path('review/soc.json').read_text())
for year,block in re.findall(r'20(\d\d)/20\d\d учебный год (.*?)(?=20\d\d/20\d\d учебный год)',s):
 if 14<=int(year)<=20:
  for i,url in enumerate(re.findall(r'https://olymp.hse.ru/data/.*?\.pdf',block)):
   queue.append((f'old-soc-{year}-{i}',quote(url,safe=':/%')))
for i,num in enumerate([1016972030,1023232136,1016972038,1023232143,816234384,820494891,816234389,820494900]):queue.append((f'old-polit-24-{i}',f'https://olymp.hse.ru/mirror/pubs/share/{num}.pdf'))
with ThreadPoolExecutor(max_workers=5) as pool:list(pool.map(parse,queue))
with pymupdf.open(stream=urllib.request.urlopen('https://olymp.hse.ru/mirror/pubs/share/898001409').read(),filetype='pdf') as doc:
 page=doc[2];images=page.get_image_info();Path('review/chart.json').write_text(json.dumps([{'box':i['bbox'],'image':base64.b64encode(page.get_pixmap(matrix=pymupdf.Matrix(3,3),clip=i['bbox']).tobytes()).decode()} for i in images if i['width']>100]))
