"""Run after parse_archives.py with PyMuPDF 1.26.7. Only reviewed sections are imported."""
import json
import re
import unicodedata
from collections import Counter
from grade_finals import extract
from pathlib import Path
from hashlib import sha256


reviewed = json.loads(Path('tools/final-sources.json').read_text())
packs = []
areas = ['Философия', 'Право', 'Социология', 'Политика', 'Экономика']
social = 'Обществознание'


def document(name, index=0):
    raw = json.loads(Path('review', name+'.json').read_text())
    record = raw['records'][index]
    text = '\n'.join(record['pages'])
    text = re.sub('[ \t\u00a0]+', ' ', text)
    text = re.sub(' *\n+ *', '\n', text).strip()
    text = unicodedata.normalize('NFC', text.replace('\uf02d','–').replace('\uf0b7','•'))
    assert '�' not in text
    if name.startswith('old-'):
        assert reviewed[name] == [raw['url'],sha256(text.encode()).hexdigest()], name
    return raw['url'], text, record['file']


def flow(text):
    """Join PDF line wraps without flattening lists, quotes and paragraph breaks."""
    text = re.sub(r'(?<=\w)-\n(?=\w)', '-', text.strip())
    text = re.sub(r'(?m)^(\d+)\.(?=[А-ЯЁ])',r'\1. ',text)
    return re.sub(r'(?<![.!?»:])\n(?!\d+[.)]|[А-Яа-я]\)|[-–•]|Вопрос|Ответ|Образец|Критерии)', ' ', text)


def hse(year, grade):
    name = f'hse-{year}-{grade}'
    source, text, _ = document(name+'-tasks')
    key, keys, _ = document(name+'-keys')
    assert text.startswith(f'Обществознание {grade} класс') and '2 этап' in text
    text = re.sub(r'(?m)^\d+\nВсероссийская олимпиада школьников «Высшая проба».*\nОбществознание \d+ класс\n','',text)
    first, rest = re.split('(?m)^Ниже расположены 5 вопросов на знание/ ?понимание\\.',text,1)
    start = first.lower().index('ключевое понятие')
    intro = first[start:].strip().splitlines()
    count = 4 if year=='2425' and grade==11 else 3 if year=='2526' and grade==9 else 2
    reading = '\n'.join(intro[:count])+'\n\n'+flow('\n'.join(intro[count:]))
    heading = r'(?m)^Вопрос на (знание/понимание|рассуждение)\. (\w+) \((\d+) баллов\)\n'
    def split(body):
        headings = list(re.finditer(heading,body))
        assert len(headings)==10
        for i,m in enumerate(headings):
            end = headings[i+1].start() if i<9 else len(body)
            block = re.split(r'(?m)^(?:Ниже расположен|Вопросы на |Вопрос\. Резюме)',body[m.end():end])[0]
            yield m.groups(),block.strip()
    questions=[]
    for i,((heading1,q),(heading2,k)) in enumerate(zip(split(rest),split(keys))):
        assert heading1==heading2
        section,profile,points=heading1
        area = areas[i%5]
        assert profile==('Политология' if area=='Политика' else area)
        if year=='2526':
            repeated,k=k.split('Критерии:',1)
            normalize=lambda x:re.sub(r'\W','',x.lower().replace('ο','о'))
            from difflib import SequenceMatcher
            assert SequenceMatcher(None,normalize(q),normalize(repeated),autojunk=False).ratio()>.95
        assert 'балл' in k
        questions.append(dict(code=str(i+1),topic=area,section=f'Вопрос на {section} · {profile}',
                              prompt=flow(q),points=int(points),answerKey=flow(k),
                              step=0.5 if '0,5 балла' in k else 1))
    packs.append(dict(code=name,year='20'+year[:2]+'/'+year[2:],grade=f'{grade} класс',olympiad='Высшая проба',
                      subject=social,sourceUrl=source,answerUrl=key,reading=reading,questions=questions))


for year,grade in [('2526',9),('2526',11),('2425',9),('2425',10),('2425',11)]:
    hse(year,grade)

# St Petersburg publishes questions interleaved with answers. Pin the reviewed text
# before separating the ranges (1-based, inclusive); reject changes in the archive.
checksums=json.loads(Path('tools/spbu-checksums.json').read_text())

def spbu(year, profile, subject, grade='Без деления по классам'):
    name=f'spbu-202{year}_202{year+1}-{profile}'
    source,text,filename=document(name,0 if year==2 else 1)
    _,criteria,criteria_file=document(name,1 if year==2 else 0)
    assert 'Заключительный' in filename and 'Заключительный' in criteria_file
    assert sha256((text+criteria).encode()).hexdigest()==checksums[name]
    lines=['']+text.splitlines()
    if name=='spbu-2023_2024-social':
        lines[239]+=' способствуют росту.'
        lines[240]=lines[240].removeprefix('способствуют росту. ')
    lines=[line.replace('2529 лет','25–29 лет').replace('3035 лет','30–35 лет') for line in lines]
    def cut(a,b): return flow('\n'.join(lines[a:b+1]))
    questions=[]
    packs.append(dict(code=name,year=f'202{year}/2{year+1}',olympiad='Олимпиада СПбГУ',
                      subject=subject,grade=grade,sourceUrl=source,answerUrl=source,
                      filename=filename.split('/')[-1],questions=questions))
    if subject==social:
        scale=flow('\n'.join(criteria.splitlines()[11:18]))
        assert scale.startswith('Задания 1-го блока') and '80 баллам' in scale
        # Explicit column order for two tables with multiline headers in the PDF.
        if year==2:
            lines[351]=lines[351].replace('1. 1. Опишите','1. Опишите')
            lines[171:176]=['Возраст · низкий уровень интереса к политике · средний уровень интереса к политике · высокий уровень интереса к политике · затруднились ответить · Всего','','','','']
            lines[342:351]=['Полностью согласен 13,4 9,1 13,2','','Скорее согласен 45,5 27,6 38,3','Скорее не согласен 35,4 46,7 34,7','','Полностью не согласен 5,6 12,5 11','','Затрудняюсь ответить 0,1 4,2 2,8','']
        def add(variant,num,area,material,asks,answers):
            def collect(parts):
                return '\n\n'.join(cut(a,b) if a>0 else '\n'.join(filter(None,lines[-a:b+1])) for a,b in parts)
            prefix=f'Вариант {variant} · ' if year==3 else ''
            questions.append(dict(code=f'{variant}-{num}',topic=areas[area],points=8,step=2,
                section=f'{prefix}Задание {num}',reading=collect(material),prompt=collect(asks),
                answerKey=scale+'\n\n'+collect(answers)))
        return add
    if profile=='law':
        questions.append(dict(code='1-I',topic='Право',section='Вариант 1 · I. Юридический словарь',points=12,step=2,
            reading='\n'.join(lines[17:21]),prompt=cut(15,16),answerKey=cut(8,13)+'\n\n'+cut(22,36)))
    if profile=='soc':
        for v,start,answer,end in [(1,395,504,560),(2,1202,1281,1349)]:
            assert lines[answer].startswith('ОТВЕТЫ') and '16 баллов' in lines[start+2]
            questions.append(dict(code=f'{v}-VI',topic='Социология',section=f'Вариант {v} · Задание VI',points=16,
                reading=cut(start+3,answer-1),prompt=cut(start,start+1),answerKey=cut(answer+1,end)))
    if profile=='econ':
        scale='''0 — заимствования, ставящие под сомнение оригинальность работы, либо отсутствие понимания смысла проблемы. Ответ дальше не проверяется.
10 — полный правильный ответ с элементами творческого подхода и опорой на соответствующие понятия, теоретические положения, выводы.
7 — правильный ответ с ошибками и неточностями, не затронувшими сути ответа.
4 — неполный ответ с отдельными относящимися к теме, но не связанными между собой и с другими компонентами аргументами, понятиями и положениями.
2 — неполный и неточный ответ, аргументация на теоретическом уровне отсутствует или ответ содержит теоретические ошибки.'''
        for n,start,q,ans,end in [(1,295,305,307,327),(2,329,339,340,353)]:
            assert lines[ans].startswith('Ответ на Творческое')
            questions.append(dict(code=str(n),topic='Экономика',section=f'Творческое задание {n}',points=10,
                 allowedScores=[0,2,4,7,10],reading=cut(start,q-1),prompt=cut(q,ans-1),answerKey=scale+'\n\n'+cut(ans+1,end)))

# Context, questions and answers are kept separate, with all subquestions together.
add=spbu(3,'social',social)
add(1,1,0,[(9,19)],[(20,20),(25,26)],[(21,24),(27,36)])
add(1,2,4,[(38,43)],[(44,45)],[(46,77)])
add(1,3,3,[(79,89),(137,139),(-140,148)],[(90,91),(149,149)],[(92,136),(150,159)])
add(1,4,2,[(161,161),(179,197)],[(162,165),(198,200)],[(166,178),(201,211)])
add(1,5,1,[(213,215)],[(216,218),(227,228)],[(219,226),(229,232)])
add(1,6,4,[(234,239)],[(240,240)],[(241,250)])
add(1,7,3,[(252,257),(277,303)],[(258,259),(304,305)],[(260,276),(306,316)])
add(1,8,1,[(318,326)],[(327,327),(332,332)],[(328,331),(333,343)])
add(2,1,0,[(443,454)],[(455,458),(464,466)],[(459,463),(467,480)])
add(2,2,4,[(482,494)],[(495,495),(502,502)],[(496,501),(503,516)])
add(2,3,3,[(518,525),(-545,566)],[(526,528),(542,544),(567,567)],[(529,541),(568,583)])
add(2,4,2,[(585,599),(606,611)],[(600,601),(612,615)],[(602,605),(616,619)])
add(2,5,1,[(621,622)],[(623,623),(629,630)],[(624,628),(631,636)])
add(2,8,1,[(745,751)],[(752,755),(760,761)],[(756,759),(762,768)])
add(2,10,0,[(842,857)],[(858,859),(864,864),(878,878)],[(860,863),(865,877),(879,879)])
add=spbu(2,'social',social)
add(1,1,0,[(7,14),(37,44)],[(15,20),(45,48)],[(21,36),(49,54)])
add(1,3,3,[(116,121),(140,142),(162,168),(-169,181)],[(122,123),(143,144),(182,185)],[(124,139),(145,161),(186,194)])
add(1,7,3,[(261,266)],[(267,268),(309,310)],[(269,308),(311,314)])
add(1,9,2,[(336,339),(-340,350)],[(351,352),(357,358)],[(353,356),(359,360)])
add(1,10,0,[(362,375)],[(376,377),(383,384),(388,389)],[(378,382),(385,387),(390,391)])
spbu(3,'law','Право','7–9 классы')
spbu(3,'soc','Социология')
spbu(3,'econ','Экономика','10–11 классы')

counts=Counter(q['topic'] for p in packs for q in p['questions'])
assert counts==Counter({area:15 for area in areas}), counts
extract(document, flow, packs)
Path('data/listed-finals.js').write_text('// Generated by tools/build_listed.py\nconst LISTED_FINALS = '+json.dumps(packs,ensure_ascii=False,indent=2)+';\n')
