const HSE_FORMATS = HSE_BANK.formats;
const HSE_QUALIFYING = HSE_BANK.qualifying;
const HSE_FINALS = HSE_BANK.finals;
const HSE_TYPES = {all:'Все типы',multiple:'Несколько вариантов',short:'Краткий ответ',matching:'Соответствия',blanks:'Пропуски',manual:'Развёрнутый ответ'};

function hseSettings() {
  const saved = state.hse || {};
  return {stage:'final',grades:[9,10,11],formats:HSE_FORMATS.map(f=>f.id),year:'all',type:'all',status:'all',key:'all',...saved};
}
function hseGenerated() { return (store.imported || []).filter(t=>t.hse && t.aiGenerated); }
function hseTasks() { return [...HSE_QUALIFYING,...HSE_FINALS,...hseGenerated()]; }
function hseKeyAvailable(task) { return task.keyStatus==='official'||task.keyStatus==='derived'; }
function hseYearMatches(task,year) { return year==='all'||task.year===year||(task.archiveYears||[]).includes(year); }
function hseYears(tasks) { return [...new Set(tasks.flatMap(t=>[t.year,...(t.archiveYears||[])]))].sort((a,b)=>b.localeCompare(a)); }
function hseYearLabel(task,year) { return year!=='all'&&year!==task.year&&(task.archiveYears||[]).includes(year)?year:task.year; }
function hseEditionLabel(task,selectedYear) {
  if(task.edition==='demo') return selectedYear==='2021/22'?'Финал 2021/22 · повтор в демоверсии 2022/23':'Демоверсия 2022/23 · также 2021/22';
  if(task.edition==='final'&&task.year==='2022/23') return 'Реальный финал 2022/23';
  return '';
}
function hseReference(grade,format,id) {
  const list=HSE_FINALS.filter(t=>parseInt(t.grade)===Number(grade)&&t.format===format&&HSE_BANK.referenceEligible(t));
  if(id) return list.find(t=>t.id===id)||null;
  return [...list].sort((a,b)=>b.year.localeCompare(a.year)||Number(b.edition==='final')-Number(a.edition==='final'))[0]||null;
}
function hseRecommendation(grade) { return HSE_BANK.generationRecommendations?.[String(parseInt(grade))]||null; }
function hseRecommendationTopic(task) { return hseRecommendation(task.grade)?.topics.find(t=>t.id===task.recommendationTopic)?.title||''; }
function hseSelection() {
  const f=hseSettings(), query=String(state.search||'').trim().toLowerCase();
  const pool=f.stage==='qualifying'?HSE_QUALIFYING:f.stage==='generated'?hseGenerated():HSE_FINALS;
  return pool.filter(t=>{
    const attempt=store.attempts?.[t.id];
    if(!f.grades.includes(parseInt(t.grade)) || !hseYearMatches(t,f.year)) return false;
    if(f.stage!=='qualifying' && !f.formats.includes(t.format)) return false;
    if(f.stage==='qualifying' && f.type!=='all' && t.type!==f.type) return false;
    if(f.key==='official' && t.keyStatus!=='official') return false;
    if(f.key==='derived' && t.keyStatus!=='derived') return false;
    if(f.key==='general' && t.keyStatus!=='general') return false;
    if(f.key==='unavailable' && t.keyStatus!=='unavailable') return false;
    if(f.status==='new' && attempt) return false;
    if(f.status==='retry' && (!attempt || attempt.best===t.points)) return false;
    if(f.status==='correct' && attempt?.best!==t.points) return false;
    return !query || String(t.number||'')===query || [t.title,t.topic,t.subtopic,t.prompt,t.context,t.year,t.grade,...(t.archiveYears||[])].filter(Boolean).join(' ').toLowerCase().includes(query);
  });
}
function hseQueueFrom(list) {
  const unsolved=list.filter(t=>store.attempts?.[t.id]?.best!==t.points);
  return unsolved.length?unsolved:list;
}
function hseOptions(values,current) { return Object.entries(values).map(([value,label])=>`<option value="${safe(value)}" ${String(current)===value?'selected':''}>${safe(label)}</option>`).join(''); }
function hseKeyLabel(t) {
  if(t.aiGenerated) return 'Критерии ИИ · неофициально';
  if(t.keyStatus==='official') return t.stage==='final'?'Официальные критерии':'Официальный ключ';
  if(t.keyStatus==='derived') return `Ключ: демоверсия ${t.keySourceYear}`;
  if(t.keyStatus==='general') return 'Общие рекомендации · подробных критериев нет';
  return 'Ключ не опубликован';
}
function hseCard(t) {
  const attempt=store.attempts?.[t.id];
  const spec=HSE_FORMATS.find(f=>f.id===t.format),year=hseYearLabel(t,hseSettings().year),edition=hseEditionLabel(t,hseSettings().year);
  return `<article class="library-card hse-card" data-task="${safe(t.id)}"><div class="library-top"><span class="tag">${safe(t.grade)} · ${safe(year)}${t.number?` · № ${t.number}`:''}</span>${spec?`<span class="hse-format-tag">${safe(spec.short)}</span>`:''}${attempt?`<span class="solved-mark">✓ ${attempt.method==='ai'?'Оценка ИИ':attempt.method==='self'?'Самооценка':'Решено'} · ${pct(t)}%</span>`:''}</div><h3>${safe(t.title)}</h3><p>${safe(t.prompt.slice(0,145))}${t.prompt.length>145?'…':''}</p>${edition?`<span class="hse-card-edition">${safe(edition)}</span>`:''}<div class="hse-card-key ${hseKeyAvailable(t)?'available':''}">${safe(hseKeyLabel(t))}</div>${t.dataUnavailable?'<span class="hse-card-note">Таблица не воспроизведена · см. оригинал</span>':''}<div class="library-footer"><span>${t.stage==='qualifying'?taskTypeLabel(t):safe(t.subtopic||'Заключительный этап')}</span><span>${pointsLabel(t)} →</span></div></article>`;
}
function hseArchiveGrid(tasks,f) {
  return HSE_FORMATS.filter(spec=>f.formats.includes(spec.id)).map(spec=>{
    const list=tasks.filter(t=>t.format===spec.id).sort((a,b)=>b.year.localeCompare(a.year)||parseInt(a.grade)-parseInt(b.grade)||Number(b.edition==='final')-Number(a.edition==='final'));
    if(!list.length)return '';
    return `<section class="hse-format-group" aria-label="${safe(spec.name)}"><div class="hse-group-heading"><h2>${safe(spec.name)}</h2><span>${spec.points} баллов · ${list.length} ${list.length===1?'задание':'заданий'}</span></div><div class="library-grid">${list.map(hseCard).join('')}</div></section>`;
  }).join('');
}
function hseFormatButtons(f) {
  return `<div class="hse-formats" role="group" aria-label="Форматы заключительного этапа">${HSE_FORMATS.map(spec=>{
    const pool=f.stage==='generated'?hseGenerated():HSE_FINALS;
    const list=pool.filter(t=>t.format===spec.id && f.grades.includes(parseInt(t.grade)) && hseYearMatches(t,f.year));
    return `<button type="button" data-hse-format="${spec.id}" aria-pressed="${f.formats.includes(spec.id)}"><span>${safe(spec.short)} <small>${spec.points} баллов</small></span><strong>${safe(spec.name)}</strong><small>${list.length} ${f.stage==='generated'?'в тренировках':'в архиве'}</small></button>`;
  }).join('')}</div>`;
}
function renderHse() {
  const f=hseSettings(), tasks=hseSelection(), queue=hseQueueFrom(tasks);
  const base=f.stage==='qualifying'?HSE_QUALIFYING:f.stage==='generated'?hseGenerated():HSE_FINALS;
  const years=hseYears(base);
  const completed=base.filter(t=>store.attempts?.[t.id]?.best===t.points).length;
  const options=f.stage==='qualifying'?{all:'Любой ключ',official:'Официальный ключ',derived:'Ключ другого года',unavailable:'Ключ не опубликован'}:{all:'Любые критерии',official:'Официальные подробные критерии',general:'Только общие рекомендации'};
  return `<div class="content izumrud hse-section"><div class="page-heading"><div><img class="heading-pusheen" src="assets/pusheen-starry.png" alt="" loading="lazy"><div class="eyebrow">НИУ ВШЭ · ШКОЛЬНАЯ ОЛИМПИАДА · 9–11 КЛАССЫ</div><h1>Высшая проба · Социология</h1><p>Отборочные демоверсии, архив заключительного этапа и самостоятельная тренировка.</p></div><div class="heading-actions"><button class="soft-btn" data-hse-generate>✳ Задание ИИ по формату</button></div></div>
    <div class="hse-intro"><div><b>Заключительный этап</b><span>Четыре формата · 50 + 20 + 15 + 15 = 100 баллов</span></div><div><b>${HSE_QUALIFYING.length} вопросов · ${HSE_FINALS.length} архивных заданий</b><span>Официальные источники и критерии отделены от общих рекомендаций.</span></div></div>
    <div class="hse-tabs" role="group" aria-label="Этап"><button type="button" data-hse-stage="final" aria-pressed="${f.stage==='final'}">Заключительный этап</button><button type="button" data-hse-stage="qualifying" aria-pressed="${f.stage==='qualifying'}">Отборочный этап</button><button type="button" data-hse-stage="generated" aria-pressed="${f.stage==='generated'}">Мои задания ИИ${hseGenerated().length?` · ${hseGenerated().length}`:''}</button></div>
    <div class="hse-grade-row"><b>Классы</b><div role="group" aria-label="Выбор класса">${[9,10,11].map(g=>`<button type="button" data-hse-grade="${g}" aria-pressed="${f.grades.includes(g)}">${g} класс</button>`).join('')}</div><span>На максимум: ${completed} из ${base.length}</span></div>
    ${f.stage!=='qualifying'?hseFormatButtons(f):''}
    <div class="filter-row"><label class="search-box"><span>⌕</span><input id="task-search" placeholder="Поиск по тексту, теме, году или номеру" aria-label="Поиск по заданиям Высшей пробы" value="${safe(state.search)}"></label><select class="filter-select" data-hse-filter="year" aria-label="Год"><option value="all">Все годы</option>${hseOptions(Object.fromEntries(years.map(y=>[y,y])),f.year)}</select>${f.stage==='qualifying'?`<select class="filter-select" data-hse-filter="type" aria-label="Тип задания">${hseOptions(HSE_TYPES,f.type)}</select>`:''}<select class="filter-select" data-hse-filter="status" aria-label="Результат">${hseOptions({all:'Все задания',new:'Без попыток',retry:'С ошибками / не на максимум',correct:'На максимальный балл'},f.status)}</select>${f.stage!=='generated'?`<select class="filter-select" data-hse-filter="key" aria-label="Ключ или критерии">${hseOptions(options,f.key)}</select>`:''}<button class="soft-btn" data-hse-start ${tasks.length?'':'disabled'}>Тренировка · ${queue.length} →</button></div>
    <div class="iz-summary"><b>${f.stage==='qualifying'?'Демоверсии отборочного этапа':f.stage==='generated'?'Неофициальные задания, созданные ИИ':'Архив заключительного этапа'}</b><span aria-live="polite">Найдено: ${tasks.length}</span></div>
    ${f.stage==='final'?'<p class="hse-note">Подробные критерии показаны только там, где они опубликованы для данного задания. Общие рекомендации не заменяют ключ конкретного года.</p>':f.stage==='qualifying'?'<p class="hse-note">Автопроверка сравнивает полный набор ответов. Частичные баллы и штрафы не рассчитываются, если формула не опубликована.</p>':''}
    ${tasks.length?(f.stage==='final'?hseArchiveGrid(tasks,f):`<div class="library-grid">${tasks.map(hseCard).join('')}</div>`):`<div class="empty-state"><p>${f.stage==='generated'?'Пока нет заданий ИИ. Выбери класс и формат, чтобы создать первое.':'По этим условиям заданий нет.'}</p><button class="soft-btn" ${f.stage==='generated'?'data-hse-generate':'data-hse-reset'}>${f.stage==='generated'?'Создать задание ИИ':'Сбросить фильтры'}</button></div>`}
    <div class="archive-links hse-sources"><a href="${HSE_BANK.sources.archive}" target="_blank" rel="noopener noreferrer">Архив ВШЭ ↗</a><a href="${HSE_BANK.sources.materials}" target="_blank" rel="noopener noreferrer">Материалы для подготовки ↗</a><a href="${HSE_BANK.sources.collection}" target="_blank" rel="noopener noreferrer">Сборник 2020–2023 ↗</a>${hseRecommendation(10)?`<a href="${safe(hseRecommendation(10).url)}" target="_blank" rel="noopener noreferrer">Рекомендации для 10 класса · 2026/27 ↗</a>`:''}</div></div>`;
}
function bindHse() {
  const update=(patch)=>{state.hse={...hseSettings(),...patch};render();};
  root.querySelectorAll('[data-hse-stage]').forEach(b=>b.onclick=()=>{state.search='';update({stage:b.dataset.hseStage,year:'all',type:'all',status:'all',key:'all'});});
  root.querySelectorAll('[data-hse-grade]').forEach(b=>b.onclick=()=>{const g=Number(b.dataset.hseGrade),current=hseSettings().grades;if(current.includes(g)){if(current.length>1)update({grades:current.filter(x=>x!==g)});}else update({grades:[...current,g]});});
  root.querySelectorAll('[data-hse-format]').forEach(b=>b.onclick=()=>{const id=b.dataset.hseFormat,current=hseSettings().formats;if(current.includes(id)){if(current.length>1)update({formats:current.filter(x=>x!==id)});}else update({formats:[...current,id]});});
  root.querySelectorAll('[data-hse-filter]').forEach(el=>el.onchange=()=>update({[el.dataset.hseFilter]:el.value}));
  root.querySelector('[data-hse-reset]')?.addEventListener('click',()=>{state.search='';state.hse={};render();});
  root.querySelector('[data-hse-start]')?.addEventListener('click',()=>{activeQueue=shuffleTasks(hseQueueFrom(hseSelection())).map(t=>t.id);activeQueueIndex=0;if(activeQueue.length)openTask(activeQueue[0]);});
  root.querySelectorAll('[data-hse-generate]').forEach(b=>b.onclick=openHseGenerator);
}
function hseSourceLinks(t) {
  return `<div class="archive-links task-source-links"><span>${safe(t.sourceLabel)}</span>${t.sourceUrl?`<a href="${safe(t.sourceUrl)}" target="_blank" rel="noopener noreferrer">${t.sourceUrl===t.answerUrl?'Задание и ключ · PDF ↗':'Оригинал задания ↗'}</a>`:''}${t.answerUrl&&t.answerUrl!==t.sourceUrl?`<a href="${safe(t.answerUrl)}" target="_blank" rel="noopener noreferrer">${t.keyStatus==='derived'?`Ключ: демоверсия ${safe(t.keySourceYear)} ↗`:'Официальные критерии ↗'}</a>`:''}${t.exampleUrl?`<a href="${safe(t.exampleUrl)}" target="_blank" rel="noopener noreferrer">Примеры решений · не критерии ↗</a>`:''}${(t.archiveEditions||[]).map(e=>`<a href="${safe(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">${safe(e.year)} · задания ↗</a><a href="${safe(e.answerUrl)}" target="_blank" rel="noopener noreferrer">${safe(e.year)} · критерии ↗</a>`).join('')}${t.recommendationUrl?`<a href="${safe(t.recommendationUrl)}" target="_blank" rel="noopener noreferrer">${t.aiGenerated&&t.recommendationYear?`Рекомендации ВШЭ ${safe(t.recommendationYear)} · ${safe(t.grade)} ↗`:'Общие рекомендации ВШЭ ↗'}</a>`:''}</div>`;
}
function hseTaskNotice(t) {
  if(t.aiGenerated) return `<div class="hse-notice"><b>Неофициальное задание ИИ.</b> Критерии созданы по архивному образцу, не являются ключом ВШЭ. ${t.referenceUrl?`<a href="${safe(t.referenceUrl)}" target="_blank" rel="noopener noreferrer">Архивный образец ↗</a>`:''}${t.recommendationUrl&&hseRecommendationTopic(t)?`<div>Тема по рекомендациям ВШЭ ${safe(t.recommendationYear)}: ${safe(hseRecommendationTopic(t))}.</div>`:''}</div>`;
  if(t.keyStatus==='derived') return `<div class="hse-notice"><b>Ключ опубликован в демоверсии ${safe(t.keySourceYear)}.</b> Вопросы совпадают; варианты приведены в порядке ${safe(t.year)}. Это не ключ, опубликованный в исходном PDF ${safe(t.year)}.</div>`;
  if(t.keyStatus==='general') return `<div class="hse-notice"><b>Подробных критериев для этого задания не найдено.</b> ${t.exampleUrl?'В архиве есть примеры решений, но они не являются подробными критериями или универсальным ключом. ':''}Ниже — общие рекомендации ВШЭ, не детализированный ключ конкретного года. Оценка ИИ ориентировочная.</div>${t.dataUnavailable?'<div class="hse-notice"><b>Таблица не воспроизведена в доступной текстовой версии архива.</b> Для анализа откройте оригинальный PDF; в карточке не выдуманы числовые данные.</div>':''}`;
  if(t.keyStatus==='unavailable') return '<div class="hse-notice"><b>Ключ не опубликован.</b> Ответ можно сохранить, но баллы не начисляются и не выдумываются.</div>';
  if(t.archiveEditions?.length) return '<div class="hse-notice"><b>Задания 2021/22 и демоверсии 2022/23 совпадают.</b> Это одна карточка с общим прогрессом; оригиналы и критерии 2021/22 доступны ниже. Реальный финал 2022/23 добавлен отдельно.</div>';
  return '';
}
function hseTable(data) {
  if(!data?.headers?.length||!data?.rows?.length)return '';
  return `<div class="hse-table-wrap" tabindex="0" aria-label="Таблица данных; можно прокручивать"><table class="hse-table"><thead><tr>${data.headers.map(h=>`<th scope="col">${safe(h)}</th>`).join('')}</tr></thead><tbody>${data.rows.map(row=>`<tr>${row.map((v,i)=>i===0?`<th scope="row">${safe(v)}</th>`:`<td>${safe(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function hseObjectiveForm(t) {
  if(t.type==='matching'||t.type==='blanks') {
    const count=t.type==='matching'?t.items.length:(t.prompt.match(/\[\d+\]/g)||[]).length;
    const saved=store.listDrafts?.[t.id];
    const values=Array.isArray(saved)?saved:[];
    const indices=t.choices.map((_,i)=>i+1),shift=(Number(t.number)+parseInt(t.grade))%indices.length;
    const order=indices.slice(shift).concat(indices.slice(0,shift));
    if(t.number%2)order.reverse();
    return `<div class="hse-matches">${Array.from({length:count},(_,i)=>`<label>${t.type==='matching'?safe(t.items[i]):`Пропуск ${i+1}`}<select name="hse-match" aria-label="${t.type==='matching'?safe(t.items[i]):`Пропуск ${i+1}`}"><option value="">Выбери вариант</option>${order.map(j=>`<option value="${j}" ${values[i]===j?'selected':''}>${safe(t.choices[j-1])}</option>`).join('')}</select></label>`).join('')}</div>`;
  }
  return '';
}
function hseGeneratedTask(api,grade,format,reference) {
  const guide=hseRecommendation(grade),topic=guide?.topics.find(t=>t.id===api?.recommendationTopic);
  if(api?.format!==format || api?.points!==HSE_FORMATS.find(f=>f.id===format)?.points || !api.title || !api.prompt || !Array.isArray(api.rubric) || api.rubric.length!==reference.rubric.length || api.rubric.some((r,i)=>!Array.isArray(r)||r[0]!==reference.rubric[i][0]||typeof r[1]!=='string'||!r[1].trim()) || (format==='stats'&&(!api.data?.headers?.length||!api.data?.rows?.length)) || (guide&&api.recommendationTopic!=null&&!topic)) throw Error('ИИ вернул задание не в выбранном формате.');
  return {id:`hse-gen-${crypto.randomUUID()}`,hse:true,profile:'hse-sociology',aiGenerated:true,stage:'final',olympiad:'Высшая проба',grade:`${grade} класс`,year:'Тренировка ИИ',format,points:api.points,level:'Заключительный этап',topic:'Социология',subtopic:HSE_FORMATS.find(f=>f.id===format).name,title:api.title,prompt:api.prompt,context:api.context||'',data:api.data||null,rubric:api.rubric,keyStatus:'generated',referenceId:reference.id,referenceUrl:reference.sourceUrl,sourceLabel:`Неофициальное задание ИИ · ${grade} класс · ${HSE_FORMATS.find(f=>f.id===format).name}`,type:'manual',...(guide&&topic?{recommendationTopic:topic.id,recommendationYear:guide.year,recommendationUrl:guide.url}:{})};
}
let hseGenerationRequest=0;
function openHseGenerator() {
  const modal=document.getElementById('hse-generator-modal'),grade=modal.querySelector('[data-hse-gen-grade]'),format=modal.querySelector('[data-hse-gen-format]'),reference=modal.querySelector('[data-hse-gen-reference]'),message=modal.querySelector('[data-hse-gen-message]'),button=modal.querySelector('[data-hse-gen-submit]');
  const f=hseSettings();
  if(!grade.options.length)grade.innerHTML=hseOptions({'9':'9 класс','10':'10 класс','11':'11 класс'},f.grades.includes(10)?10:f.grades[0]);
  if(!format.options.length)format.innerHTML=hseOptions(Object.fromEntries(HSE_FORMATS.map(x=>[x.id,`${x.name} · ${x.points} баллов`])),f.formats.length===1?f.formats[0]:'essay');
  const describe=()=>{
    const list=HSE_FINALS.filter(t=>parseInt(t.grade)===Number(grade.value)&&t.format===format.value&&HSE_BANK.referenceEligible(t)).sort((a,b)=>b.year.localeCompare(a.year)||Number(b.edition==='final')-Number(a.edition==='final'));
    const prior=reference.value;
    reference.innerHTML=hseOptions(Object.fromEntries(list.map(t=>[t.id,`${t.year}${t.edition==='demo'?' · демоверсия, также 2021/22':t.edition==='final'&&t.year==='2022/23'?' · финал':''} · ${t.title}`])),list.some(t=>t.id===prior)?prior:list[0]?.id);
    const t=hseReference(grade.value,format.value,reference.value),guide=hseRecommendation(grade.value);
    modal.querySelector('[data-hse-gen-reference-info]').innerHTML=`${t?`<b>${safe(t.title)} · ${t.points} баллов</b><div class="archive-links"><a href="${safe(t.sourceUrl)}" target="_blank" rel="noopener noreferrer">Архивный образец ↗</a><a href="${safe(t.answerUrl)}" target="_blank" rel="noopener noreferrer">Официальные критерии ↗</a></div>`:''}${guide?`<div>Для 10 класса ИИ учитывает 13 тем и требования официальных рекомендаций ${safe(guide.year)}.</div><div class="archive-links"><a href="${safe(guide.url)}" target="_blank" rel="noopener noreferrer">Рекомендации ВШЭ для 10 класса · ${safe(guide.year)} ↗</a></div>`:''}`;
    button.disabled=!t;
  };
  const close=()=>{hseGenerationRequest++;modal.classList.add('hidden');button.disabled=false;grade.disabled=format.disabled=reference.disabled=false;document.querySelector('[data-hse-generate]')?.focus();};
  grade.onchange=describe;format.onchange=describe;reference.onchange=describe;
  modal.querySelector('[data-hse-gen-close]').onclick=close;
  modal.onclick=e=>{if(e.target===modal)close();};
  modal.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close();}};
  button.onclick=async()=>{
    const ref=hseReference(grade.value,format.value,reference.value);if(!ref)return;
    const req=++hseGenerationRequest;
    button.disabled=true;grade.disabled=format.disabled=reference.disabled=true;message.textContent=hseRecommendation(grade.value)?'ИИ составляет задание по рекомендациям ВШЭ для 10 класса и сверяет его с архивным образцом. При сбое или отклонении попробует ещё раз автоматически…':'ИИ составляет задание и сверяет его с архивным образцом. При сбое или отклонении попробует ещё раз автоматически…';
    try{
      const data=await callGemini({action:'generate',profile:'hse-sociology',grade:Number(grade.value),format:format.value,referenceId:ref.id});
      if(req!==hseGenerationRequest)return;
      const task=hseGeneratedTask(data.task,Number(grade.value),format.value,ref);
      if(hseGenerated().some(t=>t.prompt===task.prompt))throw Error('Такое задание уже есть. Попробуй ещё раз.');
      (store.imported ||= []).unshift(task);saveStore();modal.classList.add('hidden');state.hse={...hseSettings(),stage:'generated',grades:[Number(grade.value)],formats:[format.value],year:'all',status:'all',key:'all'};state.search='';render();openTask(task.id);
    }catch(error){if(req===hseGenerationRequest)message.textContent=error.message||'Генерация сейчас недоступна. Попробуй позже.';}
    finally{if(req===hseGenerationRequest){button.disabled=false;grade.disabled=format.disabled=reference.disabled=false;}}
  };
  describe();message.textContent='';modal.classList.remove('hidden');grade.focus();
}
