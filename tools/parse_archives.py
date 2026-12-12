"""Build a review set of task and marking-scheme pages; never publish unreviewed text."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
import json
import urllib.request
import pymupdf

# https://olymp.hse.ru/mmo/tasks-soc — grade: (tasks, marking scheme)
HSE = {
    '2526': {9:(1126881538,1141517063),11:(1126881656,1141517121)},
    '2425': {9:(1016961611,1028499213),10:(1016961653,1028499257),11:(1016961734,1028499278)},
    '2324': {9:(898001409,907063682),10:(898001436,907063690),11:(898001518,907063693)},
    '2223': {9:(816234039,821941434),10:(816234057,821941439),11:(816234105,821941500)},
}

def sources():
    for name,(url,_) in json.loads(Path('tools/final-sources.json').read_text()).items():
        yield name,url
    # https://olympiada.spbu.ru/arkhiv.html — archives of assignments, not participants' work
    for year in ['2023_2024','2022_2023']:
        for profile in ['social','soc','law','econ']:
            yield f'spbu-{year}-{profile}', f'https://olympiada.spbu.ru/images/archive/{year}/{profile}.zip'
    for year, grades in HSE.items():
        for grade, pair in grades.items():
            for kind, doc in zip(['tasks','keys'],pair):
                ext = '' if year=='2324' and kind=='tasks' else '.pdf'
                yield f'hse-{year}-{grade}-{kind}',f'https://olymp.hse.ru/mirror/pubs/share/{doc}{ext}'

def pages(data):
    with pymupdf.open(stream=data,filetype='pdf') as doc:
        return [page.get_text(sort=True) for page in doc]

def parse(source):
    name,url=source
    records=[]
    try:
        with urllib.request.urlopen(url,timeout=20) as response:
            data=response.read(50_000_000)
        if url.endswith('.zip'):
            with ZipFile(BytesIO(data)) as archive:
                if sum(i.file_size for i in archive.infolist())>150_000_000:
                    raise ValueError('large archive')
                for info in archive.infolist():
                    if not info.filename.lower().endswith('.pdf') or '__MACOSX' in info.filename: continue
                    filename=info.filename
                    if not info.flag_bits & 0x800:
                        filename=filename.encode('cp437').decode('cp866')
                    records.append(dict(file=filename,pages=pages(archive.read(info))))
        else:
            records.append(dict(file=name,pages=pages(data)))
    except Exception as err:
        print(name,str(err)[:120])
    Path('review',name+'.json').write_text(json.dumps(dict(url=url,records=records),ensure_ascii=False))
    print(name,len(records),sum(len(r['pages']) for r in records))

if __name__=='__main__':
    Path('review').mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(parse,sources()))
