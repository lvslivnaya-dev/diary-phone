'use strict';
// Пробная страница: связь с Apps Script, шифрование в телефоне, напоминание в календаре.
const field = (id) => document.getElementById(id);
const status = (text, bad = false) => {
  field('status').textContent = text;
  field('status').className = bad ? 'bad' : 'good';
};

for (const id of ['url', 'key']) {
  field(id).value = localStorage.getItem(id) || '';
  field(id).addEventListener('change', () => localStorage.setItem(id, field(id).value.trim()));
}

async function call(action, extra = {}) {
  const url = field('url').value.trim();
  const key = field('key').value.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('Адрес скрипта должен заканчиваться на /exec');
  if (!key) throw new Error('Впиши ключ связи');
  // text/plain — чтобы браузер не слал предварительный запрос, на который Apps Script не отвечает.
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key, action, ...extra }) });
  if (!response.ok) throw new Error(`Google ответил ошибкой ${response.status}`);
  const data = await response.json();
  if (!data.ok) throw new Error(data.error || 'Скрипт не справился');
  return data;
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

async function open(box, password) {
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
      status(error instanceof TypeError ? 'Не получилось достучаться до скрипта. Проверь адрес, доступ «Anyone» и интернет.' : error.message, true);
    } finally {
      field(id).disabled = false;
    }
  });
}

on('ping', async () => { await call('ping'); return 'Связь есть.'; });
on('put', async () => {
  if (!field('text').value.trim()) throw new Error('Напиши пробную строку');
  await call('put', { box: await seal(field('text').value, password()) });
  return 'Отправлено зашифрованным.';
});
on('get', async () => {
  const { box } = await call('get');
  if (!box) throw new Error('В облаке пока пусто');
  return `Расшифровано: ${await open(box, password())}`;
});
on('remind', async () => {
  const { at } = await call('remind');
  return `В календаре «Дневник» напоминание на ${new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}.`;
});
