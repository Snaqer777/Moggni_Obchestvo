"""Reviewed sections of earlier university finals. Ranges refer to normalized PDF lines."""
import re


def extract(document, flow, packs):
    subjects = ['Философия','Социология','Политология','Экономика','Право']
    titles = ['философии','социологии','политологии','экономике','праву']

    def paper(year, grade, source, key, subject='Обществознание', **kwargs):
        nonlocal current
        current = dict(code=f'hse-{year}-{grade}', year=f'20{year[:2]}/{year[2:4]}',grade=f'{grade} класс',
                       olympiad='Высшая проба', subject=subject,sourceUrl=source,answerUrl=key,questions=[],**kwargs)
        packs.append(current)

    current=None
    def add(n, profile, section, prompt, criteria, points, reading=None, **kwargs):
        assert len(criteria)>30 and prompt.strip(),(current['code'],n)
        record=dict(code=str(n),topic='Политика' if profile=='Политология' else profile,
                    section=section,points=points,prompt=prompt,answerKey=criteria,**kwargs)
        if reading: record['reading']=reading
        current['questions'].append(record)

    def lines(text):
        return ['']+text.splitlines()

    def clean(rows):
        return flow('\n'.join(x for x in rows if not re.fullmatch(r'\d+|(?:\d+ )?(?:Межрегиональная|Всероссийская) олимпиада школьников .*Высшая проба.*|(?:Обществознание|Философия|Политология)(?: 2024\/2025)? [0-9-]+ классы?',x)))

    for grade,starts in [(9,[30,55,68,76,96,105,116,135,139,148]),
                         (10,[31,70,79,97,128,133,141,156,161,167]),
                         (11,[26,47,59,103,114,127,156,188,200,206])]:
        source,text,_=document(f'hse-2324-{grade}-tasks')
        key,criteria,_=document(f'hse-2324-{grade}-keys')
        paper('2324',grade,source,key)
        t,k=lines(text),lines(criteria)
        headers=[i for i,x in enumerate(t) if x.startswith(('Вопрос на ','Вопрос резюме'))]
        keys=[i for i,x in enumerate(k) if x.startswith(('Вопрос на ','Вопрос-резюме'))]
        assert len(headers)==len(keys)==11
        passages={}
        for i,start in enumerate(starts):
            profile=subjects[i%5]
            title=t[headers[i]].split(' (')[0]
            assert profile.lower() in t[headers[i]]
            j,= [j for j,a in enumerate(keys[:-1]) if k[a].startswith(title+' по '+titles[i%5])]
            points=5 if i<5 else 12
            assert f'{points} баллов' in k[keys[j]]
            body=clean(t[start:headers[i+1]])
            passage=clean(t[headers[i]+1:start])
            if body.startswith('Вновь обратитесь'): passage=passages[profile]
            passages[profile]=passage
            add(i+1,profile,f'№ {i+1} · {title} · {profile}',body,clean(k[keys[j]+1:keys[j+1]]),points,
                (t[21]+'\n\n'+passage).strip(),figure='households' if grade==9 and profile=='Экономика' else None)

    # The first six questions are embedded in the shared reading; retain the prose between them.
    for grade,ends in [(9,[60,87,111,132,145,166]),(10,[21,36,71,82,111,120]),(11,[41,54,65,80,102,118])]:
        source,text,_=document(f'hse-2223-{grade}-tasks')
        key,criteria,_=document(f'hse-2223-{grade}-keys')
        t,k=lines(text),lines(criteria)
        headers=[i for i,x in enumerate(t) if x.startswith(('Вопрос на ','Резюме ('))]
        keys=[i for i,x in enumerate(k) if x.startswith(('Вопрос на ','Вопрос Резюме'))]
        assert len(headers)==len(keys)==12
        reading=[clean(t[a+1:b]) for a,b in zip([13]+ends,headers[:6])]
        paper('2223',grade,source,key,reading='\n\n'.join([t[13]]+reading))
        for i,a in enumerate(headers[:-1]):
            title,area,points=re.fullmatch(r'(Вопрос на \w+) \((\w+)\) \((\d+) баллов\)',t[a]).groups()
            assert area in k[keys[i]].lower() and title in k[keys[i]]
            body=clean(t[a+1:ends[i]+1 if i<6 else headers[i+1]])
            rubric=clean(k[keys[i]:keys[i+1]])
            add(i+1,area.capitalize(),f'{title} · {area.capitalize()} · {i+1}',body,rubric,int(points))

    def older(index): return document('old-'+index)[:2]
    for grade in (9,10,11):
        idx=2*(grade-8)
        source,text=older(f'soc-21-{idx}')
        key,criteria=older(f'soc-21-{idx+1}')
        t,k=lines(text),lines(criteria)
        headers=[i for i,x in enumerate(t) if x.startswith('Вопрос ')]
        keys=[i for i,x in enumerate(k) if x.startswith('Вопрос ')]
        assert len(headers)==len(keys)==12
        paper('2122',grade,source,key,reading=clean(t[17:20])+'\n\n'+clean(t[20:headers[0]]))
        for i,a in enumerate(headers[:-1]):
            title,area,points=re.fullmatch(r'(Вопрос на \w+) \((\w+)\) \((\d+) баллов\)',t[a]).groups()
            assert k[keys[i]]==f'{title} ({area})'
            if grade==10 and i==1:
                # The organizer repeated exactly the same question as sociology №3.
                assert t[a+1:headers[i+1]]==t[headers[i+1]+1:headers[i+2]]
                continue
            rubric=clean(k[keys[i]+1:keys[i+1]])
            add(i+1,area,f'№ {i+1} · {title} · {area}',clean(t[a+1:headers[i+1]]),rubric,int(points),
                step=0.5 if '0,5' in rubric else 1)

    # The 2021 key resets question numbering for the second part of each grade.
    key,criteria=older('soc-20-1')
    k=lines(criteria)
    for grade,start,order in [(9,17,'24132241032'),(10,17,'04132204132'),(11,19,'04132301432')]:
        source,text=older(f'soc-20-{grade-7}')
        t=lines(text)
        headers=[i for i,x in enumerate(t) if re.fullmatch(r'Вопрос \d+',x)]
        keys=[i for i,x in enumerate(k) if i>k.index(f'{grade} класс') and x.startswith('Вопрос ')][:12]
        assert len(headers)==len(keys)==12
        paper('2021',grade,source,key,reading=clean(t[start:headers[0]-3]))
        if grade==11:
            current['reading']=current['reading'].replace('системного анализа','системного анализа\n[[system]]',1)
            assert '[[system]]' in current['reading']
        for i,topic in enumerate(order):
            assert k[keys[i]].startswith(f'Вопрос {i%6+1} (')
            profile=subjects[int(topic)]
            body=clean(t[headers[i]+1:headers[i+1]])
            rubric=clean(k[keys[i]+1:keys[i+1]])
            extra={}
            if grade==10 and i==3:
                body=clean(t[210:213])
                extra=dict(figure='trade',reading=current['reading']+'\n\n'+clean(t[193:210]))
            add(i+1,profile,f'Задание 1 · Вопрос {i+1} · {profile}',body,rubric,5 if i<6 else 15,
                step=0.5 if '2,5 балла' in rubric else 1,
                **extra)

    # Subject-specific law paper, part I: keys repeat the question before each solution.
    for grade in (9,10,11):
        idx=2*(grade-9)
        source,text=older(f'law-23-{idx}')
        key,criteria=older(f'law-23-{idx+1}')
        paper('2324-law',grade,source,key,'Право')
        def law_sections(s):
            s=re.sub(r'(?m)^Право \d+ класс\n','',s.split('Часть II')[0])
            return [clean(piece.splitlines()) for piece in re.split(r'Вопрос \d \(10 баллов\)',s)[1:]]
        prompts,answers=law_sections(text),law_sections(criteria)
        assert len(prompts)==len(answers)==4
        for n,(q,ktext) in enumerate(zip(prompts,answers),1):
            if ktext.startswith(q): ktext=ktext[len(q):].strip()
            add(n,'Право',f'Часть I · Вопрос {n}',q,ktext,10)

    for grade,index,split in [(9,0,38),(10,7,51),(11,8,58)]:
        source,text=older(f'soc-16-{index}')
        t=lines(text)
        headers=[i for i,x in enumerate(t) if x.startswith('Задание ')]
        for i,doc in enumerate([3,1]):
            key,criteria=older(f'soc-16-{doc}')
            k=lines(criteria)
            profile=['Социология','Политология'][i]
            paper(f'1617-{doc}',grade,source,key)
            end=k.index(f'{grade+1} класс') if grade<11 else len(k)
            rubric=clean(k[k.index(f'{grade} класс')+1:end])
            a,b=headers[i]+1,headers[i+1]
            add(i+1,profile,f'Задание {i+1} · {profile}',clean(t[a:split if i else b]),rubric,10,
                clean(t[split:b]) if i else None)

    source,text=older('soc-16-7')
    key,criteria=older('soc-16-4')
    t,k=lines(text),lines(criteria)
    paper('1617-4',10,source,key)
    assert 'Философия' in t[66] and 'Философы в баре' in k[115]
    add(3,'Философия','Задание 3 · Философия',clean(t[81:86]),clean(k[139:162]),10,clean(t[67:81]))

    key,criteria=older('soc-17-1')
    k=lines(criteria)
    for grade,answer,end in [(9,473,488),(10,438,465),(11,402,431)]:
        source,text=older(f'soc-17-{grade-6}')
        t=lines(text)
        headers=[i for i,x in enumerate(t) if x.startswith('Задание ')]
        paper('1718',grade,source,key)
        assert k[answer]=='Ответ:'
        add(4,'Социология','Задание 4 · Социология',clean(t[headers[3]+1:headers[4]]),clean(k[answer:end]),10)
        split,first,last={9:(37,121,148),10:(62,66,118),11:(30,4,63)}[grade]
        add(1,'Экономика','Задание 1 · Экономика',clean(t[split:headers[1]]),clean(k[first:last]),10,
            clean(t[headers[0]+1:split]))
        if grade==9:
            add(5,'Философия','Задание 5 · Философия',clean(t[126:132]),clean(k[673:700]),10,clean(t[118:126]))

    # 2019: keep the two official grade ranges. Short questions are embedded
    # in the reading. The long questions and the short ones have separate numbering.
    for idx,grade in [(0,'8–9'),(2,'10–11')]:
        source,text=older(f'soc-18-{idx}')
        key,criteria=older(f'soc-18-{idx+1}')
        t,k=lines(text),lines(criteria)
        if idx==0:
            start=59
            spans=[(123,124),(142,144),(171,174),(188,190),(224,225)]
            long_keys=[3,56,115,161,212,309]
            short_keys=[372,388,400,424,440,len(k)]
            order='3-123'
            scales=[[0,1,3,5],None,[0,1,3,5],[0,2,3,5],[0,1,3,5]]
        else:
            start=63
            spans=[(68,69),(123,125),(174,175),(204,206),(212,214)]
            long_keys=[3,64,133,193,253,374]
            short_keys=[426,449,465,490,528,len(k)]
            order='22430'
            scales=[None,None,None,[0,1,2,3,5],[0,2,3,5]]
        prose=[]
        for a,b in spans:
            assert 'Вопрос на понимание' in t[a]
            prose.append(clean(t[start:a]))
            start=b+1
        prose.append(clean(t[start:]))
        paper('1819',grade,source,key,reading='\n\n'.join(prose))
        current['grade']=f'{grade} классы'
        caption='Индекс уязвимости стран мира к изменениям климата 2009/2010' if idx else 'http://www.iqcomparisonsite.com/iqtable.aspx)'
        assert caption in current['reading']
        current['reading']=current['reading'].replace(caption,caption+'\n'+('[[climate]]' if idx else '[[iq]]'))
        headers=[i for i,x in enumerate(t) if re.match(r'^[1-6]\) «',x)]
        assert len(headers)==6
        for i,topic in enumerate('03214'):
            assert k[long_keys[i]].startswith(str(i+1)+'.')
            if i==4 and idx: continue  # omit case with ambiguous partial-credit totals
            add(f'long-{i+1}',subjects[int(topic)],f'Большой вопрос {i+1}',
                clean(t[8:10])+'\n'+clean(t[headers[i]:headers[i+1]]),clean(k[long_keys[i]:long_keys[i+1]]),15)
        for i,(a,b) in enumerate(spans):
            if order[i]=='-': continue  # statistical calculation, not an open response
            assert k[short_keys[i]].startswith(f'{i+1}. Вопрос на понимание')
            add(f'short-{i+1}',subjects[int(order[i])],f'Вопрос на понимание {i+1}',clean(t[a:b+1]),
                clean(k[short_keys[i]:short_keys[i+1]]),5,allowedScores=scales[i])

    # Interleaved readings, captions, graphs and questions in the 2020 final.
    for idx,grade,ranges,captions,order in [
        (0,'8–9',[(57,58),(64,65),(92,93),(139,140),(179,181),(185,187)],[56,178],'320411'),
        (2,'10',[(31,33),(62,64),(153,155),(171,172),(221,222),(232,233)],[27,58,220,231],'--4222'),
        (4,'11',[(46,49),(59,60),(96,98),(141,143),(157,159),(178,179)],[16,45,95,140,156],'1-3-34')]:
        source,text=older(f'soc-19-{idx}')
        key,criteria=older(f'soc-19-{idx+1}')
        t,k=lines(text),lines(criteria)
        big=[i for i,x in enumerate(t) if re.match(r'Задание \d \(',x)]
        keys=[i for i,x in enumerate(k) if re.match(r'(Вопрос на понимание|Задание) \d \(максимум',x)]
        assert len(keys)==12 and len(big)==6
        excluded={n for a,b in ranges for n in range(a,b+1)}
        prose=[]
        for i in range(12,big[0]-2):
            if i not in excluded: prose.append(t[i])
            if i in captions: prose.append(f'[[19-{idx}-{captions.index(i)}]]')
        paper('1920',grade,source,key,reading=clean(prose))
        if idx==0: current['grade']='8–9 классы'
        for i,topic in enumerate(order+'12430'):
            if topic=='-' or (idx==0 and i==6): continue  # no drawings, estimates or mismatched quotation
            if i<6:
                a,b=ranges[i]
                title=f'Вопрос на понимание {i+1}'
                q=clean(t[a:b+1])
            else:
                a,b=big[i-6:i-4]
                title=f'Задание {i-5}'
                q=clean(t[big[0]-2:big[0]])+'\n'+clean(t[a:b])
                assert subjects[int(topic)].lower() in t[a].lower()
            rubric=clean(k[keys[i]+1:keys[i+1]])
            assert k[keys[i]].startswith(title)
            add(i+1,subjects[int(topic)],title,q,rubric,5 if i<6 else 15,
                step=0.5 if re.search(r'\d,5 бал',rubric) else 1)

    # 2016 marking booklet, answers are grouped by discipline rather than grade.
    key,criteria=older('soc-15-2')
    k=lines(criteria)
    for grade,parts in [
        (9,[(2,62,65,54,62,185,217),(3,66,70,70,77,377,410),(4,104,109,78,104,493,504)]),
        (10,[(3,78,80,68,78,425,440),(4,97,102,84,97,507,530)]),
        (11,[(2,50,52,28,50,266,322),(3,61,65,53,61,453,477),(4,76,79,66,76,533,570)])]:
        source,text=older(f'soc-15-{grade-6}')
        t=lines(text)
        paper('1516',grade,source,key)
        for n,a,b,c,d,e,f in parts:
            rubric=clean(x for x in k[e:f] if not x.startswith('«Высшая проба», обществознание') and x not in subjects)
            add(n,{2:'Право',3:'Политология',4:'Социология'}[n],f'Задание {n}',clean(t[a:b]),rubric,10,clean(t[c:d]))

    # Philosophy and political science have separate final papers and keys.
    for idx,grade,ethics,logic in [(0,9,57,84),(2,10,62,94),(4,11,60,101)]:
        source,text=older(f'phil-23-{idx}')
        key,criteria=older(f'phil-23-{idx+1}')
        paper('2324-phil',grade,source,key,'Философия')
        t,k=lines(text),lines(criteria)
        heads=[i for i,x in enumerate(t) if re.match(r'Задание [123] \(',x)]+[len(t)]
        keys=[i for i,x in enumerate(k) if re.match(r'Задание [123]\.',x)]+[len(k)]
        assert len(heads)==len(keys)==4
        for i,split in enumerate([None,ethics,logic]):
            a,b=heads[i:i+2]
            title=t[a].split('). ')[-1].rstrip('.')
            rubric=clean(k[keys[i]:keys[i+1]])
            q=clean(t[split:b]) if split else t[a]
            add(i+1,'Философия',f'Задание {i+1} · {title}',q,rubric,50 if i==0 else 25,
                clean(t[a+1:split or b]))

    for idx,grade,splits in [(0,'9–10',[(44,None),(110,122),(134,153)]),(2,'11',[(39,None),(105,113),(125,168)])]:
        source,text=older(f'polit-24-{idx}')
        key,criteria=older(f'polit-24-{idx+1}')
        paper('2425-polit',grade,source,key,'Политология')
        if idx==0: current['grade']='9–10 классы'
        t,k=lines(text),lines(criteria)
        heads=[i for i,x in enumerate(t) if re.match(r'Задание \d',x)]+[len(t)]
        keys=[i for i,x in enumerate(k) if re.match(r'ЗАДАНИЕ \d',x)]+[len(k)]
        assert len(heads)==len(keys)==6
        for i,(a,b) in zip([0,3,4],splits):
            q=clean(t[heads[i]:a])
            if b: q+='\n'+clean(t[b:heads[i+1]])
            add(i+1,'Политология',f'Задание {i+1}',q,clean(k[keys[i]+1:keys[i+1]]),20 if i==4 else 10,
                clean(t[a:b or heads[i+1]]))

    # The archive links the same essay rubric for these three seasons.
    # The limits apply to groups, not the sum of individual descriptors.
    essay='''Если тема не понята автором или проинтерпретирована совершенно неправильно (грубо проигнорировано объективное содержание и логическая структура выбранного высказывания, не учтены сопровождающие его наводящие вопросы), остальные критерии при проверке данной работы не учитываются.
1. Уровень понимания и раскрытия темы — не более 14.
1.1. Полнота раскрытия темы (наличие адекватных и аргументированных ответов на все поставленные вопросы) — 8.
1.2. Глубина раскрытия темы: выделение различных аспектов и уровней проблемы, наличие различных подходов к ее решению — 6.
1.3. Понимание идейных истоков проблемы и исторического контекста — 3.
1.4. Соотнесение темы с контекстом современности — 3.
2. Владение теоретическим и фактическим материалом по теме* — не более 13.
2.1. Адекватное применение концептуального аппарата (корректное использование обществоведческих понятий, терминов, классификаций, относящихся к теме) — 5.
2.2. Знание основных теоретических подходов к решению обсуждаемой проблемы и ее отдельных аспектов, наличие ссылок на взгляды известных исследователей по данной теме — 7.
2.3. Наличие и релевантность эмпирического материала теоретическим подходам, применяемым в эссе — 5.
3. Эрудиция* — 4.
4. Логическая корректность (на уровне отдельных смысловых блоков)* — 5. Обоснованность, непротиворечивость и последовательность рассуждений, отсутствие пробелов в аргументации и неоправданных отступлений, методологическая грамотность.
5. Творческий подход — не более 8.
5.1. Оригинальность и глубина мышления — 3.
5.2. Выявление широких и неожиданных взаимосвязей, в том числе междисциплинарного характера — 5.
5.3. Наличие рефлексии по поводу собственного подхода, осознание его теоретических и методологических границ — 4.
6. Навык организации академического текста, культура письма — не более 6.
6.1. Структурированность текста в соответствии с нормами академического письма, наличие в тексте сквозного смысла (ставится в случае наличия в тексте нескольких смысловых линий) — 4.
6.2. Вывод адекватно резюмирует основные положения, обоснованные в тексте — 3.
6.3. Грамотность, стиль, выразительность языка — 2.
Итого 50.
* Не учитывается в случае нерелевантности (в том числе, в случае смешения теоретического уровня анализа проблемы с житейским, подмены фактофиксирующих тезисов субъективными оценочными суждениями, доказательных примеров иллюстрациями и т.п.)'''
    for season,key_index,ranges in [('1516',1,[(21,25,32),(20,24,30),(122,131,136)]),
                                    ('1617',6,[(8,9,11),(8,10,14),(8,10,14)]),
                                    ('1718',2,[(9,14,16),(9,11,13),(144,150,152)])]:
        key,criteria=older(f'soc-{season[:2]}-{key_index}')
        assert criteria==older('soc-15-1')[1] and 'Итого 50' in criteria
        for grade,(a,b,end) in enumerate(ranges,9):
            idx=[0,7,8][grade-9] if season=='1617' else grade-6
            source,text=older(f'soc-{season[:2]}-{idx}')
            t=lines(text)
            paper(season+'-essay',grade,source,key)
            number=2 if season=='1516' else 1
            if season=='1617' and grade==9:
                t[b-1],t[b]=t[b-1]+' реализацией концепции социального прогресса.',t[b].split('прогресса. ')[1]
            if season=='1617' and grade==10:
                t[b-1],t[b]=t[b-1].removesuffix(' Какова'),'Какова '+t[b]
            add(number,'Социология',f'Эссе · Тема {number}',clean(t[b:end+1]),essay,50,clean(t[a:b]))

    for year,grade in [('2022_2023','10–11'),('2023_2024','8–9')]:
        name=f'spbu-{year}-econ'
        source,text,filename=document(name,1)
        _,criteria,_=document(name,0)
        assert 'Заключительный' in filename
        t=lines(text)
        current=dict(code=f'{name}-creative',grade=grade+' классы',year=year[:4]+'/'+year[-2:],subject='Экономика',
                     sourceUrl=source,answerUrl=source,filename=filename.split('/')[-1],olympiad='Олимпиада СПбГУ',questions=[])
        packs.append(current)
        if grade=='8–9':
            assert 'не менее шести' in criteria
            cases=[(74,83,88,96,12,2,'За каждый различный, не повторяющийся по сути эффект, который можно оценить количественно согласно заданию, — 2 балла, максимум 12 за шесть и более. Нет подходящих эффектов — 0.'),
                   (98,103,105,112,8,4,'8 — полный ответ с примером производства. 4 — пример производства без примеров количественных параметров. 0 — ответ неверен или отсутствует.')]
        else:
            assert 'не менее 10 характеристик' in criteria
            cases=[(111,122,127,140,8,2,'''0 — заимствования, ставящие под сомнение оригинальность работы, либо отсутствие понимания смысла проблемы. Ответ дальше не проверяется.
8 — полный правильный ответ с элементами творческого подхода и опорой на соответствующие понятия, теоретические положения, выводы.
6 — полный правильный ответ с ошибками и неточностями, не затронувшими сути ответа.
4 — правильный, но неполный ответ с отдельными относящимися к теме, но не связанными между собой и с другими компонентами аргументами, понятиями и положениями.
2 — неполный и неточный ответ без аргументации на теоретическом и эмпирическом уровнях или с теоретическими ошибками.'''),
                   (142,167,178,194,8,1,'''Баллы суммируются за правильно указанные характеристики согласно заданию.
Вопрос 1: 10 и более — 3 балла, 8–9 — 2, 6–7 — 1, 0–5 — 0.
Вопрос 2: 6 и более — 2 балла, 4–5 — 1, 0–3 — 0.
Вопрос 3: 8 и более — 3 балла, 7 — 2, 5–6 — 1, 0–4 — 0.''')]
        for n,(a,b,c,d,points,step,scale) in enumerate(cases,2):
            assert t[c].startswith(f'Ответ на Творческое задание {n}')
            add(n,'Экономика',f'Творческое задание {n}',clean(t[b:c]),scale+'\n\n'+clean(t[c+1:d+1]),points,clean(t[a:b]),step=step)
