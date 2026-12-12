// Browser key only. Supabase Auth + Postgres RLS enforce access, not this screen.
(() => {
  const url = 'https://zcygarkyfsecilxcomdx.supabase.co';
  const apikey = 'sb_publishable_q8KzY8Sb7SV5bvmdEor-vA_Cw8BdhMH';
  const $ = selector => document.querySelector(selector);
  const form = $('#login-form');
  const fields = form.elements;
  const note = $('#login-note');
  const status = $('#cloud-status');
  const submit = $('#login-form button[type=submit]');
  const toggle = $('#login-switch');
  let client, member, registering = false, leaving = false;

  function auth(remember) {
    const storage = remember ? localStorage : sessionStorage;
    return new MoggSDK.AuthClient({url: url + '/auth/v1', headers: {apikey},
      storageKey: remember ? 'mogg-login' : 'mogg-tab', storage,
      detectSessionInUrl: false, persistSession: true, autoRefreshToken: true});
  }

  function problem(text) {
    note.textContent = text;
    form.hidden = true;
    $('#login-retry').hidden = false;
    $('#login-exit').hidden = !client;
  }
  $('#login-retry').onclick = () => location.reload();
  async function logout() {
    if (leaving) return;
    leaving = true;
    try { await client.signOut({scope:'local'}); } finally {
      sessionStorage.removeItem('mogg-tab');
      localStorage.removeItem('mogg-login');
      location.reload();
    }
  }
  $('#login-exit').onclick = logout;

  toggle.onclick = () => {
    registering = !registering;
    $('#login-form fieldset').hidden = $('#login-form fieldset').disabled = !registering;
    fields.password.autocomplete = registering ? 'new-password' : 'current-password';
    $('#login-heading').textContent = registering ? 'Новый аккаунт' : 'Добро пожаловать!';
    submit.textContent = registering ? 'Создать аккаунт' : 'Войти';
    toggle.textContent = registering ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт';
    note.textContent = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const password = fields.password.value;
    if (registering && fields.repeat.value !== password) {
      note.textContent = 'Пароли не совпадают.';
      return;
    }
    const email = fields.login.value.toLowerCase() + '@mogg.invalid';
    submit.disabled = toggle.disabled = true;
    note.textContent = 'Проверяем данные…';
    try {
      client?.stopAutoRefresh();
      client = auth(fields.remember.checked);
      const {data, error} = registering
        ? await client.signUp({email,password,options:{data:{invite:fields.invite.value.trim()}}})
        : await client.signInWithPassword({email,password});
      if (error || !data.session) {
        note.textContent = error?.status === 429 ? 'Слишком много попыток. Подожди немного.'
          : !error?.status ? 'Не удалось подключиться. Проверь интернет.'
          : registering ? 'Не удалось зарегистрироваться. Проверь приглашение и выбери свободный логин.'
          : 'Не удалось войти. Проверь логин и пароль.';
        return;
      }
      form.reset();
      await open(data.session);
    } catch { note.textContent = 'Нет соединения. Попробуй ещё раз.'; }
    finally { submit.disabled = toggle.disabled = false; }
  };

  async function progress(method, revision, payload) {
    const {data:{session}} = await client.getSession();
    if (!session || session.user.id !== member) throw Error('session');
    const write = method === 'PATCH';
    const query = `owner=eq.${member}&select=revision` + (write ? `&revision=eq.${revision}` : ',payload');
    const result = await fetch(`${url}/rest/v1/mogg_progress?${query}`, {
      method, cache:'no-store', signal:AbortSignal.timeout(15000),
      headers:{apikey, Authorization:`Bearer ${session.access_token}`, 'Content-Type':'application/json', Prefer:'return=representation'},
      body:write ? JSON.stringify({revision:revision+1,payload}) : undefined
    });
    if (!result.ok) throw Error('cloud');
    return (await result.json())[0];
  }

  function sync(row, login) {
    const key = 'mogg-pending:'+member;
    const legacy = 'soc-olymp-v1';
    const claimed = legacy + ':import-owner';
    let revision = row.revision, pending, busy, timer, conflict = false;
    const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
    let initial = {attempts:{}, history:[], days:{}, ...row.payload};
    if (cached) {
      if (cached.revision === revision || confirm('В этой вкладке есть несохранённые изменения, но облако обновилось. Заменить облачный прогресс данными вкладки? Отмена — загрузить облако.')) {
        initial = cached.payload;
        pending = initial;
      } else sessionStorage.removeItem(key);
    } else if (revision === 0 && (!localStorage.getItem(claimed) || localStorage.getItem(claimed) === member) && localStorage.getItem(legacy)) {
      const old = JSON.parse(localStorage.getItem(legacy));
      if (old?.attempts && confirm(`Перенести решения и черновики этого браузера в аккаунт ${login}? Заданий с попытками: ${Object.keys(old.attempts).length}. Подтверди, только если это твои данные.`)) {
        localStorage.setItem(claimed,member);
        pending = initial = old;
      }
    }
    function display(text, warn = false) {
      status.textContent = text;
      status.classList.toggle('pending',warn);
    }
    function cache() {
      try { sessionStorage.setItem(key,JSON.stringify({revision,payload:pending})); } catch { /* Cloud save still works if storage is full. */ }
    }
    function save(data) {
      pending = structuredClone(data);
      cache();
      display(conflict ? 'Конфликт' : 'Сохраняем…',true);
      clearTimeout(timer);
      timer = setTimeout(flush,500);
    }
    function flush() {
      if (busy || !pending || conflict || leaving) return busy;
      busy = (async () => {
        while (pending) {
          const snapshot = pending;
          const saved = await progress('PATCH',revision,snapshot);
          if (!saved) {
            conflict = true;
            display('Конфликт',true);
            alert('Прогресс изменён на другом устройстве. Нажми «Конфликт», чтобы выбрать версию.');
            return;
          }
          revision = saved.revision;
          if (pending === snapshot) pending = null;
          if (pending) cache(); else sessionStorage.removeItem(key);
        }
        display('Сохранено');
      })().catch(() => display('Повторить',true)).finally(() => {busy = null;});
      return busy;
    }
    status.onclick = () => {
      if (conflict || !pending) location.reload();
      else flush();
    };
    window.addEventListener('online',flush);
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) flush(); });
    window.addEventListener('beforeunload',e=>{
      if (pending && !leaving) {e.preventDefault();e.returnValue = '';}
    });
    document.querySelectorAll('[data-exit]').forEach(button=>button.onclick=async()=>{
      if (!confirm(`Выйти из аккаунта ${login}?`)) return;
      await flush();
      if (pending) { alert('Сначала сохрани изменения. Нажми на статус синхронизации.'); return; }
      await logout();
    });
    display('Сохранено');
    if (pending) save(initial);
    window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
    return {login,id:member,progress:initial,save};
  }

  async function open(session) {
    form.hidden = true;
    note.textContent = 'Загружаем прогресс…';
    member = session.user.id;
    const login = session.user.email.split('@')[0];
    try {
      const row = await progress('GET');
      if (!row) throw Error('profile');
      client.onAuthStateChange((event,next)=>{
        if (!leaving && next?.user.id !== member) {
          $('#account-gate').hidden = false;
          document.body.classList.add('locked');
          location.reload();
        }
      });
      window.account = sync(row,login);
      $('.profile-row b').textContent = login;
      document.querySelectorAll('.avatar').forEach(el=>el.textContent=login[0].toUpperCase());
      const script = document.createElement('script');
      script.src = 'app.js?v=auth1';
      script.onerror = () => problem('Не удалось загрузить мастерскую.');
      script.onload = () => {
        if (!$('#view-root').children.length) return problem('Ошибка запуска мастерской.');
        $('#account-gate').hidden = true;
        document.body.classList.remove('locked');
      };
      document.body.append(script);
    } catch { problem('Прогресс не загрузился. Проверь соединение и обнови страницу.'); }
  }
  async function start() {
    if (!window.MoggSDK) return problem('Не удалось загрузить модуль входа.');
    if (sessionStorage.getItem('mogg-tab') || localStorage.getItem('mogg-login')) {
      client = auth(!sessionStorage.getItem('mogg-tab'));
      const {data,error} = await client.getSession();
      if (error) return problem('Не удалось проверить вход.');
      if (data.session) return open(data.session);
    }
    form.hidden = false;
    note.textContent = '';
  }
  start().catch(()=>problem('Разреши сайту сохранять данные в браузере.'));
})();
