'use strict';
// Общее для главного окна и всплывашек: значки и маленький конструктор элементов.

const ICONS = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0M9 9.5h.01M15 9.5h.01"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="3"/><circle cx="10" cy="17" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  leaf: '<path d="M5 19C5 9 11 5 20 4c0 10-5 15-15 15zM5 19l8-8"/>',
  heart: '<path d="M12 20S3 15 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.5C21 15 12 20 12 20z"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  rain: '<path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5.5 4.3 4.3 0 0 0 7 14zM8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
  swirl: '<path d="M12 12a2 2 0 1 1 2 2 4 4 0 1 1 0-8 6 6 0 1 1-8 8"/>',
  flame: '<path d="M12 3c1 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 1-2 2-5 1-9z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
  bolt: '<path d="M13 3 5 13h6l-1 8 8-11h-6z"/>',
  wave: '<path d="M3 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/>',
  drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
  pill: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M10 9.5l4 6"/>',
  check: '<path d="M5 12.5 10 17l9-10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  food: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-3 5-3 8h3v10"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  repeat: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
  pen: '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/>',
  pin: '<path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  hide: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM4 20 20 4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  min: '<path d="M5 12h14"/>',
  max: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
  chart: '<path d="M4 4v16h16M7 15l4-5 3 3 5-7"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  // Значки привычек.
  glass: '<path d="M6 4h12l-1.5 16h-9zM7 10h10"/>',
  cup: '<path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3"/>',
  bowl: '<path d="M3 12h18a9 8 0 0 1-18 0zM9 8c0-2 2-2 2-4M14 8c0-2 2-2 2-4"/>',
  apple: '<path d="M12 8c-2-2-7-2-7 4 0 4 3 9 5 8l2-1 2 1c2 1 5-4 5-8 0-6-5-6-7-4zM12 8c0-3 1-4 3-5"/>',
  candy: '<circle cx="12" cy="12" r="4.5"/><path d="M8.5 9 3 7l2 5-2 5 5.5-2M15.5 9 21 7l-2 5 2 5-5.5-2"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M12 8l-1 6 3 3 1 4M11 14l-2 7M12 8l-4 2-1 3M12 9l3 3 3 1"/>',
  dumbbell: '<path d="M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10"/>',
  bike: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16 9 9h7l2.5 7M9 9l3.5 7L16 9l-1-3h2M7.5 9H10"/>',
  lotus: '<path d="M12 5c3 3 3 8 0 12-3-4-3-9 0-12zM12 17c-5 1-8-2-9-7 4 0 7 2 9 7zM12 17c5 1 8-2 9-7-4 0-7 2-9 7zM5 20h14"/>',
  bed: '<path d="M3 19V6M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.8"/>',
  tooth: '<path d="M8 4c2 0 2 1 4 1s2-1 4-1c3 0 4 3 3 6s-1 4-2 8c-.5 2-2 2-2.5 0L14 14h-4l-.5 4c-.5 2-2 2-2.5 0-1-4-1-5-2-8S5 4 8 4z"/>',
  shower: '<path d="M5 21V7a4 4 0 0 1 8 0M9 11a4 4 0 0 1 8 0zM10 15v1M13 15v1M16 15v1M10 19v1M13 19v1M16 19v1"/>',
  cross: '<path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z"/>',
  broom: '<path d="M20 4l-8 8M9 9l6 6-4 6-8-8zM7 17l3-3"/>',
  shirt: '<path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 3-7 3-8 0z"/>',
  home: '<path d="M4 11 12 4l8 7M6 10v10h12V10M10 20v-5h4v5"/>',
  plant: '<path d="M7 15h10l-1.5 6h-7zM12 15V8M12 11C8 11 6 9 6 6c4 0 6 2 6 5zM12 9c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
  paw: '<circle cx="5.5" cy="11" r="1.8"/><circle cx="9.5" cy="6" r="1.8"/><circle cx="14.5" cy="6" r="1.8"/><circle cx="18.5" cy="11" r="1.8"/><path d="M8 18c0-3 2-6 4-6s4 3 4 6c0 2-2 2-4 1-2 1-4 1-4-1z"/>',
  book: '<path d="M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13"/>',
  study: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6"/>',
  laptop: '<path d="M5 6h14v10H5zM2 19h20"/>',
  music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c2 0 2-1.5 1.5-2.5S14 16 16 16h2a3 3 0 0 0 3-3c0-6-4-10-9-10zM7.5 12h.01M9 8h.01M13 7h.01M17 9h.01"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  yarn: '<circle cx="11" cy="11" r="8"/><path d="M5 6c6 1 11 6 12 11M9 3.5c5 2 8 5 9.500 10M3.5 12c4 0 7 3 7.500 7M17 17l4 4"/>',
  game: '<path d="M8 8h8a5 5 0 0 1 5 8c-1 3-3 2-5-1H8c-2 3-4 4-5 1a5 5 0 0 1 5-8zM8 10v4M6 12h4M15 11h.01M17 13h.01"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3.5 3.5 0 0 1 0 6.5M17 14a6 6 0 0 1 4 6"/>',
  phone: '<path d="M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  nophone: '<path d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2M3 3l18 18"/>',
  nosmoke: '<path d="M3 14h12v4H3zM18 14v4M21 14v4M17 10c0-3-3-2-3-5M3 4l17 17"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h11v3M4 7v11a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-1zM16 14h.01"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
};

// «14:00» или «14:00–15:30».
const timeSpan = (item) => (item.end ? `${item.time}–${item.end}` : item.time || '');

const EMOTION_ICONS = ['sun', 'leaf', 'heart', 'spark', 'moon', 'rain', 'swirl', 'flame', 'cloud', 'bolt', 'wave', 'drop'];

// Только значки из списка выше попадают в innerHTML; тексты пользователя — всегда текстом.
function icon(name, size = 22) {
  const span = document.createElement('span');
  span.className = 'ic';
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.sun}</svg>`;
  return span;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function iconButton(name, label, onclick, extra = '') {
  const button = el('button', { type: 'button', class: `iconbtn ${extra}`, title: label, onclick }, icon(name));
  button.setAttribute('aria-label', label);
  return button;
}

function sticker(emotion, size = 32) {
  const box = el('span', { class: 'sticker', title: emotion.name });
  box.style.cssText = `width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.36)}px;background:${emotion.color}`;
  if (emotion.image && emotion.image.startsWith('data:image/')) box.append(el('img', { src: emotion.image, alt: '' }));
  else box.append(icon(emotion.icon, Math.round(size * 0.6)));
  return box;
}

const DAY_SCALES = [['anxiety', 'wave', 'Тревожность'], ['irritability', 'flame', 'Раздражительность'], ['energy', 'bolt', 'Энергия']];
const SLEEP_SCALE = ['sleep', 'moon', 'Сон этой ночью'];

// Пять кружков. Повторный щелчок по выбранному снимает отметку (value = null).
function scaleDots(name, value, onPick) {
  return [1, 2, 3, 4, 5].map((v) => {
    const dot = el('button', { type: 'button', class: `dot ${value >= v ? 'on' : ''}`, onclick: () => onPick(value === v ? null : v) });
    dot.setAttribute('aria-label', `${name}: ${v} из 5`);
    return dot;
  });
}

const APPETITE_SCALE = ['appetite', 'food', 'Аппетит'];
const LIBIDO_SCALE = ['libido', 'heart', 'Либидо'];
const MEALS = [['breakfast', 'завтрак'], ['lunch', 'обед'], ['dinner', 'ужин'], ['snack', 'перекус']];
const FLOWS = ['мажет', 'слабые', 'средние', 'сильные'];

const SYMPTOMS = ['боль внизу живота', 'болит спина', 'головная боль', 'болит грудь', 'вздутие', 'тошнота', 'слабость', 'высыпания', 'отёки', 'тянет на сладкое', 'плаксивость', 'бессонница'];

// Насколько выполнена привычка: чем больше, тем ярче цвет.
const LEVELS = [25, 50, 75, 100];

function chip(text, pressed, onclick, label = text) {
  const button = el('button', { type: 'button', class: 'chip', onclick }, text);
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', pressed);
  return button;
}

const WAKES = [[0, 'нет'], [1, '1'], [2, '2'], [3, '3+']];

function sleepLength(from, to) {
  if (!from || !to) return '';
  const minutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const total = (minutes(to) - minutes(from) + 1440) % 1440;
  return `${Math.floor(total / 60)} ч ${total % 60} мин`;
}

// «Отбой — подъём — пробуждения». Не перерисовывается целиком, чтобы не сбивать набор времени.
function sleepFields(sleep, onChange) {
  const values = { ...sleep };
  const length = el('span', { class: 'hint' }, sleepLength(values.from, values.to));
  const time = (field, label) => {
    const input = el('input', { type: 'time', value: values[field] || '', onchange: (e) => {
      values[field] = e.target.value;
      length.textContent = sleepLength(values.from, values.to);
      onChange({ [field]: e.target.value });
    } });
    input.setAttribute('aria-label', label);
    return el('label', { class: 'when' }, el('span', {}, label), input);
  };
  const chips = WAKES.map(([count, text]) => {
    const chip = el('button', { type: 'button', class: 'chip' }, text);
    chip.setAttribute('aria-label', `Пробуждения: ${text}`);
    chip.setAttribute('aria-pressed', values.wakes === count);
    chip.addEventListener('click', () => {
      values.wakes = values.wakes === count ? null : count;
      chips.forEach((other, i) => other.setAttribute('aria-pressed', values.wakes === WAKES[i][0]));
      onChange({ wakes: values.wakes });
    });
    return chip;
  });
  const comment = el('input', { type: 'text', class: 'sleepnote', value: values.note || '', placeholder: 'про сон: что снилось, что мешало…', maxLength: 500, oninput: (e) => onChange({ note: e.target.value }) });
  comment.setAttribute('aria-label', 'Комментарий про сон');
  return el('div', { class: 'sleep' },
    el('div', { class: 'row' }, time('from', 'отбой'), time('to', 'подъём'), length),
    el('div', { class: 'row wakes' }, el('span', {}, 'пробуждения'), chips),
    comment);
}

// Набор эмоций: самые частые впереди, можно выбрать несколько.
function emotionPicker(data, selected, onToggle, size = 56) {
  const count = {};
  for (const day of Object.values(data.days)) {
    for (const mood of day.moods) for (const id of mood.emotions) count[id] = (count[id] || 0) + 1;
  }
  const list = data.emotions.filter((e) => !e.hidden).sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0));
  return el('div', { class: 'emotions' }, list.map((emotion) => {
    const button = el('button', { type: 'button', class: 'emotion' }, sticker(emotion, size), el('span', {}, emotion.name));
    button.setAttribute('aria-pressed', selected.has(emotion.id));
    button.addEventListener('click', () => {
      if (selected.has(emotion.id)) selected.delete(emotion.id);
      else selected.add(emotion.id);
      button.setAttribute('aria-pressed', selected.has(emotion.id));
      onToggle?.();
    });
    return button;
  }));
}
