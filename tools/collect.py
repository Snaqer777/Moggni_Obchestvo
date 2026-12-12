import requests,fitz,bs4,os,json,re,concurrent.futures as cf,urllib.parse as u
os.makedirs('review',exist_ok=True)
def get(url):
 r=requests.get(url,timeout=20);r.raise_for_status();return r.content
def page(url):
 soup=bs4.BeautifulSoup(get(url),'html.parser');return [(a.get_text(' ',strip=True),u.urljoin(url,a['href'])) for a in soup.select('a[href]') if re.search(r'pdf|zip|\.doc|soci|общество',u.unquote(a['href']),re.I)]
def collect(it):
 name,url=it
 try:
  links=page(url)
  if name.isdigit():
   links=[(t,s) for t,s in links if s.startswith('https://vos.olimpiada.ru/') and '.pdf' in s.lower() and 'soci' in s.lower()];print(name,len(links),flush=True)
   for i,(t,s) in enumerate(links):
    if re.search('blank|form',s):continue
    try:
     pdf=fitz.open(stream=get(s),filetype='pdf');links[i]=(t,s,[p.get_text() for p in pdf])
    except Exception as e:print(name,i,e)
  with open('review/vos'+name+'.json','w') as f:json.dump(links,f,ensure_ascii=False)
 except Exception as e:print(name,e)
urls=[(str(y)+str(s),f'https://vos.olimpiada.ru/tasks?subject=soci&year={y}&stage={s}') for y in range(1,18) for s in (4,5)]
urls+=list(zip(['spb','ball','post','vid'],['https://olymp.academtalant.ru/socialscience','https://100ballnik.com/региональный-этап-2025-олимпиада-по-обще/','https://postupi.online/olimpiada/vsosh-vseros-vosh-vserossiyskaya-olimpiada-shkolnikov/zadanija/regionalnyj-etap-vseros/?fsubject=10&fschool=10','https://xn--l1afu.xn--p1ai/материалы/видеоразборы-всош-по-обществознанию/']))
with cf.ThreadPoolExecutor(5) as pool:list(pool.map(collect,urls))
