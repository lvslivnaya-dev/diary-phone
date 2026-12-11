'use strict';
// Собрано из src/ командой «npm run phone». Руками не править.
globalThis.Core = (() => {
const modules = {};
const need = (name) => {
  if (!modules[name]) throw new Error(`Нет модуля ${name}`);
  return modules[name];
};
modules['./day'] = ((module, require) => {
// «День дневника» начинается не в полночь, а в час, который выбрал пользователь.

const pad = (n) => String(n).padStart(2, '0');

function toMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function dayKey(date, dayStart) {
  const start = toMinutes(dayStart) ?? 0;
  const d = new Date(date.getTime());
  if (d.getHours() * 60 + d.getMinutes() < start) d.setDate(d.getDate() - 1);
  return keyOf(d);
}

// Момент, когда наступает время hhmm внутри дня дневника key.
function momentIn(key, hhmm, dayStart) {
  const [y, mo, d] = key.split('-').map(Number);
  const t = toMinutes(hhmm);
  const start = toMinutes(dayStart) ?? 0;
  const date = new Date(y, mo - 1, d, Math.floor(t / 60), t % 60);
  if (t < start) date.setDate(date.getDate() + 1);
  return date;
}

module.exports = { dayKey, momentIn, toMinutes };

return module.exports;
})({ exports: {} }, need);

modules['./schedule'] = ((module, require) => {
const { dayKey, momentIn, toMinutes } = require('./day');

// Сколько вопрос остаётся актуальным. Старее — молча пропускаем,
// чтобы после выключенного компьютера не сыпались окна пачкой.
const GRACE_MS = 90 * 60 * 1000;

// Идёт ли дело в этот день: свой день или любой внутри «с — по».
const onDay = (task, day) => task.day === day || Boolean(task.until && task.day < day && day <= task.until);

// Всё, у чего может быть день и час: дела и строки списков с датой.
const planned = (data) => [...data.tasks, ...data.lists.flatMap((list) => list.items.filter((item) => item.day))];

function nextDay(key) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function due(data, now) {
  const { settings } = data;
  const day = dayKey(now, settings.dayStart);
  const fired = data.fired[day] || {};
  const today = data.days[day] || {};
  const result = { day, mood: false, scales: false, sleep: false, meds: [], tasks: [], habits: [], early: [], fire: [] };

  const moment = (time) => momentIn(day, time, settings.dayStart);
  const passed = (time) => toMinutes(time) !== null && moment(time) <= now;
  const fresh = (time) => now - moment(time) <= GRACE_MS;

  // Помечает прошедшие и ещё не показанные времена; true — если хоть одно свежее.
  const ask = (kind, times) => times
    .filter((time) => !fired[`${kind}@${time}`] && passed(time))
    .map((time) => {
      result.fire.push(`${kind}@${time}`);
      return fresh(time);
    })
    .includes(true);

  if (settings.mood.enabled) result.mood = ask('mood', settings.mood.times);
  if (settings.scales.enabled) result.scales = ask('scales', settings.scales.times);

  // Про прошедшую ночь спрашиваем и с опозданием, пока на сегодня нет ответа.
  const { sleep } = settings;
  if (sleep.enabled && !fired[`sleep@${sleep.time}`] && passed(sleep.time)) {
    result.fire.push(`sleep@${sleep.time}`);
    result.sleep = !today.scales?.sleep && !today.sleep;
  }

  // Дела со временем. Опоздавшие не пропускаются: про врача лучше узнать поздно, чем никогда.
  if (settings.tasks.enabled) {
    const all = planned(data).filter((t) => t.time && !t.done && t.remind !== -1);
    const ready = all
      .filter((t) => onDay(t, day) && !fired[`task@${t.id}@${t.time}`] && passed(t.time))
      .sort((a, b) => moment(a.time) - moment(b.time));
    result.tasks = ready.map((t) => t.id);
    result.fire.push(...ready.map((t) => `task@${t.id}@${t.time}`));

    // «Заранее» — вдобавок к обычному. Отметка может пережить смену дня («за день»),
    // поэтому ищется во всех сохранённых днях. Если само время уже прошло, заранее не спрашиваем.
    const told = (name) => Object.values(data.fired).some((marks) => marks[name]);
    for (const task of all.filter((t) => t.remind > 0)) {
      for (const on of [day, nextDay(day)]) {
        if (!onDay(task, on)) continue;
        const at = momentIn(on, task.time, settings.dayStart);
        const name = `task@${task.id}@${task.time}@${task.remind}@${on}`;
        if (now >= at || now < at - task.remind * 60 * 1000 || told(name)) continue;
        result.early.push({ id: task.id, on });
        result.fire.push(name);
      }
    }
  }

  // Привычки со своим временем; уже отмеченная сегодня молчит.
  const habits = data.habits.filter((h) => h.time && !h.marks[day] && !fired[`habit@${h.id}@${h.time}`] && passed(h.time));
  result.habits = habits.map((h) => h.id);
  result.fire.push(...habits.map((h) => `habit@${h.id}@${h.time}`));

  // Лекарства: у каждого времени своё окошко, чужие часы не подмешиваются.
  const waiting = settings.meds.filter((m) => !fired[`med@${m.id}@${m.time}`] && passed(m.time));
  result.fire.push(...waiting.map((m) => `med@${m.id}@${m.time}`));
  const times = [...new Set(waiting.map((m) => m.time))].sort((a, b) => moment(a) - moment(b));
  for (const time of times) {
    // Давно прошедшее время показываем, только если после него других приёмов ещё не было.
    if (!fresh(time) && time !== times.at(-1)) continue;
    const ids = waiting.filter((m) => m.time === time && !today.meds?.[m.id]).map((m) => m.id);
    if (ids.length) result.meds.push({ time, at: moment(time).getTime(), ids });
  }
  return result;
}

// Что показывать по кнопке «Показать сейчас»: приём одного времени, ближайший прошедший.
function medsNow(data, now) {
  const { dayStart, meds } = data.settings;
  if (!meds.length) return null;
  const day = dayKey(now, dayStart);
  const moment = (time) => momentIn(day, time, dayStart);
  const times = meds.map((m) => m.time).sort((a, b) => moment(a) - moment(b));
  const time = times.filter((t) => moment(t) <= now).at(-1) ?? times[0];
  return { day, time, at: moment(time).getTime(), ids: meds.filter((m) => m.time === time).map((m) => m.id) };
}

module.exports = { due, medsNow, onDay, planned, GRACE_MS };

return module.exports;
})({ exports: {} }, need);

modules['./sync'] = ((module, require) => {
// Склейка двух копий дневника (компьютер и телефон).
// Дневник раскладывается на мелкие «записи» с ключами; у изменённой записи есть время в data.stamps.
// Ключ есть в stamps, а самой записи нет — значит, её удалили. Побеждает более позднее изменение.

const SLEEP_FIELDS = ['from', 'to', 'wakes', 'note'];
const CYCLE_FIELDS = ['flow', 'pms', 'ovulation', 'sex', 'solo', 'note'];
// Настройки только этого устройства не пересылаются.
const LOCAL_SETTINGS = ['autostart'];

const keyOf = (...parts) => JSON.stringify(parts);
const stable = (value) => JSON.stringify(value, (_key, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// Все записи дневника: ключ → значение.
function units(data) {
  const out = new Map();
  const put = (value, ...parts) => { if (value !== undefined && value !== '') out.set(keyOf(...parts), value); };

  for (const [name, value] of Object.entries(data.settings || {})) if (!LOCAL_SETTINGS.includes(name)) put(value, 'setting', name);
  for (const emotion of data.emotions || []) put(emotion, 'emotion', emotion.id);
  for (const task of data.tasks || []) put(task, 'task', task.id);
  for (const list of data.lists || []) {
    put({ id: list.id, name: list.name }, 'list', list.id);
    for (const item of list.items) put({ ...item, list: list.id }, 'item', item.id);
  }
  for (const { marks, ...habit } of data.habits || []) {
    put(habit, 'habit', habit.id);
    for (const [day, level] of Object.entries(marks || {})) put(level, 'mark', habit.id, day);
  }
  for (const name of data.symptoms || []) put(true, 'symptom', name);

  for (const [key, day] of Object.entries(data.days || {})) {
    for (const mood of day.moods || []) put(mood, 'day', key, 'mood', mood.id);
    for (const entry of day.scaleLog || []) put(entry, 'day', key, 'log', entry.id);
    for (const [name, value] of Object.entries(day.scales || {})) put(value, 'day', key, 'scale', name);
    for (const [id, value] of Object.entries(day.meds || {})) put(value, 'day', key, 'med', id);
    for (const [meal, value] of Object.entries(day.food || {})) put(value, 'day', key, 'food', meal);
    for (const field of SLEEP_FIELDS) put(day.sleep?.[field], 'day', key, 'sleep', field);
    for (const field of CYCLE_FIELDS) put(day.cycle?.[field], 'day', key, 'cycle', field);
    for (const name of day.cycle?.symptoms || []) put(true, 'day', key, 'symptom', name);
    put(day.note, 'day', key, 'note');
    put(day.event, 'day', key, 'event');
  }
  return out;
}

const snapshot = (data) => new Map([...units(data)].map(([key, value]) => [key, stable(value)]));

// После действия помечает временем всё, что появилось, изменилось или пропало.
function stamp(data, before, now = new Date().toISOString()) {
  const after = snapshot(data);
  data.stamps ||= {};
  for (const [key, value] of after) if (before.get(key) !== value) data.stamps[key] = now;
  for (const key of before.keys()) if (!after.has(key)) data.stamps[key] = now;
}

// Добавляет, заменяет или (value === undefined) убирает строку с этим id.
function place(list, id, value) {
  const index = list.findIndex((entry) => entry.id === id);
  if (value === undefined) {
    if (index >= 0) list.splice(index, 1);
  } else if (index >= 0) list[index] = value;
  else list.push(value);
}

function assign(target, name, value) {
  if (value === undefined) delete target[name];
  else target[name] = value;
}

function listFor(data, id) {
  let list = data.lists.find((l) => l.id === id);
  // Строка уцелела, а её список удалён на другом устройстве: чужой труд не выбрасываем.
  if (!list) data.lists.push(list = { id, name: 'Из удалённого списка', items: [] });
  return list;
}

function writeDay(data, [, key, kind, name], value) {
  if (!data.days[key] && value === undefined) return;
  const day = data.days[key] ||= { moods: [], scales: {}, meds: {}, note: '' };
  if (kind === 'mood') place(day.moods ||= [], name, value);
  else if (kind === 'log') place(day.scaleLog ||= [], name, value);
  else if (kind === 'scale') assign(day.scales ||= {}, name, value);
  else if (kind === 'med') assign(day.meds ||= {}, name, value);
  else if (kind === 'note') day.note = value ?? '';
  else if (kind === 'event') assign(day, 'event', value);
  else {
    const field = kind === 'symptom' ? 'cycle' : kind; // food, sleep, cycle
    const box = day[field] || {};
    if (kind === 'symptom') {
      const rest = (box.symptoms || []).filter((s) => s !== name);
      assign(box, 'symptoms', value ? [...rest, name] : (rest.length ? rest : undefined));
    } else assign(box, name, value);
    assign(day, field, Object.keys(box).length ? box : undefined);
  }
}

function write(data, parts, value) {
  const [kind, id, extra] = parts;
  if (kind === 'day') writeDay(data, parts, value);
  else if (kind === 'setting') assign(data.settings, id, value);
  else if (kind === 'emotion') place(data.emotions, id, value);
  else if (kind === 'task') place(data.tasks, id, value);
  else if (kind === 'symptom') {
    data.symptoms = data.symptoms.filter((s) => s !== id);
    if (value) data.symptoms.push(id);
  } else if (kind === 'list') {
    if (value === undefined) place(data.lists, id, undefined);
    else listFor(data, id).name = value.name;
  } else if (kind === 'item') {
    const { list: target, ...item } = value || {};
    for (const list of data.lists) if (list.id !== target) place(list.items, id, undefined);
    if (value) place(listFor(data, target).items, id, item);
  } else if (kind === 'habit') {
    const old = data.habits.find((h) => h.id === id);
    place(data.habits, id, value && { ...value, marks: old?.marks || {} });
  } else if (kind === 'mark') {
    const habit = data.habits.find((h) => h.id === id);
    if (habit) assign(habit.marks, extra, value);
  }
}

// Порядок записи: сначала то, внутри чего живут остальные.
const ORDER = { list: 0, habit: 0, item: 1, mark: 1 };
const isText = (parts) => parts[0] === 'day' && (parts[2] === 'note' || parts[2] === 'event' || parts[3] === 'note');

// Чистая копия для устройства, где записей ещё нет: без своих эмоций и списков, чтобы не двоились.
const emptyDiary = () => ({ version: 1, settings: {}, emotions: [], days: {}, tasks: [], lists: [], habits: [], symptoms: [], fired: {}, stamps: {} });

// Возвращает новую копию local с добавленным из remote. since — время прошлой удачной синхронизации.
function merge(local, remote, since = '') {
  const result = structuredClone(local);
  result.stamps ||= {};
  const mine = units(local);
  const theirs = units(remote);
  const myStamps = local.stamps || {};
  const theirStamps = remote.stamps || {};
  const keys = new Set([...mine.keys(), ...theirs.keys(), ...Object.keys(theirStamps)]);
  const changes = [];

  for (const key of keys) {
    const parts = JSON.parse(key);
    const [a, b] = [mine.get(key), theirs.get(key)];
    const [ta, tb] = [myStamps[key] || '', theirStamps[key] || ''];
    const latest = ta > tb ? ta : tb;
    if (stable(a) === stable(b)) {
      if (latest) result.stamps[key] = latest;
      continue;
    }
    let value;
    // Один и тот же текст дописали на обоих устройствах: сохраняются оба куска.
    if (isText(parts) && a && b && since && ta > since && tb > since) {
      if (a.includes(b)) value = a;
      else if (b.includes(a)) value = b;
      else value = ta <= tb ? `${a}\n${b}` : `${b}\n${a}`;
      result.stamps[key] = new Date().toISOString();
    } else {
      // При равном времени уцелевшая запись важнее пропавшей, а из двух разных берётся одна и та же.
      const theirsWins = tb > ta || (tb === ta && (a === undefined || (b !== undefined && stable(b) > stable(a))));
      value = theirsWins ? b : a;
      if (latest) result.stamps[key] = latest;
    }
    if (stable(value) !== stable(a)) changes.push([parts, value]);
  }

  changes.sort(([x], [y]) => (ORDER[x[0]] ?? 0) - (ORDER[y[0]] ?? 0));
  for (const [parts, value] of changes) write(result, parts, structuredClone(value));

  const byTime = (a, b) => String(a.at).localeCompare(String(b.at));
  for (const day of Object.values(result.days)) {
    day.moods?.sort(byTime);
    day.scaleLog?.sort(byTime);
  }
  return result;
}

module.exports = { merge, stamp, snapshot, emptyDiary };

return module.exports;
})({ exports: {} }, need);

modules['./actions'] = ((module, require) => {
// Всё, что можно сделать с записями. Один и тот же код у компьютера и у телефона.
const { toMinutes, dayKey } = require('./day');
const { stamp, snapshot } = require('./sync');

const randomUUID = () => crypto.randomUUID();

const SCALES = ['anxiety', 'irritability', 'energy', 'sleep', 'libido'];
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
// Дела без точного дня: на неделю (по понедельнику) и на месяц.
const PLAN_RE = /^(week:\d{4}-\d{2}-\d{2}|month:\d{4}-\d{2})$/;
const MAX_SCALE_TIMES = 3;
const SAME_MARK_MS = 30 * 60 * 1000;
const isMark = (value) => Number.isInteger(value) && value >= 1 && value <= 5;
const cleanTimes = (list) => [...new Set((list || []).filter((t) => toMinutes(t) !== null))].sort();
const clock = (value) => (toMinutes(value) !== null ? value.padStart(5, '0') : '');
// Напоминание: 0 — в само время (так и по умолчанию), -1 — не напоминать, иначе ещё и за столько минут.
const cleanRemind = (value) => ([-1, 10, 60, 1440].includes(Number(value)) ? Number(value) : 0);
function setRemind(target, value) {
  if (value === undefined) return;
  const remind = cleanRemind(value);
  if (remind) target.remind = remind;
  else delete target.remind;
}

function mondayOf(key) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

// Когда дело: день, по какой день и часы «с — до». Лишнее и неверное отбрасывается.
function taskSpan({ day, until, time, end }) {
  if (PLAN_RE.test(day)) return { day, until: '', time: '', end: '' };
  // Дни, названные в обратном порядке, просто меняются местами.
  const [first, last = ''] = DAY_RE.test(until) && until !== day ? [day, until].sort() : [day];
  const from = clock(time);
  const to = from ? clock(end) : '';
  // Конец, равный началу, ничего не добавляет. Раньше начала — значит, за полночь.
  return { day: first, until: last, time: from, end: to === from ? '' : to };
}

function actionsFor(data) {
  function day(key) {
    if (!DAY_RE.test(key)) throw new Error(`Неверный день: ${key}`);
    data.days[key] ||= { moods: [], scales: {}, meds: {}, note: '' };
    data.days[key].updatedAt = new Date().toISOString();
    return data.days[key];
  }

  const text = (value, max) => String(value ?? '').slice(0, max);

  const actions = {
    addMood({ day: key, emotions, note }) {
      const ids = (emotions || []).filter((id) => data.emotions.some((e) => e.id === id));
      const clean = text(note, 2000).trim();
      if (!ids.length && !clean) return;
      day(key).moods.push({ id: randomUUID(), at: new Date().toISOString(), emotions: ids, note: clean });
    },
    deleteMood({ day: key, id }) {
      const d = day(key);
      d.moods = d.moods.filter((m) => m.id !== id);
    },
    // Отметки за сегодня копятся: полчаса после отметки её ещё можно поправить, позже это новая.
    // Прошедший день правится целиком, сон бывает один за ночь.
    setScale({ day: key, scale, value }) {
      if (!SCALES.includes(scale)) throw new Error(`Нет такой шкалы: ${scale}`);
      const d = day(key);
      const logged = scale !== 'sleep' && key === dayKey(new Date(), data.settings.dayStart);
      if (!logged) {
        for (const entry of d.scaleLog || []) delete entry.values[scale];
        if (isMark(value)) d.scales[scale] = value;
        else delete d.scales[scale];
      } else {
        d.scaleLog ||= [];
        const last = d.scaleLog.at(-1);
        const fresh = last && Date.now() - Date.parse(last.at) < SAME_MARK_MS ? last : null;
        // Позднее нажатие на уже закрашенный кружок значит «всё ещё так», а не «стереть».
        const mark = isMark(value) ? value : (fresh && scale in fresh.values ? undefined : d.scales[scale]);
        if (mark === undefined) {
          if (fresh) delete fresh.values[scale];
          const previous = d.scaleLog.findLast((entry) => scale in entry.values);
          if (previous) d.scales[scale] = previous.values[scale];
          else delete d.scales[scale];
        } else {
          if (fresh) fresh.values[scale] = mark;
          else d.scaleLog.push({ id: randomUUID(), at: new Date().toISOString(), values: { [scale]: mark } });
          d.scales[scale] = mark;
        }
      }
      if (d.scaleLog) d.scaleLog = d.scaleLog.filter((entry) => Object.keys(entry.values).length);
    },
    // Подробности ночи. Меняются только присланные поля; пустое значение стирает поле.
    setSleep({ day: key, sleep, quality }) {
      const d = day(key);
      const next = { ...d.sleep };
      const input = sleep || {};
      for (const field of ['from', 'to']) {
        if (!(field in input)) continue;
        if (toMinutes(input[field]) !== null) next[field] = input[field];
        else delete next[field];
      }
      if ('wakes' in input) {
        if (Number.isInteger(input.wakes) && input.wakes >= 0 && input.wakes <= 3) next.wakes = input.wakes;
        else delete next.wakes;
      }
      if ('note' in input) {
        // Пробелы не обрезаются: запись идёт по ходу набора.
        if (String(input.note ?? '').trim()) next.note = text(input.note, 500);
        else delete next.note;
      }
      if (Object.keys(next).length) d.sleep = next;
      else delete d.sleep;
      if (isMark(quality)) d.scales.sleep = quality;
    },
    // Одно заполнение из всплывашки: хранится со своим временем, чтобы вечер не затирал утро.
    addScales({ day: key, values }) {
      const clean = Object.fromEntries(Object.entries(values || {}).filter(([name, v]) => SCALES.includes(name) && name !== 'sleep' && isMark(v)));
      if (!Object.keys(clean).length) return;
      const d = day(key);
      d.scaleLog ||= [];
      d.scaleLog.push({ id: randomUUID(), at: new Date().toISOString(), values: clean });
      Object.assign(d.scales, clean);
    },
    deleteScales({ day: key, id }) {
      const d = day(key);
      const gone = d.scaleLog?.find((entry) => entry.id === id);
      if (!gone) return;
      d.scaleLog = d.scaleLog.filter((entry) => entry !== gone);
      for (const [name, value] of Object.entries(gone.values)) {
        if (d.scales[name] !== value) continue; // потом исправлено вручную — оставляем
        const previous = d.scaleLog.findLast((entry) => name in entry.values);
        if (previous) d.scales[name] = previous.values[name];
        else delete d.scales[name];
      }
    },
    setMed({ day: key, id, taken }) {
      const d = day(key);
      if (taken) d.meds[id] = { at: new Date().toISOString() };
      else delete d.meds[id];
    },
    // Меняются только присланные поля; приём без текста и аппетита стирается.
    setFood({ day: key, meal, text: what, appetite }) {
      if (!MEALS.includes(meal)) throw new Error(`Нет такого приёма пищи: ${meal}`);
      const d = day(key);
      const next = { ...d.food?.[meal] };
      if (what !== undefined) next.text = text(what, 2000);
      if (appetite !== undefined) next.appetite = isMark(appetite) ? appetite : undefined;
      d.food ||= {};
      if (next.text || next.appetite) d.food[meal] = next;
      else delete d.food[meal];
    },
    // Время берётся из полей «с — до» или из начала строки: «14:00 врач», «14:00-15:30 врач».
    addTask({ day: key, text: what, until, time, end, remind }) {
      const plan = PLAN_RE.test(key);
      if (!plan && !DAY_RE.test(key)) throw new Error(`Неверный день: ${key}`);
      const line = text(what, 200).trim();
      // У дел без дня нет часа: строка остаётся как написана.
      let from = plan ? '' : clock(time);
      let to = end;
      let rest = line;
      if (!plan && !from) {
        const hour = '((?:[01]?\\d|2[0-3]):[0-5]\\d)';
        const found = new RegExp(`^${hour}(?:\\s*[-–—]\\s*${hour})?\\s+([\\s\\S]*)$`).exec(line);
        if (found) [from, to, rest] = [clock(found[1]), clock(found[2] || ''), found[3]];
      }
      if (!rest) return;
      const task = { id: randomUUID(), ...taskSpan({ day: key, until, time: from, end: to }), text: rest, done: false };
      setRemind(task, remind);
      data.tasks.push(task);
    },
    // Правка записанного. Пустой текст оставляет прежний; без дня дело уходит в планы своей недели.
    updateTask({ id, text: what, day: key, until, time, end, remind }) {
      const task = data.tasks.find((t) => t.id === id);
      if (!task) return;
      const kept = PLAN_RE.test(task.day) ? task.day : `week:${mondayOf(task.day)}`;
      const target = DAY_RE.test(key) || PLAN_RE.test(key) ? key : kept;
      Object.assign(task, taskSpan({ day: target, until, time, end }), { text: text(what, 200).trim() || task.text });
      setRemind(task, remind);
    },
    setTask({ id, done }) {
      const task = data.tasks.find((t) => t.id === id);
      if (task) task.done = Boolean(done);
    },
    deleteTask({ id }) {
      data.tasks = data.tasks.filter((t) => t.id !== id);
    },
    saveList({ id, name }) {
      const clean = text(name, 40).trim();
      if (!clean) return;
      const old = data.lists.find((l) => l.id === id);
      if (old) old.name = clean;
      else data.lists.push({ id: randomUUID(), name: clean, items: [] });
    },
    deleteList({ id }) {
      data.lists = data.lists.filter((l) => l.id !== id);
    },
    // У строки списка день необязателен; без дня не бывает ни часа, ни напоминания.
    addItem({ list, text: what, day: key, until, time, end, remind }) {
      const clean = text(what, 200).trim();
      const target = data.lists.find((l) => l.id === list);
      if (!target || !clean) return;
      const item = { id: randomUUID(), text: clean, done: false };
      if (DAY_RE.test(key)) {
        Object.assign(item, taskSpan({ day: key, until, time, end }));
        setRemind(item, remind);
      }
      target.items.push(item);
    },
    updateItem({ list, id, text: what, to, day: key, until, time, end, remind }) {
      const from = data.lists.find((l) => l.id === list);
      const item = from?.items.find((i) => i.id === id);
      if (!item) return;
      item.text = text(what, 200).trim() || item.text;
      if (DAY_RE.test(key)) {
        Object.assign(item, taskSpan({ day: key, until, time, end }));
        setRemind(item, remind);
      } else if (key === '') {
        for (const field of ['day', 'until', 'time', 'end', 'remind']) delete item[field];
      }
      const target = data.lists.find((l) => l.id === to);
      if (!target || target === from) return;
      from.items = from.items.filter((i) => i !== item);
      target.items.push(item);
    },
    setItem({ list, id, done }) {
      const item = data.lists.find((l) => l.id === list)?.items.find((i) => i.id === id);
      if (item) item.done = Boolean(done);
    },
    deleteItem({ list, id }) {
      const target = data.lists.find((l) => l.id === list);
      if (target) target.items = target.items.filter((i) => i.id !== id);
    },
    saveHabit({ id, name, icon, time }) {
      const old = data.habits.find((h) => h.id === id);
      const clean = text(name, 60).trim() || old?.name;
      if (!clean) return;
      const next = { name: clean, icon: text(icon, 20) || old?.icon || 'leaf', time: toMinutes(time) !== null ? time : '' };
      if (old) Object.assign(old, next);
      else data.habits.push({ id: randomUUID(), marks: {}, ...next });
    },
    deleteHabit({ id }) {
      data.habits = data.habits.filter((h) => h.id !== id);
    },
    // Доля выполнения: 25, 50, 75 или 100. done: true — то же, что 100.
    setHabit({ id, day: key, done, level }) {
      if (!DAY_RE.test(key)) throw new Error(`Неверный день: ${key}`);
      const habit = data.habits.find((h) => h.id === id);
      if (!habit) return;
      const value = [25, 50, 75, 100].includes(level) ? level : (done ? 100 : 0);
      if (value) habit.marks[key] = value;
      else delete habit.marks[key];
    },
    // Сила от 1 («мажет») до 4; без силы запись о месячных за день стирается целиком.
    // Меняются только присланные поля. symptom + on ставит или снимает один симптом.
    setCycle({ day: key, flow, pms, ovulation, sex, solo, note, symptom, on }) {
      const d = day(key);
      const next = { ...d.cycle };
      if (flow !== undefined) next.flow = flow;
      for (const [field, value] of Object.entries({ pms, ovulation, sex, solo })) {
        if (value !== undefined) next[field] = Boolean(value);
        if (!next[field]) delete next[field];
      }
      if (!(Number.isInteger(next.flow) && next.flow >= 1 && next.flow <= 4)) delete next.flow;
      if (note !== undefined) {
        if (String(note ?? '').trim()) next.note = text(note, 2000);
        else delete next.note;
      }
      const name = text(symptom, 30).trim();
      if (name) {
        const rest = (next.symptoms || []).filter((s) => s !== name);
        next.symptoms = on ? [...rest, name] : rest;
        if (!next.symptoms.length) delete next.symptoms;
      }
      if (Object.keys(next).length) d.cycle = next;
      else delete d.cycle;
    },
    // Свой симптом сразу и запоминается в наборе, и отмечается в этом дне.
    addSymptom({ day: key, name }) {
      const clean = text(name, 30).trim().toLowerCase();
      if (!clean) return;
      if (!data.symptoms.includes(clean)) data.symptoms.push(clean);
      actions.setCycle({ day: key, symptom: clean, on: true });
    },
    removeSymptom({ name }) {
      data.symptoms = data.symptoms.filter((s) => s !== name);
    },
    setEvent({ day: key, event }) {
      day(key).event = text(event, 200);
    },
    setNote({ day: key, note }) {
      day(key).note = text(note, 20000);
    },
    saveEmotion(input) {
      const name = text(input.name, 40).trim();
      if (!name) return;
      const image = String(input.image || '');
      const clean = {
        name,
        icon: text(input.icon, 20) || 'sun',
        color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : '#f4d58d',
        valence: Math.min(5, Math.max(1, Math.round(Number(input.valence)) || 3)),
        image: image.startsWith('data:image/') && image.length < 200000 ? image : '',
      };
      const old = data.emotions.find((e) => e.id === input.id);
      if (old) Object.assign(old, clean);
      else data.emotions.push({ id: randomUUID(), hidden: false, ...clean });
    },
    // Убранная эмоция только прячется: в прошлых днях она остаётся.
    hideEmotion({ id, hidden }) {
      const e = data.emotions.find((x) => x.id === id);
      if (e) e.hidden = Boolean(hidden);
    },
    saveSettings(input) {
      const s = data.settings;
      if (toMinutes(input.dayStart) !== null) s.dayStart = input.dayStart;
      s.autostart = Boolean(input.autostart);
      s.mood = {
        enabled: Boolean(input.mood?.enabled),
        times: cleanTimes(input.mood?.times),
      };
      if (input.track) s.track = { food: Boolean(input.track.food), libido: Boolean(input.track.libido), cycle: Boolean(input.track.cycle) };
      if (input.scales) s.scales = { enabled: Boolean(input.scales.enabled), times: cleanTimes(input.scales.times).slice(0, MAX_SCALE_TIMES) };
      if (input.sleep) s.sleep = { enabled: Boolean(input.sleep.enabled), time: toMinutes(input.sleep.time) !== null ? input.sleep.time : s.sleep.time };
      if (input.tasks) s.tasks = { enabled: Boolean(input.tasks.enabled) };
      s.meds = (input.meds || [])
        .filter((m) => text(m.name, 60).trim() && toMinutes(m.time) !== null)
        .map((m) => ({ id: m.id || randomUUID(), name: text(m.name, 60).trim(), time: m.time }));
    },
  };

  return actions;
}

// Выполняет действие и помечает временем то, что оно изменило.
function apply(data, name, payload) {
  const actions = actionsFor(data);
  if (!Object.hasOwn(actions, name)) throw new Error(`Нет такого действия: ${name}`);
  const before = snapshot(data);
  actions[name](payload || {});
  stamp(data, before);
}

module.exports = { apply, SCALES };

return module.exports;
})({ exports: {} }, need);

modules['./seal'] = ((module, require) => {
// Шифрование копии для обмена. Только Web Crypto: работает и на компьютере, и в телефоне.

// Ошибка с готовым объяснением для человека. code — чтобы окно знало, что предложить.
const fail = (message, code) => Object.assign(new Error(message), { code });

function b64(bytes) {
  let text = '';
  // Кусками: большой дневник целиком в аргументы функции не помещается.
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
const raw = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (length) => crypto.getRandomValues(new Uint8Array(length));

// Заготовка из пароля: сам пароль по ней не узнать, но ключи из неё получаются.
const material = (password) => crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);

const deriveKey = (base, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

async function lock(text, key) {
  const iv = random(12);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return `${b64(iv)}.${b64(new Uint8Array(body))}`;
}

async function unlock(box, key) {
  const [iv, body] = box.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(iv) }, key, raw(body)));
}

// secret — пароль или готовая заготовка из него.
const baseOf = (secret) => (typeof secret === 'string' ? material(secret) : secret);

async function seal(text, secret) {
  const salt = random(16);
  return `diary1.${b64(salt)}.${await lock(text, await deriveKey(await baseOf(secret), salt))}`;
}

async function unseal(box, secret) {
  const [version, salt, iv, body] = String(box).split('.');
  if (version !== 'diary1' || !body) throw fail('Копия в облаке незнакомого вида. Возможно, её записала более новая программа.');
  try {
    return await unlock(`${iv}.${body}`, await deriveKey(await baseOf(secret), raw(salt)));
  } catch {
    throw fail('Копия в облаке зашифрована другим паролем (или повреждена).', 'password');
  }
}

module.exports = { fail, material, deriveKey, lock, unlock, seal, unseal, b64, raw, random };

return module.exports;
})({ exports: {} }, need);

modules['./drive'] = ((module, require) => {
// Забрать копию из скрытой папки программы, склеить и положить обратно.
const { fail, seal, unseal } = require('./seal');

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'diary.sealed';

async function ask(fetcher, url, options) {
  try {
    return await fetcher(url, options);
  } catch (error) {
    console.error('Google не отвечает:', error);
    throw fail('Не получилось достучаться до Google. Проверь интернет.');
  }
}

async function drive({ fetcher, access }, url, options = {}) {
  const response = await ask(fetcher, url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${access}` } });
  if (response.status === 401) throw fail('Вход в Google закончился. Войди заново.', 'signin');
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw fail(`Google ответил ошибкой ${response.status}${detail.error?.message ? `: ${detail.error.message}` : ''}`);
  }
  return response;
}

// Что наружу не уходит: вход в Google и отметки о показанных на этом устройстве напоминаниях.
const outgoing = ({ cloud, fired, ...data }) => ({ ...data, fired: {} });

// read — отдать нынешний дневник; merge — добавить в него присланный.
// replace: чужую копию не читать, а переписать. mustExist: без копии в облаке ничего не делать.
async function exchange({ access, secret, read, merge, replace = false, mustExist = false, fetcher }) {
  const at = new Date().toISOString();
  const to = { fetcher, access };
  const { files = [] } = await (await drive(to, `${DRIVE}?spaces=appDataFolder&fields=files(id,name)&pageSize=100`)).json();
  let id = files.find((f) => f.name === FILE)?.id;
  if (!id && mustExist) throw fail('В облаке пока нет дневника. Сначала подключи обмен на компьютере.', 'empty');
  let received = false;
  if (id && !replace) {
    const text = await unseal(await (await drive(to, `${DRIVE}/${id}?alt=media`)).text(), secret);
    let remote;
    try {
      remote = JSON.parse(text);
    } catch {
      throw fail('Копия в облаке повреждена.');
    }
    merge(remote);
    received = true;
  }
  const box = await seal(JSON.stringify(outgoing(read())), secret);
  if (!id) {
    const created = await drive(to, DRIVE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FILE, parents: ['appDataFolder'] }) });
    ({ id } = await created.json());
  }
  await drive(to, `${UPLOAD}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: box });
  return { at, received, names: files.map((f) => f.name) };
}

module.exports = { exchange, ask, SCOPE };

return module.exports;
})({ exports: {} }, need);

return Object.assign({}, ...Object.values(modules));
})();
