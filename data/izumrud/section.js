const IZUMRUD_TASKS = IZUMRUD_MODULES.flatMap(({name, tasks}, index) =>
  tasks.map(({page, prompt, options, answer}, position) => {
    const module = index + 1;
    const number = position + 1;
    const pdf = `data/izumrud/otbor-2021-22.pdf#page=${page}`;
    return {
      id: `izumrud-2122-${module}-${number}`, module, number,
      title: `Изумруд · ${name} · № ${number}`,
      olympiad: 'Изумруд', year: '2021/22', grade: '8–11 классы',
      level: 'Отборочный этап', topic: name, subtopic: `Модуль ${module}`,
      officialArchive: true, sourceUrl: pdf, answerUrl: pdf,
      sourceLabel: `Изумруд · 2021/22 · 8–11 классы · стр. ${page}`,
      practicePoint: true, points: 1,
      type: options ? 'multiple' : 'short', prompt, options, answer
    };
  })
);

function izumrudModules() {
  const saved = state.izumrud;
  if (!saved) return [1];
  if (Array.isArray(saved.modules)) return saved.modules;
  return saved.module ? [saved.module] : [1];
}

function izumrudSelection() {
  const {type = 'all', status = 'all'} = state.izumrud || {};
  const modules = izumrudModules();
  const query = state.search.trim().toLowerCase();
  return IZUMRUD_TASKS.filter(t => {
    const attempt = store.attempts[t.id];
    if (!modules.includes(t.module) || (type !== 'all' && t.type !== type)) return false;
    if (status === 'new' && attempt) return false;
    if (status === 'retry' && (!attempt || attempt.best === t.points)) return false;
    if (status === 'correct' && attempt?.best !== t.points) return false;
    return !query || String(t.number) === query || t.prompt.toLowerCase().includes(query);
  });
}

function izumrudQueueFrom(list) {
  const unsolved = list.filter(t => store.attempts[t.id]?.best !== t.points);
  return unsolved.length ? unsolved : list;
}

function renderIzumrud() {
  const {type = 'all', status = 'all'} = state.izumrud || {};
  const modules = izumrudModules();
  const tasks = izumrudSelection();
  const correct = list => list.filter(t => store.attempts[t.id]?.best === t.points).length;
  const choices = (values, current) => Object.entries(values).map(([value, text]) =>
    `<option value="${value}" ${current === value ? 'selected' : ''}>${text}</option>`).join('');
  return `<div class="content izumrud">
    <div class="page-heading"><div><img class="heading-pusheen" src="assets/pusheen-starry.png" alt="">
      <div class="eyebrow">Отборочный этап · 2021/22 · 8–11 классы</div>
      <h1>Изумруд</h1><p>Обществознание · За каждый верный ответ — 1 балл сайта. После проверки доступен разбор с ИИ.</p>
    </div></div>
    <div class="iz-summary"><b>Модули</b><span>Верно: ${correct(IZUMRUD_TASKS)} из ${IZUMRUD_TASKS.length}</span></div>
    <div class="iz-modules" role="group" aria-label="Выбор модуля">
      <button type="button" data-iz-all aria-pressed="${!modules.length || modules.length === IZUMRUD_MODULES.length}">
        <span>Все<small>${correct(IZUMRUD_TASKS)} / ${IZUMRUD_TASKS.length}</small></span><strong>Все модули</strong>
        <progress value="${correct(IZUMRUD_TASKS)}" max="${IZUMRUD_TASKS.length}" aria-label="Верно во всех модулях"></progress></button>
      ${IZUMRUD_MODULES.map(({name}, i) => {
        const list = IZUMRUD_TASKS.filter(t => t.module === i + 1);
        const score = correct(list);
        return `<button type="button" data-iz-module="${i+1}" aria-pressed="${modules.includes(i+1)}">
          <span>Модуль ${i+1}<small>${score} / ${list.length}</small></span><strong>${safe(name)}</strong>
          <progress value="${score}" max="${list.length}" aria-label="Верно в модуле ${i+1}"></progress></button>`;
      }).join('')}
    </div>
    <div class="filter-row">
      <label class="search-box"><span>⌕</span><input id="task-search" placeholder="Поиск в модуле по тексту или номеру" aria-label="Поиск в модуле" value="${safe(state.search)}"></label>
      <select class="filter-select" data-iz-filter="type" aria-label="Тип задания">${choices({all:'Все типы',short:'Краткий ответ',multiple:'Несколько вариантов'},type)}</select>
      <select class="filter-select" data-iz-filter="status" aria-label="Результат">${choices({all:'Все задания',new:'Без попыток',retry:'С ошибками',correct:'Решены верно'},status)}</select>
      <button class="soft-btn" data-iz-start ${tasks.length ? '' : 'disabled'}>Тренировка · ${izumrudQueueFrom(tasks).length} →</button>
    </div>
    <div class="iz-summary"><b>${modules.length===IZUMRUD_MODULES.length||!modules.length?'Все модули':modules.slice().sort((a,b)=>a-b).map(i=>safe(IZUMRUD_MODULES[i-1].name)).join(' · ')}</b><span aria-live="polite">Найдено: ${tasks.length}</span></div>
    ${tasks.length ? (typeof renderLibraryGridHtml === 'function' ? renderLibraryGridHtml(tasks) : `<div class="library-grid">${tasks.map(renderLibraryCard).join('')}</div>`) :
      '<div class="empty-state"><p>В этом модуле нет заданий по выбранным условиям.</p><button class="soft-btn" data-iz-reset>Сбросить фильтры</button></div>'}
  </div>`;
}

function bindIzumrud() {
  function setModules(modules) {
    state.izumrud = {...(state.izumrud || {}), modules};
    state.search = '';
    render();
  }
  root.querySelectorAll('[data-iz-module]').forEach(button => {
    button.onclick = () => {
      const n = Number(button.dataset.izModule);
      const current = izumrudModules();
      setModules(current.includes(n) ? current.filter(x => x !== n) : [...current, n]);
    };
  });
  root.querySelector('[data-iz-all]')?.addEventListener('click', () => setModules([]));
  root.querySelectorAll('[data-iz-filter]').forEach(select => {
    select.onchange = () => {
      state.izumrud = {...state.izumrud, [select.dataset.izFilter]:select.value};
      render();
    };
  });
  root.querySelector('[data-iz-reset]')?.addEventListener('click', () => { state.izumrud = {modules:[1], type:'all', status:'all'}; state.search = ''; render(); });
  root.querySelector('[data-iz-start]').onclick = () => {
    activeQueue = shuffleTasks(izumrudQueueFrom(izumrudSelection())).map(t => t.id);
    activeQueueIndex = 0;
    if (activeQueue.length) openTask(activeQueue[0]);
  };
}

function markIzumrudChoices(task, box) {
  for (const input of box.querySelectorAll('input[name="answer"]')) {
    const expected = task.answer.includes(Number(input.value));
    if (!expected && !input.checked) continue;
    const label = input.closest('label');
    const note = document.createElement('strong');
    note.className = 'iz-mark';
    note.textContent = !expected ? 'Лишний' : input.checked ? 'Верно' : 'Пропущен';
    label.classList.add(!expected ? 'iz-wrong' : input.checked ? 'iz-right' : 'iz-missed');
    label.append(note);
  }
}
