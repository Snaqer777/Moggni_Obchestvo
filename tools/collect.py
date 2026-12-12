from parse_archives import *
import re,html
from urllib.parse import urljoin
Path('review').mkdir(exist_ok=True)
for slug in ['soc','law','philosophy','polit','econom','phil','pol','econ','politology']:
 try:
  url='https://olymp.hse.ru/mmo/tasks-'+slug
  data=urllib.request.urlopen(url,timeout=9).read().decode()
  data=re.sub(r'<a\b[^>]*?href="([^"]+)"[^>]*>',lambda m:' '+urljoin(url,m[1])+' ',data,flags=re.I)
  txt=' '.join(html.unescape(re.sub('<[^>]*>',' ',data)).split());matches=list(re.finditer('https://olymp.hse.ru/mirror/pubs/share/',txt));print(slug,len(matches))
  if matches:Path('review',slug+'.json').write_text(json.dumps(txt[matches[0].start()-350:matches[-1].end()+100],ensure_ascii=False))
 except Exception as e:print(e)
with ThreadPoolExecutor(max_workers=4) as pool:
 list(pool.map(parse,[(f'spbu-{y}-social',f'https://olympiada.spbu.ru/images/archive/{y}/social.zip') for y in ['2024_2025','2021_2022','2020_2021','2019_2020','2018_2019','2025_2026']]))
