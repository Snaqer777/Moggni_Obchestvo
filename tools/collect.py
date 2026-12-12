from parse_archives import *
import re,html
from urllib.parse import urljoin
Path('review').mkdir(exist_ok=True)
queue=[]
for slug in ['soc','polit','law','phil','ec']:
 try:
  url='https://olymp.hse.ru/mmo/tasks-'+slug
  data=urllib.request.urlopen(url,timeout=10).read().decode()
  data=re.sub(r'<a\b[^>]*?href="([^"]+)"[^>]*>',lambda m:' '+urljoin(url,m[1])+' ',data,flags=re.I)
  txt=' '.join(html.unescape(re.sub('<[^>]*>',' ',data)).split());txt=txt[txt.index('Организаторы 2025/2026'):][:25000];Path('review',slug+'.json').write_text(json.dumps(txt,ensure_ascii=False))
  for year,block in re.findall(r'20(\d\d)/20\d\d учебный год (.*?)(?=20\d\d/20\d\d учебный год)',txt):
   if not (slug=='soc' and 15<=int(year)<=21 or slug!='soc' and int(year)>=23): continue
   links=re.findall(r'https://olymp.hse.ru/(?:mirror/pubs/share/|data/)\S+',block)
   for i,link in enumerate(links[:12]):queue.append((f'old-{slug}-{year}-{i}',link))
 except Exception as e:print(e)
with ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(parse,queue))
