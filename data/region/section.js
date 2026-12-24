function regionalFilters() {
  const years=[...new Set(window.OFFICIAL_VARIANTS.map(v=>v.year))].sort().reverse();
  const select=(key,caption,options)=>`<label>${caption}<select data-paper-filter="${key}"><option value="">Все</option>${options.map(x=>`<option ${state[key]===x?'selected':''}>${x}</option>`).join('')}</select></label>`;
  return `<div class="paper-filters">${select('paperGrade','Класс',['9','10','11'])}${select('paperYear','Учебный год',years)}${select('paperTour','Тур',['I тур','II тур','Три части'])}</div>`;
}
function matchesRegionalFilters(v) {
  return (!state.paperGrade || v.grades==='9-11' || v.grade===`${state.paperGrade} класс`) &&
    (!state.paperYear || v.year===state.paperYear) && (!state.paperTour || v.tour===state.paperTour);
}
function paperCount(n) {
  return `${n} ${n===1?'задание':n<5?'задания':'заданий'}`;
}
function paperStartLabel(v) {
  const active=store.archiveVariantRuns?.[v.id]?.active;
  if (active?.status==='in_progress') return 'Продолжить вариант';
  return v.paper && active?.status==='completed'?'Посмотреть результат':'Начать вариант';
}

// A star is the jury's «да/нет» entry. In 2011/12 a whole block was
// scored on a three-point scale rather than one point per judgement.
function regionalObjective(task,answers) {
  const correct=task.fields.filter(f=>answers[f.id] && (f.key==='*' || answers[f.id]===(f.key==='+'?'да':'нет'))).length;
  return task.points===3 ? Math.max(0,Math.floor((correct-(task.fields.length===8?1:0))/2)) : correct;
}
function updateRegionalScore(v,run) {
  let score=0, pending=0, manual=0, auto=0;
  for (const t of v.tasks) {
    const mark=run.marks[t.id];
    if (!mark) { pending++; continue; }
    score+=mark.score;
    if (mark.method==='Самопроверка') manual+=mark.score;
    if (mark.method==='По ключу') auto+=mark.score;
  }
  run.result={score,max:v.maxPoints,pending,manual,auto,percent:pending?null:Math.round(100*score/v.maxPoints)};
  saveStore();
}
function regionalSummary(v,run) {
  const r=run.result;
  return `<section class="section-card paper-summary">
    <span class="eyebrow">${r.pending?'ПРОМЕЖУТОЧНЫЙ РЕЗУЛЬТАТ':'РЕЗУЛЬТАТ ПО ВАРИАНТУ'}</span>
    <h2>${r.score} / ${r.max} баллов${r.pending?` · осталось проверить: ${r.pending}`:` · ${r.percent}%`}</h2>
    <p>По ключу: ${r.auto} · ИИ: ${r.score-r.manual-r.auto} · Самопроверка: ${r.manual}</p>
    <p>Выбери номер для разбора. Оценку ИИ сверь с критериями жюри. При необходимости выставь балл самостоятельно.</p>
    ${r.pending?`<button type="button" class="primary-btn" data-batch>Проверить оставшиеся ответы с помощью ИИ</button>
      <p role="status" data-batch-status>Ответы будут отправлены в OpenAI по очереди. Переход к другому заданию остановит проверку.</p>`:''}
    <div class="full-task-controls"><a href="${v.keyUrl}" target="_blank" rel="noopener">Официальные критерии и ключ ↗</a>
    <button class="secondary-btn" data-restart>Перерешать вариант</button></div>
  </section>`;
}
// A previous attempt may contain one undivided answer. Never assign it
// to the first subquestion or discard it when another field is edited.
function regionalOpenFields(t,answers) {
  if (t.fields.length===1 || !answers[t.id]?.trim()) return t.fields;
  return [{id:t.id,label:'Ранее сохранённый общий ответ'},...t.fields];
}
function regionalFilled(task,answers) {
  return task.fields.filter(f=>answers[f.id]?.trim()).length || (answers[task.id]?.trim()?1:0);
}
function regionalAnswerText(t,answers) {
  if (t.fields.length===1) return answers[t.id]?.trim() || '';
  return regionalOpenFields(t,answers)
    .filter(f=>answers[f.id]?.trim())
    .map(f=>`${f.label}: ${answers[f.id].trim()}`).join('\n\n');
}
function regionalAnswer(t,run,done) {
  const mark=run.marks?.[t.id];
  if (t.fields[0].type==='objective') {
    return `<div class="paper-choices">${t.fields.map(f=>`<label class="full-answer-field"><span>${f.label}</span>
      <select name="${f.id}" ${done?'disabled':''}><option value="">—</option>${['да','нет'].map(x=>`<option ${run.answers[f.id]===x?'selected':''}>${x}</option>`).join('')}</select>
      ${done?`<span>Ключ: ${{'+':'да','-':'нет','*':'да / нет'}[f.key]}</span>`:''}</label>`).join('')}</div>`;
  }
  const fields=regionalOpenFields(t,run.answers);
  const split=t.fields.length>1;
  if (!done) return fields.map(f=>`<label class="full-answer-field">
    <span>${split && f.id!==t.id?'Подпункт '+f.label:f.label}</span>
    <textarea name="${f.id}" rows="${split?4:9}" placeholder="Запиши ответ и обоснование, если оно требуется">${safe(run.answers[f.id]||'')}</textarea>
  </label>`).join('');
  const legacyOnly=fields.length>t.fields.length && !t.fields.some(f=>run.answers[f.id]?.trim());
  const review=legacyOnly?fields.slice(0,1):fields;
  return `${review.map(f=>`<h3>${f.label}</h3><p class="paper-text">${safe(run.answers[f.id]?.trim()||'Нет ответа')}</p>`).join('')}
    ${mark?.credited?`<h3>Что засчитано</h3><p class="paper-text">${safe(mark.credited)}</p>
      <h3>Какие ошибки или неточности допущены</h3><p class="paper-text">${safe(mark.mistakes)}</p>
      <h3>Как сформулировать на максимальный балл</h3><p class="paper-text">${safe(mark.improved)}</p>`:''}
    ${regionalAnswerText(t,run.answers)?`<button type="button" class="primary-btn" data-grade>Проверить ответ с помощью ИИ</button>
      <p role="status" data-feedback>На проверку ИИ отправятся этот ответ, задания и критерии.</p>
      <div class="paper-tools"><label>Самопроверка · из ${t.points} <input data-score type="number" min="0" max="${t.points}" step="0.5" value="${mark?.score??''}"></label>
      <button type="button" data-manual>Сохранить балл</button></div>`:''}`;
}
function renderRegionalPaper(v) {
  const run=store.archiveVariantRuns[v.id].active, done=run.status==='completed';
  const i=run.currentTask,t=v.tasks[i],mark=run.marks?.[t.id];
  return `<div class="content full-variant-page"><button class="secondary-btn" data-full-back>← К вариантам</button>
    <div class="page-heading"><div><div class="eyebrow">${v.stage} ${v.year}</div><h1>${v.title}</h1>
    <p>${fullVariantDuration(v)}${v.maxPoints} баллов · Единый комплект ВсОШ (РФ)</p></div></div>
    ${done?regionalSummary(v,run):`<div class="progress-wrap"><div class="progress-label">Задание ${i+1} из ${v.tasks.length} · ответы сохраняются</div>
      <div class="progress-track"><div class="progress-fill" style="width:${(i+1)/v.tasks.length*100}%"></div></div></div>`}
    <form id="regional-form">
      <nav class="full-question-nav" aria-label="Перейти к заданию">${v.tasks.map((task,j)=>{
        const filled=regionalFilled(task,run.answers);
        const checked=done?run.marks[task.id]:null;
        return `<button type="button" data-go="${j}" class="${i===j?'is-current':''} ${done?(checked?'is-complete':'is-partial'):filled===task.fields.length?'is-complete':filled?'is-partial':''}" ${i===j?'aria-current="step"':''} title="${task.title}">${task.number}${done?` · ${checked?.score??'?'}/${task.points}`:''}</button>`;
      }).join('')}</nav>
      <section class="section-card full-task"><span class="eyebrow">${mark?`${mark.method} · ${mark.score} / `:''}${t.points} б.</span>
        <h2>${t.title}</h2>${v.alt?'<p>Темы II тура одинаковы для всех классов. Выбери бланк своего класса.</p>':''}
        ${regionalReader(v,t,done)}${regionalAnswer(t,run,done)}
        <div class="full-task-controls"><button type="button" class="secondary-btn" data-go="${i-1}" ${!i?'disabled':''}>Назад</button>
        ${i+1<v.tasks.length?`<button type="button" class="primary-btn" data-go="${i+1}">Следующее задание →</button>`:done?'':'<button class="primary-btn" type="submit">Завершить и проверить</button>'}</div>
      </section>
    </form></div>`;
}
async function gradeRegionalAnswer(v,run,task) {
  const result=await callGemini({action:'grade',paperId:v.id,questionId:task.id,userAnswer:regionalAnswerText(task,run.answers)});
  if (!Number.isFinite(result.score) || result.score<0 || result.score>task.points) throw new Error();
  return {...result,method:'ИИ'};
}

// Stop when leaving the result or on the first unavailable assessment.
// Each successful mark is saved separately so the next pass skips it.
async function gradeRegionalPending(v,run,form,button) {
  const pending=v.tasks.filter(t=>!run.marks[t.id]);
  const status=root.querySelector('[data-batch-status]');
  button.disabled=true;
  form.querySelectorAll('[data-grade],[data-manual]').forEach(b=>b.disabled=true);
  for (const task of pending) {
    status.textContent=`Проверяем: ${task.title}. Осталось: ${run.result.pending}.`;
    try {
      const mark=await gradeRegionalAnswer(v,run,task);
      if (!form.isConnected) return;
      run.marks[task.id]=mark;
      updateRegionalScore(v,run);
    } catch {
      if (!form.isConnected) return;
      run.currentTask=v.tasks.indexOf(task);
      render();
      root.querySelector('[data-batch-status]').textContent='Проверка приостановлена. Сохранённые баллы на месте. Попробуй ещё раз или сверь ответ с ключом ниже.';
      return;
    }
  }
  render();
}

function attachRegionalPaper(v) {
  const run=store.archiveVariantRuns[v.id].active, task=v.tasks[run.currentTask];
  const form=root.querySelector('#regional-form');
  attachRegionalReader(v,run);
  root.querySelector('[data-full-back]').onclick=()=>{
    state.fullVariantOpen=null;
    render();
    root.querySelector(`[data-open-full-variant="${v.id}"]`)?.closest('section').scrollIntoView();
  };
  form.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>{
    run.currentTask=Number(btn.dataset.go);
    saveStore(); render(); window.scrollTo(0,0);
  });
  form.onsubmit=e=>{
    e.preventDefault();
    if (run.status!=='in_progress') return;
    const missing=v.tasks.flatMap(t=>run.answers[t.id]?.trim()?[]:t.fields.filter(f=>!run.answers[f.id]?.trim()));
    if (missing.length && !confirm(`Не заполнено полей: ${missing.length}. Задания без ответов получат 0 баллов. Завершить?`)) return;
    run.status='completed'; run.completedAt=new Date().toISOString(); run.marks={};
    for (const t of v.tasks) {
      if (t.fields[0].type==='objective') run.marks[t.id]={method:'По ключу',score:regionalObjective(t,run.answers)};
      else if (!regionalAnswerText(t,run.answers)) run.marks[t.id]={method:'Нет ответа',score:0};
    }
    run.currentTask=0;
    updateRegionalScore(v,run); render(); window.scrollTo(0,0);
  };
  if (run.status==='in_progress') {
    form.oninput=e=>{
      if (!e.target.name) return;
      run.answers[e.target.name]=e.target.value;
      const count=regionalFilled(task,run.answers);
      const nav=form.querySelector('[aria-current]');
      nav.classList.toggle('is-complete',count===task.fields.length);
      nav.classList.toggle('is-partial',count>0 && count<task.fields.length);
      saveStore();
    };
    return;
  }
  root.querySelector('[data-restart]').onclick=()=>{beginFullVariant(v.id,true);window.scrollTo(0,0)};
  const batch=root.querySelector('[data-batch]');
  if (batch) batch.onclick=()=>gradeRegionalPending(v,run,form,batch);
  const grade=form.querySelector('[data-grade]');
  if (!grade) return;
  const manual=form.querySelector('[data-manual]'), feedback=form.querySelector('[data-feedback]');
  function record(mark) {
    run.marks[task.id]=mark;
    updateRegionalScore(v,run); render();
    root.querySelector('.paper-summary').scrollIntoView();
  }
  manual.onclick=()=>{
    const input=form.querySelector('[data-score]');
    if (!input.value || !input.reportValidity()) return toast(`Укажи балл от 0 до ${task.points}`);
    record({method:'Самопроверка',score:input.valueAsNumber});
  };
  grade.onclick=async()=>{
    if (batch) batch.disabled=true;
    grade.disabled=manual.disabled=true;
    feedback.textContent='ИИ сверяет ответ с ключами жюри…';
    try {
      const mark=await gradeRegionalAnswer(v,run,task);
      if (form.isConnected) record(mark);
    } catch {
      feedback.textContent='ИИ не смог проверить ответ. Сверь его с ключом выше и сохрани балл самостоятельно.';
      if (batch) batch.disabled=false;
      grade.disabled=manual.disabled=false;
    }
  };
}
