'use strict';
// Пробная страница: вход через Google, шифрование в телефоне, напоминание в своём календаре.
// Номер программы не секретный: он открыто лежит в любой странице со входом через Google.
const CLIENT_ID = '1058058013428-bsqlnj6ata0k938hjjenmnclidhfm9cf.apps.googleusercontent.com';
const SCOPES = ['https://www.googleapis.com/auth/drive.appdata', 'https://www.googleapis.com/auth/calendar.app.created'];
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const CALENDARS = 'https://www.googleapis.com/calendar/v3/calendars';

const field = (id) => document.getElementById(id);
const status = (text, bad = false) => {
  field('status').textContent = text;
  field('status').className = bad ? 'bad' : 'good';
};

// Пропуск Google живёт только в памяти страницы и недолго.
let token = '';
let expires = 0;

// Окно входа браузер открывает только прямо из нажатия, поэтому здесь нет await до requestAccessToken.
function signIn() {
  return new Promise((resolve, reject) => {
    const oauth = globalThis.google?.accounts?.oauth2;
    if (!oauth) throw new Error('Вход Google ещё не загрузился. Проверь интернет и обнови страницу.');
    oauth.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES.join(' '),
      callback: (answer) => {
        if (answer.error) return reject(new Error('Google не пустил: ' + answer.error));
        if (!oauth.hasGrantedAllScopes(answer, ...SCOPES)) return reject(new Error('Нужны обе галочки: папка программы и календарь. Войди ещё раз.'));
        token = answer.access_token;
        expires = Date.now() + Number(answer.expires_in) * 1000;
        return resolve();
      },
      error_callback: (error) => reject(new Error({
        popup_closed: 'Окно входа закрыто',
        popup_failed_to_open: 'Браузер не дал открыть окно входа. Разреши этой странице всплывающие окна и нажми ещё раз.',
      }[error.type] || `Окно входа не сработало (${error.type}: ${error.message || 'без подробностей'})`)),
    }).requestAccessToken();
  });
}

async function api(url, options = {}) {
  if (!token || Date.now() > expires) throw new Error('Сначала нажми «Войти через Google»');
  const response = await fetch(url, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + token } });
  if (response.status === 401) {
    token = '';
    throw new Error('Вход закончился, войди ещё раз');
  }
  if (!response.ok) {
    const problem = new Error(`Google ответил ошибкой ${response.status}`);
    problem.status = response.status;
    throw problem;
  }
  return response;
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Скрытая папка программы: другие программы и сам человек в Диске её не видят.
async function findFile(name) {
  const { files = [] } = await (await api(DRIVE + '?spaces=appDataFolder&fields=files(id,name)')).json();
  return files.find((f) => f.name === name)?.id || '';
}

async function readFile(name) {
  const id = await findFile(name);
  return id ? (await api(`${DRIVE}/${id}?alt=media`)).text() : '';
}

async function writeFile(name, text) {
  let id = await findFile(name);
  if (!id) id = (await (await api(DRIVE, json('POST', { name, parents: ['appDataFolder'] }))).json()).id;
  await api(`${UPLOAD}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: text });
}

// Отдельный календарь «Дневник»: его номер лежит в той же папке, чтобы все устройства брали один.
async function diaryCalendar() {
  const saved = (await readFile('calendar.txt')).trim();
  if (saved) {
    try {
      await api(`${CALENDARS}/${encodeURIComponent(saved)}`);
      return saved;
    } catch (error) {
      if (error.status !== 404 && error.status !== 410) throw error;
    }
  }
  const { id } = await (await api(CALENDARS, json('POST', { summary: 'Дневник' }))).json();
  await writeFile('calendar.txt', id);
  return id;
}

async function remind() {
  const calendar = await diaryCalendar();
  const start = new Date(Date.now() + 3 * 60 * 1000);
  const end = new Date(start.getTime() + 5 * 60 * 1000);
  await api(`${CALENDARS}/${encodeURIComponent(calendar)}/events`, json('POST', {
    summary: 'Дневник',
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
  }));
  return start;
}

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function secretKey(password, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function seal(text, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secretKey(password, salt), new TextEncoder().encode(text));
  return [salt, iv, new Uint8Array(body)].map(toBase64).join('.');
}

// Не называть «open»: это заслонит window.open, и окно входа Google не откроется.
async function unseal(box, password) {
  const [salt, iv, body] = box.split('.').map(fromBase64);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await secretKey(password, salt), body);
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('Не расшифровалось: пароль другой или запись повреждена');
  }
}

const password = () => {
  const value = field('password').value;
  if (!value) throw new Error('Придумай пробный пароль');
  return value;
};

function on(id, work) {
  field(id).addEventListener('click', async () => {
    status('Жду…');
    field(id).disabled = true;
    try {
      status(await work());
    } catch (error) {
      console.error(error);
      status(error instanceof TypeError ? 'Не получилось достучаться до Google. Проверь интернет.' : error.message, true);
    } finally {
      field(id).disabled = false;
    }
  });
}

on('login', () => signIn().then(() => 'Вход выполнен.'));
on('put', async () => {
  if (!field('text').value.trim()) throw new Error('Напиши пробную строку');
  await writeFile('probe.txt', await seal(field('text').value, password()));
  return 'Отправлено зашифрованным.';
});
on('get', async () => {
  const box = await readFile('probe.txt');
  if (!box) throw new Error('В облаке пока пусто');
  return `Расшифровано: ${await unseal(box, password())}`;
});
on('remind', async () => {
  const at = await remind();
  return `В календаре «Дневник» напоминание на ${at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}.`;
});
