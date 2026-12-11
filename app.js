'use strict';
/* global Core, el, icon, iconButton, chip, scaleDots, sticker, emotionPicker, sleepFields, timeSpan, DAY_SCALES, SLEEP_SCALE, LIBIDO_SCALE */

// Дневник в телефоне: своя зашифрованная копия, обмен с компьютером через Google Диск.
// Номер программы не секретный: он открыто лежит в любой странице со входом через Google.
const CLIENT_ID = '1058058013428-bsqlnj6ata0k938hjjenmnclidhfm9cf.apps.googleusercontent.com';
const EVENING = '19:00';
const STORE = { box: 'diary-box', salt: 'diary-salt' };

const screen_ = document.getElementById('screen');
const head = document.getElementById('head');
const tabs = document.getElementById('tabs');

let diary = null; // { data, since, dirty }
let secret = null; // заготовка пароля для облака
let localKey = null; // ключ копии в этом телефоне
let tab = 'tasks';
let note = ''; // что случилось при последнем обмене
let changes = 0; // сколько раз правили, чтобы не снять пометку с неотправленного
const selected = new Set();
let moodNote = '';
const draft = { day: 'today', time: '' };

// ——— Вход в Google. Пропуск живёт только в памяти и недолго. ———
let token = '';
let expires = 0;

// Окно входа браузер открывает только прямо из нажатия: до этой функции не должно быть await.
function signIn() {
  if (token && Date.now() < expires) return Promise.resolve(token);
  return new Promise((resolve, reject) => {
    const oauth = globalThis.google?.accounts?.oauth2;
    if (!oauth) throw new Error('Вход Google ещё не загрузился. Проверь интернет и обнови страницу.');
    oauth.initTokenClient({
      client_id: CLIENT_ID,
      scope: Core.SCOPE,
      callback: (answer) => {
        if (answer.error) return reject(new Error(`Google не пустил: ${answer.error}`));
        if (!oauth.hasGrantedAllScopes(answer, Core.SCOPE)) return reject(new Error('Нужна галочка про папку программы. Войди ещё раз.'));
        token = answer.access_token;
        expires = Date.now() + (Number(answer.expires_in) - 60) * 1000;
        return resolve(token);
      },
      error_callback: (error) => reject(new Error({
        popup_closed: 'Окно входа закрыто',
        popup_failed_to_open: 'Браузер не дал открыть окно входа. Разреши всплывающие окна и нажми ещё раз.',
      }[error.type] || `Окно входа не сработало (${error.type})`)),
    }).requestAccessToken();
  });
}

// ——— Копия в телефоне ———
// Если «запомнить», в телефоне лежат только ключи, из которых пароль не достать.
function keyBox(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('diary', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction('keys', mode);
      const request = work(transaction.objectStore('keys'));
      transaction.oncomplete = () => { open.result.close(); resolve(request?.result); };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

async function keysFrom(password, salt) {
  const base = await Core.material(password);
  return { secret: base, localKey: await Core.deriveKey(base, salt) };
}

let saving = Promise.resolve();
let timer = null;
function saveNow() {
  clearTimeout(timer);
  timer = null;
  const text = JSON.stringify(diary);
  const key = localKey;
  saving = saving
    .then(async () => localStorage.setItem(STORE.box, await Core.lock(text, key)))
    .catch((error) => {
      console.error(error);
      alert(`Не получилось сохранить в телефоне: ${error.message}`);
    });
  return saving;
}
const saveSoon = () => { clearTimeout(timer); timer = setTimeout(saveNow, 300); };
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) saveNow(); });

// redraw: false — когда идёт набор текста.
function act(name, payload, redraw = true) {
  try {
    Core.apply(diary.data, name, payload);
    diary.dirty = true;
    changes += 1;
    saveSoon();
  } catch (error) {
    console.error(error);
    alert(`Не получилось: ${error.message}`);
  }
  if (redraw) render();
  else drawHead();
}

async function exchange(access, { replace = false, mustExist = false } = {}) {
  const before = changes;
  const result = await Core.exchange({
    access,
    secret,
    replace,
    mustExist,
    read: () => diary.data,
    merge: (remote) => { diary.data = Core.merge(diary.data, remote, diary.since); },
    fetcher: (url, options) => fetch(url, options),
  });
  diary.since = result.at;
  diary.dirty = changes !== before;
  await saveNow();
}

function sync(button) {
  const access = signIn();
  button.disabled = true;
  note = 'Обмениваюсь…';
  drawHead();
  access
    .then((value) => exchange(value))
    .then(() => { note = ''; })
    .catch((error) => {
      console.error(error);
      if (error.code === 'signin') token = '';
      note = error.message;
    })
    .then(render);
}

// ——— Первый вход и замок ———
function gate({ title, hint, button, extra, work }) {
  head.replaceChildren();
  tabs.replaceChildren();
  const password = el('input', { type: 'password', autocomplete: 'off', maxLength: 200 });
  const remember = el('input', { type: 'checkbox' });
  const status = el('p', { id: 'status', role: 'status' });
  const submit = el('button', { type: 'submit' }, button);
  const form = el('form', {},
    el('label', {}, 'Пароль для обмена', password),
    el('label', { class: 'line' }, remember, el('span', {}, 'Не спрашивать пароль на этом телефоне')),
    submit, status);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit.disabled = true;
    status.className = '';
    status.textContent = 'Жду…';
    // work вызывается сразу: окно входа открывается только из самого нажатия.
    Promise.resolve()
      .then(() => work(password.value, remember.checked))
      .catch((error) => {
        console.error(error);
        status.className = 'bad';
        status.textContent = error.message;
        submit.disabled = false;
      });
  });
  screen_.replaceChildren(el('h1', {}, title), el('p', {}, hint), form, extra || '');
}

async function enter(keys, remember) {
  secret = keys.secret;
  localKey = keys.localKey;
  if (remember) await keyBox('readwrite', (box) => box.put(keys, 'keys'));
}

function firstRun() {
  gate({
    title: 'Дневник',
    hint: 'Сначала включи обмен на компьютере. Потом введи здесь тот же пароль и войди в тот же аккаунт Google.',
    button: 'Войти и получить дневник',
    work: (password, remember) => {
      if (password.length < 6) throw new Error('Пароль короче 6 знаков');
      // signIn — первым делом, пока браузер помнит о нажатии.
      return signIn().then(async (value) => {
        const salt = Core.random(16);
        const keys = await keysFrom(password, salt);
        diary = { data: Core.emptyDiary(), since: '', dirty: false };
        secret = keys.secret;
        localKey = keys.localKey;
        localStorage.setItem(STORE.salt, Core.b64(salt));
        await exchange(value, { mustExist: true });
        await enter(keys, remember);
        render();
      }).catch((error) => {
        diary = null;
        throw error;
      });
    },
  });
}

async function openLocal(keys) {
  const saved = JSON.parse(await Core.unlock(localStorage.getItem(STORE.box), keys.localKey));
  diary = saved;
}

async function forget() {
  if (!confirm('Стереть дневник из этого телефона? Всё, что не отправлено на компьютер, пропадёт.')) return;
  localStorage.removeItem(STORE.box);
  localStorage.removeItem(STORE.salt);
  await keyBox('readwrite', (box) => box.delete('keys')).catch(console.error);
  diary = null;
  secret = null;
  localKey = null;
  firstRun();
}

function lockScreen() {
  gate({
    title: 'Дневник заперт',
    hint: 'Тот же пароль, что для обмена.',
    button: 'Открыть',
    extra: el('button', { type: 'button', class: 'link', onclick: forget }, 'Стереть из телефона и начать заново'),
    work: async (password, remember) => {
      const keys = await keysFrom(password, Core.raw(localStorage.getItem(STORE.salt)));
      try {
        await openLocal(keys);
      } catch (error) {
        console.error(error);
        throw new Error('Пароль не подходит.');
      }
      await enter(keys, remember);
      render();
    },
  });
}

// ——— Экраны ———
const today = () => Core.dayKey(new Date(), diary.data.settings.dayStart || '05:00');
const dayAfter = (key) => {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};
const dayName = (key) => new Date(`${key}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

function drawHead() {
  const button = el('button', { type: 'button', class: 'sync', onclick: () => sync(button) }, icon('cloud'), diary.dirty ? 'Отправить' : 'Обменяться');
  head.replaceChildren(el('div', { class: 'line' }, el('h1', {}, dayName(today())), button), note ? el('p', { role: 'status' }, note) : '');
}

// Строка дела или списка: галочка, текст, крестик.
function row(item, where, onDone, onDelete) {
  const box = el('input', { type: 'checkbox', checked: item.done, onchange: (e) => onDone(e.target.checked) });
  const meta = [timeSpan(item), where].filter(Boolean).join(' · ');
  return el('li', { class: item.done ? 'done' : '' },
    el('label', { class: 'line grow' }, box, el('span', { class: 'grow' }, item.text, meta ? el('small', {}, meta) : '')),
    iconButton('x', `Удалить: ${item.text}`, () => { if (confirm(`Удалить «${item.text}»?`)) onDelete(); }, 'quiet'));
}

function addForm(label, onAdd, extra) {
  const input = el('input', { type: 'text', class: 'grow', placeholder: label, maxLength: 200, enterKeyHint: 'done' });
  input.setAttribute('aria-label', label);
  const form = el('form', {}, el('div', { class: 'line' }, input, el('button', { type: 'submit', class: 'small' }, icon('plus'))), extra || '');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (input.value.trim()) onAdd(input.value);
  });
  return form;
}

function dayRows(key) {
  const { data } = diary;
  const own = data.tasks.filter((t) => Core.onDay(t, key)).map((t) => ({
    item: t, where: '', done: (done) => act('setTask', { id: t.id, done }), remove: () => act('deleteTask', { id: t.id }),
  }));
  const listed = data.lists.flatMap((list) => list.items.filter((i) => i.day && Core.onDay(i, key)).map((i) => ({
    item: i, where: list.name, done: (done) => act('setItem', { list: list.id, id: i.id, done }), remove: () => act('deleteItem', { list: list.id, id: i.id }),
  })));
  return [...own, ...listed]
    .sort((a, b) => (a.item.time || '99').localeCompare(b.item.time || '99'))
    .map((r) => row(r.item, r.where, r.done, r.remove));
}

function renderTasks() {
  const key = today();
  const time = el('input', { type: 'time', value: draft.time, onchange: (e) => { draft.time = e.target.value; } });
  time.setAttribute('aria-label', 'Время дела');
  const when = (id, text) => chip(text, draft.day === id, () => {
    draft.day = id;
    if (id === 'evening') draft.time = EVENING;
    // Перерисовывается только выбор, чтобы набранный текст не пропал.
    for (const other of quick.querySelectorAll('.chip')) other.setAttribute('aria-pressed', other === quick.children[['today', 'tomorrow', 'evening'].indexOf(id)]);
    time.value = draft.time;
  });
  const quick = el('div', { class: 'line wrap' }, when('today', 'сегодня'), when('tomorrow', 'завтра'), when('evening', 'вечером'), time);
  const add = addForm('новое дело', (text) => {
    const day = draft.day === 'tomorrow' ? dayAfter(key) : key;
    const hour = draft.time;
    Object.assign(draft, { day: 'today', time: '' });
    act('addTask', { day, time: hour, text });
  }, quick);
  const rows = dayRows(key);
  const later = dayRows(dayAfter(key));
  return [
    el('section', {}, el('h2', {}, 'Сегодня'), rows.length ? el('ul', {}, rows) : el('p', { class: 'hint' }, 'Дел нет.')),
    el('section', {}, add),
    later.length ? el('section', {}, el('h2', {}, 'Завтра'), el('ul', {}, later)) : '',
  ];
}

function renderLists() {
  return diary.data.lists.map((list) => el('section', {},
    el('h2', {}, list.name),
    el('ul', {}, list.items.map((item) => row(
      { ...item, time: item.day ? [dayName(item.day), timeSpan(item)].filter(Boolean).join(' ') : '', end: '' }, '',
      (done) => act('setItem', { list: list.id, id: item.id, done }),
      () => act('deleteItem', { list: list.id, id: item.id })))),
    addForm(`в «${list.name}»`, (text) => act('addItem', { list: list.id, text }))));
}

function renderMarks() {
  const key = today();
  const { data } = diary;
  const day = data.days[key] || { moods: [], scales: {}, note: '' };
  const emotions = new Map(data.emotions.map((e) => [e.id, e]));

  const words = el('input', { type: 'text', value: moodNote, placeholder: 'пара слов (можно без них)', maxLength: 2000, oninput: (e) => { moodNote = e.target.value; } });
  words.setAttribute('aria-label', 'Пара слов к настроению');
  const keep = el('button', { type: 'button', onclick: () => {
    if (!selected.size && !moodNote.trim()) return;
    const payload = { day: key, emotions: [...selected], note: moodNote };
    selected.clear();
    moodNote = '';
    act('addMood', payload);
  } }, 'Записать настроение');
  const moods = (day.moods || []).map((mood) => el('li', {},
    el('div', { class: 'line grow wrap' },
      el('small', {}, new Date(mood.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })),
      mood.emotions.map((id) => emotions.get(id)).filter(Boolean).map((e) => sticker(e, 28)),
      el('span', {}, mood.note)),
    iconButton('x', 'Удалить отметку настроения', () => { if (confirm('Удалить эту отметку?')) act('deleteMood', { day: key, id: mood.id }); }, 'quiet')));

  const scale = ([name, ic, label]) => el('div', { class: 'scale' },
    el('span', { class: 'line' }, icon(ic), label),
    el('div', { class: 'dots' }, scaleDots(label, day.scales?.[name], (value) => act('setScale', { day: key, scale: name, value }))));

  const text = el('textarea', { rows: 5, maxLength: 20000, placeholder: 'что было сегодня…', oninput: (e) => act('setNote', { day: key, note: e.target.value }, false) });
  text.value = day.note || '';
  text.setAttribute('aria-label', 'Заметка за день');

  return [
    el('section', {}, el('h2', {}, 'Настроение'), emotionPicker(data, selected, null, 48), words, keep, moods.length ? el('ul', {}, moods) : ''),
    el('section', {}, el('h2', {}, 'Шкалы'), DAY_SCALES.map(scale), data.settings.track?.libido ? scale(LIBIDO_SCALE) : ''),
    el('section', {}, el('h2', {}, 'Сон'), scale(SLEEP_SCALE), sleepFields(day.sleep, (sleep) => act('setSleep', { day: key, sleep }, false))),
    el('section', {}, el('h2', {}, 'Заметка'), text),
  ];
}

const TABS = [['tasks', 'check', 'Дела', renderTasks], ['lists', 'list', 'Списки', renderLists], ['marks', 'smile', 'Отметить', renderMarks]];

function render() {
  if (!diary) return;
  const scroll = window.scrollY;
  drawHead();
  screen_.replaceChildren(...TABS.find(([id]) => id === tab)[3]().filter(Boolean));
  tabs.replaceChildren(...TABS.map(([id, ic, label]) => {
    const button = el('button', { type: 'button', onclick: () => { tab = id; render(); window.scrollTo(0, 0); } }, icon(ic), label);
    if (id === tab) button.setAttribute('aria-current', 'page');
    return button;
  }));
  window.scrollTo(0, scroll);
}

async function start() {
  if (!localStorage.getItem(STORE.box)) return firstRun();
  const keys = await keyBox('readonly', (box) => box.get('keys')).catch((error) => { console.error(error); return null; });
  if (!keys) return lockScreen();
  try {
    await openLocal(keys);
  } catch (error) {
    console.error(error);
    return lockScreen();
  }
  secret = keys.secret;
  localKey = keys.localKey;
  return render();
}

start().catch((error) => {
  console.error(error);
  screen_.textContent = `Дневник не открылся: ${error.message}`;
});
