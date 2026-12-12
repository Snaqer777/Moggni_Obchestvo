import requests,fitz,bs4,os,json,re,concurrent.futures as cf,urllib.parse as u
os.makedirs('review',exist_ok=True)
def get(url):
 r=requests.get(url,timeout=20);r.raise_for_status();return r.content
def collect(it):
 name,links=it;data=[]
 for s in links:
  for url in dict.fromkeys([s.replace('xn--b1ayi3a.xn--l1afu.xn--p1ai','vos.olimpiada.ru'),s]):
   try:
    pdf=fitz.open(stream=get(url),filetype='pdf');data.append(['',url,[p.get_text() for p in pdf]]);break
   except Exception as e:print(name,e)
  else:data.append(['',s])
 with open('review/vos'+name+'.json','w') as f:json.dump(data,f,ensure_ascii=False)
with cf.ThreadPoolExecutor(6) as pool:list(pool.map(collect,[(n,x) for n,x in json.load(open('tools/vos-links.json')).items() if n in ['23f','25r']]))
