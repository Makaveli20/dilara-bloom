/* Bloom v2: tasks, routines, habits, school (classes + exams), focus garden, pet, journal.
   Plain JS, no build step for the browser (src/*.js are concatenated into app.js by build.sh).
   All personal data lives in localStorage on the device; optional encrypted cloud backup. */
(function () {
  'use strict';

  /* ---------- environment ---------- */
  const IS_BETA = /\/beta\//.test(location.pathname);
  const STORE_KEY = IS_BETA ? 'bloom-beta' : 'bloom-v1';
  // Android app (APK): native.js sets window.BloomNative before this file runs. The web version never has it.
  const NATIVE = window.BloomNative && window.BloomNative.native ? window.BloomNative : null;
  const IS_NATIVE = !!NATIVE;
  const VERSION = IS_NATIVE ? NATIVE.version : '2.0-beta';
  const NQ = { plan: 0, widget: 0 }; // pending native syncs (timers), declared here so save() can use them from the start
  const ROUTINES = ['morning', 'afternoon', 'evening'];
  const ROUTINE_EMOJI = { morning: '🌅', afternoon: '☀️', evening: '🌙', any: '✨' };
  const EMOJIS = ['💧', '📚', '🧘‍♀️', '🏃‍♀️', '🥗', '😴', '🦷', '📝', '🌞', '🧴', '💊', '🎧', '🌸', '🍎', '☕', '🚶‍♀️',
    '🛏️', '🎨', '🎹', '💪', '🙏', '🌿', '🐾', '📖', '💻', '🧹', '🫶', '⭐', '🎯', '🏆', '📵', '🌬️'];
  const MOODS = ['😢', '😕', '😐', '🙂', '🥰'];
  const COURSE_COLORS = ['#f4a7c3', '#c8b6f0', '#a8e2c9', '#ffd3a8', '#a9d4ff', '#ffe08a', '#f7b2a6', '#b9e3a4'];
  const STICKERS = ['🌸', '⭐', '🍓', '🌈', '🦋', '🍀', '🧁', '🌻', '🎀', '💖', '🐣', '🍒', '🌷', '🍑', '🫧', '🌼'];
  const CONTENT = window.BLOOM_CONTENT || { journeys: [], affirmations: [['', '']], tips: [['', '']], challenges: [] };
  const I18N = window.BLOOM_I18N || { tr: {}, en: {} };

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
  const dow = (s) => parseYmd(s).getDay();
  const mondayOf = (s) => addDays(s, -((dow(s) + 6) % 7));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hmToMin = (hm) => { if (!hm) return 0; const [h, m] = String(hm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const minToHm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const isHm = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
  const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const trLower = (s) => String(s || '').toLocaleLowerCase('tr-TR');
  const sameText = (a, b) => trLower(a).trim() === trLower(b).trim() && String(a || '').trim() !== '';

  /* ---------- state ---------- */
  function defaults() {
    return {
      v: 2,
      onboarded: false,
      settings: {
        lang: 'tr', name: 'Dilara', pet: 'bunny', petName: 'Pamuk', focus: 25, short: 5, long: 15, ambient: 'off',
        theme: 'auto', sfx: true, haptics: true, classRemind: false, morning: true, wake: '08:00', sleep: '23:30', passMark: 50,
      },
      routines: { morning: { time: '08:30', remind: true }, afternoon: { time: '14:00', remind: false }, evening: { time: '22:30', remind: true } },
      habits: [], tasks: [], recurring: [], goals: [], study: [], journal: {}, notified: {},
      timer: null, journey: null, journeysDone: [], challenges: [], challengesDone: [], chCheckins: 0, lettersRead: {},
      inbox: [], inboxSeen: {}, surprises: [],
      courses: [], slots: [], att: {}, exams: [], notes: [], specials: [], aiChat: [],
      coinsSpent: 0, coinsBonus: 0, care: {}, advent: null, lastDay: null, petJoyAt: 0, owned: [], equip: { head: null, face: null, neck: null, room: 'pink' },
      badgesSeen: null, levelSeen: null, hints: {}, backup: { on: false, code: null, lastAt: null, err: null },
    };
  }

  // Bring any older saved data (v1 or partial) up to the current shape without losing anything.
  function migrate(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    const s = { ...d, ...raw };
    s.settings = { ...d.settings, ...(raw.settings || {}) };
    if (raw.settings && typeof raw.settings.sound === 'string') { s.settings.ambient = raw.settings.sound; delete s.settings.sound; }
    s.routines = { ...d.routines, ...(raw.routines || {}) };
    ROUTINES.forEach((r) => { s.routines[r] = { ...d.routines[r], ...(s.routines[r] || {}) }; });
    s.equip = { ...d.equip, ...(raw.equip || {}) };
    s.backup = { ...d.backup, ...(raw.backup || {}) };
    ['habits', 'tasks', 'recurring', 'goals', 'study', 'journeysDone', 'challenges', 'challengesDone', 'inbox', 'surprises',
      'courses', 'slots', 'exams', 'notes', 'specials', 'aiChat', 'owned'].forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
    ['journal', 'notified', 'lettersRead', 'inboxSeen', 'att', 'hints', 'care'].forEach((k) => { if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {}; });
    s.habits.forEach((h) => { if (!Array.isArray(h.days)) h.days = [0, 1, 2, 3, 4, 5, 6]; if (!h.log || typeof h.log !== 'object') h.log = {}; });
    s.tasks.forEach((x) => { if (!Array.isArray(x.sub)) x.sub = []; });
    s.recurring.forEach((r) => { r.done = r.done || {}; r.skip = r.skip || {}; if (!Array.isArray(r.days)) r.days = [0, 1, 2, 3, 4, 5, 6]; });
    s.goals.forEach((g) => { if (!Array.isArray(g.milestones)) g.milestones = []; });
    s.exams.forEach((e) => { if (!Array.isArray(e.topics)) e.topics = []; });
    // Someone with v1 data has already been using the app: skip the welcome screens.
    if (raw.v !== 2) s.onboarded = !!(s.habits.length || s.tasks.length || s.study.length);
    s.v = 2;
    return s;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? migrate(JSON.parse(raw)) : defaults();
    } catch (e) {
      return defaults();
    }
  }

  let S = load();
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* storage full: nothing else we can do */ }
    scheduleBackup();
    scheduleTogether();
    if (IS_NATIVE) planNative();
  }

  // UI-only state (not saved)
  const ui = {
    tab: 'today', date: ymd(), me: null, focusSub: null, schoolSeg: 'program', growthSeg: 'habits', progDay: null,
    classDay: 'today', openGoal: null, timerSubject: '', fs: false, onbStep: 0, onb: null, weekOffset: 0, calMonth: null,
    shopSlot: 'head', breath: 'relax', showPastExams: false, noteQ: '', noteCourse: '',
  };

  /* ---------- i18n ---------- */
  const L = () => I18N[S.settings.lang] || I18N.tr;
  const li = () => (S.settings.lang === 'en' ? 1 : 0);
  const locale = () => (S.settings.lang === 'en' ? 'en-GB' : 'tr-TR');
  // Turkish case endings for names: Yağız → Yağız’dan / Yağız’ın, Dilara → Dilara’nın, Mert → Mert’ten.
  function trCase(word, kind) {
    // The suffix goes right after the last letter, so "Aşkım 💕" becomes "Aşkım’dan 💕".
    const m = String(word || '').trim().match(/^(.*\p{L})(\P{L}*)$/u);
    if (!m) return String(word || '').trim();
    const w = m[1], tail = m[2];
    const low = trLower(w), vowels = 'aeıioöuü';
    let lv = '';
    for (let i = low.length - 1; i >= 0; i--) if (vowels.includes(low[i])) { lv = low[i]; break; }
    const last = low[low.length - 1], back = 'aıou'.includes(lv);
    if (kind === 'abl') return `${w}’${'çfhkpsşt'.includes(last) ? 't' : 'd'}${back ? 'an' : 'en'}${tail}`;
    if (kind === 'dat') return `${w}’${vowels.includes(last) ? 'y' : ''}${back ? 'a' : 'e'}${tail}`;
    const v4 = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[lv] || 'i';
    return `${w}’${vowels.includes(last) ? 'n' : ''}${v4}n${tail}`;
  }
  // English plurals for "1": "1 sessions" -> "1 session", "1 boxes are" -> "1 box is"
  function enOne(v) {
    return v.replace(/\b1 (classes|boxes|[a-z]+s)\b( are\b)?/g, (m, w, are) => (/ss$|us$/.test(w) ? m :
      '1 ' + (w === 'classes' ? 'class' : w === 'boxes' ? 'box' : w.slice(0, -1)) + (are ? ' is' : '')));
  }
  function t(k, vars) {
    let v = L()[k];
    if (v == null) v = I18N.tr[k];
    if (v == null) return k;
    if (typeof v === 'function') v = v(vars || {});
    const en = S.settings.lang === 'en';
    const name = S.settings.name || 'Dilara';
    v = String(v).replace(/\{pet\}/g, S.settings.petName || 'Pamuk').replace(/\{name\}/g, name)
      .replace(/\{nameGen\}/g, en ? name + '’s' : trCase(name, 'gen'));
    if (vars) {
      if (vars.from != null) {
        v = v.replace(/\{fromAbl\}/g, en ? vars.from : trCase(vars.from, 'abl')).replace(/\{fromGen\}/g, en ? vars.from + '’s' : trCase(vars.from, 'gen'))
          .replace(/\{fromDat\}/g, en ? vars.from : trCase(vars.from, 'dat'));
      }
      Object.keys(vars).forEach((n) => { v = v.split('{' + n + '}').join(vars[n]); });
      if (en && Number(vars.n) === 1) v = enOne(v);
    }
    return v;
  }
  const lc = (s) => (S.settings.lang === 'tr' ? trLower(s) : String(s).toLowerCase());
  const te = (k, vars) => esc(t(k, vars)); // for HTML: the text may contain her name or other typed text
  const wd = (i) => (L().weekdays || I18N.tr.weekdays)[i];
  const wdLong = (i) => (L().weekdaysLong || I18N.tr.weekdaysLong)[i];
  const fmtDate = (s, opts) => parseYmd(s).toLocaleDateString(locale(), opts || { day: 'numeric', month: 'long' });
  const monthShort = (s) => parseYmd(s).toLocaleDateString(locale(), { month: 'short' }).replace('.', '');
  function fmtMins(m) {
    m = Math.round(m || 0);
    if (m < 60) return t('minN', { n: m });
    const h = Math.floor(m / 60), r = m % 60;
    return r ? t('hourMinN', { h, m: r }) : t('hourN', { n: h });
  }
  function relDay(s) {
    const n = daysBetween(ymd(), s);
    if (n === 0) return t('today');
    if (n === 1) return t('tomorrow');
    if (n === -1) return t('yesterday');
    return fmtDate(s, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  /* ---------- habits ---------- */
  const isDue = (h, d) => h.days.includes(dow(d)) && (!h.created || d >= h.created || !!h.log[d]);
  const habitsDue = (d) => S.habits.filter((h) => isDue(h, d));
  const routineHabits = (r, d) => habitsDue(d).filter((h) => h.routine === r);
  const habitCount = (h, d) => (h.log[d] ? (h.target || 1) : ((h.cnt && h.cnt[d]) || 0));

  function streakOf(h) {
    let d = ymd();
    if (!h.log[d]) d = addDays(d, -1);
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      if (h.created && d < h.created) break;
      if (h.days.includes(dow(d))) { if (h.log[d]) n++; else break; }
      d = addDays(d, -1);
    }
    return n;
  }
  function bestStreak(h) {
    const dates = Object.keys(h.log).filter((k) => h.log[k]).sort();
    if (!dates.length) return 0;
    let best = 0, cur = 0, d = dates[0];
    const end = ymd();
    while (d <= end) {
      if (h.days.includes(dow(d))) {
        if (h.log[d]) { cur++; best = Math.max(best, cur); } else if (d !== end) cur = 0;
      }
      d = addDays(d, 1);
    }
    return best;
  }
  const currentBestStreak = () => S.habits.reduce((m, h) => Math.max(m, streakOf(h)), 0);
  const maxStreak = () => S.habits.reduce((m, h) => Math.max(m, bestStreak(h)), 0);

  /* ---------- tasks: one-off + repeating ---------- */
  function recurringOn(d) {
    return S.recurring.filter((r) => r.days.includes(dow(d)) && d >= (r.start || '0000') && (!r.end || d <= r.end) && !r.skip[d]).map((r) => ({
      id: r.id + '@' + d, rid: r.id, title: r.title, time: r.time || '', priority: r.priority || 0, remind: !!r.remind,
      done: !!r.done[d], date: d, recurring: true, sub: [],
    }));
  }
  function taskSort(a, b) {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const ta = a.time || '99:99', tb = b.time || '99:99';
    if (ta !== tb) return ta < tb ? -1 : 1;
    return (b.priority || 0) - (a.priority || 0);
  }
  const tasksOn = (d) => S.tasks.filter((x) => x.date === d).concat(recurringOn(d)).sort(taskSort);
  function findTask(id) {
    if (String(id).includes('@')) {
      const [rid, d] = String(id).split('@');
      const r = S.recurring.find((x) => x.id === rid);
      return r ? { rec: r, date: d } : null;
    }
    const x = S.tasks.find((y) => y.id === id);
    return x ? { task: x } : null;
  }
  const tasksDoneTotal = () => S.tasks.filter((x) => x.done).length + S.recurring.reduce((a, r) => a + Object.keys(r.done).length, 0);
  function tasksDoneBetween(a, b) {
    let n = S.tasks.filter((x) => x.done && x.date >= a && x.date <= b).length;
    S.recurring.forEach((r) => { Object.keys(r.done).forEach((d) => { if (d >= a && d <= b) n++; }); });
    return n;
  }

  function dayProgress(d) {
    const ts = tasksOn(d);
    const hs = habitsDue(d);
    const total = ts.length + hs.length;
    const done = ts.filter((x) => x.done).length + hs.filter((h) => h.log[d]).length;
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  /* ---------- study ---------- */
  const studyOn = (d) => S.study.filter((x) => x.date === d).reduce((a, x) => a + x.minutes, 0);
  const studyBetween = (a, b, subject) => S.study.filter((x) => x.date >= a && x.date <= b && (!subject || sameText(x.subject, subject))).reduce((acc, x) => acc + x.minutes, 0);
  const fullSessions = () => S.study.filter((x) => x.full).length;
  const studyTotal = () => S.study.reduce((a, x) => a + x.minutes, 0);
  function journalDays() {
    return Object.keys(S.journal).filter((k) => { const j = S.journal[k] || {}; return j.text || j.mood != null || (j.g && j.g.some(Boolean)); });
  }

  /* ---------- school ---------- */
  const courseById = (id) => S.courses.find((c) => c.id === id);
  const slotsOnDow = (wdIdx) => S.slots.filter((s) => s.day === wdIdx && courseById(s.course)).sort((a, b) => (a.start < b.start ? -1 : 1));
  const classesOn = (d) => slotsOnDow(dow(d)).map((s) => ({ ...s, c: courseById(s.course), date: d }));
  const attKey = (d, slotId) => d + '|' + slotId;
  function courseAttendance(cid) {
    const ids = new Set(S.slots.filter((s) => s.course === cid).map((s) => s.id));
    let y = 0, n = 0;
    Object.keys(S.att).forEach((k) => { const sid = k.split('|')[1]; if (ids.has(sid)) { if (S.att[k] === 'y') y++; else if (S.att[k] === 'n') n++; } });
    return { y, n };
  }
  const courseWeeklyMinutes = (cid) => S.slots.filter((s) => s.course === cid).reduce((a, s) => a + Math.max(0, hmToMin(s.end) - hmToMin(s.start)), 0);
  // Homework and presentations are things to hand in: she can tick them off before the date.
  const isHandIn = (e) => e.kind === 'hw' || e.kind === 'pres';
  const handedIn = (e) => isHandIn(e) && !!e.done;
  const upcomingExams = () => S.exams.filter((e) => e.date >= ymd() && !handedIn(e)).sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
  const pastExams = () => S.exams.filter((e) => e.date < ymd() || handedIn(e)).sort((a, b) => (a.date < b.date ? 1 : -1));
  function examUrgency(e) {
    const n = daysBetween(ymd(), e.date);
    return n <= 3 ? 'hot' : n <= 7 ? 'warm' : '';
  }
  function examCountdown(e) {
    const n = daysBetween(ymd(), e.date);
    if (n === 0) return t(isHandIn(e) ? 'dueTodayLbl' : 'examToday');
    if (n === 1) return t(isHandIn(e) ? 'dueTomorrowLbl' : 'examTomorrow');
    return t('inDays', { n });
  }
  const EXAM_KINDS = ['midterm', 'final', 'quiz', 'mock', 'pres', 'hw', 'other'];
  const DEFAULT_WEIGHT = { midterm: 40, final: 60 };

  /* ---------- grades: averages and what she needs in the exams still to come ---------- */
  // A grade counts when it is a plain number from 0 to 100 ("85", "72,5"); letters like "AA" are only shown.
  function scoreOf(e) {
    const g = String(e.grade || '').trim().replace(',', '.');
    if (!/^\d{1,3}(\.\d+)?$/.test(g)) return null;
    const v = Number(g);
    return v <= 100 ? v : null;
  }
  // Weights in % when she gave any for this subject; otherwise every exam counts the same.
  function gradeInfo(subject, target) {
    const list = S.exams.filter((e) => sameText(e.subject, subject) && e.kind !== 'mock');
    const weighted = list.some((e) => e.weight > 0);
    const w = (e) => (weighted ? (e.weight > 0 ? e.weight : 0) : 1);
    const graded = list.filter((e) => scoreOf(e) != null && w(e) > 0);
    const open = list.filter((e) => scoreOf(e) == null && w(e) > 0 && e.date >= ymd() && !handedIn(e));
    const wG = graded.reduce((a, e) => a + w(e), 0), wO = open.reduce((a, e) => a + w(e), 0);
    const pts = graded.reduce((a, e) => a + w(e) * scoreOf(e), 0);
    const avg = wG ? pts / wG : null;
    // the same score in every exam still to come that brings the whole average to the target
    const need = wO ? (target * (wG + wO) - pts) / wO : null;
    const unweighted = weighted ? list.filter((e) => scoreOf(e) != null && !(e.weight > 0)) : [];
    return { list, graded, open, avg, need, target, weighted, wG, wO, unweighted, w };
  }
  const courseTarget = (c) => (c && c.target > 0 ? c.target : S.settings.passMark || 50);
  // Every subject with at least one exam that counts: her courses first, then other subjects she typed.
  function gradeSubjects() {
    const out = S.courses.map((c) => ({ name: c.name, color: c.color, course: c }));
    S.exams.forEach((e) => { if (e.subject && e.kind !== 'mock' && !out.some((x) => sameText(x.name, e.subject))) out.push({ name: e.subject, color: '', course: null }); });
    return out.map((x) => ({ ...x, g: gradeInfo(x.name, courseTarget(x.course)) })).filter((x) => x.g.list.length);
  }
  const fmtScore = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 }));

  /* ---------- study plan: an exam's study goal spread over the days left ---------- */
  function studyPlan(e) {
    const today = ymd();
    const left = daysBetween(today, e.date); // 0 = the exam is today
    const from = e.planFrom && e.planFrom < today ? e.planFrom : addDays(today, -60);
    const before = e.studyGoal ? studyBetween(from, addDays(today, -1), e.subject) : 0;
    const doneToday = studyBetween(today, today, e.subject);
    const remaining = Math.max(0, (e.studyGoal || 0) - before);
    const todayGoal = e.studyGoal ? Math.min(remaining, Math.ceil(remaining / Math.max(1, left) / 5) * 5) : 0;
    const topics = e.topics || [];
    return { left, todayGoal, doneToday, todayLeft: Math.max(0, todayGoal - doneToday), studied: before + doneToday, remaining,
      topics, nextTopic: topics.find((x) => !x.done) || null, topicsDone: topics.filter((x) => x.done).length };
  }
  const planExams = () => upcomingExams().filter((e) => (e.studyGoal > 0 || (e.topics || []).some((x) => !x.done)) && daysBetween(ymd(), e.date) <= 21);
  const kindLabel = (k) => (EXAM_KINDS.includes(k) ? (k === 'other' ? '' : t('kind_' + k)) : String(k || ''));
  const examTitle = (e) => [e.subject, kindLabel(e.kind)].filter(Boolean).join(' · ');
  // All subjects she can pick for the timer, exams or goals: courses first, then subjects she has used.
  function knownSubjects() {
    const list = S.courses.map((c) => c.name);
    S.study.slice().reverse().forEach((x) => { if (x.subject && !list.some((y) => sameText(y, x.subject))) list.push(x.subject); });
    return list.slice(0, 10);
  }

  /* ---------- theme ---------- */
  const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function resolvedTheme() {
    const th = S.settings.theme || 'auto';
    if (th === 'auto') return darkMq && darkMq.matches ? 'dark' : 'light';
    return th;
  }
  function applyTheme() {
    const th = resolvedTheme();
    document.documentElement.dataset.theme = th;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', th === 'dark' ? '#17131d' : '#fbe3ee');
    if (IS_NATIVE) NATIVE.setBars(th === 'dark');
  }
  if (darkMq && darkMq.addEventListener) darkMq.addEventListener('change', () => { if ((S.settings.theme || 'auto') === 'auto') applyTheme(); });

  /* ---------- sound & haptics ---------- */
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; } }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  function tone(freqs, { dur = 0.12, gap = 0.09, gain = 0.07, type = 'sine', slide = 0 } = {}) {
    const ctx = audioCtx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      const t0 = now + i * gap;
      o.type = type; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    });
  }
  const sfx = {
    pop() { if (S.settings.sfx) tone([620], { dur: 0.09, gain: 0.06, slide: 1.5 }); },
    tick() { if (S.settings.sfx) tone([880], { dur: 0.05, gain: 0.035 }); },
    success() { if (S.settings.sfx) tone([523.25, 659.25, 783.99, 1046.5], { dur: 0.32, gap: 0.09, gain: 0.06 }); },
    chime() { if (S.settings.sfx) tone([783.99, 659.25, 523.25, 659.25, 783.99], { dur: 0.6, gap: 0.16, gain: 0.08 }); },
    coin() { if (S.settings.sfx) tone([987.77, 1318.5], { dur: 0.14, gap: 0.07, gain: 0.05, type: 'triangle' }); },
  };
  function haptic(p) { if (S.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* unsupported */ } } }

  /* ---------- small UI pieces ---------- */
  function ring(pct, size, stroke, id, colors) {
    const r = (size - stroke) / 2, Cn = 2 * Math.PI * r;
    const [c1, c2] = colors || ['#f4a7c3', '#9a7fe0'];
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" style="stroke:var(--line)" stroke-width="${stroke}" fill="none"/>
      <circle class="ringfg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="url(#${id})" stroke-width="${stroke}" fill="none" stroke-linecap="round"
        stroke-dasharray="${Cn}" stroke-dashoffset="${Cn * (1 - clamp(pct, 0, 100) / 100)}" style="transition:stroke-dashoffset .5s"/></svg>`;
  }

  let toastTimer = null, toastAction = null;
  function toast(msg, action) {
    const el = $('#toast');
    if (!el) return;
    toastAction = action || null;
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" data-act="toastaction">${esc(action.label)}</button>` : ''}`;
    el.classList.toggle('noaction', !action);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); toastAction = null; }, action ? 4500 : 2400);
  }

  function confetti(n = 70) {
    if (reduceMotion()) return;
    const root = $('#confetti');
    if (!root) return;
    const colors = ['#f4a7c3', '#c8b6f0', '#a8e2c9', '#ffd3b6', '#b8dcff', '#ffe39a', '#e9779f'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = 1.6 + Math.random() * 1.6 + 's';
      p.style.animationDelay = Math.random() * 0.4 + 's';
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      if (Math.random() > 0.6) p.style.borderRadius = '50%';
      root.appendChild(p);
      setTimeout(() => p.remove(), 3800);
    }
  }
  function celebrate(level) {
    petCheer();
    if (level === 'big') { confetti(120); sfx.success(); haptic([30, 40, 30]); }
    else if (level === 'mid') { confetti(45); sfx.pop(); haptic(25); }
    else { sfx.pop(); haptic(15); }
  }

  /* ---------- sheets (with Android back button support) ---------- */
  let modalOpen = false, ignorePop = 0, modalCleanup = null;
  function openModal(html, onMount, opts) {
    const root = $('#modal-root');
    if (modalCleanup) { try { modalCleanup(); } catch (e) { /* ignore */ } modalCleanup = null; }
    root.innerHTML = `<div class="overlay" data-act="overlay"><div class="sheet" role="dialog" aria-modal="true"${opts && opts.label ? ` aria-label="${esc(opts.label)}"` : ''}><div class="grab"></div>${html}</div></div>`;
    if (!modalOpen) { history.pushState({ bloom: 'modal' }, ''); modalOpen = true; }
    document.body.classList.add('modal-open');
    const sheet = root.querySelector('.sheet');
    if (onMount) modalCleanup = onMount(sheet) || null;
    const focusEl = sheet.querySelector('[autofocus]');
    if (focusEl) setTimeout(() => focusEl.focus(), 260);
    return sheet;
  }
  let renderAfterModal = false; // something changed behind the sheet (e.g. a backup finished): redraw once it closes
  function closeModal(fromPop) {
    if (modalCleanup) { try { modalCleanup(); } catch (e) { /* ignore */ } modalCleanup = null; }
    $('#modal-root').innerHTML = '';
    if (modalOpen && !fromPop) histGo(-1);
    modalOpen = false;
    document.body.classList.remove('modal-open');
    if (renderAfterModal) { renderAfterModal = false; afterNav(render); }
  }

  /* ---------- pet drawing ---------- */
  const PET_DEFAULT_NAMES = { bunny: 'Pamuk', llama: 'Lami', capy: 'Kapi' };
  const PET_EMOJI = { bunny: '🐰', llama: '🦙', capy: '🦫' };
  const GEO = {
    bunny: { top: 30, eyeY: 54, eyeDX: 12, cheekY: 66, cheekDX: 21, chin: 91 },
    llama: { top: 23, eyeY: 58, eyeDX: 11, cheekY: 68, cheekDX: 20, chin: 92 },
    capy: { top: 35, eyeY: 57, eyeDX: 14, cheekY: 66, cheekDX: 26, chin: 90 },
  };
  const flower = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map((r) => `<ellipse rx="3.2" ry="5" cy="-4" fill="${c}" transform="rotate(${r})"/>`).join('')}<circle r="2.6" fill="#ffd36e"/></g>`;
  const ITEM_SVG = {
    bow: (g) => `<g transform="translate(67 ${g.top + 5}) rotate(15)"><path d="M0 0 l-11 -7 l0 14z" fill="#ff7fa8"/><path d="M0 0 l11 -7 l0 14z" fill="#ff7fa8"/><circle r="3.5" fill="#ff5c93"/></g>`,
    flowercrown: (g) => flower(33, g.top + 5, '#ffb3cf') + flower(43, g.top + 1, '#c9b6f2') + flower(57, g.top + 1, '#a8e6cf') + flower(67, g.top + 5, '#ffb3cf'),
    crown: (g) => `<path d="M35 ${g.top + 4} l4 -15 l8 10 l3 -14 l3 14 l8 -10 l4 15z" fill="#ffd36e" stroke="#e9ad2f" stroke-width="1.5" stroke-linejoin="round"/><circle cx="50" cy="${g.top - 7}" r="2.4" fill="#ff8fb1"/><circle cx="40" cy="${g.top - 3}" r="1.8" fill="#9c84e0"/><circle cx="60" cy="${g.top - 3}" r="1.8" fill="#9c84e0"/>`,
    beret: (g) => `<ellipse cx="47" cy="${g.top + 1}" rx="21" ry="8" fill="#e85a7a"/><circle cx="47" cy="${g.top - 7}" r="2.6" fill="#c23f5f"/>`,
    tophat: (g) => `<ellipse cx="50" cy="${g.top + 2}" rx="19" ry="4.5" fill="#3f3247"/><rect x="39" y="${g.top - 18}" width="22" height="20" rx="3" fill="#3f3247"/><rect x="39" y="${g.top - 5}" width="22" height="4" fill="#ff7fa8"/>`,
    cap: (g) => `<path d="M34 ${g.top + 4} a16 15 0 0 1 32 0z" fill="#7fb8f0"/><path d="M60 ${g.top + 3} q14 -1 18 4 q-10 2 -18 0z" fill="#5f9fe0"/><circle cx="50" cy="${g.top - 10}" r="2.2" fill="#5f9fe0"/>`,
    gradcap: (g) => `<path d="M50 ${g.top - 12} l24 8 l-24 8 l-24 -8z" fill="#3f3247"/><path d="M38 ${g.top - 1} l0 6 q12 6 24 0 l0 -6 l-12 4z" fill="#56465f"/><path d="M73 ${g.top - 4} l0 12" stroke="#ffd36e" stroke-width="2"/><circle cx="73" cy="${g.top + 9}" r="2.4" fill="#ffd36e"/>`,
    strawhat: (g) => `<ellipse cx="50" cy="${g.top + 2}" rx="27" ry="6.5" fill="#f3d28b" stroke="#ddb565" stroke-width="1"/><ellipse cx="50" cy="${g.top - 3}" rx="14" ry="9" fill="#f6dc9c"/><rect x="36" y="${g.top - 3}" width="28" height="4" rx="2" fill="#ff8fb1"/>`,
    glasses: (g) => `<g fill="none" stroke="#5b4b66" stroke-width="2.2"><circle cx="${50 - g.eyeDX}" cy="${g.eyeY}" r="8"/><circle cx="${50 + g.eyeDX}" cy="${g.eyeY}" r="8"/><path d="M${50 - g.eyeDX + 8} ${g.eyeY} q${g.eyeDX - 8} -4 ${2 * g.eyeDX - 16} 0"/></g>`,
    sunglasses: (g) => `<g fill="#3f3247"><rect x="${50 - g.eyeDX - 9}" y="${g.eyeY - 6}" width="18" height="12" rx="5"/><rect x="${50 + g.eyeDX - 9}" y="${g.eyeY - 6}" width="18" height="12" rx="5"/><rect x="${50 - g.eyeDX + 8}" y="${g.eyeY - 3}" width="${2 * g.eyeDX - 16}" height="2.5"/></g><path d="M${50 - g.eyeDX - 5} ${g.eyeY - 3} l4 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
    hearts: (g) => [50 - g.cheekDX, 50 + g.cheekDX].map((x) => `<path transform="translate(${x} ${g.cheekY})" d="M0 3 c-4 -3 -6 -6 -3 -8 c2 -1 3 0 3 1 c0 -1 1 -2 3 -1 c3 2 1 5 -3 8z" fill="#ff6f9c"/>`).join(''),
    stars: (g) => [[50 - g.cheekDX - 3, g.cheekY - 9], [50 + g.cheekDX + 2, g.cheekY - 11]].map(([x, y]) => `<path transform="translate(${x} ${y})" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/>`).join(''),
    scarf: (g) => `<path d="M30 ${g.chin - 4} q20 9 40 0 l0 6 q-20 9 -40 0z" fill="#ff8fb1"/><path d="M60 ${g.chin + 1} l5 9 l-8 0z" fill="#ff7aa3"/>`,
    bowtie: (g) => `<g transform="translate(50 ${g.chin - 1})"><path d="M0 0 l-10 -6 l0 12z" fill="#9c84e0"/><path d="M0 0 l10 -6 l0 12z" fill="#9c84e0"/><circle r="3" fill="#7d63c9"/></g>`,
    necklace: (g) => `<path d="M33 ${g.chin - 6} q17 12 34 0" fill="none" stroke="#f3d28b" stroke-width="1.5"/>${[36, 43, 50, 57, 64].map((x, i) => `<circle cx="${x}" cy="${g.chin - 6 + [2.6, 5.4, 6.3, 5.4, 2.6][i]}" r="2.6" fill="${['#ffb3cf', '#c9b6f2', '#fff', '#c9b6f2', '#ffb3cf'][i]}"/>`).join('')}`,
  };

  function petMood() {
    const h = new Date().getHours(), m = h * 60 + new Date().getMinutes();
    const sl = hmToMin(S.settings.sleep || '23:30'), wk = hmToMin(S.settings.wake || '08:00');
    const asleep = sl > wk ? (m >= sl || m < wk) : (m >= sl && m < wk);
    return asleep ? 'sleep' : 'happy';
  }

  // opts: { mood, species, equip, cls }
  function mascot(size = 74, opts = {}) {
    const species = opts.species || S.settings.pet || 'bunny';
    const g = GEO[species] || GEO.bunny;
    const mood = opts.mood || 'happy';
    const equip = opts.equip || S.equip || {};
    const sleep = mood === 'sleep', joy = mood === 'joy', miss = mood === 'miss';
    // joy: happy closed eyes (^ ^) and sparkles; miss: a little tear
    const eyes = sleep
      ? `<path d="M${50 - g.eyeDX - 5} ${g.eyeY} q5 4 10 0 M${50 + g.eyeDX - 5} ${g.eyeY} q5 4 10 0" stroke="#4a3b52" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : joy
      ? `<path d="M${50 - g.eyeDX - 5} ${g.eyeY + 2} q5 -7 10 0 M${50 + g.eyeDX - 5} ${g.eyeY + 2} q5 -7 10 0" stroke="#4a3b52" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : `<circle cx="${50 - g.eyeDX}" cy="${g.eyeY}" r="5" fill="#4a3b52"/><circle cx="${50 + g.eyeDX}" cy="${g.eyeY}" r="5" fill="#4a3b52"/><circle cx="${52 - g.eyeDX}" cy="${g.eyeY - 2}" r="1.8" fill="#fff"/><circle cx="${52 + g.eyeDX}" cy="${g.eyeY - 2}" r="1.8" fill="#fff"/>`;
    const cheeks = `<circle cx="${50 - g.cheekDX}" cy="${g.cheekY}" r="6" fill="#ffc2d4" opacity=".8"/><circle cx="${50 + g.cheekDX}" cy="${g.cheekY}" r="6" fill="#ffc2d4" opacity=".8"/>`;
    let body = '';
    if (species === 'llama') {
      body = `<ellipse cx="33" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(-18 33 26)"/>
        <ellipse cx="33" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(-18 33 27)"/>
        <ellipse cx="67" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(18 67 26)"/>
        <ellipse cx="67" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(18 67 27)"/>
        <ellipse cx="50" cy="62" rx="28" ry="31" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2"/>
        <circle cx="40" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="60" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="50" cy="32" r="9.5" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/>
        <ellipse cx="50" cy="77" rx="14" ry="10" fill="#f6e3cc"/>
        ${cheeks}${eyes}<path d="M44 77 q3 4 6 0 q3 4 6 0" stroke="#7a4b5f" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    } else if (species === 'capy') {
      body = `<circle cx="27" cy="39" r="7" fill="#a97650"/><circle cx="27" cy="39" r="3.5" fill="#86593b"/>
        <circle cx="73" cy="39" r="7" fill="#a97650"/><circle cx="73" cy="39" r="3.5" fill="#86593b"/>
        <rect x="16" y="35" width="68" height="56" rx="27" fill="#c8936a" stroke="#a97650" stroke-width="2"/>
        <ellipse cx="50" cy="75" rx="22" ry="13" fill="#b27e57"/>
        <ellipse cx="44" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/><ellipse cx="56" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/>
        ${cheeks}${eyes}<path d="M45 80 q5 4 10 0" stroke="#5a3a28" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${equip.head ? '' : '<circle cx="50" cy="29" r="8" fill="#ffb347" stroke="#f39a2a" stroke-width="1.5"/><path d="M50 21 q4 -5 9 -2 q-4 4 -9 2z" fill="#7cc26a"/>'}`;
    } else {
      const mouth = miss
        ? '<path d="M44 69 q6 -5 12 0" stroke="#7a4b5f" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : sleep
        ? '<path d="M44 66 q6 4 12 0" stroke="#7a4b5f" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : '<path d="M42 64 q8 9 16 0" stroke="#7a4b5f" stroke-width="3" fill="#ff9fb8" stroke-linecap="round"/>';
      body = `<ellipse cx="34" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(-12 34 22)"/>
        <ellipse cx="34" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(-12 34 24)"/>
        <ellipse cx="66" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(12 66 22)"/>
        <ellipse cx="66" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(12 66 24)"/>
        <circle cx="50" cy="60" r="32" fill="#fff" stroke="#f3c6d6" stroke-width="2"/>${cheeks}${eyes}${mouth}`;
    }
    const extra = joy
      ? `<path transform="translate(${50 - g.eyeDX - 14} ${g.eyeY - 14})" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/><path transform="translate(${50 + g.eyeDX + 14} ${g.eyeY - 16}) scale(.8)" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/>`
      : miss ? `<path d="M${50 + g.eyeDX + 2} ${g.eyeY + 5} q-3 5 0 7 q3 -2 0 -7z" fill="#8fd0ff"/><path d="M${50 - g.eyeDX - 6} ${g.eyeY - 9} l8 -2 M${50 + g.eyeDX + 6} ${g.eyeY - 9} l-8 -2" stroke="#4a3b52" stroke-width="2" stroke-linecap="round"/>` : '';
    const acc = ['neck', 'face', 'head'].map((slot) => (equip[slot] && ITEM_SVG[equip[slot]] ? ITEM_SVG[equip[slot]](g) : '')).join('');
    const zzz = sleep && opts.zzz ? '<text x="74" y="22" font-size="13" font-weight="800" fill="#9c84e0">z</text><text x="82" y="13" font-size="10" font-weight="800" fill="#9c84e0">z</text>' : '';
    return `<svg class="mascot ${opts.cls || ''}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${body}${extra}${acc}${zzz}</svg>`;
  }

  /* ---------- XP, level, coins ---------- */
  function xpTotal() {
    const habitLogs = S.habits.reduce((a, h) => a + Object.values(h.log).filter(Boolean).length, 0);
    const ms = S.goals.reduce((a, g) => a + g.milestones.filter((m) => m.done).length, 0);
    const chIns = S.challenges.reduce((a, c) => a + Object.keys(c.log || {}).length, 0) + (S.chCheckins || 0);
    const attended = Object.values(S.att).filter((v) => v === 'y').length;
    return habitLogs * 10 + tasksDoneTotal() * 5 + fullSessions() * 15 + journalDays().length * 5 + ms * 10
      + S.journeysDone.length * 50 + S.challengesDone.length * 40 + chIns * 5 + attended * 3;
  }
  const xpFor = (l) => 25 * (l - 1) * l; // 0, 50, 150, 300, 500, 750...
  function petLevel() {
    const xp = xpTotal();
    let level = 1;
    while (xp >= xpFor(level + 1)) level++;
    const cur = xpFor(level), next = xpFor(level + 1);
    return { xp, level, into: xp - cur, need: next - cur, pct: Math.round(((xp - cur) / (next - cur)) * 100) };
  }
  const coinsEarned = () => Math.floor(xpTotal() / 5) + (S.coinsBonus || 0);
  const coins = () => Math.max(0, coinsEarned() - (S.coinsSpent || 0));
  const petStage = (lvl) => (L().stages || I18N.tr.stages)[lvl >= 7 ? 3 : lvl >= 5 ? 2 : lvl >= 3 ? 1 : 0];

  // Wardrobe: gifts unlock with level, the rest are bought with coins.
  const SHOP = [
    { id: 'bow', slot: 'head', ic: '🎀', gift: 2, name: ['Kurdele', 'Bow'] },
    { id: 'flowercrown', slot: 'head', ic: '🌼', gift: 4, name: ['Çiçek tacı', 'Flower crown'] },
    { id: 'crown', slot: 'head', ic: '👑', gift: 7, name: ['Prenses tacı', 'Princess crown'] },
    { id: 'beret', slot: 'head', ic: '🎨', price: 40, name: ['Bere', 'Beret'] },
    { id: 'cap', slot: 'head', ic: '🧢', price: 30, name: ['Şapka', 'Cap'] },
    { id: 'strawhat', slot: 'head', ic: '👒', price: 50, name: ['Hasır şapka', 'Straw hat'] },
    { id: 'tophat', slot: 'head', ic: '🎩', price: 70, name: ['Silindir', 'Top hat'] },
    { id: 'gradcap', slot: 'head', ic: '🎓', price: 90, name: ['Mezuniyet kepi', 'Grad cap'] },
    { id: 'hearts', slot: 'face', ic: '💗', gift: 3, name: ['Kalpler', 'Hearts'] },
    { id: 'stars', slot: 'face', ic: '✨', price: 30, name: ['Yıldızlar', 'Stars'] },
    { id: 'glasses', slot: 'face', ic: '👓', price: 40, name: ['Gözlük', 'Glasses'] },
    { id: 'sunglasses', slot: 'face', ic: '🕶️', price: 50, name: ['Güneş gözlüğü', 'Sunglasses'] },
    { id: 'bowtie', slot: 'neck', ic: '🎀', price: 30, name: ['Papyon', 'Bow tie'] },
    { id: 'scarf', slot: 'neck', ic: '🧣', price: 40, name: ['Atkı', 'Scarf'] },
    { id: 'necklace', slot: 'neck', ic: '📿', price: 55, name: ['Kolye', 'Necklace'] },
    { id: 'pink', slot: 'room', ic: '🎀', price: 0, name: ['Pembe oda', 'Pink room'] },
    { id: 'garden', slot: 'room', ic: '🌷', price: 60, name: ['Bahçe', 'Garden'] },
    { id: 'night', slot: 'room', ic: '🌙', price: 60, name: ['Yıldızlı gece', 'Starry night'] },
    { id: 'library', slot: 'room', ic: '📚', price: 70, name: ['Kütüphane', 'Library'] },
    { id: 'beach', slot: 'room', ic: '🏖️', price: 80, name: ['Sahil', 'Beach'] },
  ];
  const ROOM_DECO = {
    // [emoji, left %, top %]: kept out of the top band, where the pet's name and the coins sit
    pink: [['🎀', 10, 40], ['💕', 84, 36]], garden: [['🌷', 8, 66], ['🌼', 84, 64], ['☀️', 84, 30]], night: [['⭐', 10, 34], ['✨', 24, 48], ['🌙', 84, 30]],
    library: [['📚', 8, 40], ['🕯️', 86, 36], ['📖', 82, 66]], beach: [['🌴', 6, 46], ['🐚', 84, 68], ['☀️', 84, 30]],
  };
  const itemOwned = (it, lvl) => (it.price === 0 && !it.season) || (it.gift ? lvl >= it.gift : S.owned.includes(it.id));

  /* ---------- badges ---------- */
  function routineCompletedEver(r) {
    for (let i = 0; i < 120; i++) {
      const d = addDays(ymd(), -i);
      const hs = routineHabits(r, d);
      if (hs.length && hs.every((h) => h.log[d])) return true;
    }
    return false;
  }
  const goalsDone = () => S.goals.filter((g) => g.milestones.length && g.milestones.every((m) => m.done)).length;
  const BADGES = [
    ['first_habit', '🌱', ['İlk adım', 'First step'], ['İlk alışkanlığını tamamla', 'Complete your first habit'], () => S.habits.some((h) => Object.values(h.log).some(Boolean))],
    ['morning', '🌅', ['Sabah insanı', 'Morning person'], ['Sabah rutininin hepsini bitir', 'Finish a whole morning routine'], () => routineCompletedEver('morning')],
    ['evening', '🌙', ['Gece kuşu', 'Night owl'], ['Akşam rutininin hepsini bitir', 'Finish a whole evening routine'], () => routineCompletedEver('evening')],
    ['streak3', '🔥', ['3 gün seri', '3-day streak'], ['Bir alışkanlıkta 3 gün seri yap', 'Reach a 3-day streak'], () => maxStreak() >= 3],
    ['streak7', '💪', ['1 hafta seri', '1-week streak'], ['7 gün seri yap', 'Reach a 7-day streak'], () => maxStreak() >= 7],
    ['streak30', '👑', ['30 gün seri', '30-day streak'], ['30 gün seri yap', 'Reach a 30-day streak'], () => maxStreak() >= 30],
    ['focus1', '⏳', ['İlk odak', 'First focus'], ['Bir odak seansını bitir', 'Finish a focus session'], () => fullSessions() >= 1],
    ['garden10', '🌷', ['Bahçıvan', 'Gardener'], ['Bahçende 10 çiçek olsun', 'Grow 10 flowers'], () => fullSessions() >= 10],
    ['study10h', '📚', ['Çalışkan arı', 'Busy bee'], ['Toplam 10 saat çalış', 'Study 10 hours in total'], () => studyTotal() >= 600],
    ['tasks10', '✅', ['İş bitirici', 'Go-getter'], ['10 görev tamamla', 'Complete 10 tasks'], () => tasksDoneTotal() >= 10],
    ['tasks50', '🏅', ['Süper üretken', 'Super productive'], ['50 görev tamamla', 'Complete 50 tasks'], () => tasksDoneTotal() >= 50],
    ['classes10', '🎓', ['Derslerin yıldızı', 'Class star'], ['10 derse katıl', 'Attend 10 classes'], () => Object.values(S.att).filter((v) => v === 'y').length >= 10],
    ['goal1', '🏆', ['Hayal gerçek oldu', 'Dream come true'], ['Bir hedefi tamamla', 'Complete a goal'], () => goalsDone() >= 1],
    ['journal7', '📔', ['Sevgili günlük', 'Dear diary'], ['7 gün günlük yaz', 'Journal on 7 days'], () => journalDays().length >= 7],
    ['challenge1', '🥇', ['Meydan okuyan', 'Challenger'], ['Bir meydan okumayı tamamla', 'Complete a challenge'], () => S.challengesDone.length >= 1],
    ['journey1', '🗺️', ['Gezgin', 'Explorer'], ['Bir yolculuğu tamamla', 'Complete a journey'], () => S.journeysDone.length >= 1],
  ];
  const earnedBadges = () => BADGES.filter((b) => { try { return b[4](); } catch (e) { return false; } }).map((b) => b[0]);

  function checkRewards(silent) {
    const earned = earnedBadges();
    const lvl = petLevel().level;
    if (S.badgesSeen == null || silent) { S.badgesSeen = earned; S.levelSeen = lvl; return; }
    const fresh = earned.filter((id) => !S.badgesSeen.includes(id));
    let delay = 600;
    if (fresh.length) {
      const b = BADGES.find((x) => x[0] === fresh[0]);
      setTimeout(() => { toast(t('newBadge', { b: b[1] + ' ' + b[2][li()] })); confetti(70); sfx.success(); }, delay);
      delay += 2600;
      S.badgesSeen = S.badgesSeen.concat(fresh);
    }
    if (lvl > (S.levelSeen || 1)) {
      const gift = SHOP.find((it) => it.gift && it.gift > (S.levelSeen || 1) && it.gift <= lvl);
      setTimeout(() => {
        toast(gift ? t('levelUpGift', { n: lvl, g: gift.ic + ' ' + gift.name[li()] }) : t('levelUp', { n: lvl }), { label: t('see'), fn: () => go('me', 'pet') });
        confetti(110); sfx.success();
      }, delay);
    }
    const changed = fresh.length || lvl > (S.levelSeen || 1);
    S.levelSeen = Math.max(lvl, S.levelSeen || 1);
    if (changed) save();
  }

  // What the pet says when tapped: useful first, sweet otherwise.
  function petLine() {
    const d = ymd();
    if (petMood() === 'sleep') return t('petSleep');
    if (petMissing) { petMissing = false; return t('petMissed'); }
    const lines = [];
    if (isHoliday()) lines.push(t(ymd().slice(5) >= '12-25' || ymd().slice(5) <= '01-06' ? 'petNewYear' : 'petXmas'));
    const water = habitsDue(d).find((h) => (h.target || 1) > 1 && !h.log[d]);
    if (water) lines.push(t('petCount', { e: water.emoji, n: habitCount(water, d), t: water.target, h: water.name }));
    const ex = upcomingExams()[0];
    if (ex && daysBetween(d, ex.date) <= 3) lines.push(t('petExam', { s: examTitle(ex), c: lc(examCountdown(ex)) }));
    const left = tasksOn(d).filter((x) => !x.done).length;
    const p = dayProgress(d);
    if (p.total && p.done === p.total) lines.push(t('petAllDone'));
    else if (left) lines.push(t('petTasksLeft', { n: left }));
    const cls = classesOn(d).find((c) => hmToMin(c.start) > nowMin());
    if (cls) lines.push(t('petNextClass', { c: cls.c.name, time: cls.start }));
    const sweet = L().petSweet || I18N.tr.petSweet;
    lines.push(sweet[Math.floor(Math.random() * sweet.length)]);
    return lines[Math.floor(Math.random() * Math.min(lines.length, 2))] || lines[0];
  }
  /* ---------- pet life: moods, care, seasonal wardrobe and the holidays, the living garden ----------
     S.care: { 'YYYY-MM-DD': { f: 1, p: 1 } } (fed / played that day, last 14 days), S.coinsBonus: coins from care and
     the holiday calendar, S.advent: { y: year, o: { day: reward } }, S.lastDay: the last day Bloom was opened. */

  // Seasons (Turkey): winter Dec–Feb, spring Mar–May, summer Jun–Aug, autumn Sep–Nov. The holidays: 1 Dec – 6 Jan.
  function seasonOf(d = ymd()) { const m = Number(d.slice(5, 7)); return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'; }
  function isHoliday(d = ymd()) { const md = d.slice(5); return md >= '12-01' || md <= '01-06'; }
  const SEASON_IC = { winter: '❄️', spring: '🌸', summer: '☀️', autumn: '🍂', xmas: '🎄' };
  const inSeason = (it, d = ymd()) => !it.season || (it.season === 'xmas' ? isHoliday(d) : seasonOf(d) === it.season);

  // Seasonal things: on sale only in their season (the holiday ones in the holiday weeks); once hers, they stay.
  SHOP.push(
    { id: 'santahat', slot: 'head', ic: '🎅', price: 0, season: 'xmas', name: ['Noel Baba şapkası', 'Santa hat'] },
    { id: 'antlers', slot: 'head', ic: '🦌', price: 40, season: 'xmas', name: ['Geyik boynuzu', 'Reindeer antlers'] },
    { id: 'bell', slot: 'neck', ic: '🔔', price: 30, season: 'xmas', name: ['Çıngırak', 'Jingle bell'] },
    { id: 'xmasscarf', slot: 'neck', ic: '🧣', price: 35, season: 'xmas', name: ['Yılbaşı atkısı', 'Holiday scarf'] },
    { id: 'xmas', slot: 'room', ic: '🎄', price: 60, season: 'xmas', name: ['Yılbaşı odası', 'Holiday room'] },
    { id: 'partyhat', slot: 'head', ic: '🥳', advent: 31, name: ['Yeni yıl şapkası', 'New Year hat'] },
    { id: 'earmuffs', slot: 'head', ic: '🎧', price: 35, season: 'winter', name: ['Kulaklık', 'Earmuffs'] },
    { id: 'snowy', slot: 'room', ic: '⛄', price: 60, season: 'winter', name: ['Karlı bahçe', 'Snowy garden'] },
    { id: 'blossom', slot: 'head', ic: '🌸', price: 35, season: 'spring', name: ['Sakura tacı', 'Blossom crown'] },
    { id: 'spring', slot: 'room', ic: '🌷', price: 60, season: 'spring', name: ['Bahar çayırı', 'Spring meadow'] },
    { id: 'sunflower', slot: 'head', ic: '🌻', price: 35, season: 'summer', name: ['Ayçiçeği', 'Sunflower'] },
    { id: 'leafcrown', slot: 'head', ic: '🍁', price: 35, season: 'autumn', name: ['Yaprak tacı', 'Leaf crown'] },
    { id: 'autumn', slot: 'room', ic: '🍂', price: 60, season: 'autumn', name: ['Sonbahar ormanı', 'Autumn woods'] },
  );
  Object.assign(ROOM_DECO, {
    xmas: [['🎄', 6, 44], ['🎁', 14, 70], ['⭐', 84, 32], ['🎁', 84, 70]],
    snowy: [['⛄', 8, 52], ['❄️', 84, 34], ['🌲', 84, 60]],
    spring: [['🌷', 8, 66], ['🦋', 82, 36], ['🌸', 86, 64]],
    autumn: [['🍁', 8, 40], ['🍄', 10, 70], ['🍂', 84, 64], ['🎃', 86, 34]],
  });
  Object.assign(ITEM_SVG, {
    santahat: (g) => `<path d="M33 ${g.top + 3} q15 -30 36 -14 q8 6 6 16z" fill="#e8455e"/><circle cx="77" cy="${g.top + 6}" r="4.5" fill="#fff"/><rect x="30" y="${g.top}" width="42" height="8" rx="4" fill="#fff"/>`,
    antlers: (g) => ['M38', 'M62'].map((m, i) => { const s = i ? 1 : -1; return `<path d="${m} ${g.top + 4} q${s * 2} -12 ${s * 8} -18 m${-s * 3} 6 q${s * 5} -2 ${s * 8} -8 m${-s * 7} 4 q${-s * 2} -4 ${-s * 1} -8" stroke="#a97650" stroke-width="3.2" fill="none" stroke-linecap="round"/>`; }).join(''),
    bell: (g) => `<path d="M32 ${g.chin - 6} q18 10 36 0" stroke="#e8455e" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M45 ${g.chin + 5} q0 -9 5 -9 q5 0 5 9z" fill="#ffd36e" stroke="#e9ad2f" stroke-width="1"/><circle cx="50" cy="${g.chin + 6}" r="1.8" fill="#e9ad2f"/>`,
    xmasscarf: (g) => `<path d="M30 ${g.chin - 4} q20 9 40 0 l0 6 q-20 9 -40 0z" fill="#e8455e"/><path d="M36 ${g.chin - 1} l0 6 M44 ${g.chin + 1} l0 6 M52 ${g.chin + 1} l0 6 M60 ${g.chin} l0 6" stroke="#fff" stroke-width="2.4"/><path d="M60 ${g.chin + 1} l5 10 l-8 0z" fill="#3fa36b"/>`,
    partyhat: (g) => `<path d="M42 ${g.top + 3} l9 -24 l9 24z" fill="#9c84e0"/><path d="M45 ${g.top - 5} l12 0 M47 ${g.top - 11} l8 0" stroke="#ffd36e" stroke-width="2.4"/><circle cx="51" cy="${g.top - 22}" r="3.2" fill="#ff8fb1"/>`,
    earmuffs: (g) => `<path d="M26 ${g.eyeY - 6} q24 -${g.eyeY - g.top + 12} 48 0" stroke="#c9b6f2" stroke-width="3.5" fill="none"/><circle cx="24" cy="${g.eyeY - 2}" r="8" fill="#ffc7d9"/><circle cx="76" cy="${g.eyeY - 2}" r="8" fill="#ffc7d9"/>`,
    blossom: (g) => flower(36, g.top + 4, '#ffc7d9', 0.9) + flower(50, g.top - 1, '#ffe0ec', 1) + flower(64, g.top + 4, '#ffc7d9', 0.9),
    sunflower: (g) => `<g transform="translate(68 ${g.top + 4})">${[0, 40, 80, 120, 160, 200, 240, 280, 320].map((r) => `<ellipse rx="2.6" ry="6" cy="-6" fill="#ffc93c" transform="rotate(${r})"/>`).join('')}<circle r="4.5" fill="#8a5a2b"/></g>`,
    leafcrown: (g) => [[34, 6, '#f39a2a', -30], [43, 1, '#e8553a', -10], [57, 1, '#f3c13a', 10], [66, 6, '#e8553a', 30]].map(([x, y, c, r]) => `<path transform="translate(${x} ${g.top + y}) rotate(${r})" d="M0 -8 q6 4 0 9 q-6 -5 0 -9z" fill="${c}"/>`).join(''),
  });

  /* moods: happy, sleep, joy (just finished something), miss (back after two days or more) */
  let petMissing = false;
  function petNoteVisit() {
    const today = ymd();
    if (S.lastDay && daysBetween(S.lastDay, today) >= 2) petMissing = true;
    if (S.lastDay !== today) { S.lastDay = today; quietSave(); }
  }
  function petMoodNow() {
    const base = petMood();
    if (base === 'sleep') return 'sleep';
    if (petMissing) return 'miss';
    if (S.petJoyAt && Date.now() - S.petJoyAt < 20 * 60000) return 'joy';
    return 'happy';
  }
  const petCheer = () => { S.petJoyAt = Date.now(); petMissing = false; };

  /* care: a treat and a game each day, a little love and coins back; nothing bad happens if she skips */
  const TREATS = { bunny: '🥕', llama: '🌿', capy: '🍊' };
  const TOYS = { bunny: '🧶', llama: '🎈', capy: '🫧' };
  const careToday = () => S.care[ymd()] || {};
  function careLove() {
    let n = 0;
    for (let i = 0; i < 3; i++) { const c = S.care[addDays(ymd(), -i)] || {}; n += (c.f ? 1 : 0) + (c.p ? 1 : 0); }
    return Math.min(5, n);
  }
  function careRow() {
    const c = careToday(), sp = S.settings.pet || 'bunny', love = careLove();
    return `<div class="care">
      <button class="btn sm ${c.f ? 'soft' : ''}" data-act="petcare" data-k="f" ${c.f ? 'aria-disabled="true"' : ''}>${TREATS[sp]} ${c.f ? t('careFed') : t('careFeed')}</button>
      <button class="btn sm ${c.p ? 'soft' : ''}" data-act="petcare" data-k="p" ${c.p ? 'aria-disabled="true"' : ''}>${TOYS[sp]} ${c.p ? t('carePlayed') : t('carePlay')}</button>
      <span class="love" role="img" aria-label="${esc(t('loveAria', { n: love }))}">${'💗'.repeat(love)}${'🤍'.repeat(5 - love)}</span></div>`;
  }
  function petCare(k) {
    const d = ymd();
    const c = S.care[d] || (S.care[d] = {});
    if (c[k]) { toast(t(k === 'f' ? 'careFedAlready' : 'carePlayedAlready')); return; }
    c[k] = 1;
    Object.keys(S.care).forEach((x) => { if (x < addDays(d, -13)) delete S.care[x]; });
    S.coinsBonus = (S.coinsBonus || 0) + 2;
    petCheer();
    save();
    const sp = S.settings.pet || 'bunny';
    const stage = $('.room .stage');
    if (stage && !reduceMotion()) {
      const f = document.createElement('span');
      f.className = 'fly ' + (k === 'f' ? 'feed' : 'toy');
      f.textContent = k === 'f' ? TREATS[sp] : TOYS[sp];
      stage.appendChild(f);
    }
    sfx.coin(); haptic(15);
    setTimeout(() => { render(); petHearts(); petSay(t(k === 'f' ? 'petFed' : 'petPlayed')); }, reduceMotion() ? 0 : 750);
    toast(t('careCoins'));
  }

  /* the room: a word from the pet, floating hearts, snow in winter rooms and in the holiday weeks */
  function petSay(text) {
    const stage = $('.room .stage');
    if (!stage) return;
    const old = $('.bubble', stage);
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = 'bubble';
    b.setAttribute('role', 'status');
    b.textContent = text;
    stage.appendChild(b);
    clearTimeout(petSay.tm);
    petSay.tm = setTimeout(() => b.remove(), 4500);
  }
  function petHearts(n = 3) {
    const stage = $('.room .stage');
    if (!stage || reduceMotion()) return;
    for (let i = 0; i < n; i++) {
      const h = document.createElement('span');
      h.className = 'heartfly';
      h.textContent = ['💗', '💕', '✨'][i % 3];
      h.style.left = 38 + Math.random() * 24 + '%';
      h.style.animationDelay = i * 140 + 'ms';
      stage.appendChild(h);
      setTimeout(() => h.remove(), 1600 + i * 140);
    }
  }
  const snowHtml = (n = 14) => `<div class="snow" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:-${(i * 1.3) % 7}s;animation-duration:${6 + (i % 4)}s">❄</i>`).join('')}</div>`;
  const roomSnows = (room) => room === 'xmas' || room === 'snowy' || (isHoliday() && room !== 'beach');

  /* holiday calendar (1–31 December): a little box a day; days she missed can still be opened */
  function adventState() {
    const y = Number(ymd().slice(0, 4));
    if (!S.advent || S.advent.y !== y) S.advent = { y, o: {} };
    return S.advent;
  }
  const adventOn = () => ymd().slice(5, 7) === '12';
  const adventReward = (day) => (day === 31 ? 'partyhat' : day % 6 === 0 || day === 24 ? 10 : 3 + (day % 3));
  function adventCard() {
    if (!adventOn()) return '';
    const A = adventState(), today = Number(ymd().slice(8));
    const ready = Array.from({ length: today }, (_, i) => i + 1).filter((d) => !A.o[d]).length;
    return `<button class="card advent" data-act="advent"><span class="adv-ic" aria-hidden="true">🎄</span>
      <span class="grow"><span class="block card-t">${t('adventTitle')}</span><span class="small block">${ready ? t('adventReady', { n: ready }) : t('adventDone')}</span></span>
      ${ready ? `<span class="pill hot">${ready}</span>` : '<span aria-hidden="true">✓</span>'}</button>`;
  }
  function adventSheet() {
    const A = adventState(), today = Number(ymd().slice(8));
    const cell = (d) => {
      const got = A.o[d];
      if (got) return `<button class="adv-door open" data-g="${d}" aria-label="${d} ✓ ${esc(A.g && A.g[d] || '')}"><b>${d}</b><span>${got === 'partyhat' ? '🥳' : '🪙' + got}</span></button>`;
      if (d > today) return `<button class="adv-door locked" disabled aria-label="${d} 🔒"><b>${d}</b></button>`;
      return `<button class="adv-door ${d === today ? 'today' : ''}" data-d="${d}" aria-label="${esc(t('adventOpen', { n: d }))}"><b>${d}</b><span>🎁</span></button>`;
    };
    openModal(`<h3>🎄 ${t('adventTitle')}</h3><p class="small">${t('adventHint')}</p>
      <div class="adv-grid">${Array.from({ length: 31 }, (_, i) => cell(i + 1)).join('')}</div>
      <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div>`, (el) => {
      el.querySelector('.adv-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-d]');
        if (b) return adventDay(Number(b.dataset.d));
        const g = ev.target.closest('[data-g]');
        const goal = g && A.g && A.g[g.dataset.g];
        if (goal) toast('✓ ' + goal);
      });
    }, { label: t('adventTitle') });
  }

  // Each box opens with a small personal goal for that day (not the pet or the garden): she does it, then opens it.
  function adventDay(d) {
    const A = adventState();
    if (A.o[d] || d > Number(ymd().slice(8))) return;
    const goals = L().advGoals || I18N.tr.advGoals;
    const goal = goals[(d - 1) % goals.length];
    openModal(`<div class="center adv-big" aria-hidden="true">🎁</div>
      <h3 class="center">${t('adventDayT', { n: d })}</h3>
      <p class="small center">${t('adventGoalLead')}</p>
      <div class="card adv-goal center">${esc(goal)}</div>
      <div class="actions"><button class="btn soft" id="advback">${t('adventLater')}</button><button class="btn" id="advdo">✓ ${t('adventDid')}</button></div>`, (el) => {
      $('#advback', el).addEventListener('click', () => adventSheet());
      $('#advdo', el).addEventListener('click', () => {
        if (A.o[d]) return;
        const r = adventReward(d);
        A.o[d] = r;
        A.g = A.g || {};
        A.g[d] = goal;
        if (r === 'partyhat') { if (!S.owned.includes('partyhat')) S.owned.push('partyhat'); }
        else S.coinsBonus = (S.coinsBonus || 0) + r;
        petCheer();
        save();
        sfx.coin(); haptic(15);
        adventSheet();
        render();
        if (r === 'partyhat') { confetti(90); toast(t('adventHat')); } else { confetti(30); toast(t('adventCoins', { n: r })); }
      });
    }, { label: t('adventDayT', { n: d }) });
  }

  /* the garden: every focus session leaves a plant for good; now and then a rare flower */
  const RARE = [['🌺', ['Hibiskus', 'Hibiscus']], ['🪷', ['Nilüfer', 'Lotus']], ['🌹', ['Gül', 'Rose']], ['🍀', ['Dört yapraklı yonca', 'Four-leaf clover']], ['💮', ['Beyaz çiçek', 'White flower']]];
  function rareOf(x) {
    if (!x.full || !x.at) return null;
    let h = 2166136261;
    const s = String(x.at);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h >>>= 0;
    return h % 100 < 8 ? RARE[(h >>> 8) % RARE.length] : null;
  }
  const plantOf = (x) => { const r = rareOf(x); return r ? r[0] : plantFor(x); };
  const isNight = () => { const h = new Date().getHours(); return h < 7 || h >= 20; };
  // The pet strolls along the bottom of the garden and waters a flower now and then.
  const gardenPet = () => `<span class="gpet" aria-hidden="true">${mascot(40, { mood: isNight() ? 'sleep' : 'happy' })}<i class="drop">💧</i></span>`;
  function gardenExtras(n) {
    const night = isNight(), season = seasonOf();
    let out = `<span class="sun" aria-hidden="true">${night ? '🌙' : '☀️'}</span>`;
    if (n >= 5) out += night ? '<span class="bug fly1" aria-hidden="true">✨</span><span class="bug fly2" aria-hidden="true">✨</span>' : '<span class="bug fly1" aria-hidden="true">🦋</span>';
    if (n >= 15 && !night) out += '<span class="bug fly2" aria-hidden="true">🐝</span>';
    if (season === 'winter') out += snowHtml(10);
    else if (season === 'autumn') out += `<div class="snow leaves" aria-hidden="true">${[12, 48, 80].map((x, i) => `<i style="left:${x}%;animation-delay:-${i * 2.5}s">🍂</i>`).join('')}</div>`;
    return out + gardenPet();
  }
  function rareFound() {
    const found = new Set();
    S.study.forEach((x) => { const r = rareOf(x); if (r) found.add(r[0]); });
    return found;
  }
  // after a focus session: a word if a rare flower grew
  function rareToast(x) {
    const r = rareOf(x);
    if (r) setTimeout(() => { toast(t('rareGrew', { f: r[0] + ' ' + r[1][li()] })); confetti(50); }, 2600);
  }
  /* ---------- journeys & coaching letters ---------- */
  const journeyById = (id) => CONTENT.journeys.find((j) => j.id === id);
  function journeyInfo() {
    if (!S.journey) return null;
    const J = journeyById(S.journey.id);
    if (!J) return null;
    const days = Math.max(0, daysBetween(S.journey.start, ymd()));
    const unlocked = Math.min(J.steps.length, 1 + Math.floor(days / 3));
    const totalDays = J.steps.length * 3;
    return { J, days, unlocked, totalDays };
  }
  // Adds the habits a journey has unlocked so far; finishes the journey when its days are over.
  function syncJourney() {
    const info = journeyInfo();
    if (!info) return false;
    const { J, unlocked, days, totalDays } = info;
    const added = S.journey.added || (S.journey.added = []);
    let changed = false;
    for (let i = 0; i < unlocked; i++) {
      if (added.includes(i)) continue;
      const st = J.steps[i];
      S.habits.push({ id: uid(), name: st.name[li()], emoji: st.emoji, routine: st.routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: ymd(), minutes: st.min, target: 1, jkey: J.id + ':' + i });
      added.push(i);
      changed = true;
      if (i > 0) setTimeout(() => toast(t('newHabitUnlocked', { h: st.emoji + ' ' + st.name[li()] })), 900);
    }
    if (days >= totalDays) {
      if (!S.journeysDone.includes(J.id)) S.journeysDone.push(J.id);
      S.journey = null;
      changed = true;
      setTimeout(() => { toast(t('journeyComplete')); confetti(150); sfx.success(); }, 600);
    }
    if (changed) save();
    return changed;
  }
  function startJourney(id) {
    S.journey = { id, start: ymd(), added: [] };
    syncJourney();
    go('today');
    afterNav(() => openLetter(id, 0));
  }
  function openLetter(id, i) {
    const J = journeyById(id);
    if (!J || !J.steps[i]) return;
    const st = J.steps[i];
    S.lettersRead[id + ':' + i] = true;
    save();
    openModal(`<div class="center">${mascot(90, { cls: 'bob' })}</div>
      <div class="small center" style="font-weight:800">${J.emoji} ${esc(J.name[li()])} · ${t('stepN', { n: i + 1, t: J.steps.length })}</div>
      <h3 class="center">${te('letterFrom')}</h3>
      <div class="paper"><p>${te('dearName')}</p><p>${esc(st.letter[li()])}</p>
      <p class="newhabit">${st.emoji} <b>${esc(st.name[li()])}</b>${st.min ? ` · ⏱ ${esc(fmtMins(st.min))}` : ''}</p>
      <p style="text-align:right">— ${esc(S.settings.petName)} ${PET_EMOJI[S.settings.pet] || '🐰'}</p></div>
      <div class="actions"><button class="btn" data-act="close">${te('thanksPet')}</button></div>`, null, { label: t('letterFrom') });
    render();
  }
  function journeyCard() {
    const info = journeyInfo();
    if (!info) return '';
    const { J, unlocked, days } = info;
    const unread = !S.lettersRead[J.id + ':' + (unlocked - 1)];
    const nextIn = unlocked < J.steps.length ? 3 - (days % 3) : 0;
    return `<section class="card">
      <div class="row"><div class="emoji">${J.emoji}</div><div class="grow"><div class="card-t">${esc(J.name[li()])}</div>
      <div class="small">${t('stepN', { n: unlocked, t: J.steps.length })} · ${nextIn ? t('nextUnlock', { n: nextIn }) : t('allUnlocked', { n: Math.max(1, info.totalDays - days) })}</div></div></div>
      <div class="jsteps" aria-hidden="true">${J.steps.map((st, i) => `<span class="${i < unlocked ? 'on' : ''}">${i < unlocked ? st.emoji : '🔒'}</span>`).join('')}</div>
      <button class="btn ${unread ? '' : 'soft'} block mt" data-act="letter" data-id="${J.id}" data-i="${unlocked - 1}">${t('readLetter')}${unread ? ' •' : ''}</button>
    </section>`;
  }
  function viewJourneys() {
    const info = journeyInfo();
    return `${subHead(t('journeys') + ' 🗺️')}
      <p class="small intro">${te('journeyHint')}</p>
      ${CONTENT.journeys.map((J) => {
        const active = info && info.J.id === J.id;
        const done = S.journeysDone.includes(J.id);
        return `<section class="card jlist ${J.color}">
          <div class="row"><div class="emoji on-color">${J.emoji}</div><div class="grow"><div class="card-t">${esc(J.name[li()])}</div>
          <div class="small">${esc(J.desc[li()])}</div></div></div>
          <div class="small mt">${J.steps.map((st) => st.emoji + ' ' + esc(st.name[li()])).join('<br>')}</div>
          ${active
            ? `<div class="row mt"><span class="pill ok">${t('journeyActive')}</span><span class="grow"></span><button class="btn ghost sm" data-act="leavejourney">${t('journeyLeave')}</button></div>`
            : `<div class="row mt">${done ? `<span class="pill soft">${t('journeyDoneLbl')}</span>` : ''}<span class="grow"></span><button class="btn sm" data-act="startjourney" data-id="${J.id}">${t('journeyStart')}</button></div>`}
        </section>`;
      }).join('')}`;
  }

  /* ---------- breathing ---------- */
  const BREATH = { box: [['breatheIn', 4], ['hold', 4], ['breatheOut', 4], ['hold', 4]], relax: [['breatheIn', 4], ['hold', 7], ['breatheOut', 8]] };
  let breathRun = null;
  function stopBreath() {
    if (!breathRun) return;
    breathRun.stop = true;
    clearTimeout(breathRun.to);
    clearInterval(breathRun.iv);
    breathRun = null;
  }
  function startBreath() {
    stopBreath();
    const pat = BREATH[ui.breath] || BREATH.relax;
    const run = { stop: false, rounds: 0 };
    breathRun = run;
    let pi = 0;
    const phase = () => {
      if (run.stop) return;
      const [k, sec] = pat[pi];
      const circ = $('#bcirc'), lbl = $('#blabel'), cnt = $('#bcount'), rd = $('#brounds');
      if (!circ) { stopBreath(); return; }
      lbl.textContent = t(k);
      if (!reduceMotion()) {
        circ.style.transition = `transform ${sec}s ease-in-out`;
        if (k === 'breatheIn') circ.style.transform = 'scale(1.5)';
        if (k === 'breatheOut') circ.style.transform = 'scale(1)';
      }
      let left = sec;
      cnt.textContent = left;
      clearInterval(run.iv);
      run.iv = setInterval(() => { left--; if (left > 0) cnt.textContent = left; }, 1000);
      haptic(15);
      run.to = setTimeout(() => {
        pi = (pi + 1) % pat.length;
        if (pi === 0) { run.rounds++; if (rd) rd.textContent = t('roundsN', { n: run.rounds }); }
        phase();
      }, sec * 1000);
    };
    const btn = $('#bbtn');
    if (btn) { btn.textContent = t('stop'); btn.dataset.act = 'breathstop'; }
    phase();
  }
  function viewBreathe() {
    const m = ui.breath;
    return `${subHead(t('breathe') + ' 🌬️')}
      <div class="seg">${['relax', 'box'].map((k) => `<button class="${m === k ? 'on' : ''}" data-act="breathmode" data-m="${k}" aria-pressed="${m === k}">${t(k === 'relax' ? 'relax' : 'boxBreath')}</button>`).join('')}</div>
      <div class="breath"><div class="bcirc" id="bcirc"></div><div class="binner"><div id="blabel">${t('breatheIn')}</div><div id="bcount" class="bcount">🌸</div></div></div>
      <p class="center small" id="brounds" aria-live="polite">${t('breatheHint')}</p>
      <div class="tcontrols"><button class="btn lav" id="bbtn" data-act="breathstart">${t('start')}</button></div>`;
  }

  /* ---------- ambient sound for focus ---------- */
  const AMBIENT = [['off', '🔇'], ['rain', '🌧️'], ['ocean', '🌊'], ['white', '☁️']];
  let snd = null;
  function noiseBuffer(ctx, type) {
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'ocean') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (type === 'rain') { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.06) * 0.9; }
      else d[i] = w * 0.5;
    }
    return buf;
  }
  function soundStop() {
    if (!snd) return;
    try { snd.src.stop(); if (snd.lfo) snd.lfo.stop(); } catch (e) { /* already stopped */ }
    snd = null;
  }
  function soundSync() {
    const T = S.timer, want = S.settings.ambient || 'off';
    const should = T && T.running && T.mode === 'focus' && want !== 'off' && audioCtx && audioCtx.state === 'running';
    if (!should) { soundStop(); return; }
    if (snd && snd.type === want) return;
    soundStop();
    const ctx = audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, want);
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = want === 'white' ? 0.06 : 0.22;
    let node = src, lfo = null;
    if (want === 'rain') { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2500; node.connect(f); node = f; }
    if (want === 'ocean') {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; node.connect(f); node = f;
      lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
      const lg = ctx.createGain(); lg.gain.value = 0.16; lfo.connect(lg).connect(g.gain); lfo.start();
    }
    node.connect(g).connect(ctx.destination);
    src.start();
    snd = { type: want, src, lfo };
  }

  /* ---------- challenges & daily tip ---------- */
  const chById = (id) => (CONTENT.challenges || []).find((c) => c.id === id);
  function challengeRows() {
    const today = ymd();
    const list = S.challenges.map((c) => {
      const def = chById(c.id);
      if (!def) return '';
      const n = Object.keys(c.log || {}).length, on = !!(c.log || {})[today];
      return `<div class="item ${on ? 'done' : ''}"><div class="emoji">${def.emoji}</div>
        <div class="body" data-act="go" data-tab="me" data-sub="challenges"><div class="title">${esc(def.name[li()])}</div>
        <div class="meta"><span>🥇 ${t('dayOfN', { n, t: def.days })}</span></div><div class="pbarw mt-s"><i style="width:${(n / def.days) * 100}%"></i></div></div>
        <button class="check ${on ? 'on' : ''}" data-act="chcheck" data-id="${c.id}" aria-label="${esc(def.name[li()])}" aria-pressed="${on}">${on ? '✓' : ''}</button></div>`;
    }).join('');
    return list ? `<h2 class="sec">🥇 ${t('challenges')}</h2>${list}` : '';
  }
  function chCheck(id) {
    const c = S.challenges.find((x) => x.id === id);
    const def = chById(id);
    if (!c || !def) return;
    const today = ymd();
    c.log = c.log || {};
    if (c.log[today]) { delete c.log[today]; save(); render(); return; }
    c.log[today] = true;
    if (Object.keys(c.log).length >= def.days) {
      S.chCheckins = (S.chCheckins || 0) + Object.keys(c.log).length;
      S.challenges = S.challenges.filter((x) => x.id !== id);
      if (!S.challengesDone.includes(id)) S.challengesDone.push(id);
      save(); render(); celebrate('big'); toast(t('chComplete'));
      return;
    }
    save(); render(); celebrate('mid');
  }
  function viewChallenges() {
    return `${subHead(t('challenges') + ' 🥇')}
      <p class="small intro">${t('chHint')}</p>
      ${(CONTENT.challenges || []).map((def) => {
        const c = S.challenges.find((x) => x.id === def.id);
        const done = S.challengesDone.includes(def.id);
        const n = c ? Object.keys(c.log || {}).length : 0;
        const todayOn = !!(c && c.log && c.log[ymd()]);
        return `<section class="card">
          <div class="row"><div class="emoji">${def.emoji}</div><div class="grow"><div class="card-t">${esc(def.name[li()])}</div>
          <div class="small">${esc(def.desc[li()])} · ${t('daysN', { n: def.days })}</div></div></div>
          ${c ? `<div class="chdays" aria-hidden="true">${Array.from({ length: def.days }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
            <div class="row mt"><b class="grow">${n}/${def.days}</b><button class="btn ghost sm" data-act="chleave" data-id="${def.id}">${t('chLeave')}</button>
            <button class="btn sm ${todayOn ? 'soft' : 'mint'}" data-act="chcheck" data-id="${def.id}">${todayOn ? '✓ ' : ''}${t('chToday')}</button></div>`
          : `<div class="row mt">${done ? `<span class="pill soft">${t('chDoneLbl')}</span>` : ''}<span class="grow"></span><button class="btn sm" data-act="chjoin" data-id="${def.id}">${t('chStart')}</button></div>`}
        </section>`;
      }).join('')}`;
  }
  const dayIndex = (d) => Math.floor(parseYmd(d || ymd()).getTime() / 86400000);
  function tipCard() {
    const tips = CONTENT.tips || [];
    if (!tips.length) return '';
    const tip = tips[((dayIndex() % tips.length) + tips.length) % tips.length][li()];
    return `<section class="card tip row">${mascot(52, { mood: petMood() })}<div class="grow"><div class="tiny accent">${t('tipTitle')}</div>
      <div class="tiptxt">${esc(tip)}</div></div></section>`;
  }
  /* ---------- notes, tasks and surprise boxes from Yağız ---------- */
  // Items arrive through window.BLOOM_REMOTE (remote.js): { id, type: 'note' | 'task' | 'surprise' | 'special', text, date?, time?,
  // cond?, yearly?, emoji?, from?, at }. Type 'together' (a habit shared with Yağız) is handled by applyTogether (07-together.js).
  const fromName = () => (window.BLOOM_REMOTE && window.BLOOM_REMOTE.fromName) || (window.BLOOM_FIREBASE_CONFIG && window.BLOOM_FIREBASE_CONFIG.fromName) || 'Yağız';
  const SURPRISE_KINDS = ['date', 'streak', 'focus', 'tasks'];

  function applyInbox(items, quiet) {
    let changed = false, newNote = null, newTask = null, newGift = null, newSpecial = null;
    (items || []).forEach((it) => {
      if (!it || !it.id || S.inboxSeen[it.id]) return;
      if (!['task', 'note', 'surprise', 'special'].includes(it.type)) return;
      if (it.type === 'special' && !isYmd(it.date)) return;
      S.inboxSeen[it.id] = Date.now();
      changed = true;
      const from = String(it.from || fromName()).slice(0, 30);
      const at = Number(it.at) || Date.now();
      if (it.type === 'task') {
        const time = isHm(it.time) ? it.time : '';
        S.tasks.push({ id: 'r-' + it.id, title: String(it.text || '').slice(0, 120), date: isYmd(it.date) ? it.date : ymd(), time, priority: 1, remind: !!time, done: false, sub: [], from });
        newTask = it;
      } else if (it.type === 'special') {
        const title = String(it.text || '').slice(0, 60);
        const emoji = SPECIAL_EMOJI.includes(it.emoji) ? it.emoji : specialEmojiFor(title);
        S.specials.push({ id: 'r-' + it.id, title, date: it.date, yearly: !!it.yearly, emoji, created: at, from });
        newSpecial = it;
      } else if (it.type === 'surprise') {
        const c = it.cond || {};
        const k = SURPRISE_KINDS.includes(c.k) ? c.k : 'date';
        S.surprises.push({
          id: it.id, text: String(it.text || '').slice(0, 1000), from, at,
          cond: { k, n: clamp(Math.round(Number(c.n) || 1), 1, 365), date: isYmd(c.date) ? c.date : ymd() },
          base: { focus: fullSessions(), tasks: tasksDoneTotal() }, opened: null, notified: false,
        });
        newGift = it;
      } else {
        S.inbox.unshift({ id: it.id, text: String(it.text || '').slice(0, 1000), from, at, date: ymd(new Date(at)) });
        newNote = it;
      }
    });
    if (changed) {
      S.inbox = S.inbox.slice(0, 60);
      save();
      render();
    }
    if (changed && !quiet) {
      if (newGift) {
        announce(t('giftNew', { from: newGift.from || fromName() }), t('giftNewBody'), 'bloom-gift'); confetti(50); sfx.chime();
      } else if (newNote) {
        announce(t('fromNew', { from: newNote.from || fromName() }), String(newNote.text || '').slice(0, 120), 'bloom-from'); confetti(60); sfx.chime();
      } else if (newTask) {
        announce(t('fromTask', { from: newTask.from || fromName() }), String(newTask.text || ''), 'bloom-from'); sfx.pop();
      } else if (newSpecial) {
        announce(t('fromSpecial', { from: newSpecial.from || fromName() }), String(newSpecial.text || ''), 'bloom-from'); sfx.pop();
      }
    }
    notesSeen(items);
  }

  function fromCard() {
    const n = S.inbox[0];
    if (!n || daysBetween(n.date, ymd()) > 2) return '';
    // once she has sent a heart, the note shrinks to one line (tap it to read all notes), so Today stays calm
    if (n.loved) {
      return `<button class="card fromcard mini" data-act="oldnotes" aria-label="${te('fromTitle', { from: n.from })}: ${esc(n.text)}">
        <span class="tiny accent nowrap">💌 ${te('fromShort', { from: n.from })}</span><span class="ellipsis grow">${esc(n.text)}</span><span aria-hidden="true">💗</span></button>`;
    }
    const when = new Date(n.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return `<section class="card fromcard" aria-label="${te('fromTitle', { from: n.from })}">
      <div class="tiny accent">${te('fromTitle', { from: n.from })} · ${esc(when)}</div>
      <div class="fromtxt">${esc(n.text)}</div>
      <div class="row mt">
        ${S.inbox.length > 1 || S.surprises.some((s) => s.opened) ? `<button class="btn ghost sm" data-act="oldnotes">${t('olderNotes')}</button>` : ''}
        <span class="grow"></span>
        <button class="btn sm ${n.loved ? 'soft' : ''}" data-act="loveback" data-id="${esc(n.id)}" ${n.loved ? 'aria-disabled="true"' : ''}>${n.loved ? t('loved') : t('loveBack')}</button></div>
    </section>`;
  }

  /* surprise boxes: locked until a date or a small goal is reached */
  function surpriseProgress(s) {
    const c = s.cond;
    if (c.k === 'date') { const left = daysBetween(ymd(), c.date); return { ready: left <= 0, left }; }
    let cur = 0;
    if (c.k === 'streak') cur = currentBestStreak();
    else if (c.k === 'focus') cur = fullSessions() - (s.base.focus || 0);
    else if (c.k === 'tasks') cur = tasksDoneTotal() - (s.base.tasks || 0);
    cur = Math.max(0, cur);
    return { ready: cur >= c.n, cur: Math.min(cur, c.n), need: c.n, pct: Math.round((Math.min(cur, c.n) / c.n) * 100) };
  }
  function surpriseNeed(s) {
    const c = s.cond, p = surpriseProgress(s);
    if (p.ready) return t('giftReady');
    if (c.k === 'date') return p.left === 1 ? t('giftTomorrow') : t('giftOnDate', { d: fmtDate(c.date), n: p.left });
    return t('giftNeed_' + c.k, { n: c.n }) + ` · ${p.cur}/${p.need}`;
  }
  const pendingSurprises = () => S.surprises.filter((s) => !s.opened);
  function surpriseRows() {
    const list = pendingSurprises().slice(0, 3);
    if (!list.length) return '';
    return list.map((s) => {
      const p = surpriseProgress(s);
      return `<button class="card giftrow ${p.ready ? 'ready' : ''}" data-act="gift" data-id="${esc(s.id)}">
        <span class="gi" aria-hidden="true">🎁</span>
        <span class="grow"><span class="card-t">${te('giftTitle', { from: s.from })}</span>
        <span class="small block">${esc(surpriseNeed(s))}</span>
        ${p.pct != null && !p.ready ? `<span class="pbarw mt-s block"><i style="width:${p.pct}%"></i></span>` : ''}</span>
        ${p.ready ? `<span class="pill hot">${t('open')}</span>` : '<span class="lock" aria-hidden="true">🔒</span>'}
      </button>`;
    }).join('');
  }
  function openGift(id) {
    const s = S.surprises.find((x) => x.id === id);
    if (!s) return;
    if (s.opened) { showGiftNote(s); return; }
    const p = surpriseProgress(s);
    if (!p.ready) {
      openModal(`<div class="giftbox locked" aria-hidden="true">🎁</div>
        <h3 class="center">${te('giftTitle', { from: s.from })}</h3>
        <p class="center small">${esc(surpriseNeed(s))}</p>
        ${p.pct != null ? `<div class="pbarw mt"><i style="width:${p.pct}%"></i></div>` : ''}
        <p class="center small mt">${t('giftLockedHint')}</p>
        <div class="actions"><button class="btn" data-act="close">${t('ok')}</button></div>`, null, { label: t('giftTitle', { from: s.from }) });
      return;
    }
    openModal(`<div class="giftbox" id="giftbox" aria-hidden="true">🎁</div>
      <h3 class="center">${te('giftReadyTitle', { from: s.from })}</h3>
      <p class="center small">${t('giftTapToOpen')}</p>
      <div class="actions"><button class="btn" id="giftopen">${t('giftOpenBtn')}</button></div>`, (el) => {
      $('#giftopen', el).addEventListener('click', () => {
        $('#giftbox', el).classList.add('open');
        $('#giftopen', el).disabled = true;
        s.opened = Date.now();
        save();
        ensureAudio();
        setTimeout(() => { celebrate('big'); showGiftNote(s); render(); }, reduceMotion() ? 0 : 450);
      });
    }, { label: t('giftTitle', { from: s.from }) });
  }
  function showGiftNote(s) {
    openModal(`<div class="center" style="font-size:44px" aria-hidden="true">💝</div>
      <div class="card fromcard mt"><div class="tiny accent">${te('giftTitle', { from: s.from })}</div><div class="fromtxt">${esc(s.text)}</div></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('close')}</button>
      <button class="btn" data-act="loveback" data-id="${esc(s.id)}" data-gift="1" ${s.loved ? 'disabled' : ''}>${s.loved ? t('loved') : t('loveBack')}</button></div>`, null, { label: t('giftTitle', { from: s.from }) });
  }
  function checkSurprises() {
    let changed = false;
    pendingSurprises().forEach((s) => {
      if (s.notified || !surpriseProgress(s).ready) return;
      s.notified = true;
      changed = true;
      const m = t('giftUnlocked', { from: s.from });
      toast(m); notify(m, t('giftUnlockedBody'), 'bloom-gift'); sfx.chime();
    });
    if (changed) { save(); if (ui.tab === 'today') render(); }
  }
  function olderNotesSheet() {
    const notes = S.inbox.map((n) => ({ ...n, gift: false })).concat(S.surprises.filter((s) => s.opened).map((s) => ({ ...s, at: s.opened, gift: true })))
      .sort((a, b) => b.at - a.at);
    openModal(`<h3>💌 ${te('allNotes', { from: fromName() })}</h3>
      ${notes.map((n) => `<div class="card"><div class="tiny">${n.gift ? '🎁 ' : ''}${esc(n.from)} · ${esc(new Date(n.at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }))} ${n.loved ? '💗' : ''}</div>
        <div class="fromtxt small-txt">${esc(n.text)}</div></div>`).join('')}
      <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div>`, null, { label: t('allNotes', { from: fromName() }) });
  }
  /* ---------- habits together with Yağız, and his notes while Bloom is closed ----------
     A "together" item from his panel becomes one of her habits (id "tg-<item id>", h.together = item id).
     His days arrive in item.his and are kept in h.his; her days go back to item.her (only for these habits,
     the last 60 days), so each of them sees the other's tick. If he removes it, it stays as her own habit. */
  const TG_DAYS = 60;
  const cleanDays = (m) => {
    const out = {};
    if (m && typeof m === 'object') Object.keys(m).sort().forEach((d) => { if (isYmd(d) && m[d] === true) out[d] = true; });
    return out;
  };
  // items: every together item of the space (a separate query, so old ones don't drop out of the latest-60 list)
  function applyTogether(items, fromCache) {
    const today = ymd();
    const live = new Set();
    let changed = false, added = null, hisNow = null;
    (items || []).forEach((it) => {
      if (!it || !it.id || it.type !== 'together') return;
      live.add(it.id);
      const his = cleanDays(it.his);
      let h = S.habits.find((x) => x.together === it.id);
      if (!h) {
        if (S.inboxSeen[it.id]) return; // she removed it: don't bring it back
        const name = String(it.text || '').trim().slice(0, 60);
        if (!name) return;
        S.inboxSeen[it.id] = Date.now();
        h = {
          id: 'tg-' + it.id, name, emoji: String(it.emoji || '').slice(0, 8) || '👫', routine: 'any', days: [0, 1, 2, 3, 4, 5, 6],
          log: {}, created: today, minutes: 0, target: 1, together: it.id, his, from: String(it.from || fromName()).slice(0, 30),
        };
        S.habits.push(h);
        changed = true;
        added = h;
        return;
      }
      if (JSON.stringify(h.his || {}) !== JSON.stringify(his)) {
        if (his[today] && !(h.his || {})[today] && !h.log[today]) hisNow = h;
        h.his = his;
        changed = true;
      }
    });
    // removed from his panel (only trusted when the list came from the server, not from an offline cache)
    if (!fromCache) {
      S.habits.forEach((h) => {
        if (h.together && !live.has(h.together)) { delete h.together; delete h.his; changed = true; }
      });
    }
    if (!changed) return;
    save();
    render();
    if (added) {
      announce(t('tgNewToast', { from: added.from, s: added.name }), added.name, 'bloom-from');
      sfx.pop();
    } else if (hisNow) {
      toast(t('tgHisToast', { from: hisNow.from, s: hisNow.name }));
    }
  }
  // Her ticks on together habits go back to his panel (after a short pause, so quick taps make one write).
  let tgTimer = 0;
  const tgSent = {};
  function scheduleTogether() {
    if (!S.habits.some((h) => h.together)) return;
    clearTimeout(tgTimer);
    tgTimer = setTimeout(pushTogether, 1200);
  }
  function pushTogether() {
    const R = window.BLOOM_REMOTE;
    if (!R || !R.setTogether || !localStorage.getItem('bloom-space')) return;
    const from = addDays(ymd(), -(TG_DAYS - 1));
    S.habits.forEach((h) => {
      if (!h.together) return;
      const her = {};
      Object.keys(h.log).sort().forEach((d) => { if (h.log[d] && d >= from && isYmd(d)) her[d] = true; });
      const sig = JSON.stringify(her);
      if (tgSent[h.together] === sig) return;
      tgSent[h.together] = sig;
      Promise.resolve(R.setTogether(h.together, her)).catch(() => { delete tgSent[h.together]; });
    });
  }
  // On her habit row: what he did that day
  function togetherMeta(h, d) {
    const his = (h.his || {})[d];
    if (his && h.log[d]) return `<span class="tg on">💞 ${t('tgBoth')}</span>`;
    if (his) return `<span class="tg on">👫 ${te('tgHisDone', { from: h.from || fromName() })}</span>`;
    return `<span class="tg">👫 ${te('tgWith', { from: h.from || fromName() })}</span>`;
  }

  /* While Bloom is on screen a toast is enough. In the background the browser version shows a notification; the
     Android app leaves that to its background check (BloomNotesWorker.java), which also works with the app closed.
     The app tells it the newest item it has shown ("at" in the panel's clock), so nothing is announced twice. */
  let nativeHidden = false, notesAtSeen = 0, notesAtSent = 0;
  const appHidden = () => document.visibilityState === 'hidden' || nativeHidden;
  function announce(m, body, tag) {
    toast(m);
    if (!appHidden()) return;
    if (IS_NATIVE) notesWatch({ kick: true });
    else notify(m, body, tag);
  }
  function notesSeen(items) {
    (items || []).forEach((it) => { const at = Number(it && it.at) || 0; if (at > notesAtSeen) notesAtSeen = at; });
    if (!appHidden()) notesShown();
  }
  function notesShown() {
    if (!IS_NATIVE || notesAtSeen <= notesAtSent) return;
    notesAtSent = notesAtSeen;
    notesWatch({ lastAt: notesAtSeen });
  }
  function notesWatch(extra) {
    if (!IS_NATIVE || !NATIVE.watchNotes) return;
    const cfg = window.BLOOM_FIREBASE_CONFIG || {};
    const space = localStorage.getItem('bloom-space');
    if (!space || !cfg.projectId) { NATIVE.unwatchNotes(); return; }
    const from = fromName();
    NATIVE.watchNotes({
      space, project: cfg.projectId, ...extra,
      strings: {
        note: t('fromNew', { from }), task: t('fromTask', { from }), surprise: t('giftNew', { from }), surpriseBody: t('giftNewBody'),
        special: t('fromSpecial', { from }), together: t('tgNewTitle', { from }), channel: t('chNotes', { from }),
      },
    });
  }
  /* ---------- shared view bits ---------- */
  function subHead(title, extra) {
    return `<div class="top"><div class="row grow"><button class="iconbtn" data-act="back" aria-label="${t('back')}">‹</button><h1 class="hello ellipsis">${title}</h1></div>${extra || ''}</div>`;
  }
  function emptyState(icon, text, act, label) {
    return `<div class="empty"><span class="big" aria-hidden="true">${icon}</span>${text}${act ? `<div class="mt"><button class="btn" data-act="${act}">＋ ${label}</button></div>` : ''}</div>`;
  }
  function greeting() {
    const h = new Date().getHours();
    return t(h < 5 ? 'gn' : h < 12 ? 'gm' : h < 18 ? 'gd' : h < 22 ? 'ge' : 'gn');
  }
  const hashStr = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const stickerFor = (d) => STICKERS[hashStr(d) % STICKERS.length];
  // a day earns a sticker when everything is done ('full'), a small one from half way ('half')
  const stickerKind = (d) => { const p = dayProgress(d); return !p.total ? null : p.done === p.total ? 'full' : p.pct >= 50 ? 'half' : null; };
  const dayFull = (d) => stickerKind(d) === 'full';

  /* ---------- school at a glance ---------- */
  function examGlance() {
    const ups = upcomingExams();
    if (!ups.length) return '';
    const e = ups[0];
    // the one after it, if it is close too (within two weeks), on its own short line
    const nxt = ups[1] && daysBetween(ymd(), ups[1].date) <= 14 ? ups[1] : null;
    const bits = [wdLong(dow(e.date)), e.time, e.place].filter(Boolean).map(esc);
    return `<button class="card exam-glance" data-act="go" data-tab="school" data-sub="exams">
      <span class="datebadge" aria-hidden="true"><span class="d">${parseYmd(e.date).getDate()}</span><span class="m">${esc(monthShort(e.date))}</span></span>
      <span class="grow"><span class="eg-top"><span class="tiny">${t(isHandIn(e) ? 'nextDue' : 'nextExam')}</span><span class="pill ${examUrgency(e)}">${esc(examCountdown(e))}</span></span>
        <span class="class-name ellipsis block">${esc(examTitle(e))}</span>
        <span class="small block">${bits.join(' · ')}</span>
        ${nxt ? `<span class="tiny block then-exam ellipsis">${te('thenExam', { s: examTitle(nxt), d: fmtDate(nxt.date, { day: 'numeric', month: 'short' }) })}</span>` : ''}</span></button>`;
  }
  // Today's share of each exam's study plan: minutes to study and the next topic, with a start button.
  function studyPlanCard() {
    const list = planExams().slice(0, 3);
    if (!list.length) return '';
    const rows = list.map((e) => {
      const p = studyPlan(e);
      const when = p.left === 0 ? t(isHandIn(e) ? 'dueTodayLbl' : 'examToday') : t('inDays', { n: p.left });
      let mins = '';
      if (e.studyGoal) mins = p.todayGoal && p.todayLeft === 0 ? `<span class="ok-txt">✓ ${t('planDoneToday')}</span>`
        : p.todayGoal ? `${t('planToday', { t: fmtMins(p.todayLeft) })}${p.doneToday ? ` <span class="tiny">· ${t('planDid', { t: fmtMins(p.doneToday) })}</span>` : ''}` : `<span class="ok-txt">✓ ${t('planGoalMet')}</span>`;
      const topic = p.nextTopic ? `<span class="plan-topic"><button class="mini-check" data-act="plantopic" data-e="${e.id}" data-id="${p.nextTopic.id}" aria-label="${te('topicDoneAria', { s: p.nextTopic.t })}"></button>
        <span class="ellipsis">${te('nextTopic', { s: p.nextTopic.t })}</span><span class="tiny">${p.topicsDone}/${p.topics.length}</span></span>` : '';
      return `<div class="plan-row"><div class="grow">
          <div class="row"><span class="class-name ellipsis grow">${esc(examTitle(e))}</span><span class="pill ${examUrgency(e)}">${esc(when)}</span></div>
          ${mins ? `<div class="small mt-xs">${mins}</div>` : ''}${topic}</div>
        <button class="btn sm" data-act="studystart" data-id="${e.id}" aria-label="${te('startStudy', { s: e.subject })}">▶</button></div>`;
    }).join('');
    return `<section class="card plan-card"><div class="card-h"><h2 class="card-t">📚 ${t('studyPlanToday')}</h2></div>${rows}</section>`;
  }
  function attButton(c, d) {
    const k = attKey(d, c.id), v = S.att[k] || '';
    const label = v === 'y' ? t('attYes') : v === 'n' ? t('attNo') : t('attAsk');
    return `<button class="att ${v}" data-act="att" data-d="${d}" data-id="${c.id}" aria-label="${esc(c.c.name)}: ${esc(label)}">${v === 'y' ? '✓' : v === 'n' ? '✗' : ''}</button>`;
  }
  // A class row. mode 'live' = today (badges + attendance), 'mini' = a compact preview line.
  function classRow(c, d, mode, act) {
    const isToday = d === ymd();
    const st = hmToMin(c.start), en = hmToMin(c.end), now = nowMin();
    let badge = '', past = false;
    if (mode === 'live' && isToday) {
      if (now >= st && now < en) badge = `<span class="now-badge">${t('nowLbl')}</span>`;
      else if (now >= en) past = true;
      else if ((classesOn(d).find((x) => hmToMin(x.start) > now) || {}).id === c.id) badge = `<span class="next-badge">${st - now <= 60 ? t('inMin', { n: st - now }) : t('nextLbl')}</span>`;
    }
    const where = [c.c.room, act === 'edit' ? c.c.teacher : ''].filter(Boolean).map(esc).join(' · ');
    const attend = mode === 'live' && isToday ? (now >= st ? attButton(c, d) : '<span class="att-ph" aria-hidden="true"></span>') : '';
    const open = act === 'edit' ? `data-act="editcourse" data-id="${c.c.id}"` : 'data-act="go" data-tab="school"';
    return `<div class="class-row ${mode === 'mini' ? 'mini' : ''} ${past ? 'past' : ''}">
      <span class="class-time">${c.start}${mode === 'mini' ? '' : `<small>${c.end}</small>`}</span>
      <span class="cbar" style="background:${esc(c.c.color)}" aria-hidden="true"></span>
      <button class="grow class-main" ${open}><span class="class-name">${esc(c.c.name)}</span>${badge}${where ? `<span class="tiny block">${where}</span>` : ''}</button>
      ${attend}</div>`;
  }
  function nextClassDay(from) {
    for (let i = 1; i <= 7; i++) { const d = addDays(from, i); if (classesOn(d).length) return d; }
    return null;
  }
  function classesCard() {
    if (!S.courses.length) {
      if (S.exams.length || S.hints.school) return '';
      return `<section class="card hint-card"><div class="row"><span class="emoji" aria-hidden="true">🎓</span>
        <div class="grow"><div class="card-t">${t('schoolHintT')}</div><div class="small">${t('schoolHint')}</div></div>
        <button class="iconbtn flat" data-act="hint" data-k="school" aria-label="${t('close')}">✕</button></div>
        <button class="btn soft block mt" data-act="go" data-tab="school">${t('schoolHintBtn')}</button></section>`;
    }
    const today = ymd();
    const todays = classesOn(today);
    const nd = nextClassDay(today);
    const ndLabel = nd ? (daysBetween(today, nd) === 1 ? t('tomorrow') : wdLong(dow(nd))) : '';
    let body = '';
    if (todays.length) body += `<div class="class-day">${t('today')}</div>${todays.map((c) => classRow(c, today, 'live')).join('')}`;
    else body += `<div class="class-day">${t('today')}</div><div class="small none-line">${t('noClassToday')}</div>`;
    if (nd) body += `<div class="class-day">${esc(ndLabel)}${daysBetween(today, nd) > 1 ? ` · ${esc(fmtDate(nd, { day: 'numeric', month: 'short' }))}` : ''}</div>${classesOn(nd).map((c) => classRow(c, nd, 'mini')).join('')}`;
    return `<section class="card school-card">
      <div class="card-h"><h2 class="card-t">🎓 ${t('classes')}</h2><button class="link" data-act="go" data-tab="school">${t('fullProgram')} ›</button></div>
      ${body}</section>`;
  }

  /* ---------- plan: week strip, routines, habits, tasks ---------- */
  function weekStrip(sel) {
    const start = mondayOf(sel), today = ymd();
    let html = '';
    for (let i = 0; i < 7; i++) {
      const ds = addDays(start, i);
      const stk = ds <= today && dayFull(ds) ? stickerFor(ds) : '';
      html += `<button class="wd ${ds === sel ? 'sel' : ''} ${ds === today ? 'today' : ''}" data-act="pickday" data-d="${ds}" aria-label="${esc(fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'long' }))}"${ds === sel ? ' aria-current="date"' : ''}>
        <span class="l">${esc(wd(dow(ds)))}</span><span class="n">${parseYmd(ds).getDate()}</span><span class="st">${stk}</span></button>`;
    }
    return `<div class="week">${html}</div>`;
  }
  function routineCards(d) {
    return ROUTINES.map((r) => {
      const hs = routineHabits(r, d);
      const done = hs.filter((h) => h.log[d]).length;
      const pct = hs.length ? (done / hs.length) * 100 : 0;
      return `<button class="rcard ${r} ${hs.length && done === hs.length ? 'done' : ''}" data-act="playroutine" data-r="${r}">
        <span class="re" aria-hidden="true">${ROUTINE_EMOJI[r]}</span>
        <span><span class="rn block">${t(r)}</span><span class="rs block">${done}/${hs.length} · ${S.routines[r].time}</span>
        <span class="bar block"><i style="width:${pct}%"></i></span></span></button>`;
    }).join('');
  }
  function habitRow(h, d, compact) {
    const on = !!h.log[d];
    const st = streakOf(h);
    let grid = '';
    if (!compact) {
      grid = '<div class="grid7" aria-hidden="true">';
      for (let i = 6; i >= 0; i--) {
        const ds = addDays(ymd(), -i);
        const due = h.days.includes(dow(ds));
        grid += `<span class="${h.log[ds] ? 'on' : due ? '' : 'off'}">${esc(wd(dow(ds)).charAt(0))}</span>`;
      }
      grid += '</div>';
    }
    const counted = (h.target || 1) > 1;
    const c = habitCount(h, d);
    const meta = [];
    if (st) meta.push(`<span class="streak">🔥 ${t('streakN', { n: st })}</span>`);
    if (!compact) meta.push(`<span>${ROUTINE_EMOJI[h.routine]} ${t(h.routine)}</span>`);
    if (h.minutes) meta.push(`<span>⏱ ${esc(fmtMins(h.minutes))}</span>`);
    if (counted) meta.push(`<span>🎯 ${h.target}${h.unit ? ' ' + esc(h.unit) : ''}</span>`);
    if (h.together) meta.push(togetherMeta(h, d));
    let control = '';
    if (isDue(h, d)) {
      control = counted && !on
        ? `<button class="cnt" data-act="togglehabit" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)} +1 (${c}/${h.target})"><span><b>${c}</b>/${h.target}</span><i style="height:${(c / h.target) * 100}%"></i></button>`
        : `<button class="check ${on ? 'on' : ''}" data-act="togglehabit" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}" aria-pressed="${on}">${on ? '✓' : ''}</button>`;
    }
    return `<div class="item ${on && compact ? 'done' : ''}">
      <div class="emoji" aria-hidden="true">${h.emoji}</div>
      <div class="body" data-act="edithabit" data-id="${h.id}" role="button" tabindex="0"><div class="title">${esc(h.name)}</div>
        ${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}${grid}</div>
      ${control}</div>`;
  }
  const repeatLabel = (days) => {
    const ds = (days || []).slice().sort();
    if (ds.length === 7) return t('everyDay');
    if (ds.join() === '1,2,3,4,5') return t('repWeekdays');
    if (ds.join() === '0,6') return t('repWeekends');
    return [1, 2, 3, 4, 5, 6, 0].filter((i) => ds.includes(i)).map((i) => wd(i)).join(', ');
  };
  function taskItem(x, opts = {}) {
    const today = ymd();
    const subs = x.sub || [];
    const meta = [];
    if (x.priority === 2) meta.push(`<span class="imp">❗ ${t('important')}</span>`);
    if (opts.leftover) meta.push(`<span>📅 ${esc(relDay(x.date))}</span>`);
    if (x.time) meta.push(`<span>⏰ ${x.time}${x.remind ? ' 🔔' : ''}</span>`);
    if (x.recurring) { const r = S.recurring.find((y) => y.id === x.rid); meta.push(`<span>🔁 ${esc(repeatLabel(r && r.days))}</span>`); }
    if (subs.length) meta.push(`<span>☑️ ${subs.filter((s) => s.done).length}/${subs.length}</span>`);
    if (x.from) meta.push(`<span>💌 ${esc(x.from)}</span>`);
    const item = `<div class="item ${x.done ? 'done' : ''} ${x.priority === 2 && !x.done ? 'prio2' : ''}">
      <button class="check ${x.done ? 'on' : ''}" data-act="toggletask" data-id="${esc(x.id)}" aria-label="${esc(x.title)}" aria-pressed="${!!x.done}">${x.done ? '✓' : ''}</button>
      <div class="body" data-act="edittask" data-id="${esc(x.id)}" role="button" tabindex="0"><div class="title">${esc(x.title)}</div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>
      ${opts.leftover ? `<button class="btn soft sm" data-act="movetoday" data-id="${esc(x.id)}">${t('moveToday')}</button>` : ''}</div>`;
    if (opts.leftover || x.done) return item;
    const leftLbl = x.recurring ? t('swipeSkip') + ' ⤼' : (x.date === today ? t('swipeTomorrow') : t('swipeNextDay')) + ' ⏭';
    return `<div class="swipe" data-id="${esc(x.id)}">
      <div class="swipe-bg right" aria-hidden="true"><span>✓ ${t('swipeDone')}</span></div>
      <div class="swipe-bg left" aria-hidden="true"><span>${leftLbl}</span></div>
      ${item}</div>`;
  }
  function tasksBlock(d) {
    const ts = tasksOn(d);
    const open = ts.filter((x) => !x.done), done = ts.filter((x) => x.done);
    const hint = open.length && !S.hints.swipe ? `<div class="swipe-hint"><span aria-hidden="true">👆</span><span>${t('swipeHint')}</span><button data-act="hint" data-k="swipe" aria-label="${t('close')}">✕</button></div>` : '';
    let list = '';
    if (!ts.length) list = `<div class="empty small-empty">${t(d === ymd() ? 'noTasksToday' : 'noTasks')}</div>`;
    else {
      list = open.map((x) => taskItem(x)).join('');
      if (!open.length) list += `<div class="all-done">${t('allTasksDone')}</div>`;
      if (done.length > 2 && !ui.showDone) list += `<button class="more-row" data-act="showdone">${t('doneN', { n: done.length })} ▾</button>`;
      else list += done.map((x) => taskItem(x)).join('');
    }
    return `<h2 class="sec">${t('tasks')} <small>${done.length}/${ts.length}</small></h2>${hint}${list}`;
  }
  function leftoversBlock() {
    const today = ymd();
    const left = S.tasks.filter((x) => !x.done && x.date < today).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!left.length) return '';
    return `<h2 class="sec">${t('leftover')} ${left.length > 1 ? `<button class="link" data-act="movealltoday">${t('moveAllToday')}</button>` : ''}</h2>
      ${left.slice(0, 8).map((x) => taskItem(x, { leftover: true })).join('')}
      ${left.length > 8 ? `<div class="tiny center">${t('andMore', { n: left.length - 8 })}</div>` : ''}`;
  }
  function summaryTeaser() {
    const now = new Date(), day = now.getDay();
    const show = (day === 0 && now.getHours() >= 18) || day === 1;
    if (!show) return '';
    const ws = day === 1 ? addDays(mondayOf(ymd()), -7) : mondayOf(ymd());
    if (S.hints['sum-' + ws]) return '';
    return `<section class="card hero teaser row"><span class="emoji on-color" aria-hidden="true">🎀</span>
      <div class="grow"><div class="card-t">${t('weekReady')}</div><div class="small">${t('weekReadySub')}</div></div>
      <button class="btn sm" data-act="opensummary" data-ws="${ws}">${t('see')}</button></section>`;
  }

  function viewToday() {
    const today = ymd();
    const d = ui.date;
    const p = dayProgress(today);
    const anyHabits = routineHabits('any', d);
    const isToday = d === today;
    const weekLabel = parseYmd(mondayOf(d)).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    return `
      <header class="today-head">
        <div class="grow"><h1 class="hello">${esc(greeting())}, ${esc(S.settings.name)} 💕</h1>
          <div class="sub">${esc(fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</div></div>
        <button class="petring" data-act="go" data-tab="me" aria-label="${te('petRingAria', { pct: p.pct })}">
          ${ring(p.pct, 66, 6, 'pr')}${mascot(50, { mood: petMoodNow() })}<span class="pct">${p.pct}%</span></button>
      </header>
      ${updateCard()}
      ${fromCard()}
      ${specialCard()}
      ${surpriseRows()}
      ${summaryTeaser()}
      ${examGlance()}
      ${studyPlanCard()}
      ${classesCard()}
      <h2 class="sec plan-h">${t('myPlan')}${isToday ? '' : ` <button class="chip sm-chip" data-act="pickday" data-d="${today}">↩ ${t('today')}</button>`}</h2>
      <div class="weekbar">
        <button class="iconbtn flat" data-act="shiftday" data-n="-7" aria-label="${t('prevWeek')}">‹</button>
        <button class="mname" data-act="go" data-tab="me" data-sub="calendar">📅 ${esc(weekLabel)}</button>
        <button class="iconbtn flat" data-act="shiftday" data-n="7" aria-label="${t('nextWeek')}">›</button>
      </div>
      ${weekStrip(d)}
      ${isToday ? '' : `<div class="dayline">${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`}
      ${S.habits.length ? `<div class="routines mt">${routineCards(d)}</div>`
        : `<button class="card add-habit-row mt" data-act="newhabit"><span class="emoji" aria-hidden="true">🌱</span><span class="grow"><span class="block card-t">${t('firstHabitT')}</span><span class="small block">${t('firstHabitSub')}</span></span><span class="chev" aria-hidden="true">›</span></button>`}
      ${anyHabits.length ? `<h2 class="sec">${ROUTINE_EMOJI.any} ${t('any')}</h2>${anyHabits.map((h) => habitRow(h, d, true)).join('')}` : ''}
      ${tasksBlock(d)}
      ${isToday ? leftoversBlock() : ''}
      ${isToday ? journeyCard() : ''}
      ${isToday ? challengeRows() : ''}
      ${isToday ? tipCard() : ''}
      <button class="fab" data-act="quickadd" aria-label="${t('addTask')}">＋</button>`;
  }
  /* ---------- School: weekly program, courses, exams ---------- */
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  function viewSchool() {
    const seg = ui.schoolSeg;
    const weekMins = S.slots.filter((s) => courseById(s.course)).reduce((a, s) => a + Math.max(0, hmToMin(s.end) - hmToMin(s.start)), 0);
    const ups = upcomingExams();
    const sub = S.courses.length ? t('schoolSub', { n: S.courses.length, t: fmtMins(weekMins) }) : '';
    const body = seg === 'exams' ? examsView() : seg === 'courses' ? coursesView() : seg === 'grades' ? gradesView() : programView();
    const fab = seg === 'exams' || seg === 'grades' ? ['newexam', t('addExam')] : ['newcourse', t('addCourse')];
    return `
      <div class="top"><div><h1 class="hello">${t('school')} 🎓</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></div>
      <div class="seg seg4" role="tablist">${['program', 'courses', 'exams', 'grades'].map((k) => `<button role="tab" aria-selected="${seg === k}" class="${seg === k ? 'on' : ''}" data-act="schoolseg" data-k="${k}">${t('seg_' + k)}${k === 'exams' && ups.length ? ` · ${ups.length}` : ''}</button>`).join('')}</div>
      <div class="segbody">${body}</div>
      <button class="fab" data-act="${fab[0]}" aria-label="${fab[1]}">＋</button>`;
  }
  function programView() {
    if (!S.courses.length) return emptyState('🗓️', t('noCourses'), 'newcourse', t('addCourse'));
    const today = ymd(), tdow = dow(today);
    const days = DAY_ORDER.filter((i) => slotsOnDow(i).length);
    const remind = `<section class="card"><div class="setrow"><div><div class="lbl">🔔 ${t('classRemind')}</div><div class="desc">${t('classRemindDesc')}</div></div>
      <button class="switch ${S.settings.classRemind ? 'on' : ''}" data-act="classremind" role="switch" aria-checked="${!!S.settings.classRemind}" aria-label="${t('classRemind')}"></button></div></section>`;
    if (!days.length) return `<div class="empty">${t('noSlots')}</div>${remind}`;
    return days.map((i) => {
      const isToday = i === tdow;
      const date = addDays(mondayOf(today), (i + 6) % 7);
      const rows = classesOn(date).map((c) => classRow(c, date, isToday ? 'live' : 'plain', 'edit')).join('');
      return `<h2 class="sec"><span>${esc(wdLong(i))}${isToday ? ` <span class="pill soft">${t('today')}</span>` : ''}</span><small>${t('classesN', { n: slotsOnDow(i).length })}</small></h2>
        <section class="card list-card">${rows}</section>`;
    }).join('') + remind;
  }
  function coursesView() {
    if (!S.courses.length) return emptyState('🎓', t('noCourses'), 'newcourse', t('addCourse'));
    const ws = mondayOf(ymd()), we = addDays(ws, 6);
    return S.courses.map((c) => {
      const a = courseAttendance(c.id);
      const mins = courseWeeklyMinutes(c.id);
      const studied = studyBetween(ws, we, c.name);
      let attPill = '';
      if (c.limit) {
        const left = c.limit - a.n;
        attPill = `<span class="pill ${left <= 0 ? 'hot' : left <= 1 ? 'warm' : 'soft'}">${left <= 0 ? t('absOver') : t('absLeft', { n: left })}</span>`;
      }
      const info = [mins ? t('perWeek', { t: fmtMins(mins) }) : t('noTimesYet'), c.room, c.teacher].filter(Boolean).map(esc).join(' · ');
      return `<button class="card course-card" data-act="editcourse" data-id="${c.id}">
        <span class="row"><span class="cdot" style="background:${esc(c.color)}" aria-hidden="true"></span><span class="grow card-t ellipsis">${esc(c.name)}</span>${attPill}</span>
        <span class="small block mt-s">${info}</span>
        <span class="row mt-s small"><span>✓ ${t('attendedN', { n: a.y })}</span><span>✗ ${t('missedN', { n: a.n })}</span></span>
        ${c.goal ? `<span class="goalrow"><span>📚 ${t('studyGoalWeek')}</span><b>${esc(fmtMins(studied))} / ${esc(fmtMins(c.goal))}</b><span class="pbarw"><i style="width:${clamp((studied / c.goal) * 100, 0, 100)}%"></i></span></span>` : ''}
      </button>`;
    }).join('') + `<p class="tiny center mt">${t('attHint')}</p>`;
  }
  function examRow(e, past) {
    const due = isHandIn(e);
    const bits = [wdLong(dow(e.date)), e.time, e.place].filter(Boolean).map(esc).join(' · ');
    let right = '';
    if (due && e.done) right = `<span class="pill ok">✓ ${t('handedIn')}</span>`;
    else if (past) right = e.grade ? `<span class="pill ok">${esc(e.grade)}</span>` : (due ? `<span class="pill hot">${t('overdueLbl')}</span>` : '');
    else right = `<span class="pill ${examUrgency(e)}">${esc(examCountdown(e))}</span>`;
    const plan = !past && (e.topics || []).length ? `<span class="tiny block">📚 ${t('topicsDone', { n: e.topics.filter((x) => x.done).length, m: e.topics.length })}</span>` : '';
    // a hand-in row has its tick on the right, so its status pill moves under the title
    return `<div class="card examrow ${past ? 'past' : ''} ${due ? 'due' : ''}">
      <button class="examrow-main" data-act="editexam" data-id="${e.id}">
        <span class="datebadge" aria-hidden="true"><span class="d">${parseYmd(e.date).getDate()}</span><span class="m">${esc(monthShort(e.date))}</span></span>
        <span class="grow"><span class="class-name block ellipsis">${esc(examTitle(e))}</span><span class="small block">${bits}</span>
        ${e.note ? `<span class="tiny block ellipsis">📝 ${esc(e.note)}</span>` : ''}${plan}${due && right ? `<span class="block mt-xs">${right}</span>` : ''}</span>${due ? '' : right}</button>
      ${due ? `<button class="check ${e.done ? 'on' : ''}" data-act="examdone" data-id="${e.id}" aria-label="${te('markHandedIn', { s: examTitle(e) })}" aria-pressed="${!!e.done}">${e.done ? '✓' : ''}</button>` : ''}
    </div>`;
  }
  function examsView() {
    const ups = upcomingExams(), past = pastExams();
    let html = '';
    if (!ups.length) html += emptyState('📅', t('noExams'), 'newexam', t('addExam'));
    else {
      let month = '';
      ups.forEach((e) => {
        const m = e.date.slice(0, 7);
        if (m !== month) { month = m; html += `<h3 class="month-h">${esc(parseYmd(e.date).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</h3>`; }
        html += examRow(e);
      });
    }
    if (past.length) {
      html += `<button class="more-row mt" data-act="togglepast" aria-expanded="${!!ui.showPastExams}">${t('pastExams', { n: past.length })} ${ui.showPastExams ? '▴' : '▾'}</button>`;
      if (ui.showPastExams) html += past.map((e) => examRow(e, true)).join('');
    }
    return html;
  }

  /* grades: the average of each course and what she needs in the exams still to come */
  function gradesView() {
    // only courses with at least one grade: the rest would only repeat the target
    const subs = gradeSubjects().filter((x) => x.g.graded.length);
    if (!subs.length) return emptyState('📊', t('noGrades'), 'newexam', t('addExam')) + `<p class="tiny center mt">${t('gradesHint')}</p>`;
    const overall = subs.reduce((a, x) => a + x.g.avg, 0) / subs.length;
    const head = `<section class="card grade-hero"><div class="grow"><div class="tiny">${t('overallAvg')}</div><div class="big-num">${esc(fmtScore(overall))}</div></div>
      <div class="small">${t('gradedCourses', { n: subs.length })}</div></section>`;
    const cards = subs.map(({ name, color, course, g }) => {
      const parts = g.graded.map((e) => `<span class="gpart">${esc(kindLabel(e.kind) || fmtDate(e.date, { day: 'numeric', month: 'short' }))} <b>${esc(fmtScore(scoreOf(e)))}</b>${g.weighted ? ` <small>%${g.w(e)}</small>` : ''}</span>`).join('');
      let need = '', cls = '';
      if (g.open.length && g.need != null) {
        const n = Math.max(0, Math.ceil(g.need));
        if (g.need <= 0) { need = t('needDone', { tg: g.target }); cls = 'ok'; }
        else if (g.need > 100) { need = t('needHard', { tg: g.target }); cls = 'hot'; }
        else {
          const one = g.open.length === 1 ? g.open[0] : null;
          const which = one && (kindLabel(one.kind) || fmtDate(one.date, { day: 'numeric', month: 'short' }));
          need = one ? t('needOne', { tg: g.target, e: which, n }) : t('needMany', { tg: g.target, n });
          cls = n >= 85 ? 'warm' : '';
        }
      } else if (g.avg != null) { need = g.avg >= g.target ? t('passOk', { tg: g.target }) : t('passLow', { tg: g.target }); cls = g.avg >= g.target ? 'ok' : 'hot'; }
      const avgCls = g.avg == null ? '' : g.avg >= g.target ? 'ok' : 'hot';
      const open = course ? `data-act="editcourse" data-id="${course.id}"` : 'data-act="schoolseg" data-k="exams"';
      return `<button class="card grade-card" ${open}>
        <span class="row"><span class="cdot" style="background:${esc(color || 'var(--lav)')}" aria-hidden="true"></span><span class="grow class-name ellipsis">${esc(name)}</span>
          <span class="gavg ${avgCls}" aria-label="${t('average')}: ${esc(fmtScore(g.avg))}">${esc(fmtScore(g.avg))}</span></span>
        <span class="gparts">${parts}</span>
        ${need ? `<span class="need ${cls}">${esc(need)}</span>` : ''}
        ${g.unweighted.length ? `<span class="tiny block mt-s">${t('noWeightHint')}</span>` : ''}
      </button>`;
    }).join('');
    return head + cards + `<p class="tiny center mt">${t('gradesHint')}</p>`;
  }

  /* course form: name, colour, weekly class times, room, teacher, absence limit, weekly study goal */
  function slotRowHtml(s) {
    return `<div class="slot-row">
      <select aria-label="${t('day')}" data-f="day">${DAY_ORDER.map((d) => `<option value="${d}" ${s.day === d ? 'selected' : ''}>${esc(wd(d))}</option>`).join('')}</select>
      <input type="time" value="${s.start}" aria-label="${t('startTime')}" data-f="start" required>
      <input type="time" value="${s.end}" aria-label="${t('endTime')}" data-f="end" required>
      <button type="button" class="iconbtn flat" data-rm="1" aria-label="${t('removeSlot')}">✕</button>
      <input type="hidden" data-f="id" value="${esc(s.id)}"></div>`;
  }
  function courseForm(course) {
    const c = course || { name: '', color: COURSE_COLORS[S.courses.length % COURSE_COLORS.length], room: '', teacher: '', limit: 0, goal: 0 };
    const slots = course ? S.slots.filter((s) => s.course === course.id).sort((a, b) => (DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)) || (a.start < b.start ? -1 : 1))
      : [{ id: uid(), day: 1, start: '09:00', end: '09:50' }];
    openModal(`
      <h3>${course ? t('editCourse') : t('addCourse')} 🎓</h3>
      <label class="f" for="cname">${t('courseName')}</label>
      <input class="inp" id="cname" maxlength="40" value="${esc(c.name)}" placeholder="${t('courseNamePh')}" autocomplete="off" ${course ? '' : 'autofocus'}>
      <label class="f">${t('color')}</label>
      <div class="colors" id="ccolors">${COURSE_COLORS.map((col, i) => `<button type="button" data-c="${col}" class="${col === c.color ? 'on' : ''}" style="background:${col}" aria-label="${t('colorN', { n: i + 1 })}" aria-pressed="${col === c.color}"></button>`).join('')}</div>
      <label class="f">${t('classTimes')}</label>
      <div class="slot-head tiny"><span>${t('day')}</span><span>${t('startTime')}</span><span>${t('endTime')}</span><span></span></div>
      <div id="cslots">${slots.map(slotRowHtml).join('')}</div>
      <button type="button" class="detail-toggle" id="caddslot">＋ ${t('addSlot')}</button>
      <div class="row">
        <div class="grow"><label class="f" for="croom">${t('room')}</label><input class="inp" id="croom" maxlength="30" value="${esc(c.room || '')}" placeholder="${t('roomPh')}"></div>
        <div class="grow"><label class="f" for="cteacher">${t('teacher')}</label><input class="inp" id="cteacher" maxlength="40" value="${esc(c.teacher || '')}"></div>
      </div>
      <div class="row">
        <div class="grow"><label class="f" for="climit">${t('absLimit')}</label><input class="inp" id="climit" type="number" inputmode="numeric" min="0" max="99" value="${c.limit || ''}" placeholder="—"></div>
        <div class="grow"><label class="f" for="cgoal">${t('weeklyGoalH')}</label><input class="inp" id="cgoal" type="number" inputmode="decimal" min="0" max="80" step="0.5" value="${c.goal ? +(c.goal / 60).toFixed(1) : ''}" placeholder="—"></div>
      </div>
      <div class="row">
        <div class="grow"><label class="f" for="ctarget">${t('targetGrade')}</label><input class="inp" id="ctarget" type="number" inputmode="numeric" min="0" max="100" value="${c.target || ''}" placeholder="${S.settings.passMark || 50}"></div>
        <div class="grow"></div>
      </div>
      <div class="err" id="cerr" role="alert"></div>
      <div class="actions">
        ${course ? `<button class="btn danger" id="cdel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="csave">${t('save')}</button>
      </div>`, (el) => {
      let color = c.color;
      $('#ccolors', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        color = b.dataset.c;
        $$('#ccolors button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      });
      const box = $('#cslots', el);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rm]');
        if (b) { b.closest('.slot-row').remove(); return; }
        // with a mouse there is no clock icon here (it is hidden to save room), so open the picker on click
        if (e.target.type === 'time' && e.target.showPicker && window.matchMedia('(pointer: fine)').matches) { try { e.target.showPicker(); } catch (x) { /* not allowed */ } }
      });
      box.addEventListener('change', (e) => {
        if (e.target.dataset.f !== 'start') return;
        const row = e.target.closest('.slot-row'), endEl = row.querySelector('[data-f="end"]');
        if (isHm(e.target.value) && (!isHm(endEl.value) || endEl.value <= e.target.value)) endEl.value = minToHm(hmToMin(e.target.value) + 50);
      });
      $('#caddslot', el).addEventListener('click', () => {
        const rows = $$('.slot-row', box);
        const last = rows[rows.length - 1];
        let s = { id: uid(), day: 1, start: '09:00', end: '09:50' };
        if (last) {
          const ld = Number(last.querySelector('[data-f="day"]').value);
          s = { id: uid(), day: DAY_ORDER[(DAY_ORDER.indexOf(ld) + 1) % 7], start: last.querySelector('[data-f="start"]').value || '09:00', end: last.querySelector('[data-f="end"]').value || '09:50' };
        }
        box.insertAdjacentHTML('beforeend', slotRowHtml(s));
      });
      const err = (m) => { $('#cerr', el).textContent = m; };
      $('#csave', el).addEventListener('click', () => {
        const name = $('#cname', el).value.trim();
        if (!name) { err(t('errCourseName')); $('#cname', el).focus(); return; }
        if (S.courses.some((x) => x !== course && sameText(x.name, name))) { err(t('errCourseDup')); return; }
        const rows = $$('.slot-row', box).map((r) => ({
          id: r.querySelector('[data-f="id"]').value || uid(), day: Number(r.querySelector('[data-f="day"]').value),
          start: r.querySelector('[data-f="start"]').value, end: r.querySelector('[data-f="end"]').value,
        }));
        const bad = rows.find((s) => !isHm(s.start) || !isHm(s.end) || s.end <= s.start);
        if (bad) { err(t('errSlot')); return; }
        const data = {
          name, color, room: $('#croom', el).value.trim(), teacher: $('#cteacher', el).value.trim(),
          limit: clamp(Math.round(Number($('#climit', el).value) || 0), 0, 99),
          goal: Math.round(clamp(Number(String($('#cgoal', el).value).replace(',', '.')) || 0, 0, 80) * 60),
          target: clamp(Math.round(Number($('#ctarget', el).value) || 0), 0, 100),
        };
        let id;
        if (course) {
          const oldName = course.name;
          Object.assign(course, data);
          id = course.id;
          // keep exam subjects in step with a renamed course
          if (!sameText(oldName, name)) S.exams.forEach((x) => { if (sameText(x.subject, oldName)) x.subject = name; });
        } else { id = uid(); S.courses.push({ id, ...data }); }
        S.slots = S.slots.filter((s) => s.course !== id).concat(rows.map((s) => ({ ...s, course: id })));
        save(); closeModal(); render();
        sfx.pop();
        if (!course) toast(t('courseAdded'));
      });
      if (course) $('#cdel', el).addEventListener('click', () => confirmSheet(t('delCourseQ', { c: course.name }), t('delCourseBody'), t('del'), () => {
        S.courses = S.courses.filter((x) => x.id !== course.id);
        S.slots = S.slots.filter((s) => s.course !== course.id);
        save(); render(); toast(t('deleted'));
      }));
    }, { label: course ? t('editCourse') : t('addCourse') });
  }

  /* exam form: exams, and homework or presentations (they have a hand-in date and can be ticked off) */
  function examForm(exam) {
    const e = exam || { subject: '', kind: 'midterm', date: '', time: '', place: '', note: '', remind: true, grade: '', weight: 0, topics: [], studyGoal: 0 };
    const subs = knownSubjects();
    const today = ymd();
    const showGrade = !!exam && exam.date <= today;
    const planOpen = !!(e.studyGoal || (e.topics || []).length);
    const wDefault = (k) => DEFAULT_WEIGHT[k] || '';
    const titleKey = !exam ? 'addExam' : { hw: 'editHw', pres: 'editPres' }[e.kind] || 'editExam';
    openModal(`
      <h3>${t(titleKey)} ${isHandIn(e) ? '📌' : '📅'}</h3>
      <label class="f" for="esubject">${t('examSubject')}</label>
      <input class="inp" id="esubject" maxlength="40" value="${esc(e.subject)}" placeholder="${t('subjectPh')}" autocomplete="off" ${exam || subs.length ? '' : 'autofocus'}>
      ${subs.length ? `<div class="chips mt-s" id="esubs">${subs.map((x) => `<button type="button" class="chip ${sameText(x, e.subject) ? 'on' : ''}" data-s="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <label class="f">${t('examKind')}</label>
      <div class="chips" id="ekind">${EXAM_KINDS.map((k) => `<button type="button" class="chip ${e.kind === k ? 'on' : ''}" data-k="${k}" aria-pressed="${e.kind === k}">${t('kind_' + k)}</button>`).join('')}</div>
      <div class="row">
        <div class="grow"><label class="f" for="edate" id="edatel">${t(isHandIn(e) ? 'dueDate' : 'date')}</label><input class="inp" type="date" id="edate" value="${e.date || ''}" required></div>
        <div class="grow"><label class="f" for="etime">${t('timeOpt')}</label><input class="inp" type="time" id="etime" value="${e.time || ''}"></div>
      </div>
      <label class="f" for="eplace">${t('place')}</label><input class="inp" id="eplace" maxlength="40" value="${esc(e.place || '')}" placeholder="${t('placePh')}">
      <label class="f" for="enote">${t('examNote')}</label><input class="inp" id="enote" maxlength="120" value="${esc(e.note || '')}" placeholder="${t('examNotePh')}">
      <div class="row">
        ${showGrade ? `<div class="grow"><label class="f" for="egrade">${t('grade')}</label><input class="inp" id="egrade" maxlength="12" value="${esc(e.grade || '')}" placeholder="${t('gradePh')}"></div>` : ''}
        <div class="grow"><label class="f" for="eweight">${t('weightPct')}</label><input class="inp" id="eweight" type="number" inputmode="numeric" min="0" max="100" value="${e.weight || (exam ? '' : wDefault(e.kind))}" placeholder="—"></div>
        ${showGrade ? '' : '<div class="grow"></div>'}
      </div>
      <div class="setrow ${exam && isHandIn(e) ? '' : 'hidden'}" id="edonerow"><div><div class="lbl">✓ ${t('handedIn')}</div></div>
        <button type="button" class="switch ${e.done ? 'on' : ''}" id="edone" role="switch" aria-checked="${!!e.done}" aria-label="${t('handedIn')}"></button></div>
      <button type="button" class="detail-toggle" id="eplanbtn" aria-expanded="${planOpen}" aria-controls="eplan">📚 ${t('studyPlan')} ${planOpen ? '▾' : '▸'}</button>
      <div id="eplan" class="${planOpen ? '' : 'hidden'}">
        <label class="f" for="egoal">${t('studyGoalH')}</label>
        <input class="inp" id="egoal" type="number" inputmode="decimal" min="0" max="200" step="0.5" value="${e.studyGoal ? +(e.studyGoal / 60).toFixed(1) : ''}" placeholder="${t('studyGoalPh')}">
        <label class="f" for="etopics">${t('topicsLbl')}</label>
        <textarea class="inp" id="etopics" rows="4" maxlength="1500" placeholder="${t('topicsPh')}">${esc((e.topics || []).map((x) => x.t).join('\n'))}</textarea>
        <p class="tiny mt-s">${t('studyPlanHint')}</p>
      </div>
      <div class="setrow"><div><div class="lbl">🔔 ${t('examRemind')}</div><div class="desc">${t('examRemindDesc')}</div></div>
        <button type="button" class="switch ${e.remind ? 'on' : ''}" id="eremind" role="switch" aria-checked="${!!e.remind}" aria-label="${t('examRemind')}"></button></div>
      <div class="err" id="eerr" role="alert"></div>
      <div class="actions">
        ${exam ? `<button class="btn danger" id="edel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="esave">${t('save')}</button>
      </div>`, (el) => {
      let kind = e.kind, remind = !!e.remind, done = !!e.done, weightTouched = !!exam;
      const subj = $('#esubject', el);
      const sb = $('#esubs', el);
      if (sb) sb.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        subj.value = b.dataset.s;
        $$('#esubs button', el).forEach((x) => x.classList.toggle('on', x === b));
      });
      subj.addEventListener('input', () => { if (sb) $$('#esubs button', el).forEach((x) => x.classList.toggle('on', sameText(x.dataset.s, subj.value))); });
      const weight = $('#eweight', el);
      weight.addEventListener('input', () => { weightTouched = true; });
      $('#ekind', el).addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        kind = b.dataset.k;
        $$('#ekind button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
        $('#edatel', el).textContent = t(isHandIn({ kind }) ? 'dueDate' : 'date');
        $('#edonerow', el).classList.toggle('hidden', !(exam && isHandIn({ kind })));
        if (!weightTouched) weight.value = wDefault(kind);
      });
      const toggle = (btn, on) => { btn.classList.toggle('on', on); btn.setAttribute('aria-checked', on); };
      $('#edone', el).addEventListener('click', (ev) => { done = !done; toggle(ev.currentTarget, done); });
      $('#eremind', el).addEventListener('click', (ev) => {
        remind = !remind;
        toggle(ev.currentTarget, remind);
        if (remind) askNotif(true);
      });
      $('#eplanbtn', el).addEventListener('click', (ev) => {
        const open = $('#eplan', el).classList.toggle('hidden') === false;
        ev.currentTarget.setAttribute('aria-expanded', open);
        ev.currentTarget.textContent = `📚 ${t('studyPlan')} ${open ? '▾' : '▸'}`;
      });
      $('#esave', el).addEventListener('click', () => {
        const subject = subj.value.trim();
        const date = $('#edate', el).value;
        if (!subject) { $('#eerr', el).textContent = t('errExamSubject'); subj.focus(); return; }
        if (!isYmd(date)) { $('#eerr', el).textContent = t(isHandIn({ kind }) ? 'errDueDate' : 'errExamDate'); $('#edate', el).focus(); return; }
        const data = {
          subject, kind, date, time: $('#etime', el).value || '', place: $('#eplace', el).value.trim(), note: $('#enote', el).value.trim(), remind,
          weight: clamp(Math.round(Number(weight.value) || 0), 0, 100), done: isHandIn({ kind }) ? done : false,
        };
        const g = $('#egrade', el);
        if (g) data.grade = g.value.trim();
        const goal = Math.round(clamp(Number(String($('#egoal', el).value).replace(',', '.')) || 0, 0, 200) * 60);
        data.studyGoal = goal;
        if (goal && !(exam && exam.studyGoal)) data.planFrom = today;
        const oldTopics = (exam && exam.topics) || [];
        data.topics = $('#etopics', el).value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40)
          .map((tt) => oldTopics.find((x) => sameText(x.t, tt)) || { id: uid(), t: tt.slice(0, 80), done: false });
        if (exam) {
          if (exam.date !== data.date || exam.time !== data.time) Object.keys(S.notified).filter((k) => k.startsWith('x-' + exam.id)).forEach((k) => delete S.notified[k]);
          Object.assign(exam, data);
        } else S.exams.push({ id: uid(), grade: '', ...data });
        save(); closeModal(); render();
        sfx.pop();
        if (!exam) toast(data.date >= today ? t(isHandIn(data) ? 'dueAdded' : 'examAdded', { c: lc(examCountdown(data)) }) : t('saved'));
      });
      if (exam) $('#edel', el).addEventListener('click', () => confirmSheet(t(isHandIn(exam) ? 'delDueQ' : 'delExamQ'), examTitle(exam), t('del'), () => {
        S.exams = S.exams.filter((x) => x.id !== exam.id);
        save(); render(); toast(t('deleted'));
      }));
    }, { label: t(titleKey) });
  }

  // Swaps the open sheet for a yes/no question.
  function confirmSheet(title, body, yesLabel, onYes) {
    openModal(`<h3>${esc(title)}</h3>${body ? `<p class="small">${esc(body)}</p>` : ''}
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn danger" id="cyes">${esc(yesLabel)}</button></div>`, (el) => {
      $('#cyes', el).addEventListener('click', () => { closeModal(); onYes(); });
    }, { label: title });
  }
  /* ---------- Focus: pomodoro timer, focus garden, weekly study goals ---------- */
  function timerState() {
    if (!S.timer) S.timer = { mode: 'focus', running: false, endsAt: null, remaining: S.settings.focus * 60, round: 0, startedAt: null, subject: '' };
    return S.timer;
  }
  const modeLen = (m) => (m === 'focus' ? S.settings.focus : m === 'short' ? S.settings.short : S.settings.long) * 60;
  const remainingSec = (T) => (T.running ? Math.max(0, Math.round((T.endsAt - Date.now()) / 1000)) : T.remaining);

  // A plant for each focus session: longer sessions grow bigger plants.
  function plantFor(x) {
    if (!x.full) return x.minutes >= 10 ? '🌱' : '';
    return x.minutes <= 30 ? '🌷' : x.minutes <= 50 ? '🌸' : x.minutes <= 80 ? '🌻' : '🌳';
  }
  const plantsBetween = (a, b) => S.study.filter((x) => x.date >= a && x.date <= b).map((x) => ({ p: plantOf(x), x })).filter((o) => o.p);
  function gardenHtml(ws, big) {
    const plants = plantsBetween(ws, addDays(ws, 6));
    if (!plants.length) return `<div class="garden empty-g ${isNight() ? 'night' : ''}">${t('gardenEmpty')}${gardenPet()}</div>`;
    return gardenScene(plants, big ? 35 : 21, big);
  }
  function gardenScene(plants, max, big) {
    const shown = plants.slice(-max);
    return `<div class="garden ${big ? 'big' : ''} ${isNight() ? 'night' : ''} s-${seasonOf()}" role="img" aria-label="${esc(t('gardenAria', { n: plants.length }))}">${gardenExtras(plants.length)}
      ${shown.map((o, i) => `<span class="plant ${o.p === '🌱' ? 'sm' : ''} ${rareOf(o.x) ? 'rare' : ''}" style="animation-delay:${Math.min(i, 20) * 40}ms" title="${esc(o.x.subject || t('focus'))} · ${esc(fmtMins(o.x.minutes))}">${o.p}</span>`).join('')}</div>`;
  }
  function weeklyGoalsCard() {
    const goals = S.courses.filter((c) => c.goal > 0);
    const ws = mondayOf(ymd()), we = addDays(ws, 6);
    if (!goals.length) {
      if (!S.courses.length) return '';
      return `<section class="card"><div class="card-t">🎯 ${t('weeklyGoals')}</div><p class="small mt-s">${t('weeklyGoalsHint')}</p>
        <button class="btn soft sm mt" data-act="go" data-tab="school" data-sub="courses">${t('setGoals')}</button></section>`;
    }
    return `<section class="card"><div class="card-h"><div class="card-t">🎯 ${t('weeklyGoals')}</div><span class="tiny">${t('thisWeek')}</span></div>
      ${goals.map((c) => {
        const m = studyBetween(ws, we, c.name), pct = clamp((m / c.goal) * 100, 0, 100);
        return `<div class="goalrow"><span class="ellipsis"><span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)}</span>
          <b>${pct >= 100 ? '✅ ' : ''}${esc(fmtMins(m))} / ${esc(fmtMins(c.goal))}</b><span class="pbarw"><i style="width:${pct}%"></i></span></div>`;
      }).join('')}</section>`;
  }
  function viewFocus() {
    if (ui.focusSub === 'garden') return viewGarden();
    const T = timerState();
    const today = ymd();
    if (ui.fs) {
      return `<div class="fsview">
        <div class="tl fs-l">${T.mode === 'focus' ? esc(T.subject || t('focus')) : t(T.mode)}</div>
        <div class="timer">${ring(0, 280, 14, 'tr', T.mode === 'focus' ? ['#f4a7c3', '#9a7fe0'] : ['#a8e2c9', '#5fc39c'])}
          <div class="tc"><div class="tt" id="tt">--:--</div></div></div>
        ${mascot(80, { mood: T.mode === 'focus' ? 'happy' : 'sleep', cls: 'bob' })}
        <div class="tcontrols"><button class="btn" data-act="tstart">${T.running ? t('pause') : t('resume')}</button><button class="btn soft" data-act="back">${t('exitFs')}</button></div>
      </div>`;
    }
    const mins = studyOn(today);
    const sessions = S.study.filter((x) => x.date === today && x.full).length;
    const cur = T.subject || ui.timerSubject;
    const subjects = knownSubjects();
    const ws = mondayOf(today);
    const weekPlants = plantsBetween(ws, addDays(ws, 6)).length;
    const startLbl = T.running ? t('pause') : T.remaining < modeLen(T.mode) ? t('resume') : t('start');
    return `
      <div class="top"><div><h1 class="hello">${t('focus')} ⏳</h1><div class="sub">${t('todayStudy', { t: fmtMins(mins), n: sessions })}</div></div>
        <button class="iconbtn" data-act="fs" aria-label="${t('fullscreen')}">⛶</button></div>
      <div class="seg" role="tablist">${['focus', 'short', 'long'].map((m) => `<button role="tab" aria-selected="${T.mode === m}" class="${T.mode === m ? 'on' : ''}" data-act="tmode" data-m="${m}" ${T.running && T.mode !== m ? 'disabled' : ''}>${t(m)}</button>`).join('')}</div>
      <div class="timer">${ring(0, 240, 14, 'tr', T.mode === 'focus' ? ['#f4a7c3', '#9a7fe0'] : ['#a8e2c9', '#5fc39c'])}
        <div class="tc"><div><div class="tt" id="tt">--:--</div><div class="tl ellipsis">${T.mode === 'focus' ? esc(cur || t('focus')) : t(T.mode)}</div></div></div>
      </div>
      <div class="dots" aria-label="${esc(t('roundOf', { n: T.round % 4 }))}">${Array.from({ length: 4 }, (_, i) => `<i class="${i < T.round % 4 ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tcontrols">
        <button class="btn ${T.mode === 'focus' ? '' : 'mint'}" data-act="tstart" id="tstart">${startLbl}</button>
        <button class="btn soft" data-act="treset">${t('reset')}</button>
      </div>
      ${T.mode === 'focus' ? `<label class="f" for="tsubject">${t('subject')}</label>
        <input class="inp" id="tsubject" maxlength="40" placeholder="${t('subjectPh')}" value="${esc(cur)}" ${T.running ? 'disabled' : ''} autocomplete="off">
        ${subjects.length ? `<div class="chips mt-s">${subjects.map((s) => `<button class="chip ${sameText(s, cur) ? 'on' : ''}" data-act="tsubj" data-s="${esc(s)}" ${T.running ? 'disabled' : ''}>${esc(s)}</button>`).join('')}</div>` : ''}` : ''}
      <label class="f">🎧 ${t('sound')}</label>
      <div class="chips">${AMBIENT.map(([k, ic]) => `<button class="chip ${(S.settings.ambient || 'off') === k ? 'on' : ''}" data-act="tsound" data-s="${k}" aria-pressed="${(S.settings.ambient || 'off') === k}">${ic} ${t('amb_' + k)}</button>`).join('')}</div>
      <h2 class="sec">🌷 ${t('gardenTitle')} <button class="link" data-act="go" data-tab="focus" data-sub="garden">${t('flowersN', { n: weekPlants })} ›</button></h2>
      ${gardenHtml(ws)}
      <p class="tiny mt-s">${t('gardenHint')}</p>
      ${weeklyGoalsCard()}`;
  }
  function viewGarden() {
    const today = ymd(), ws = mondayOf(today);
    const weeks = [];
    for (let i = 1; i <= 8; i++) {
      const s = addDays(ws, -7 * i), e = addDays(s, 6);
      const plants = plantsBetween(s, e);
      if (plants.length) weeks.push({ s, e, plants, mins: studyBetween(s, e) });
    }
    const legend = [['🌱', 'plantPartial'], ['🌷', 'plant30'], ['🌸', 'plant50'], ['🌻', 'plant80'], ['🌳', 'plantLong']];
    const all = plantsBetween('0000-00-00', '9999-99-99'), found = rareFound();
    return `${subHead(t('gardenTitleFull') + ' 🌷')}
      ${all.length ? `<section class="card"><div class="card-h"><div class="card-t">${t('myGarden')}</div><span class="tiny">${t('flowersN', { n: all.length })}</span></div>${gardenScene(all, 63, true)}
        <p class="tiny mt-s">${t('myGardenHint')}</p></section>` : ''}
      <section class="card"><div class="card-h"><div class="card-t">${t('rareTitle')}</div><span class="tiny">${found.size}/${RARE.length}</span></div>
        <div class="rares">${RARE.map(([e, n]) => found.has(e) ? `<span class="rare-on"><b aria-hidden="true">${e}</b>${esc(n[li()])}</span>` : `<span class="rare-off"><b aria-hidden="true">❔</b>${t('rareUnknown')}</span>`).join('')}</div>
        <p class="tiny mt-s">${t('rareHint')}</p></section>
      <section class="card"><div class="card-h"><div class="card-t">${t('thisWeek')}</div><span class="tiny">${esc(fmtMins(studyBetween(ws, addDays(ws, 6))))}</span></div>${gardenHtml(ws, true)}</section>
      <section class="card"><div class="card-t">${t('gardenLegend')}</div>
        <div class="legend">${legend.map(([e, k]) => `<span><b aria-hidden="true">${e}</b> ${t(k)}</span>`).join('')}</div></section>
      ${weeks.length ? `<h2 class="sec">${t('pastWeeks')}</h2>` + weeks.map((w) => `<section class="card"><div class="card-h"><div class="card-t">${esc(fmtDate(w.s, { day: 'numeric', month: 'short' }))} – ${esc(fmtDate(w.e, { day: 'numeric', month: 'short' }))}</div>
        <span class="tiny">${esc(fmtMins(w.mins))}</span></div><div class="minigarden" aria-label="${esc(t('gardenAria', { n: w.plants.length }))}">${w.plants.map((o) => o.p).join('')}</div></section>`).join('') : ''}`;
  }

  function tickTimerUI() {
    if (ui.tab !== 'focus' || ui.focusSub) return;
    const T = timerState();
    const rem = remainingSec(T);
    const el = $('#tt');
    if (el) el.textContent = `${pad(Math.floor(rem / 60))}:${pad(rem % 60)}`;
    const fg = $('.timer .ringfg');
    if (fg) {
      const Cn = parseFloat(fg.getAttribute('stroke-dasharray'));
      fg.setAttribute('stroke-dashoffset', Cn * (1 - rem / modeLen(T.mode)));
    }
  }
  function updateTitle() {
    const T = S.timer;
    if (T && T.running) {
      const rem = remainingSec(T);
      document.title = `${pad(Math.floor(rem / 60))}:${pad(rem % 60)} · Bloom`;
    } else document.title = IS_BETA ? 'Bloom β' : 'Dilara’s Bloom';
  }
  function logStudy(minutes, full) {
    if (minutes < 1) return;
    const T = timerState();
    S.study.push({ date: ymd(), minutes, subject: T.subject || '', full: !!full, at: Date.now() });
  }
  function timerComplete() {
    const T = timerState();
    const wasFocus = T.mode === 'focus';
    let plant = '';
    if (wasFocus) {
      const m = Math.round(modeLen('focus') / 60);
      logStudy(m, true);
      const last = S.study[S.study.length - 1];
      plant = plantOf(last);
      rareToast(last);
      T.round += 1;
      T.mode = T.round % 4 === 0 ? 'long' : 'short';
    } else T.mode = 'focus';
    T.running = false; T.endsAt = null; T.remaining = modeLen(T.mode); T.startedAt = null;
    save();
    soundSync();
    sfx.chime();
    haptic([200, 100, 200]);
    confetti(wasFocus ? 60 : 25);
    const msg = wasFocus ? t('focusDone', { p: plant }) : t('breakDone');
    notify(msg, wasFocus ? t('focusDoneBody') : '📚', 'bloom-timer');
    toast(msg);
    if (ui.tab === 'focus') render();
    checkRewards();
  }
  /* ---------- Growth: habits and goals ---------- */
  function goalPct(g) {
    if (!g.milestones.length) return g.done ? 100 : 0;
    return Math.round((g.milestones.filter((m) => m.done).length / g.milestones.length) * 100);
  }
  function viewGrowth() {
    const seg = ui.growthSeg;
    const d = ymd();
    const body = seg === 'goals' ? goalsView() : habitsView(d);
    return `
      <div class="top"><div><h1 class="hello">${t('growth')} 🌱</h1><div class="sub">${seg === 'goals' ? t('goalsSub', { n: S.goals.length, d: goalsDone() }) : t('habitsSub', { p: dayProgress(d).pct, s: currentBestStreak() })}</div></div>
        ${seg === 'habits' ? `<button class="iconbtn" data-act="routinesettings" aria-label="${t('routineSettings')}">⏰</button>` : ''}</div>
      <div class="seg" role="tablist">${['habits', 'goals'].map((k) => `<button role="tab" aria-selected="${seg === k}" class="${seg === k ? 'on' : ''}" data-act="growthseg" data-k="${k}">${t('seg_' + k)}</button>`).join('')}</div>
      <div class="segbody">${body}</div>
      <button class="fab" data-act="${seg === 'goals' ? 'newgoal' : 'newhabit'}" aria-label="${seg === 'goals' ? t('addGoal') : t('addHabit')}">＋</button>`;
  }
  function habitsView(d) {
    if (!S.habits.length) return emptyState('🌱', t('noHabits'), 'newhabit', t('addHabit'));
    return [...ROUTINES, 'any'].map((r) => {
      const hs = S.habits.filter((h) => h.routine === r);
      if (!hs.length) return '';
      return `<h2 class="sec"><span>${ROUTINE_EMOJI[r]} ${t(r)}</span>${r !== 'any' ? `<small>⏰ ${S.routines[r].time}${S.routines[r].remind ? ' 🔔' : ''}</small>` : ''}</h2>
        ${hs.map((h) => habitRow(h, d)).join('')}`;
    }).join('');
  }
  function goalsView() {
    if (!S.goals.length) return emptyState('🎯', t('noGoals'), 'newgoal', t('addGoal'));
    const today = ymd();
    return S.goals.slice().sort((a, b) => goalPct(a) - goalPct(b)).map((g) => {
      const pct = goalPct(g);
      let dl = '';
      if (g.deadline) {
        const diff = daysBetween(today, g.deadline);
        dl = diff > 0 ? `📅 ${t('daysLeftN', { n: diff })}` : diff === 0 ? `📅 ${t('dueToday')}` : `⚠️ ${t('overdue')}`;
      }
      const open = ui.openGoal === g.id;
      const msDone = g.milestones.filter((m) => m.done).length;
      return `<section class="card goal">
        <button class="row goal-head" data-act="togglegoal" data-id="${g.id}" aria-expanded="${open}">
          <span class="emoji" aria-hidden="true">${g.emoji}</span>
          <span class="grow"><span class="card-t block">${esc(g.title)}</span>
            <span class="small block">${pct}%${dl ? ' · ' + dl : ''} · ${t('stepsN', { n: msDone, t: g.milestones.length })}</span></span>
          <span class="chev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>
        <div class="pbarw mt"><i style="width:${pct}%"></i></div>
        ${open ? `<div class="mt">
          ${g.milestones.map((m) => `<div class="subtask ${m.done ? 'done' : ''}">
            <button class="check ${m.done ? 'on' : ''}" data-act="togglems" data-g="${g.id}" data-id="${m.id}" aria-label="${esc(m.title)}" aria-pressed="${!!m.done}">${m.done ? '✓' : ''}</button>
            <span>${esc(m.title)}</span>
            <button class="iconbtn flat sm-x" data-act="delms" data-g="${g.id}" data-id="${m.id}" aria-label="${t('del')}: ${esc(m.title)}">✕</button></div>`).join('')}
          <div class="row mt"><input class="inp grow" id="ms-${g.id}" maxlength="80" placeholder="${t('addMilestone')}" aria-label="${t('addMilestone')}" data-enter="addms" data-g="${g.id}">
          <button class="iconbtn" data-act="addms" data-g="${g.id}" aria-label="${t('add')}">＋</button></div>
          <div class="row mt"><span class="grow"></span><button class="btn soft sm" data-act="editgoal" data-id="${g.id}">✏️ ${t('editGoal')}</button></div>
        </div>` : ''}
      </section>`;
    }).join('');
  }
  /* ---------- Me: pet room, wardrobe and everything personal ---------- */
  function petSize(level) { return Math.min(110 + level * 6, 150); }
  function roomHtml(opts = {}) {
    const P = petLevel();
    const room = opts.room || S.equip.room || 'pink';
    const deco = (ROOM_DECO[room] || []).map(([e, x, y]) => `<span class="deco" style="left:${x}%;top:${y}%" aria-hidden="true">${e}</span>`).join('');
    const mood = petMoodNow();
    return `<section class="room r-${room}">${deco}${roomSnows(room) ? snowHtml() : ''}
      ${opts.compact ? '' : `<div class="row between room-top"><div><div class="who-name">${esc(S.settings.petName)}</div><div class="tiny">${t('levelN', { n: P.level })} · ${esc(petStage(P.level))}</div></div><span class="coins" aria-label="${esc(t('coinsAria', { n: coins() }))}">🪙 ${coins()}</span></div>`}
      <button class="stage" data-act="petpoke" aria-label="${te('petPokeAria')}">${mascot(opts.size || petSize(P.level), { mood, cls: 'bob', zzz: true, equip: opts.equip })}</button>
      ${opts.compact ? '' : `<div class="xpbar" aria-hidden="true"><i style="width:${P.pct}%"></i></div>
      <div class="tiny row between"><span>${P.into} / ${P.need} XP</span><span>${t('toLevel', { n: P.level + 1 })}</span></div>
      ${careRow()}`}
    </section>`;
  }
  const isStandalone = () => IS_NATIVE || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function viewMe() {
    const map = { wardrobe: viewWardrobe, calendar: viewCalendar, summary: viewSummary, journal: viewJournal, breathe: viewBreathe, journeys: viewJourneys,
      challenges: viewChallenges, badges: viewBadges, stats: viewStats, settings: viewSettings, install: viewInstall, widget: viewWidget, notes: viewNotes,
      specials: viewSpecials };
    if (ui.me && map[ui.me]) return map[ui.me]();
    const today = ymd(), month = today.slice(0, 7);
    const stickers = Array.from({ length: parseYmd(today).getDate() }, (_, i) => `${month}-${pad(i + 1)}`).filter((d) => stickerKind(d)).length;
    const j = S.journal[today];
    const info = journeyInfo();
    const sp = specialsUpcoming()[0];
    const tiles = [
      ['notes', '📝', t('notes'), S.notes.length ? t('notesN', { n: S.notes.length }) : t('notesSub')],
      ['specials', '🎉', t('specials'), sp ? `${sp.x.emoji || '🎉'} ${sp.x.title} · ${specialLeft(sp.n)}` : t('specialsSub')],
      ['calendar', '📅', t('stickerCal'), t('stickersMonth', { n: stickers })],
      ['summary', '🎀', t('weeklySummary'), t('weeklySummarySub')],
      ['journal', '📔', t('journal'), j && j.mood != null ? t('todayMood', { m: MOODS[j.mood] }) : t('journalSub')],
      ['breathe', '🌬️', t('breathe'), t('breatheSub')],
      ['journeys', '🗺️', t('journeys'), info ? info.J.name[li()] : t('journeysSub')],
      ['challenges', '🥇', t('challenges'), S.challenges.length ? t('activeN', { n: S.challenges.length }) : t('challengesSub')],
      ['stats', '📊', t('stats'), t('statsSub')],
      ['settings', '⚙️', t('settings'), t('settingsSub')],
    ];
    if (IS_NATIVE) tiles.push(['widget', '🧩', t('widgetTitle'), nativeState.widgets ? t('widgetOnHome') : t('widgetTileSub')]);
    else if (!isStandalone()) tiles.push(['install', '📲', t('install'), t('installSub')]);
    const earned = earnedBadges().length;
    return `
      <div class="top"><div><h1 class="hello">${esc(S.settings.name)} 🎀</h1><div class="sub">${te('meSub')}</div></div></div>
      ${roomHtml()}
      ${adventCard()}
      <div class="row two-btn">
        <button class="btn alt grow" data-act="go" data-tab="me" data-sub="wardrobe">👗 ${t('wardrobe')}</button>
        <button class="btn alt grow" data-act="go" data-tab="me" data-sub="badges">🏅 ${t('badges')} · ${earned}/${BADGES.length}</button>
      </div>
      <div class="tiles mt">${tiles.map(([k, e, n, d]) => `<button class="tile" data-act="go" data-tab="me" data-sub="${k}"><span class="te" aria-hidden="true">${e}</span><span><span class="tn block">${esc(n)}</span><span class="td block">${esc(d)}</span></span></button>`).join('')}</div>`;
  }
  // Each tap: a little move (bounce, hop, spin or wiggle), hearts, and a word; three quick taps tickle.
  const POKE_MOVES = ['boing', 'hop', 'spin', 'wiggle'];
  let pokeTaps = [];
  function petPoke() {
    const stage = $('.room .stage');
    if (!stage) return;
    const now = Date.now();
    pokeTaps = pokeTaps.filter((x) => now - x < 1500).concat(now);
    const tickled = pokeTaps.length >= 3 && petMood() !== 'sleep';
    if (tickled) pokeTaps = [];
    const wasMissing = petMissing;
    petSay(tickled ? t('petTickle') : petLine());
    if (wasMissing || tickled) { petCheer(); quietSave(); }
    const m = $('.mascot', stage);
    if (m && !reduceMotion()) {
      const mv = tickled ? 'wiggle' : POKE_MOVES[Math.floor(Math.random() * POKE_MOVES.length)];
      m.classList.remove('bob', ...POKE_MOVES); void m.getBoundingClientRect(); m.classList.add(mv);
      setTimeout(() => { m.classList.remove(mv); m.classList.add('bob'); }, 700);
    }
    if (petMood() !== 'sleep') petHearts(tickled ? 5 : 2);
    sfx.pop(); haptic(tickled ? [10, 40, 10] : 12);
    if (wasMissing) setTimeout(render, 1200);
  }

  /* wardrobe */
  function shopStatus(it, P) {
    const eq = it.slot === 'room' ? (S.equip.room || 'pink') === it.id : S.equip[it.slot] === it.id;
    if (eq) return { cls: 'on', txt: `<span class="pr own">✓ ${t('wearing')}</span>` };
    if (itemOwned(it, P.level)) return { cls: '', txt: `<span class="pr own">${it.slot === 'room' ? t('useIt') : t('wearIt')}</span>` };
    if (it.gift) return { cls: 'locked', txt: `<span class="pr">🔒 ${t('levelN', { n: it.gift })}</span>` };
    if (it.advent) return { cls: 'locked', txt: `<span class="pr">🔒 🎄 ${it.advent} ${esc(t('decShort'))}</span>` };
    if (it.season && it.price === 0) return { cls: '', txt: `<span class="pr own">🎁 ${t('free')}</span>` };
    return { cls: coins() >= it.price ? '' : 'locked', txt: `<span class="pr">🪙 ${it.price}</span>` };
  }
  function viewWardrobe() {
    const P = petLevel();
    const slot = ui.shopSlot;
    const slots = [['head', '🎩'], ['face', '👓'], ['neck', '🎀'], ['room', '🏠']];
    return `${subHead(t('wardrobe') + ' 👗', `<span class="coins solo">🪙 ${coins()}</span>`)}
      ${roomHtml({ compact: true, size: 130 })}
      <div class="seg" role="tablist">${slots.map(([k, e]) => `<button role="tab" aria-selected="${slot === k}" class="${slot === k ? 'on' : ''}" data-act="shopslot" data-k="${k}">${e} ${t('slot_' + k)}</button>`).join('')}</div>
      <div class="shop mt">${SHOP.filter((it) => it.slot === slot && ((it.advent ? adventOn() : inSeason(it)) || itemOwned(it, P.level))).map((it) => {
        const st = shopStatus(it, P);
        return `<button class="${st.cls}" data-act="shopitem" data-id="${it.id}">${it.season ? `<span class="stag" aria-label="${esc(t('seasonal'))}">${SEASON_IC[it.season]}</span>` : ''}<span class="ic" aria-hidden="true">${it.ic}</span><span>${esc(it.name[li()])}</span>${st.txt}</button>`;
      }).join('')}</div>
      <p class="tiny center mt">${t('coinHint')} ${t('seasonHint', { s: SEASON_IC[isHoliday() ? 'xmas' : seasonOf()] })}</p>
      <h2 class="sec">${t('choosePet')}</h2>
      <div class="petpick">${['bunny', 'llama', 'capy'].map((k) => `<button class="${S.settings.pet === k ? 'on' : ''}" data-act="pickpet" data-p="${k}" aria-pressed="${S.settings.pet === k}">${mascot(64, { species: k })}<span>${t(k)}</span></button>`).join('')}</div>`;
  }
  function shopItem(id) {
    const it = SHOP.find((x) => x.id === id);
    if (!it) return;
    const P = petLevel();
    if (itemOwned(it, P.level)) {
      if (it.slot === 'room') S.equip.room = it.id;
      else S.equip[it.slot] = S.equip[it.slot] === it.id ? null : it.id;
      save(); render(); sfx.pop(); haptic(10);
      return;
    }
    if (it.gift) { toast(t('giftAtLevel', { n: it.gift })); return; }
    if (it.advent) { toast(t('adventItemHint', { n: it.advent })); return; }
    if (!inSeason(it)) { toast(t('outOfSeason')); return; }
    const preview = it.slot === 'room' ? roomHtml({ compact: true, size: 110, room: it.id }) : `<div class="center">${mascot(130, { equip: { ...S.equip, [it.slot]: it.id } })}</div>`;
    const enough = coins() >= it.price;
    openModal(`<h3>${it.ic} ${esc(it.name[li()])}</h3>${preview}
      <p class="center small">${enough ? (it.price ? t('buyQ', { p: it.price, c: coins() }) : t('freeGiftQ')) : t('needMore', { n: it.price - coins() })}</p>
      <div class="actions"><button class="btn soft" data-act="close">${enough ? t('cancel') : t('ok')}</button>${enough ? `<button class="btn" id="buy">${it.price ? '🪙 ' + t('buy') : '🎁 ' + t('takeIt')}</button>` : ''}</div>`, (el) => {
      const b = $('#buy', el);
      if (b) b.addEventListener('click', () => {
        if (coins() < it.price || S.owned.includes(it.id)) { closeModal(); return; }
        S.owned.push(it.id);
        S.coinsSpent = (S.coinsSpent || 0) + it.price;
        if (it.slot === 'room') S.equip.room = it.id; else S.equip[it.slot] = it.id;
        save(); closeModal(); render();
        sfx.coin(); confetti(40); haptic(20);
        toast(t('bought', { i: it.ic + ' ' + it.name[li()] }));
      });
    }, { label: it.name[li()] });
  }
  function viewBadges() {
    const earned = earnedBadges();
    return `${subHead(t('badges') + ' 🏅', `<span class="pill soft">${earned.length}/${BADGES.length}</span>`)}
      <div class="badges">${BADGES.map((b) => { const on = earned.includes(b[0]); return `<div class="badge ${on ? '' : 'off'}"><div class="be" aria-hidden="true">${on ? b[1] : '🔒'}</div><div class="bn">${esc(b[2][li()])}</div><div class="bd">${esc(b[3][li()])}</div></div>`; }).join('')}</div>`;
  }

  /* sticker calendar */
  function viewCalendar() {
    const today = ymd();
    const m = ui.calMonth || today.slice(0, 7);
    const first = m + '-01';
    const days = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
    const lead = (dow(first) + 6) % 7;
    let full = 0, half = 0, cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="blank"></span>';
    for (let i = 1; i <= days; i++) {
      const d = `${m}-${pad(i)}`;
      let s = '';
      if (d <= today) {
        const k = stickerKind(d);
        if (k === 'full') { s = `<span class="s">${stickerFor(d)}</span>`; full++; }
        else if (k === 'half') { s = `<span class="s half">${stickerFor(d)}</span>`; half++; }
      }
      cells += `<button class="${d === today ? 'today' : ''} ${d > today ? 'future' : ''}" data-act="calday" data-d="${d}" aria-label="${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}">${s}<span>${i}</span></button>`;
    }
    const label = parseYmd(first).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    const canNext = m < today.slice(0, 7);
    return `${subHead(t('stickerCal') + ' 📅')}
      <div class="weekbar"><button class="iconbtn flat" data-act="calmonth" data-n="-1" aria-label="${t('prevMonth')}">‹</button><span class="mname">${esc(label)}</span>
        <button class="iconbtn flat" data-act="calmonth" data-n="1" aria-label="${t('nextMonth')}" ${canNext ? '' : 'disabled'}>›</button></div>
      <section class="card"><div class="cal">${DAY_ORDER.map((i) => `<span class="h">${esc(wd(i))}</span>`).join('')}${cells}</div></section>
      <p class="small center">${t('calSummary', { f: full, h: half })}</p>
      <p class="tiny center">${t('calHint')}</p>`;
  }

  /* weekly summary */
  function weekStats(ws) {
    const we = addDays(ws, 6), today = ymd(), end = we < today ? we : today;
    let hDone = 0, hDue = 0, stickers = 0;
    for (let d = ws; d <= end; d = addDays(d, 1)) {
      const hs = habitsDue(d);
      hDue += hs.length;
      hDone += hs.filter((h) => h.log[d]).length;
      if (stickerKind(d)) stickers++;
    }
    const moods = [];
    for (let d = ws; d <= end; d = addDays(d, 1)) { const j = S.journal[d]; if (j && j.mood != null) moods.push(j.mood); }
    const bySubj = {};
    S.study.filter((x) => x.date >= ws && x.date <= we && x.subject).forEach((x) => { bySubj[x.subject] = (bySubj[x.subject] || 0) + x.minutes; });
    const top = Object.entries(bySubj).sort((a, b) => b[1] - a[1])[0];
    return {
      ws, we, tasks: tasksDoneBetween(ws, we), habitPct: hDue ? Math.round((hDone / hDue) * 100) : null, mins: studyBetween(ws, we),
      flowers: plantsBetween(ws, we).length, stickers,
      att: Object.keys(S.att).filter((k) => { const d = k.split('|')[0]; return d >= ws && d <= we && S.att[k] === 'y'; }).length,
      journal: journalDays().filter((d) => d >= ws && d <= we).length,
      mood: moods.length ? MOODS[Math.round(moods.reduce((a, b) => a + b, 0) / moods.length)] : null,
      top: top ? top[0] : null,
    };
  }
  function weekCheer(st) {
    const score = (st.habitPct || 0) + Math.min(st.tasks * 5, 40) + Math.min(st.mins / 6, 40);
    return t(score >= 110 ? 'cheerGreat' : score >= 50 ? 'cheerGood' : 'cheerStart');
  }
  // big numbers, small units: "3 sa 20 dk" fits a half-width tile on one line
  const statV = (v) => esc(String(v)).replace(/([^\d\s%—.,:]+)/gu, '<small>$1</small>');
  function summaryTiles(st) {
    return [
      ['✅', st.tasks, t('sumTasks')],
      ['🌱', st.habitPct == null ? '—' : st.habitPct + '%', t('sumHabits')],
      ['⏳', fmtMins(st.mins), t('sumStudy')],
      ['🌷', st.flowers, t('sumFlowers')],
      ['🎓', st.att, t('sumClasses')],
      ['🌸', st.stickers, t('sumStickers')],
    ];
  }
  function viewSummary() {
    const cur = mondayOf(ymd());
    const ws = ui.sumWs && ui.sumWs <= cur ? ui.sumWs : cur;
    const st = weekStats(ws);
    const range = `${fmtDate(st.ws, { day: 'numeric', month: 'short' })} – ${fmtDate(st.we, { day: 'numeric', month: 'short' })}`;
    return `${subHead(t('weeklySummary') + ' 🎀')}
      <div class="weekbar"><button class="iconbtn flat" data-act="sumweek" data-n="-7" aria-label="${t('prevWeek')}">‹</button><span class="mname">${esc(range)}</span>
        <button class="iconbtn flat" data-act="sumweek" data-n="7" aria-label="${t('nextWeek')}" ${ws < cur ? '' : 'disabled'}>›</button></div>
      <section class="summary">
        <div class="row"><div class="grow"><div class="big">${te('sumTitle')}</div><div class="small">${esc(weekCheer(st))}</div></div>${mascot(72, { cls: 'bob' })}</div>
        <div class="statgrid mt">${summaryTiles(st).map(([e, v, k]) => `<div class="stat"><div class="v">${e} ${statV(v)}</div><div class="k">${esc(k)}</div></div>`).join('')}</div>
        <div class="small mt">${st.mood ? `${t('sumMood')}: <b>${st.mood}</b>` : ''}${st.mood && st.top ? ' · ' : ''}${st.top ? `${t('sumTop')}: <b>${esc(st.top)}</b>` : ''}</div>
      </section>
      <button class="btn block mt" data-act="sharesummary" data-ws="${ws}">📤 ${t('shareImage')}</button>
      <p class="tiny center mt">${t('shareHint')}</p>`;
  }
  function loadImg(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  async function summaryImage(st) {
    const W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, '#ffe4ef'); g.addColorStop(0.55, '#f1e8ff'); g.addColorStop(1, '#e2f1ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    [[140, 170, 120], [960, 300, 90], [880, 1700, 150], [110, 1580, 70]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    const font = (w, s) => `${w} ${s}px "Nunito", "Quicksand", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    // shrink a line's font until it fits (long names, long subjects, English texts)
    const fitFont = (txt, maxW, w, size, min) => { let sz = size; ctx.font = font(w, sz); while (sz > min && ctx.measureText(txt).width > maxW) { sz -= 2; ctx.font = font(w, sz); } return sz; };
    ctx.textAlign = 'center'; ctx.fillStyle = '#3f3247';
    fitFont(t('sumTitle'), W - 120, 800, 76, 44); ctx.fillText(t('sumTitle'), W / 2, 250);
    ctx.font = font(700, 44); ctx.fillStyle = '#6b5b76';
    ctx.fillText(`${fmtDate(st.ws, { day: 'numeric', month: 'long' })} – ${fmtDate(st.we, { day: 'numeric', month: 'long' })}`, W / 2, 325);
    try {
      const svg = mascot(300, {}).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      ctx.drawImage(im, W / 2 - 160, 370, 320, 320);
    } catch (e) { /* the image still works without the pet */ }
    ctx.fillStyle = '#6b5b76';
    fitFont(weekCheer(st), W - 100, 700, 42, 28); ctx.fillText(weekCheer(st), W / 2, 760);
    summaryTiles(st).forEach(([e, v, k], i) => {
      const x = 80 + (i % 2) * 470, y = 830 + Math.floor(i / 2) * 290;
      ctx.fillStyle = 'rgba(255,255,255,.88)'; rrect(ctx, x, y, 450, 260, 44); ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = font(400, 70); ctx.fillStyle = '#3f3247'; ctx.fillText(e, x + 225, y + 90);
      fitFont(String(v), 410, 800, 70, 40); ctx.fillText(String(v), x + 225, y + 170);
      ctx.fillStyle = '#6b5b76'; fitFont(k, 410, 700, 36, 24); ctx.fillText(k, x + 225, y + 222);
    });
    ctx.textAlign = 'center'; ctx.fillStyle = '#3f3247';
    const parts = [st.mood ? `${t('sumMood')}: ${st.mood}` : '', st.top ? `${t('sumTop')}: ${st.top}` : ''].filter(Boolean);
    const foot = parts.join('   ·   ');
    if (foot && fitFont(foot, W - 100, 700, 44, 34) >= 34 && ctx.measureText(foot).width <= W - 100) ctx.fillText(foot, W / 2, 1770);
    else parts.forEach((x, i) => { fitFont(x, W - 100, 700, 40, 24); ctx.fillText(x, W / 2, 1745 + i * 52); });
    ctx.font = font(800, 40); ctx.fillStyle = '#b8436f'; ctx.fillText('Bloom 🌸', W / 2, 1850);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
  }
  async function shareSummary(ws) {
    const st = weekStats(ws);
    try {
      const blob = await summaryImage(st);
      const name = `bloom-${st.ws}.png`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (IS_NATIVE) { await NATIVE.shareFile(name, blob, t('sumTitle')); return; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: t('sumTitle') });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(t('imageSaved'));
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast(t('shareFail'));
    }
  }

  /* journal & mood */
  function viewJournal() {
    const d = ymd();
    const j = S.journal[d] || { mood: null, text: '' };
    const affs = CONTENT.affirmations || [['', '']];
    const aff = affs[((dayIndex() % affs.length) + affs.length) % affs.length][li()];
    const past = journalDays().filter((k) => k !== d).sort().reverse().slice(0, 30);
    return `${subHead(t('journal') + ' 📔')}
      <section class="card hero"><div class="tiny accent">💖 ${t('affirmation')}</div><div class="aff">${esc(aff)}</div></section>
      <section class="card"><div class="card-t">${t('howFeel')}</div>
        <div class="moods mt" role="radiogroup" aria-label="${t('howFeel')}">${MOODS.map((m, i) => `<button class="${j.mood === i ? 'on' : ''}" data-act="mood" data-i="${i}" role="radio" aria-checked="${j.mood === i}" aria-label="${t('mood' + i)}">${m}</button>`).join('')}</div></section>
      <section class="card"><div class="card-t">🙏 ${t('gratitude')}</div>
        ${[0, 1, 2].map((i) => `<input class="inp mt-s" id="g${i}" maxlength="120" placeholder="${i + 1}." aria-label="${t('gratitude')} ${i + 1}" value="${esc((j.g || [])[i] || '')}">`).join('')}</section>
      <section class="card"><label class="card-t" for="jtext">✍️ ${t('journalToday')}</label>
        <textarea class="inp mt-s" id="jtext" placeholder="${t('journalPh')}">${esc(j.text || '')}</textarea>
        <div class="tiny mt-s" id="jsaved" aria-live="polite"></div></section>
      <h2 class="sec">${t('pastEntries')}</h2>
      ${past.length ? past.map((k) => { const e = S.journal[k]; return `<section class="card"><div class="tiny">${e.mood != null ? MOODS[e.mood] + ' ' : ''}${esc(fmtDate(k, { weekday: 'short', day: 'numeric', month: 'long' }))}</div>
        ${(e.g || []).filter(Boolean).map((x) => `<div class="small mt-s">🙏 ${esc(x)}</div>`).join('')}
        ${e.text ? `<div class="jtxt mt-s">${esc(e.text)}</div>` : ''}</section>`; }).join('') : `<div class="empty small-empty">${t('noEntries')}</div>`}`;
  }

  /* statistics */
  function viewStats() {
    const today = ymd();
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const ws = mondayOf(today);
    const st = weekStats(ws);
    const sv = last7.map((d) => studyOn(d));
    const smax = Math.max(30, ...sv);
    const hv = last7.map((d) => { const hs = habitsDue(d); return hs.length ? Math.round((hs.filter((h) => h.log[d]).length / hs.length) * 100) : 0; });
    const bars = (vals, max, fmt) => `<div class="bars">${vals.map((v, i) => `<div class="b"><em>${v ? esc(fmt ? fmt(v) : String(v)) : ''}</em><i style="height:${(v / max) * 100}%"></i><span>${esc(wd(dow(last7[i])))}</span></div>`).join('')}</div>`;
    const month = today.slice(0, 7), by = {};
    S.study.filter((x) => x.date.startsWith(month)).forEach((x) => { const k = x.subject || '—'; by[k] = (by[k] || 0) + x.minutes; });
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return `${subHead(t('stats') + ' 📊')}
      <div class="statgrid">
        <div class="stat"><div class="v">✅ ${st.tasks}</div><div class="k">${t('tasksWeek')}</div></div>
        <div class="stat"><div class="v">🔥 ${maxStreak()}</div><div class="k">${t('bestStreak')}</div></div>
        <div class="stat"><div class="v">📚 ${statV(fmtMins(st.mins))}</div><div class="k">${t('studyWeek')}</div></div>
        <div class="stat"><div class="v">🎓 ${st.att}</div><div class="k">${t('classesWeek')}</div></div>
      </div>
      <section class="card mt"><div class="card-t">${t('studyChart')}</div>${bars(sv, smax)}</section>
      <section class="card"><div class="card-t">${t('habitChart')}</div>${bars(hv, 100)}</section>
      <section class="card"><div class="card-t">${t('moodChart')}</div>
        <div class="moodrow">${Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((d) => { const j = S.journal[d]; return `<div><span>${j && j.mood != null ? MOODS[j.mood] : '·'}</span><em>${parseYmd(d).getDate()}</em></div>`; }).join('')}</div></section>
      ${rows.length ? `<section class="card"><div class="card-t">${t('subjectChart')}</div>${rows.map(([k, v]) => `<div class="goalrow"><span class="ellipsis">${esc(k)}</span><b>${esc(fmtMins(v))}</b><span class="pbarw"><i style="width:${(v / rows[0][1]) * 100}%"></i></span></div>`).join('')}</section>` : ''}`;
  }

  /* settings */
  function notifStatus() {
    const p = notifPerm();
    if (p === 'none') return t('notifUnsupported');
    if (p === 'granted') return t('notifOn');
    if (p === 'denied') return t('notifBlocked');
    return t('notifOff');
  }
  const swRow = (act, on, label, desc) => `<div class="setrow"><div><div class="lbl">${label}</div>${desc ? `<div class="desc">${desc}</div>` : ''}</div>
    <button class="switch ${on ? 'on' : ''}" data-act="${act}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}"></button></div>`;
  function viewSettings() {
    // the browser asks only once; after a "block" only the phone's settings can turn notifications back on
    const nperm = notifPerm();
    const st = S.settings;
    const fbOn = !!(window.BLOOM_FIREBASE_CONFIG && window.BLOOM_FIREBASE_CONFIG.apiKey);
    const B = S.backup;
    return `${subHead(t('settings') + ' ⚙️')}
      <section class="card"><div class="card-t">🙋‍♀️ ${t('profile')}</div>
        <label class="f" for="sname">${t('yourName')}</label><input class="inp" id="sname" maxlength="30" value="${esc(st.name)}" autocomplete="off">
        <label class="f" for="spet">${PET_EMOJI[st.pet] || '🐰'} ${t('petNameLbl')}</label><input class="inp" id="spet" maxlength="20" value="${esc(st.petName)}" autocomplete="off">
        <div class="row mt"><div class="grow"><label class="f" for="swake">🌅 ${t('wakeTime')}</label><input class="inp" type="time" id="swake" value="${st.wake}"></div>
          <div class="grow"><label class="f" for="ssleep">🌙 ${t('sleepTime')}</label><input class="inp" type="time" id="ssleep" value="${st.sleep}"></div></div>
        <p class="tiny mt-s">${te('sleepHint')}</p></section>
      <section class="card"><div class="card-t">🎨 ${t('look')}</div>
        <label class="f">${t('theme')}</label>
        <div class="seg">${['auto', 'light', 'dark'].map((k) => `<button class="${st.theme === k ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${st.theme === k}">${t('theme_' + k)}</button>`).join('')}</div>
        <label class="f">${t('language')}</label>
        <div class="seg"><button class="${st.lang === 'tr' ? 'on' : ''}" data-act="lang" data-l="tr" aria-pressed="${st.lang === 'tr'}">🇹🇷 Türkçe</button><button class="${st.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en" aria-pressed="${st.lang === 'en'}">🇬🇧 English</button></div>
        ${swRow('sfx', st.sfx, '🔊 ' + t('sounds'), t('soundsDesc'))}
        ${swRow('haptics', st.haptics, '📳 ' + t('vibration'), t('vibrationDesc'))}</section>
      <section class="card"><div class="card-t">🔔 ${t('notifications')}</div>
        <p class="small mt-s" id="nstatus">${notifStatus()}</p>
        ${nperm === 'granted' ? `<div class="row wrap"><button class="btn soft sm" data-act="testnotif">${t('testNotif')}</button></div>`
          : nperm === 'denied' && IS_NATIVE ? `<p class="tiny mt-s">${t('notifHowToApp')}</p><div class="row wrap"><button class="btn sm" data-act="notifsettings">${t('openPhoneSettings')}</button></div>`
          : nperm === 'denied' ? `<p class="tiny mt-s">${t('notifHowTo')}</p>`
          : nperm === 'default' ? `<div class="row wrap"><button class="btn sm" data-act="enablenotif">${t('enableNotif')}</button></div>` : ''}
        ${IS_NATIVE && nperm === 'granted' && nativeState.exact === 'denied' ? `<p class="tiny mt-s">${t('exactOff')}</p><div class="row wrap"><button class="btn soft sm" data-act="exactsettings">${t('exactOn')}</button></div>` : ''}
        ${IS_NATIVE && nperm === 'granted' && !nativeState.battery ? `<p class="tiny mt-s">${t('batteryOff')}</p><div class="row wrap"><button class="btn soft sm" data-act="battery">${t('batteryBtn')}</button></div>` : ''}
        ${swRow('classremind', st.classRemind, t('classRemind'), t('classRemindDesc'))}
        ${IS_NATIVE ? swRow('morningsum', st.morning !== false, t('morningSum'), t('morningSumDesc', { t: isHm(st.wake) ? st.wake : '08:00' })) : ''}
        <button class="btn soft block mt-s" data-act="routinesettings">⏰ ${t('routineSettings')}</button>
        <p class="tiny mt">${t(IS_NATIVE ? 'notifHintApp' : 'notifHint')}</p></section>
      <section class="card"><div class="card-t">⏳ ${t('timerLen')}</div>
        <div class="row mt-s">
          <div class="grow"><label class="f" for="sfocus">${t('focus')}</label><input class="inp" type="number" inputmode="numeric" min="1" max="180" id="sfocus" value="${st.focus}"></div>
          <div class="grow"><label class="f" for="sshort">${t('short')}</label><input class="inp" type="number" inputmode="numeric" min="1" max="60" id="sshort" value="${st.short}"></div>
          <div class="grow"><label class="f" for="slong">${t('long')}</label><input class="inp" type="number" inputmode="numeric" min="1" max="90" id="slong" value="${st.long}"></div>
        </div></section>
      ${fbOn ? `<section class="card"><div class="card-t">💌 ${te('pairTitle', { from: fromName() })}</div>
        <p class="small mt-s">${localStorage.getItem('bloom-space') ? te('pairedOn', { from: fromName() }) : te('pairHint', { from: fromName() })}</p>
        <div class="row"><input class="inp grow" id="spair" maxlength="60" placeholder="${t('pairCode')}" aria-label="${t('pairCode')}" value="${esc(localStorage.getItem('bloom-space') || '')}" autocomplete="off"><button class="btn lav" data-act="pair">${t('save')}</button></div></section>
      <section class="card"><div class="card-t">☁️ ${t('cloudBackup')}</div>
        <p class="small mt-s">${t('cloudBackupDesc')}</p>
        ${swRow('backuptoggle', B.on, t('autoBackup'), B.on && B.lastAt ? t('lastBackup', { t: new Date(B.lastAt).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : '')}
        ${B.on && B.code ? `<div class="codebox"><span class="tiny">${t('backupCode')}</span><b id="bcode">${esc(B.code)}</b><button class="btn soft sm" data-act="copycode">${t('copy')}</button></div>
          <p class="tiny">${t('backupCodeHint')}</p>` : ''}
        ${B.err ? `<p class="small err-txt" role="alert">${esc(backupErrText(B.err))}</p>` : ''}
        <div class="row wrap mt-s">${B.on ? `<button class="btn soft sm" data-act="backupnow">${t('backupNow')}</button>` : ''}<button class="btn soft sm" data-act="restore">${t('restoreFromCode')}</button></div></section>` : ''}
      <section class="card"><div class="card-t">💾 ${t('data')}</div>
        <p class="small mt-s">${t('dataNote')}</p>
        <div class="row wrap"><button class="btn lav sm" data-act="export">${t('exportData')}</button>
          <label class="btn soft sm">${t('importData')}<input type="file" accept="application/json,.json" id="importfile" hidden></label></div>
        <button class="btn danger block mt" data-act="reset">${t('resetData')}</button></section>
      ${IS_BETA ? `<section class="card flat"><div class="card-t">🧪 ${t('betaTools')}</div><p class="small mt-s">${t('betaToolsDesc')}</p>
        <div class="row wrap"><button class="btn soft sm" data-act="demodata">${t('demoData')}</button><button class="btn soft sm" data-act="replayonb">${t('replayOnb')}</button></div></section>` : ''}
      ${IS_NATIVE ? `<section class="card"><div class="card-t">📲 ${t('appUpdates')}</div>
        <p class="small mt-s">${updateReady() ? te('updateSub', { v: updateInfo.version }) : t('appUpdatesDesc')}</p>
        <div class="row wrap">${updateReady() ? `<button class="btn sm" data-act="update">${t('updateBtn')}</button>` : `<button class="btn soft sm" data-act="checkupdate">${t('checkUpdates')}</button>`}</div></section>` : ''}
      <p class="center tiny">Dilara’s Bloom · ${t('version')} ${esc(VERSION)} · 💕</p>`;
  }

  function viewWidget() {
    const w = widgetPayload(), day = w.days[ymd()], nowM = nowMin();
    const cls = day.c.find((c) => hmToMin(c[1]) > nowM);
    const ex = w.exams[0];
    const exDays = ex ? daysBetween(ymd(), ex[1]) : 0;
    const exWhen = !ex ? '' : exDays === 0 ? w.s.examToday : exDays === 1 ? w.s.examTomorrow : w.s.inDays.replace('{n}', exDays);
    const [done, total, open] = day.t;
    const has = nativeState.widgets > 0;
    return `${subHead(t('widgetTitle') + ' 🧩')}
      <p class="small">${t('widgetDesc')}</p>
      <div class="wmock" aria-hidden="true">
        <div class="wm-head"><b>${w.pet} ${esc(w.s.today)}</b><span>${esc(day.l)}</span>${w.streak ? `<em>🔥 ${w.streak}</em>` : ''}</div>
        ${cls ? `<div class="wm-row"><i>📚 ${esc(hmToMin(cls[0]) <= nowM ? w.s.now : w.s.next)}</i><span>${esc(cls[2])} · ${esc(hmToMin(cls[0]) <= nowM ? cls[0] + '–' + cls[1] : cls[0])}</span></div>` : ''}
        ${ex ? `<div class="wm-row"><i>📝 ${esc(w.s.exam)}</i><span>${esc(ex[0])} · ${esc(exWhen)}</span></div>` : ''}
        <div class="wm-tasks"><b>${total ? `✅ ${done}/${total} ${esc(w.s.tasks)}` : esc(w.s.noTasks)}</b>${total ? `<span class="wm-bar"><i style="width:${Math.round((done / total) * 100)}%"></i></span>` : ''}</div>
        ${total ? `<div class="wm-list">${esc(done >= total ? w.s.allDone : open.join(' · '))}</div>` : ''}
        <span class="wm-add">+</span>
      </div>
      ${has ? `<p class="pill ok">${t('widgetOnHome')}</p>` : ''}
      <button class="btn block mt" data-act="addwidget">🧩 ${has ? t('widgetAddAnother') : t('widgetAdd')}</button>
      <p class="tiny mt-s">${t('widgetHowTo')}</p>`;
  }

  let deferredInstall = null;
  function viewInstall() {
    return `${subHead(t('install') + ' 📲')}
      ${isStandalone() ? `<section class="card flat center"><b>${t('installed')}</b></section>` : ''}
      ${deferredInstall ? `<button class="btn block" data-act="installnow">📲 ${t('installNow')}</button>` : ''}
      <section class="card mt"><div class="card-t">🤖 Android (Samsung)</div><p class="small mt-s">${t('installAndroid')}</p></section>
      <section class="card"><div class="card-t">🍎 iPhone</div><p class="small mt-s">${t('installIos')}</p></section>
      <div class="center">${mascot(90, { cls: 'bob' })}</div>`;
  }

  /* ---------- notes: her own notebook (class notes, ideas, lists) ---------- */
  const NOTE_COLORS = ['', 'pink', 'lav', 'mint', 'sky', 'peach', 'lemon'];
  // Without a title, the first line of the text stands in for it.
  const noteTitle = (n) => (n.title || '').trim() || String(n.body || '').trim().split('\n')[0].slice(0, 60) || t('untitledNote');
  function noteWhen(ts) {
    const d = new Date(ts), day = ymd(d), n = daysBetween(ymd(), day);
    if (n === 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return n === -1 ? t('yesterday') : fmtDate(day, { day: 'numeric', month: 'short' });
  }
  // A short first line followed by more text becomes the title.
  function makeNote(text, course, extra) {
    const lines = String(text || '').trim().split('\n');
    const title = lines.length > 1 && lines[0].trim().length <= 60 ? lines.shift().trim() : '';
    const now = Date.now();
    const n = { id: uid(), title, body: lines.join('\n').trim().slice(0, 5000), color: '', pinned: false, course: course || '', created: now, updated: now, ...(extra || {}) };
    S.notes.unshift(n);
    return n;
  }
  function notesFiltered() {
    const q = lc((ui.noteQ || '').trim());
    return S.notes.filter((n) => (!ui.noteCourse || n.course === ui.noteCourse) && (!q || lc(`${n.title || ''}\n${n.body || ''}`).includes(q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
  }
  function noteCard(n) {
    const c = n.course && courseById(n.course);
    const rest = (n.title ? String(n.body || '') : String(n.body || '').trim().split('\n').slice(1).join('\n')).trim();
    return `<button class="note-card ${n.color ? 'nc-' + n.color : ''}" data-act="opennote" data-id="${n.id}">
      <span class="nt">${n.pinned ? `<span class="npin" aria-label="${t('pinned')}">📌</span> ` : ''}${esc(noteTitle(n))}</span>
      ${rest ? `<span class="nb">${esc(rest)}</span>` : ''}
      <span class="nf">${c ? `<span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)} · ` : ''}${esc(noteWhen(n.updated))}</span>
    </button>`;
  }
  function notesListHtml() {
    const list = notesFiltered();
    if (!list.length) return `<div class="empty small-empty">${t('noNotesFound')}</div>`;
    return `<div class="notegrid">${list.map(noteCard).join('')}</div>`;
  }
  function viewNotes() {
    const head = subHead(t('notes') + ' 📝');
    if (!S.notes.length) { ui.noteQ = ''; ui.noteCourse = ''; return head + emptyState('📝', t('noNotes'), 'newnote', t('addNote')); }
    const courses = S.courses.filter((c) => S.notes.some((n) => n.course === c.id));
    if (ui.noteCourse && !courses.some((c) => c.id === ui.noteCourse)) ui.noteCourse = '';
    const searchable = S.notes.length >= 6;
    if (!searchable) ui.noteQ = '';
    const search = searchable ? `<input class="inp" id="nsearch" type="search" enterkeyhint="search" autocomplete="off" value="${esc(ui.noteQ || '')}" placeholder="🔍 ${t('searchNotes')}" aria-label="${t('searchNotes')}">` : '';
    const chips = courses.length ? `<div class="chips ${searchable ? 'mt-s' : ''}" role="group" aria-label="${t('noteCourse')}">
      <button type="button" class="chip ${ui.noteCourse ? '' : 'on'}" data-act="notecourse" data-id="" aria-pressed="${!ui.noteCourse}">${t('notesAll')}</button>
      ${courses.map((c) => `<button type="button" class="chip ${ui.noteCourse === c.id ? 'on' : ''}" data-act="notecourse" data-id="${c.id}" aria-pressed="${ui.noteCourse === c.id}"><span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)}</button>`).join('')}</div>` : '';
    return `${head}${search}${chips}<div id="notelist" class="${search || chips ? 'mt' : ''}">${notesListHtml()}</div>
      <button class="fab" data-act="newnote" aria-label="${t('addNote')}">＋</button>`;
  }
  function courseChips(id, selected) {
    return S.courses.length ? `<div class="chips" id="${id}" role="group" aria-label="${t('noteCourse')}">${S.courses.map((c) => `<button type="button" class="chip ${selected === c.id ? 'on' : ''}" data-id="${c.id}" aria-pressed="${selected === c.id}"><span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)}</button>`).join('')}</div>` : '';
  }
  // Tapping a selected course chip again unlinks it. Returns the chosen course id through onPick.
  function bindCourseChips(box, onPick) {
    if (!box) return;
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const on = !b.classList.contains('on');
      $$('button', box).forEach((x) => { const sel = x === b && on; x.classList.toggle('on', sel); x.setAttribute('aria-pressed', sel); });
      onPick(on ? b.dataset.id : '');
    });
  }

  /* the editor: everything saves as she types, so closing the sheet never loses a word */
  function noteForm(note) {
    const isNew = !note;
    const now = Date.now();
    const n = note || { id: uid(), title: '', body: '', color: '', pinned: false, course: ui.noteCourse || '', created: now, updated: now };
    let added = !isNew, discard = false, timer = null;
    openModal(`
      <input class="inp note-title" id="ntitle" maxlength="80" value="${esc(n.title)}" placeholder="${t('noteTitlePh')}" aria-label="${t('noteTitlePh')}" autocomplete="off">
      <textarea class="inp note-body mt-s" id="nbody" maxlength="5000" placeholder="${t('noteBodyPh')}" aria-label="${t('noteBodyPh')}" ${isNew ? 'autofocus' : ''}>${esc(n.body)}</textarea>
      <div class="note-tools mt-s">
        <div class="ncolors" role="radiogroup" aria-label="${t('color')}">${NOTE_COLORS.map((c, i) => `<button type="button" class="ncolor ${c ? 'nc-' + c : 'nc-none'} ${n.color === c ? 'on' : ''}" data-c="${c}" role="radio" aria-checked="${n.color === c}" aria-label="${t('colorN', { n: i + 1 })}"></button>`).join('')}</div>
        <button type="button" class="chip ${n.pinned ? 'on' : ''}" id="npin" aria-pressed="${!!n.pinned}">📌 ${t('pin')}</button>
      </div>
      ${S.courses.length ? `<label class="f">${t('noteCourse')}</label>${courseChips('ncourse', n.course)}` : ''}
      <div class="tiny mt-s" id="nsaved" aria-live="polite"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" id="ncancel">${t('cancel')}</button>` : `<button class="btn danger" id="ndel">${t('del')}</button>`}
        <button class="btn" data-act="close">${t('doneBtn')}</button>
      </div>`, (el) => {
      const title = $('#ntitle', el), body = $('#nbody', el), saved = $('#nsaved', el);
      const commit = () => {
        n.title = title.value.trim(); n.body = body.value; n.updated = Date.now();
        if (!added && (n.title || n.body.trim())) { S.notes.unshift(n); added = true; }
        if (!added) return;
        clearTimeout(timer);
        timer = setTimeout(() => { save(); saved.textContent = t('saved'); }, 400);
      };
      title.addEventListener('input', commit);
      body.addEventListener('input', commit);
      $('.ncolors', el).addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        n.color = b.dataset.c;
        $$('.ncolor', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
        commit();
      });
      $('#npin', el).addEventListener('click', (ev) => {
        n.pinned = !n.pinned;
        ev.currentTarget.classList.toggle('on', n.pinned); ev.currentTarget.setAttribute('aria-pressed', n.pinned);
        commit();
      });
      bindCourseChips($('#ncourse', el), (id) => { n.course = id; commit(); });
      if (isNew) $('#ncancel', el).addEventListener('click', () => { discard = true; closeModal(); });
      else $('#ndel', el).addEventListener('click', () => {
        const idx = S.notes.indexOf(n);
        confirmSheet(t('delNoteQ'), noteTitle(n), t('del'), () => {
          S.notes = S.notes.filter((x) => x !== n);
          save(); render();
          toast(t('deleted'), { label: t('undo'), fn: () => { S.notes.splice(Math.max(0, idx), 0, n); save(); render(); } });
        });
      });
      return () => {
        clearTimeout(timer);
        if (added && (discard || (!n.title && !String(n.body).trim()))) S.notes = S.notes.filter((x) => x !== n);
        if (added) save();
        renderAfterModal = true;
      };
    }, { label: isNew ? t('addNote') : t('editNote') });
  }
  function openNote(id) {
    const n = S.notes.find((x) => x.id === id);
    if (!n) return;
    if (ui.tab !== 'me' || ui.me !== 'notes') { go('me', 'notes'); afterNav(() => noteForm(n)); } else noteForm(n);
  }
  /* ---------- special days: birthdays, anniversaries, trips. A countdown on Today (a week before), the list in Me ----------
     S.specials: { id, title, date (YYYY-MM-DD), yearly, emoji, created, from? }. Yağız can add them from his panel
     (ids "r-…"), and the assistant can too. */
  const SPECIAL_EMOJI = ['🎂', '💕', '🎉', '🎁', '✈️', '🎓', '🎵', '🌸', '🏖️', '⭐'];
  function specialEmojiFor(title) {
    const s = trLower(title || '');
    if (/doğum|birthday|bday/.test(s)) return '🎂';
    if (/yıl ?dönüm|anniversary|sevgililer|valentine|buluşma|date night/.test(s)) return '💕';
    if (/tatil|gezi|seyahat|uçuş|trip|holiday|flight|travel/.test(s)) return '✈️';
    if (/konser|concert|festival/.test(s)) return '🎵';
    if (/mezuniyet|graduation/.test(s)) return '🎓';
    return '🎉';
  }
  // Upcoming special days with their next date and days left, nearest first. One-off days that have passed drop out.
  function specialsUpcoming() {
    const today = ymd();
    return S.specials.map((x) => ({ x, d: specialNext(x) })).filter((o) => o.d)
      .map((o) => ({ ...o, n: daysBetween(today, o.d) })).sort((a, b) => a.n - b.n || String(a.x.title).localeCompare(String(b.x.title)));
  }
  const specialLeft = (n) => (n === 0 ? t('spToday') : n === 1 ? t('tomorrow') : t('spInDays', { n }));
  // Today: the nearest special day, only in its last week, and a little party on the day itself.
  function specialCard() {
    const up = specialsUpcoming()[0];
    if (!up || up.n > 7) return '';
    const { x, n, d } = up;
    if (n === 0 && S.hints['sp-' + x.id] !== d) {
      S.hints['sp-' + x.id] = d;
      quietSave();
      setTimeout(() => { confetti(40); sfx.chime(); }, 500);
    }
    return `<button class="card specialrow ${n === 0 ? 'on' : ''}" data-act="go" data-tab="me" data-sub="specials" aria-label="${esc(`${x.title}, ${specialLeft(n)}`)}">
      <span class="sp-emoji" aria-hidden="true">${esc(x.emoji || '🎉')}</span>
      <span class="grow"><span class="block sp-t ellipsis">${n === 0 ? te('spTodayTitle', { s: x.title }) : esc(x.title)}</span>
        <span class="tiny block">${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
      ${n === 0 ? '' : `<span class="pill ${n <= 1 ? 'hot' : 'soft'} nowrap">${esc(specialLeft(n))}</span>`}</button>`;
  }
  function specialRow(o) {
    const { x, n, d } = o;
    const when = fmtDate(d, { day: 'numeric', month: 'long', ...(x.yearly || d.slice(0, 4) === ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
    return `<button class="card specialrow" data-act="editspecial" data-id="${esc(x.id)}">
      <span class="sp-emoji" aria-hidden="true">${esc(x.emoji || '🎉')}</span>
      <span class="grow"><span class="block sp-t ellipsis">${esc(x.title)}</span>
        <span class="tiny block">${esc(when)}${x.yearly ? ' · ' + t('spYearly') : ''}${x.from ? ' · 💌 ' + esc(x.from) : ''}</span></span>
      <span class="pill ${n <= 1 ? 'hot' : n <= 7 ? '' : 'soft'} nowrap">${esc(specialLeft(n))}</span></button>`;
  }
  function viewSpecials() {
    const head = subHead(t('specials') + ' 🎉');
    const list = specialsUpcoming();
    if (!list.length) return head + emptyState('🎂', t('noSpecials'), 'newspecial', t('addSpecial'));
    return `${head}<p class="small">${t('specialsHint')}</p><div class="mt">${list.map(specialRow).join('')}</div>
      <button class="fab" data-act="newspecial" aria-label="${t('addSpecial')}">＋</button>`;
  }
  function specialForm(sp) {
    const isNew = !sp;
    const x = sp ? { ...sp } : { title: '', date: '', yearly: true, emoji: '' };
    let yearly = !!x.yearly, emoji = x.emoji || '', picked = !!x.emoji;
    openModal(`
      <h3>${isNew ? t('addSpecial') : t('editSpecial')} 🎉</h3>
      <label class="f" for="sptitle">${t('spWhat')}</label>
      <input class="inp" id="sptitle" maxlength="60" value="${esc(x.title)}" placeholder="${t('spWhatPh')}" autocomplete="off" ${isNew ? 'autofocus' : ''}>
      <label class="f" for="spdate">${t('date')}</label>
      <input class="inp" type="date" id="spdate" value="${esc(x.date)}">
      <div class="setrow"><div><div class="lbl">🔁 ${t('spYearlyQ')}</div><div class="desc">${t('spYearlyDesc')}</div></div>
        <button type="button" class="switch ${yearly ? 'on' : ''}" id="spyearly" role="switch" aria-checked="${yearly}" aria-label="${t('spYearlyQ')}"></button></div>
      <label class="f">${t('icon')}</label>
      <div class="emojipick sp-pick" id="spemoji">${SPECIAL_EMOJI.map((e) => `<button type="button" class="${e === emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div>
      <div class="err" id="sperr" role="alert"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" data-act="close">${t('cancel')}</button>` : `<button class="btn danger" id="spdel">${t('del')}</button>`}
        <button class="btn" id="spsave">${t('save')}</button>
      </div>`, (el) => {
      const title = $('#sptitle', el), box = $('#spemoji', el);
      const mark = () => box.querySelectorAll('button').forEach((b) => { const on = b.dataset.e === emoji; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      // until she picks one herself, the icon follows what she types (doğum günü → 🎂)
      title.addEventListener('input', () => { if (!picked) { emoji = specialEmojiFor(title.value); mark(); } });
      box.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; emoji = b.dataset.e; picked = true; mark(); });
      $('#spyearly', el).addEventListener('click', (ev) => { yearly = !yearly; ev.currentTarget.classList.toggle('on', yearly); ev.currentTarget.setAttribute('aria-checked', yearly); });
      $('#spsave', el).addEventListener('click', () => {
        const name = title.value.trim(), date = $('#spdate', el).value;
        const err = !name ? t('errSpTitle') : !isYmd(date) ? t('errSpDate') : !yearly && date < ymd() ? t('errSpPast') : '';
        if (err) { $('#sperr', el).textContent = err; (name ? $('#spdate', el) : title).focus(); return; }
        const data = { title: name, date, yearly, emoji: emoji || specialEmojiFor(name) };
        if (sp) Object.assign(sp, data);
        else S.specials.push({ id: uid(), created: Date.now(), ...data });
        save();
        closeModal();
        render();
        const next = specialNext(sp || data), n = next ? daysBetween(ymd(), next) : -1;
        toast(n < 0 ? t('saved') : t('spSaved', { d: n > 1 ? t('spLeft', { n }) : specialLeft(n) }));
      });
      if (!isNew) $('#spdel', el).addEventListener('click', () => {
        const idx = S.specials.indexOf(sp);
        confirmSheet(t('delSpecialQ'), sp.title, t('del'), () => {
          S.specials = S.specials.filter((y) => y !== sp);
          save(); render();
          toast(t('deleted'), { label: t('undo'), fn: () => { S.specials.splice(Math.max(0, idx), 0, sp); save(); render(); } });
        });
      });
      if (!picked && x.title) { emoji = specialEmojiFor(x.title); mark(); }
    }, { label: isNew ? t('addSpecial') : t('editSpecial') });
  }
  /* ---------- quick add: "yarın 16:30 kütüphane", "her pazartesi spor", "cuma 14.00 sınav !" ---------- */
  const NB = '(?<![\\p{L}\\p{N}])', NA = '(?![\\p{L}\\p{N}])';
  const SUF = "(?:['’]?(?:ya|ye|na|ne|a|e|da|de|ta|te|dan|den|tan|ten|ki)(?: kadar)?)?";
  const DAY_NAMES = { pazartesi: 1, pazar: 0, salı: 2, sali: 2, çarşamba: 3, carsamba: 3, perşembe: 4, persembe: 4, cumartesi: 6, cuma: 5,
    monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 0 };
  const DAY_RE = 'pazartesi|pazar|salı|sali|çarşamba|carsamba|perşembe|persembe|cumartesi|cuma|monday|tuesday|wednesday|thursday|friday|saturday|sunday';
  const MONTHS = { ocak: 1, oca: 1, şubat: 2, şub: 2, subat: 2, mart: 3, mar: 3, nisan: 4, nis: 4, mayıs: 5, mayis: 5, may: 5, haziran: 6, haz: 6, temmuz: 7, tem: 7,
    ağustos: 8, agustos: 8, ağu: 8, eylül: 9, eylul: 9, eyl: 9, ekim: 10, eki: 10, kasım: 11, kasim: 11, kas: 11, aralık: 12, aralik: 12, ara: 12,
    january: 1, jan: 1, february: 2, feb: 2, march: 3, april: 4, apr: 4, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
    september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12 };
  const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
  const CTX = { sabah: 'morning', 'öğleden sonra': 'afternoon', öğlen: 'noon', öğle: 'noon', akşam: 'evening', gece: 'night',
    morning: 'morning', noon: 'noon', afternoon: 'afternoon', evening: 'evening', night: 'night', tonight: 'evening' };
  const CTX_RE = 'öğleden sonra|öğlen|öğle|sabah|akşam|gece|morning|afternoon|evening|night';
  const CTX_DEFAULT = { morning: '09:00', noon: '12:00', afternoon: '15:00', evening: '19:00', night: '22:00' };
  const DATE_WORD_RE = new RegExp(`${NB}(?:bugün|yarın|today|tomorrow|tonight|haftaya|${DAY_RE})`, 'u');

  function to24(h, m, ctx, bare) {
    if (h > 23 || m > 59) return null;
    if (ctx === 'am' || ctx === 'morning') { if (h === 12) h = 0; }
    else if (ctx === 'pm' || ctx === 'afternoon' || ctx === 'evening') { if (h < 12) h += 12; }
    else if (ctx === 'night') { if (h >= 5 && h < 12) h += 12; }
    else if (ctx === 'noon') { if (h < 5) h += 12; }
    else if (bare && h >= 1 && h <= 6) h += 12; // "3'te" or "3:30" almost always means the afternoon
    return `${pad(h)}:${pad(m)}`;
  }
  function validYmd(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? ymd(dt) : null;
  }
  function nextDow(base, wdIdx, nextWeek) {
    if (nextWeek) return addDays(mondayOf(base), 7 + ((wdIdx + 6) % 7));
    let diff = (wdIdx - dow(base) + 7) % 7;
    if (diff === 0) diff = 7;
    return addDays(base, diff);
  }

  // Pulls a date, time, repetition and priority out of a typed task. `ignore` holds kinds the user switched off.
  function parseQuick(text, ignore, base) {
    ignore = ignore || new Set();
    base = base || ymd();
    const orig = String(text || '');
    let work = trLower(orig);
    if (work.length !== orig.length) work = orig.toLowerCase();
    const spans = [];
    const out = { date: null, time: null, days: null, prio: false, ctxTime: null };
    const mark = (s, e) => { spans.push([s, e]); work = work.slice(0, s) + ' '.repeat(e - s) + work.slice(e); };
    const each = (re, fn) => {
      re.lastIndex = 0;
      const found = [];
      let m;
      while ((m = re.exec(work))) { found.push({ m, i: m.index }); if (!m[0].length) re.lastIndex++; }
      found.forEach(({ m, i }) => { if (work.slice(i, i + m[0].length) !== m[0]) return; if (fn(m) !== false) mark(i, i + m[0].length); });
    };
    const dayList = (s) => s.split(/\s*(?:,|\bve\b|\band\b)\s*/u).map((w) => DAY_NAMES[w.trim()]).filter((v) => v != null);

    // 1) repetition
    if (!ignore.has('repeat')) {
      const set = (days) => { if (!out.days) { out.days = days; return true; } return false; };
      // weekdays/weekends first, so "hafta içi her gün" means Monday to Friday, not every day
      const EVERY = '(?:\\s+her\\s*gün(?:ü)?|\\s+every\\s*day)?';
      each(new RegExp(`${NB}(?:(?:her\\s+)?hafta\\s*içi(?:leri)?|every\\s+weekday|weekdays)${EVERY}${NA}`, 'gu'), () => set([1, 2, 3, 4, 5]));
      each(new RegExp(`${NB}(?:(?:her\\s+)?hafta\\s*sonu|hafta\\s*sonları|every\\s+weekend|weekends)${EVERY}${NA}`, 'gu'), () => set([0, 6]));
      each(new RegExp(`${NB}(?:her\\s*gün(?:ü)?|every\\s*day|everyday|daily)${NA}`, 'gu'), () => set([0, 1, 2, 3, 4, 5, 6]));
      each(new RegExp(`${NB}(?:her|every)\\s+((?:${DAY_RE})(?:\\s*(?:,|ve|and)\\s*(?:${DAY_RE}))*)(?:\\s+günü)?${NA}`, 'gu'), (m) => set(dayList(m[1])));
      each(new RegExp(`${NB}(${DAY_RE})(?:leri|ları|lari|s)${NA}`, 'gu'), (m) => set([DAY_NAMES[m[1]]]));
    }
    // 2) times
    const hasDateWord = DATE_WORD_RE.test(work);
    if (!ignore.has('time')) {
      const setT = (v) => { if (v && !out.time) { out.time = v; return true; } return false; };
      each(new RegExp(`${NB}(?:(?:(bu)\\s+)?(${CTX_RE})\\s+)?(?:(saat|at)\\s+)?(\\d{1,2})(?:([:.])(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?(['’]?(?:da|de|ta|te|dan|den|tan|ten|a|e|ya|ye)(?: kadar)?)?(?![\\p{L}\\p{N}]|[./]\\d)`, 'gu'), (m) => {
        const [, bu, ctxW, saat, hs, sep, mms, ap, suf] = m;
        const h = Number(hs), mm = mms ? Number(mms) : 0;
        const loc = suf && /^['’]?(da|de|ta|te)$/.test(suf);
        const ctx = ap ? (ap[0] === 'a' ? 'am' : 'pm') : ctxW ? CTX[ctxW] : null;
        if (sep === '.') {
          // "16.30" is a time; "10.12" is 10 December unless a day or a repetition was named, or "saat" was written
          const asTime = saat || mm > 12 || mms === '00' || hasDateWord || out.days || h > 31;
          if (!asTime) return false;
        }
        if (!(sep || ap || saat || ctxW || loc)) return false;
        const v = to24(h, mm, ctx, !ctx && hs.length === 1 && (!!sep || loc || !!saat));
        if (!setT(v)) return false;
        out.timeAmb = !ctx && h <= 12;
        if (bu && !ignore.has('date') && !out.date) out.date = base; // "bu akşam 8"
        return true;
      });
      each(new RegExp(`${NB}(?:öğlen|noon)${NA}(?=\\s*$)`, 'gu'), () => setT('12:00'));
    }
    // 3) dates
    if (!ignore.has('date')) {
      const setD = (v, ctxW) => {
        if (!v || out.date) return false;
        out.date = v;
        if (ctxW && CTX[ctxW]) out.ctxTime = CTX_DEFAULT[CTX[ctxW]];
        return true;
      };
      const C = `(?:\\s+(${CTX_RE}))?`;
      each(new RegExp(`${NB}(?:bu\\s+(akşam|gece|sabah)|tonight)${NA}`, 'gu'), (m) => setD(base, m[1] || 'evening'));
      each(new RegExp(`${NB}(?:öbür\\s*gün|ertesi\\s*gün|yarından\\s+sonra|day\\s+after\\s+tomorrow)${SUF}${C}${NA}`, 'gu'), (m) => setD(addDays(base, 2), m[1]));
      each(new RegExp(`${NB}(?:bugün|today)${SUF}${C}${NA}`, 'gu'), (m) => setD(base, m[1]));
      each(new RegExp(`${NB}(?:yarın|tomorrow)${SUF}${C}${NA}`, 'gu'), (m) => setD(addDays(base, 1), m[1]));
      each(new RegExp(`${NB}(?:haftaya|gelecek\\s+hafta|next)\\s+(${DAY_RE})(?:\\s+günü)?${SUF}${NA}`, 'gu'), (m) => setD(nextDow(base, DAY_NAMES[m[1]], true)));
      each(new RegExp(`${NB}(?:haftaya|gelecek\\s+hafta|next\\s+week)${NA}`, 'gu'), () => setD(addDays(base, 7)));
      each(new RegExp(`${NB}(${DAY_RE})(?:\\s+günü|${SUF})${C}${NA}`, 'gu'), (m) => {
        if (m[1] === 'pazar' && m[0].trim() !== 'pazar' && !/günü/.test(m[0])) return false; // "pazara git" = go to the market
        return setD(nextDow(base, DAY_NAMES[m[1]], false), m[2]);
      });
      const yr = (d, m, y) => {
        const by = Number(base.slice(0, 4));
        if (y) return validYmd(y < 100 ? 2000 + y : y, m, d);
        const v = validYmd(by, m, d);
        return v && v < base ? validYmd(by + 1, m, d) : v;
      };
      each(new RegExp(`${NB}(\\d{1,2})\\s+(${MONTH_RE})(?:\\s+(\\d{4}))?${SUF}${NA}`, 'gu'), (m) => setD(yr(Number(m[1]), MONTHS[m[2]], m[3] && Number(m[3]))));
      each(new RegExp(`${NB}(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?${NA}`, 'gu'), (m) => setD(yr(Number(m[2]), MONTHS[m[1]])));
      each(new RegExp(`${NB}(\\d{1,2})([./])(\\d{1,2})(?:\\2(\\d{4}|\\d{2}))?${SUF}(?![\\p{L}\\p{N}]|[./]\\d)`, 'gu'), (m) => setD(yr(Number(m[1]), Number(m[3]), m[4] && Number(m[4]))));
    }
    // 4) priority: a separate "!" or "!!"
    if (!ignore.has('prio')) each(/(^|\s)(!{1,3})(?=\s|$)/g, () => { if (out.prio) return false; out.prio = true; return true; });

    if (!out.time && out.ctxTime && !ignore.has('time')) out.time = out.ctxTime;
    // "tonight at 8": the day word says evening, so 8 means 20:00
    else if (out.time && out.timeAmb && out.ctxTime && out.ctxTime >= '15:00' && out.time < '12:00') out.time = minToHm(hmToMin(out.time) + 720);
    let title = orig;
    spans.sort((a, b) => b[0] - a[0]).forEach(([s, e]) => { title = title.slice(0, s) + ' ' + title.slice(e); });
    title = title.replace(/\s+/g, ' ').replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '').trim();
    // "yarın 15:00 fizik ödevi" leaves "fizik ödevi": start it with a capital, as a typed title would (but not "iPhone")
    if (spans.some(([s0]) => s0 === 0) && /^\p{Ll}(?!\p{Lu})/u.test(title)) title = title.charAt(0).toLocaleUpperCase('tr-TR') + title.slice(1);
    return { title, date: out.date, time: out.time, days: out.days, prio: out.prio };
  }

  /* shared task fields (quick add details and the edit sheet) */
  const REPEATS = [['none', null], ['daily', [0, 1, 2, 3, 4, 5, 6]], ['weekdays', [1, 2, 3, 4, 5]], ['custom', null]];
  function repeatKind(days) {
    if (!days || !days.length) return 'none';
    const s = days.slice().sort().join();
    if (s === '0,1,2,3,4,5,6') return 'daily';
    if (s === '1,2,3,4,5') return 'weekdays';
    return 'custom';
  }
  function taskFieldsHtml(x) {
    const rk = repeatKind(x.days);
    return `<div class="row">
        <div class="grow"><label class="f" for="fdate" id="fdatel">${rk === 'none' ? t('date') : t('startDate')}</label><input class="inp" type="date" id="fdate" value="${x.date || ymd()}"></div>
        <div class="grow"><label class="f" for="ftime">${t('timeOpt')}</label><input class="inp" type="time" id="ftime" value="${x.time || ''}"></div>
      </div>
      <label class="f">${t('priority')}</label>
      <div class="seg" id="fprio"><button type="button" data-p="1" class="${x.priority !== 2 ? 'on' : ''}" aria-pressed="${x.priority !== 2}">${t('normal')}</button><button type="button" data-p="2" class="${x.priority === 2 ? 'on' : ''}" aria-pressed="${x.priority === 2}">❗ ${t('important')}</button></div>
      <label class="f">🔁 ${t('repeat')}</label>
      <div class="seg" id="frep">${REPEATS.map(([k]) => `<button type="button" data-r="${k}" class="${rk === k ? 'on' : ''}" aria-pressed="${rk === k}">${t('rep_' + k)}</button>`).join('')}</div>
      <div class="days mt-s ${rk === 'custom' ? '' : 'hidden'}" id="fdays">${DAY_ORDER.map((d) => `<button type="button" data-d="${d}" class="${(x.days || []).includes(d) ? 'on' : ''}" aria-pressed="${(x.days || []).includes(d)}">${esc(wd(d))}</button>`).join('')}</div>
      <div class="setrow"><div><div class="lbl">🔔 ${t('remind')}</div><div class="desc">${t('remindDesc')}</div></div>
        <button type="button" class="switch ${x.remind ? 'on' : ''}" id="fremind" role="switch" aria-checked="${!!x.remind}" aria-label="${t('remind')}"></button></div>
      <div id="fsubwrap" class="${rk === 'none' ? '' : 'hidden'}">
        <label class="f">☑️ ${t('subtasks')}</label>
        <div id="fsubs">${(x.sub || []).map((s) => subRowHtml(s)).join('')}</div>
        <div class="row mt-s"><input class="inp grow" id="fsubin" maxlength="80" placeholder="${t('addSubtask')}" aria-label="${t('addSubtask')}" autocomplete="off" enterkeyhint="enter">
          <button type="button" class="iconbtn" id="fsubadd" aria-label="${t('add')}">＋</button></div>
      </div>`;
  }
  const subRowHtml = (s) => `<div class="subtask ${s.done ? 'done' : ''}" data-sid="${esc(s.id)}"><button type="button" class="check ${s.done ? 'on' : ''}" data-sub="toggle" aria-label="${esc(s.t)}" aria-pressed="${!!s.done}">${s.done ? '✓' : ''}</button>
    <span>${esc(s.t)}</span><button type="button" class="iconbtn flat sm-x" data-sub="rm" aria-label="${t('del')}: ${esc(s.t)}">✕</button></div>`;
  // Wires the fields; returns get() for their values and set() to fill fields she has not touched.
  function bindTaskFields(el, x) {
    let prio = x.priority === 2 ? 2 : 1, remind = !!x.remind, rk = repeatKind(x.days);
    const days = new Set(x.days && x.days.length ? x.days : [dow(x.date || ymd())]);
    const subs = (x.sub || []).map((s) => ({ ...s }));
    const touched = {};
    const segPick = (sel, attr, val) => $$(sel + ' button', el).forEach((b) => { const on = b.dataset[attr] === String(val); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const showRepeat = () => {
      $('#fdays', el).classList.toggle('hidden', rk !== 'custom');
      $('#fsubwrap', el).classList.toggle('hidden', rk !== 'none');
      $('#fdatel', el).textContent = rk === 'none' ? t('date') : t('startDate');
    };
    const syncDays = () => $$('#fdays button', el).forEach((b) => { const on = days.has(Number(b.dataset.d)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('#fprio', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; prio = Number(b.dataset.p); touched.prio = true; segPick('#fprio', 'p', prio); });
    $('#frep', el).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      rk = b.dataset.r; touched.repeat = true;
      if (rk === 'custom' && !days.size) days.add(dow($('#fdate', el).value || ymd()));
      segPick('#frep', 'r', rk); syncDays(); showRepeat();
    });
    $('#fdays', el).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = Number(b.dataset.d);
      if (days.has(d)) { if (days.size > 1) days.delete(d); } else days.add(d);
      touched.repeat = true; syncDays();
    });
    $('#fremind', el).addEventListener('click', (e) => {
      remind = !remind; touched.remind = true;
      e.currentTarget.classList.toggle('on', remind); e.currentTarget.setAttribute('aria-checked', remind);
      if (remind) askNotif(true);
    });
    $('#fdate', el).addEventListener('input', () => { touched.date = true; });
    $('#ftime', el).addEventListener('input', () => {
      touched.time = true;
      if ($('#ftime', el).value && !touched.remind && !remind) { remind = true; $('#fremind', el).classList.add('on'); $('#fremind', el).setAttribute('aria-checked', true); }
    });
    const subBox = $('#fsubs', el), subIn = $('#fsubin', el);
    const addSub = () => {
      const v = subIn.value.trim(); if (!v) return;
      const s = { id: uid(), t: v.slice(0, 80), done: false };
      subs.push(s); subBox.insertAdjacentHTML('beforeend', subRowHtml(s)); subIn.value = ''; subIn.focus();
    };
    $('#fsubadd', el).addEventListener('click', addSub);
    subIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } });
    subBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sub]'); if (!b) return;
      const row = b.closest('.subtask'), s = subs.find((y) => y.id === row.dataset.sid); if (!s) return;
      if (b.dataset.sub === 'rm') { subs.splice(subs.indexOf(s), 1); row.remove(); return; }
      s.done = !s.done; row.classList.toggle('done', s.done); b.classList.toggle('on', s.done); b.textContent = s.done ? '✓' : ''; b.setAttribute('aria-pressed', s.done);
      if (s.done) sfx.tick();
    });
    return {
      get() {
        const dsel = rk === 'none' ? null : rk === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : rk === 'weekdays' ? [1, 2, 3, 4, 5] : [...days].sort();
        const time = $('#ftime', el).value || '';
        return { date: $('#fdate', el).value || ymd(), time, priority: prio, remind: remind && !!time, days: dsel, sub: subs };
      },
      set(p) { // values from the quick-add parser
        if (!touched.date) $('#fdate', el).value = p.date || x.date || ymd();
        if (!touched.time) {
          $('#ftime', el).value = p.time || '';
          if (!touched.remind) { remind = !!p.time; $('#fremind', el).classList.toggle('on', remind); $('#fremind', el).setAttribute('aria-checked', remind); }
        }
        if (!touched.prio) { prio = p.prio ? 2 : 1; segPick('#fprio', 'p', prio); }
        if (!touched.repeat) {
          rk = repeatKind(p.days);
          if (p.days) { days.clear(); p.days.forEach((d) => days.add(d)); }
          segPick('#frep', 'r', rk); syncDays(); showRepeat();
        }
      },
    };
  }
  function makeTask(title, v) {
    if (v.days) {
      const start = v.date && v.date >= ymd() ? v.date : ymd();
      S.recurring.push({ id: uid(), title, time: v.time, priority: v.priority, remind: v.remind, days: v.days, start, done: {}, skip: {} });
      return start;
    }
    S.tasks.push({ id: uid(), title, date: v.date, time: v.time, priority: v.priority, remind: v.remind, done: false, sub: v.sub || [] });
    return v.date;
  }
  // The + sheet: a task (the default) or a note, picked with the tabs on top. Text she typed moves along when she switches.
  function qaModes(mode) {
    const modes = [['task', '✏️ ' + t('qaTask')], ['note', '📝 ' + t('qaNote')]];
    if (aiReady()) modes.push(['ai', '✨ ' + t('qaAi')]);
    return `<div class="seg qa-seg" role="tablist" aria-label="${t('qaWhat')}">${modes.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === mode}" class="${k === mode ? 'on' : ''}" data-m="${k}">${l}</button>`).join('')}</div>`;
  }
  function bindQaModes(el, text) {
    $('.qa-seg', el).addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (b && !b.classList.contains('on')) { S.hints.qaMode = b.dataset.m; save(); quickAdd(b.dataset.m, text()); }
    });
  }
  function quickNote(carry) {
    let course = '';
    openModal(`${qaModes('note')}
      <textarea class="inp mt" id="qnote" rows="5" maxlength="5000" placeholder="${t('qaNotePh')}" aria-label="${t('qaNote')}" autofocus>${esc(carry || '')}</textarea>
      ${S.courses.length ? `<label class="f">${t('noteCourse')}</label>${courseChips('qncourse', '')}` : ''}
      <div class="err" id="qnerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="qnsave">${t('save')}</button></div>`, (el) => {
      const box = $('#qnote', el);
      bindQaModes(el, () => box.value);
      bindCourseChips($('#qncourse', el), (id) => { course = id; });
      $('#qnsave', el).addEventListener('click', () => {
        if (!box.value.trim()) { $('#qnerr', el).textContent = t('errNote'); box.focus(); return; }
        const n = makeNote(box.value, course);
        save(); closeModal(); sfx.pop(); render();
        toast(t('noteSaved'), { label: t('open'), fn: () => openNote(n.id) });
      });
    }, { label: t('qaNote') });
  }
  // With no mode given, the sheet opens on the tab she used last.
  function quickAdd(mode, carry) {
    mode = mode || S.hints.qaMode || 'task';
    if (mode === 'note') return quickNote(carry);
    if (mode === 'ai' && aiReady()) return assistantSheet(carry);
    const base = ui.date;
    const ignore = new Set();
    openModal(`${qaModes('task')}
      <input class="inp big mt" id="qtext" maxlength="160" value="${esc(String(carry || '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 160))}" placeholder="${t('qaPh')}" autocomplete="off" enterkeyhint="done" aria-label="${t('title')}" aria-describedby="qhint" autofocus>
      <div class="chips mt-s" id="qchips" aria-live="polite"></div>
      <p class="tiny mt-s" id="qhint">${t('qaHint')}</p>
      <button type="button" class="detail-toggle" id="qmore" aria-expanded="false" aria-controls="qdetails">${t('details')} ▸</button>
      <div id="qdetails" class="hidden">${taskFieldsHtml({ date: base, time: '', priority: 1, remind: false, days: null, sub: [] })}</div>
      <div class="err" id="qerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="qsave">${t('add')}</button></div>`, (el) => {
      const f = bindTaskFields(el, { date: base, priority: 1, days: null, sub: [] });
      const inp = $('#qtext', el), chips = $('#qchips', el);
      let parsed = parseQuick('', ignore, base);
      const refresh = () => {
        parsed = parseQuick(inp.value, ignore, base);
        const c = [];
        if (parsed.days) c.push(['repeat', '🔁 ' + repeatLabel(parsed.days)]);
        if (parsed.date) c.push(['date', '📅 ' + relDay(parsed.date)]);
        if (parsed.time) c.push(['time', '⏰ ' + parsed.time]);
        if (parsed.prio) c.push(['prio', '❗ ' + t('important')]);
        chips.innerHTML = c.map(([k, l]) => `<button type="button" class="chip on" data-k="${k}" aria-label="${esc(l)}: ${t('undoParse')}">${esc(l)} <span class="x" aria-hidden="true">✕</span></button>`).join('');
        f.set(parsed);
      };
      chips.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; ignore.add(b.dataset.k); refresh(); inp.focus(); });
      inp.addEventListener('input', () => { if (!inp.value.trim()) ignore.clear(); refresh(); });
      $('#qmore', el).addEventListener('click', (e) => {
        const box = $('#qdetails', el), open = box.classList.toggle('hidden') === false;
        e.currentTarget.setAttribute('aria-expanded', open);
        e.currentTarget.textContent = `${t('details')} ${open ? '▾' : '▸'}`;
      });
      const submit = () => {
        const title = (parsed.title || inp.value).trim();
        if (!title) { $('#qerr', el).textContent = t('errTitle'); inp.focus(); return; }
        const d = makeTask(title.slice(0, 120), f.get());
        save(); closeModal();
        if (d !== ui.date && !f.get().days) toast(t('addedFor', { d: relDay(d) }), { label: t('see'), fn: () => { ui.date = d; render(); } });
        else sfx.pop();
        render();
      };
      $('#qsave', el).addEventListener('click', submit);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      bindQaModes(el, () => inp.value);
      refresh();
    }, { label: t('newTask') });
  }

  // Edit sheet for a task or for one day of a repeating task.
  function taskForm(id) {
    const found = findTask(id);
    if (!found) return;
    const rec = found.rec, x = rec ? { ...rec, date: found.date } : found.task;
    const instDate = found.date;
    openModal(`
      <h3>${t('editTask')} ✏️</h3>
      <label class="f" for="ftitle">${t('title')}</label>
      <input class="inp" id="ftitle" maxlength="120" value="${esc(x.title)}" autocomplete="off">
      ${x.from ? `<p class="tiny mt-s">💌 ${te('fromTask2', { from: x.from })}</p>` : ''}
      ${rec ? `<p class="tiny mt-s">🔁 ${t('recurringNote')}</p>` : ''}
      ${taskFieldsHtml({ ...x, date: rec ? rec.start : x.date, days: rec ? rec.days : null })}
      <div class="err" id="ferr" role="alert"></div>
      <div class="actions wrap3">
        <button class="btn danger" id="fdel">${t('del')}</button>
        ${!rec && !x.done ? `<button class="btn soft" id="fpost">${t('postpone')}</button>` : ''}
        <button class="btn" id="fsave">${t('save')}</button>
      </div>`, (el) => {
      const f = bindTaskFields(el, { ...x, date: rec ? rec.start : x.date, days: rec ? rec.days : null });
      const title = $('#ftitle', el);
      const submit = () => {
        const v = f.get();
        const tt = title.value.trim();
        if (!tt) { $('#ferr', el).textContent = t('errTitle'); title.focus(); return; }
        if (rec) {
          if (!v.days) {
            // no longer repeating: end the series and keep this day as a normal task
            rec.end = addDays(instDate, -1);
            S.tasks.push({ id: uid(), title: tt, date: instDate, time: v.time, priority: v.priority, remind: v.remind, done: !!rec.done[instDate], sub: [] });
            delete rec.done[instDate];
          } else {
            if (rec.time !== v.time) Object.keys(S.notified).filter((k) => k.startsWith('t-' + rec.id)).forEach((k) => delete S.notified[k]);
            Object.assign(rec, { title: tt, time: v.time, priority: v.priority, remind: v.remind, days: v.days });
          }
        } else if (v.days) {
          S.tasks = S.tasks.filter((y) => y !== x);
          makeTask(tt, v);
        } else {
          if (x.time !== v.time || x.date !== v.date) delete S.notified['t-' + x.id];
          Object.assign(x, { title: tt, date: v.date, time: v.time, priority: v.priority, remind: v.remind, sub: v.sub });
        }
        save(); closeModal(); render();
      };
      $('#fsave', el).addEventListener('click', submit);
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      const post = $('#fpost', el);
      if (post) post.addEventListener('click', () => { closeModal(); postponeTask(x.id); });
      $('#fdel', el).addEventListener('click', () => {
        if (!rec) {
          closeModal();
          deleteTask(x.id);
          return;
        }
        openModal(`<h3>${t('delRecQ')}</h3><p class="small">${esc(rec.title)}</p>
          <div class="stack mt"><button class="btn soft block" id="dskip">${t('skipOnly', { d: relDay(instDate) })}</button>
          <button class="btn danger block" id="dall">${t('delSeries')}</button>
          <button class="btn ghost block" data-act="close">${t('cancel')}</button></div>`, (el2) => {
          $('#dskip', el2).addEventListener('click', () => { rec.skip[instDate] = true; delete rec.done[instDate]; save(); closeModal(); render(); toast(t('skipped')); });
          $('#dall', el2).addEventListener('click', () => { S.recurring = S.recurring.filter((r) => r !== rec); save(); closeModal(); render(); toast(t('deleted')); });
        }, { label: t('delRecQ') });
      });
    }, { label: t('editTask') });
  }
  function deleteTask(id) {
    const i = S.tasks.findIndex((y) => y.id === id);
    if (i < 0) return;
    const [x] = S.tasks.splice(i, 1);
    save(); render();
    toast(t('deleted'), { label: t('undo'), fn: () => { S.tasks.splice(Math.min(i, S.tasks.length), 0, x); save(); render(); } });
  }
  function postponeTask(id) {
    const found = findTask(id);
    if (!found) return;
    if (found.rec) {
      const r = found.rec, d = found.date;
      r.skip[d] = true; save(); render();
      toast(t('skippedDay', { d: relDay(d) }), { label: t('undo'), fn: () => { delete r.skip[d]; save(); render(); } });
      return;
    }
    const x = found.task, prev = x.date;
    const next = addDays(x.date < ymd() ? ymd() : x.date, 1);
    x.date = next;
    delete S.notified['t-' + x.id];
    save(); render();
    toast(t('movedTo', { d: relDay(next) }), { label: t('undo'), fn: () => { x.date = prev; save(); render(); } });
  }
  function toggleTask(id, fromSwipe) {
    const found = findTask(id);
    if (!found) return;
    let done, undo;
    if (found.rec) {
      const r = found.rec, d = found.date, was = !!r.done[d];
      if (was) delete r.done[d]; else r.done[d] = true;
      done = !was;
      undo = () => { if (was) r.done[d] = true; else delete r.done[d]; save(); render(); };
    } else {
      const x = found.task;
      // remember everything a tick changes, so "Undo" puts the sub-steps back as they were too
      const before = { done: x.done, doneAt: x.doneAt, sub: (x.sub || []).map((s) => s.done) };
      x.done = !x.done;
      x.doneAt = x.done ? Date.now() : null;
      if (x.done && x.sub && x.sub.length) x.sub.forEach((s) => { s.done = true; });
      done = x.done;
      undo = () => {
        x.done = before.done; x.doneAt = before.doneAt;
        (x.sub || []).forEach((s, i) => { if (i < before.sub.length) s.done = before.sub[i]; });
        save(); render();
      };
    }
    save(); render();
    if (done) {
      const d = found.rec ? found.date : found.task.date;
      const p = dayProgress(d);
      const undoAct = fromSwipe ? { label: t('undo'), fn: undo } : null;
      if (p.total && p.done === p.total) { celebrate('big'); toast(t('allDone'), undoAct); }
      else { celebrate(fromSwipe ? 'small' : 'mid'); if (fromSwipe) toast(t('taskDoneShort'), undoAct); }
      checkRewards();
    }
  }

  /* habits, goals, routines */
  function habitForm(habit) {
    const isNew = !habit || habit._new;
    const h = habit || { name: '', emoji: '🌸', routine: 'morning', days: [0, 1, 2, 3, 4, 5, 6], minutes: 0, target: 1 };
    const MINS = [0, 1, 2, 5, 10, 15, 20, 30];
    openModal(`
      <h3>${isNew ? t('addHabit') : t('editHabit')} 🌱</h3>
      ${h.together ? `<p class="small tg-note">👫 ${te('tgFormNote', { from: h.from || fromName() })}</p>` : ''}
      <label class="f" for="hname">${t('habitName')}</label>
      <input class="inp" id="hname" maxlength="60" value="${esc(h.name)}" autocomplete="off" ${isNew ? 'autofocus' : ''}>
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="hemoji">${EMOJIS.map((e) => `<button type="button" class="${e === h.emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === h.emoji}">${e}</button>`).join('')}</div>
      <label class="f">${t('routine')}</label>
      <div class="seg" id="hroutine">${[...ROUTINES, 'any'].map((r) => `<button type="button" data-r="${r}" class="${h.routine === r ? 'on' : ''}" aria-pressed="${h.routine === r}" aria-label="${t(r)}">${ROUTINE_EMOJI[r]}<span class="seg-l"> ${t(r)}</span></button>`).join('')}</div>
      <label class="f">🎯 ${t('target')}</label>
      <div class="chips" id="htarget">${[1, 2, 3, 4, 5, 6, 8, 10].map((m) => `<button type="button" class="chip ${(h.target || 1) === m ? 'on' : ''}" data-m="${m}" aria-pressed="${(h.target || 1) === m}">${m === 1 ? t('once') : m}</button>`).join('')}</div>
      <input class="inp mt-s ${(h.target || 1) > 1 ? '' : 'hidden'}" id="hunit" maxlength="20" placeholder="${t('unitPh')}" aria-label="${t('unit')}" value="${esc(h.unit || '')}">
      <label class="f">⏱ ${t('duration')}</label>
      <div class="chips" id="hmin">${MINS.map((m) => `<button type="button" class="chip ${(h.minutes || 0) === m ? 'on' : ''}" data-m="${m}" aria-pressed="${(h.minutes || 0) === m}">${m ? m : t('none')}</button>`).join('')}</div>
      <label class="f">${t('days')}</label>
      <div class="days" id="hdays">${DAY_ORDER.map((d) => `<button type="button" data-d="${d}" class="${h.days.includes(d) ? 'on' : ''}" aria-pressed="${h.days.includes(d)}">${esc(wd(d))}</button>`).join('')}</div>
      <div class="err" id="herr" role="alert"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" data-act="close">${t('cancel')}</button>` : `<button class="btn danger" id="hdel">${t('del')}</button>`}
        <button class="btn" id="hsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = h.emoji, routine = h.routine, minutes = h.minutes || 0, target = h.target || 1;
      const days = new Set(h.days);
      const pick = (sel, b) => $$(sel + ' button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      $('#htarget', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; target = Number(b.dataset.m); pick('#htarget', b); $('#hunit', el).classList.toggle('hidden', target < 2); });
      $('#hmin', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; minutes = Number(b.dataset.m); pick('#hmin', b); });
      $('#hemoji', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; emoji = b.dataset.e; pick('#hemoji', b); });
      $('#hroutine', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; routine = b.dataset.r; pick('#hroutine', b); });
      $('#hdays', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const d = Number(b.dataset.d);
        if (days.has(d)) { if (days.size > 1) days.delete(d); } else days.add(d);
        b.classList.toggle('on', days.has(d)); b.setAttribute('aria-pressed', days.has(d));
      });
      $('#hsave', el).addEventListener('click', () => {
        const name = $('#hname', el).value.trim();
        if (!name) { $('#herr', el).textContent = t('errHabit'); $('#hname', el).focus(); return; }
        const data = { name, emoji, routine, minutes, target, unit: target > 1 ? $('#hunit', el).value.trim() : '', days: [...days].sort() };
        if (!isNew) Object.assign(habit, data);
        else S.habits.push({ id: uid(), log: {}, created: ymd(), ...data });
        save(); closeModal(); render(); sfx.pop();
      });
      if (!isNew) $('#hdel', el).addEventListener('click', () => confirmSheet(t('delHabitQ'), h.emoji + ' ' + h.name, t('del'), () => {
        S.habits = S.habits.filter((x) => x.id !== habit.id); save(); render(); toast(t('deleted'));
      }));
    }, { label: isNew ? t('addHabit') : t('editHabit') });
  }
  function goalForm(goal) {
    const g = goal || { title: '', emoji: '🎯', deadline: '' };
    openModal(`
      <h3>${goal ? t('editGoal') : t('addGoal')} 🎯</h3>
      <label class="f" for="gtitle">${t('goalTitle')}</label>
      <input class="inp" id="gtitle" maxlength="80" value="${esc(g.title)}" autocomplete="off" ${goal ? '' : 'autofocus'}>
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="gemoji">${EMOJIS.map((e) => `<button type="button" class="${e === g.emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === g.emoji}">${e}</button>`).join('')}</div>
      <label class="f" for="gdeadline">${t('deadline')}</label>
      <input class="inp" type="date" id="gdeadline" value="${g.deadline || ''}">
      ${goal ? '' : `<label class="f" for="gms">${t('milestones')}</label><textarea class="inp" id="gms" placeholder="${t('msPh')}"></textarea>`}
      <div class="err" id="gerr" role="alert"></div>
      <div class="actions">
        ${goal ? `<button class="btn danger" id="gdel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="gsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = g.emoji;
      $('#gemoji', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        emoji = b.dataset.e;
        $$('#gemoji button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      });
      $('#gsave', el).addEventListener('click', () => {
        const title = $('#gtitle', el).value.trim();
        if (!title) { $('#gerr', el).textContent = t('errGoal'); $('#gtitle', el).focus(); return; }
        const data = { title, emoji, deadline: $('#gdeadline', el).value };
        if (goal) Object.assign(goal, data);
        else {
          const ms = ($('#gms', el).value || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => ({ id: uid(), title: s.slice(0, 80), done: false }));
          const ng = { id: uid(), milestones: ms, created: ymd(), ...data };
          S.goals.push(ng);
          ui.openGoal = ng.id;
        }
        save(); closeModal(); render(); sfx.pop();
      });
      if (goal) $('#gdel', el).addEventListener('click', () => confirmSheet(t('delGoalQ'), goal.emoji + ' ' + goal.title, t('del'), () => {
        S.goals = S.goals.filter((x) => x.id !== goal.id); save(); render(); toast(t('deleted'));
      }));
    }, { label: goal ? t('editGoal') : t('addGoal') });
  }
  function routineSettings() {
    openModal(`
      <h3>⏰ ${t('routineSettings')}</h3>
      ${ROUTINES.map((r) => `<div class="setrow"><div class="row"><span class="emoji" aria-hidden="true">${ROUTINE_EMOJI[r]}</span><div><div class="lbl">${t(r)}</div>
        <input class="inp time-sm mt-s" type="time" data-r="${r}" value="${S.routines[r].time}" aria-label="${t(r)}"></div></div>
        <button type="button" class="switch ${S.routines[r].remind ? 'on' : ''}" data-sw="${r}" role="switch" aria-checked="${!!S.routines[r].remind}" aria-label="${t('remind')}: ${t(r)}"></button></div>`).join('')}
      <p class="tiny">${t('notifHint')}</p>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="rsave">${t('save')}</button></div>`, (el) => {
      const rem = Object.fromEntries(ROUTINES.map((r) => [r, S.routines[r].remind]));
      $$('[data-sw]', el).forEach((b) => b.addEventListener('click', () => {
        const r = b.dataset.sw; rem[r] = !rem[r];
        b.classList.toggle('on', rem[r]); b.setAttribute('aria-checked', rem[r]);
        if (rem[r]) askNotif(true);
      }));
      $('#rsave', el).addEventListener('click', () => {
        ROUTINES.forEach((r) => {
          const v = el.querySelector(`input[data-r="${r}"]`).value || S.routines[r].time;
          if (v !== S.routines[r].time) Object.keys(S.notified).filter((k) => k.startsWith('r-' + r)).forEach((k) => delete S.notified[k]);
          S.routines[r] = { time: v, remind: rem[r] };
        });
        save(); closeModal(); render();
      });
    }, { label: t('routineSettings') });
  }
  function routinePlayer(r) {
    const d = ui.tab === 'today' ? ui.date : ymd();
    const all = routineHabits(r, d);
    const queue = all.filter((h) => !h.log[d]);
    if (!all.length || !queue.length) {
      openModal(`<div class="player">${mascot(110, { cls: 'bob' })}<div class="pn">${all.length ? t('allDoneRoutine') : t('routineEmpty')}</div>
        <div class="actions"><button class="btn soft" data-act="close">${t('close')}</button><button class="btn lav" data-act="newhabitfor" data-r="${r}">＋ ${t('addHabit')}</button></div></div>`, null, { label: t(r) });
      return;
    }
    let i = 0, iv = null;
    const step = (sheet) => {
      clearInterval(iv);
      if (i >= queue.length) {
        const all2 = all.every((h) => h.log[d]);
        sheet.innerHTML = `<div class="grab"></div><div class="player">${mascot(120, { cls: 'bob' })}<div class="pn">${all2 ? t('routineDone') : t('routineDoneSome')}</div>
          <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div></div>`;
        if (all2) celebrate('big');
        return;
      }
      const h = queue[i];
      const counted = (h.target || 1) > 1;
      const cntLbl = () => `+1 (${habitCount(h, d)}/${h.target}${h.unit ? ' ' + esc(h.unit) : ''})`;
      sheet.innerHTML = `<div class="grab"></div><div class="player">
        <div class="pstep">${ROUTINE_EMOJI[r]} ${t(r)} · ${i + 1}/${queue.length}</div>
        <div class="pe" aria-hidden="true">${h.emoji}</div><div class="pn">${esc(h.name)}</div>
        ${streakOf(h) ? `<div class="streak mt-s">🔥 ${t('streakN', { n: streakOf(h) })}</div>` : ''}
        ${h.minutes ? `<div class="ptimer" id="ptime" aria-live="polite">${pad(h.minutes)}:00</div><button class="btn lav" id="ptstart">⏱ ${t('startTimer')}</button>` : ''}
        <div class="actions"><button class="btn soft" id="pskip">${t('skip')}</button><button class="btn mint" id="pdone">${counted ? cntLbl() : t('doneStep')}</button></div></div>`;
      if (h.minutes) $('#ptstart', sheet).onclick = (e) => {
        e.currentTarget.classList.add('hidden');
        ensureAudio();
        const end = Date.now() + h.minutes * 60000;
        iv = setInterval(() => {
          const left = Math.max(0, Math.round((end - Date.now()) / 1000));
          const el = $('#ptime', sheet);
          if (!el) { clearInterval(iv); return; }
          el.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
          if (!left) { clearInterval(iv); sfx.chime(); haptic([200, 100, 200]); el.textContent = t('timeUp'); notify(t('timeUp'), `${h.emoji} ${h.name}`, 'bloom-habit'); }
        }, 250);
      };
      $('#pdone', sheet).onclick = () => {
        if (counted) {
          h.cnt = h.cnt || {};
          h.cnt[d] = (h.cnt[d] || 0) + 1;
          if (h.cnt[d] < h.target) { save(); $('#pdone', sheet).textContent = cntLbl(); haptic(10); sfx.tick(); render(); return; }
        }
        h.log[d] = true; save(); i++; haptic(20); sfx.pop(); step(sheet); render(); checkRewards();
      };
      $('#pskip', sheet).onclick = () => { i++; step(sheet); };
    };
    openModal('', (sheet) => { step(sheet); return () => clearInterval(iv); }, { label: t(r) });
  }
  function toggleHabit(id, d) {
    const h = S.habits.find((x) => x.id === id);
    if (!h) return;
    if ((h.target || 1) > 1) {
      h.cnt = h.cnt || {};
      if (h.log[d]) { delete h.log[d]; h.cnt[d] = 0; }
      else {
        h.cnt[d] = (h.cnt[d] || 0) + 1;
        if (h.cnt[d] >= h.target) h.log[d] = true;
        else { haptic(10); sfx.tick(); save(); render(); return; }
      }
    } else if (h.log[d]) delete h.log[d];
    else h.log[d] = true;
    save(); render();
    if (h.log[d]) {
      const p = dayProgress(d);
      if (p.total && p.done === p.total) { celebrate('big'); toast(t('allDone')); }
      else if (h.together && (h.his || {})[d]) { celebrate('big'); toast(t('tgBothToast', { from: h.from || fromName() })); }
      else celebrate('small');
      checkRewards();
    }
  }
  /* ---------- first-run welcome (7 short steps) ---------- */
  const FOCUS_AREAS = [
    ['study', '📚', [{ emoji: '📚', name: ['Ders tekrarı', 'Review lessons'], routine: 'afternoon', minutes: 25 }]],
    ['water', '💧', [{ emoji: '💧', name: ['Su iç', 'Drink water'], routine: 'any', target: 8, unit: ['bardak', 'glasses'] }]],
    ['sleep', '😴', [{ emoji: '📵', name: ['Yatmadan önce ekranı bırak', 'Put the phone away before bed'], routine: 'evening' }]],
    ['calm', '🧘‍♀️', [{ emoji: '🌬️', name: ['5 dakika nefes', '5 minutes of breathing'], routine: 'morning', minutes: 5 }]],
    ['move', '🏃‍♀️', [{ emoji: '🚶‍♀️', name: ['Kısa bir yürüyüş', 'A short walk'], routine: 'afternoon', minutes: 15 }]],
    ['read', '📖', [{ emoji: '📖', name: ['10 sayfa kitap oku', 'Read 10 pages'], routine: 'evening' }]],
    ['care', '🧴', [{ emoji: '🧴', name: ['Cilt bakımı', 'Skincare'], routine: 'evening' }]],
  ];
  const ONB_STEPS = 7;
  function onbState() {
    if (!ui.onb) ui.onb = { step: 0, name: S.settings.name || 'Dilara', pet: S.settings.pet || 'bunny', petName: S.settings.petName || 'Pamuk', wake: S.settings.wake, sleep: S.settings.sleep, focus: [] };
    return ui.onb;
  }
  function viewOnboarding() {
    const o = onbState();
    const dots = `<div class="dotsbar" aria-label="${esc(t('stepN', { n: o.step + 1, t: ONB_STEPS }))}">${Array.from({ length: ONB_STEPS }, (_, i) => `<i class="${i === o.step ? 'on' : ''}"></i>`).join('')}</div>`;
    const back = o.step > 0 ? `<button class="btn ghost" data-act="onbback">‹ ${t('back')}</button>` : '';
    let stage = '', next = `<button class="btn block" data-act="onbnext">${t('continue')}</button>`;
    switch (o.step) {
      case 0:
        stage = `<div class="trio">${['bunny', 'llama', 'capy'].map((k) => mascot(84, { species: k, cls: 'bob', equip: {} })).join('')}</div>
          <h1 class="center">${t('onbHi')}</h1><p class="center">${t('onbIntro')}</p>
          <div class="seg"><button class="${S.settings.lang === 'tr' ? 'on' : ''}" data-act="lang" data-l="tr">🇹🇷 Türkçe</button><button class="${S.settings.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en">🇬🇧 English</button></div>`;
        next = `<button class="btn block" data-act="onbnext">${t('onbStart')}</button>`;
        break;
      case 1:
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">👋</div><h1>${t('onbNameQ')}</h1><p>${t('onbNameSub')}</p>
          <label class="sr-only" for="oname">${t('yourName')}</label><input class="inp big" id="oname" maxlength="30" value="${esc(o.name)}" autocomplete="given-name" enterkeyhint="next">`;
        break;
      case 2:
        stage = `<h1>${t('onbPetQ')}</h1><p>${t('onbPetSub')}</p>
          <div class="petpick">${['bunny', 'llama', 'capy'].map((k) => `<button class="${o.pet === k ? 'on' : ''}" data-act="onbpet" data-p="${k}" aria-pressed="${o.pet === k}">${mascot(70, { species: k, equip: {} })}<span>${t(k)}</span></button>`).join('')}</div>
          <label class="f" for="opetname">${t('petNameLbl')}</label><input class="inp" id="opetname" maxlength="20" value="${esc(o.petName)}" autocomplete="off">`;
        break;
      case 3:
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">🌅🌙</div><h1>${t('onbTimesQ')}</h1><p>${t('onbTimesSub')}</p>
          <div class="row"><div class="grow"><label class="f" for="owake">🌅 ${t('wakeTime')}</label><input class="inp" type="time" id="owake" value="${o.wake}"></div>
          <div class="grow"><label class="f" for="osleep">🌙 ${t('sleepTime')}</label><input class="inp" type="time" id="osleep" value="${o.sleep}"></div></div>`;
        break;
      case 4:
        stage = `<h1>${t('onbFocusQ')}</h1><p>${t('onbFocusSub')}</p>
          <div class="chips">${FOCUS_AREAS.map(([k, e]) => `<button class="chip ${o.focus.includes(k) ? 'on' : ''}" data-act="onbfocus" data-k="${k}" aria-pressed="${o.focus.includes(k)}">${e} ${t('fa_' + k)}</button>`).join('')}</div>
          <p class="tiny mt">${t('onbFocusNote', { n: o.focus.length })}</p>`;
        next = `<button class="btn block" data-act="onbnext">${o.focus.length ? t('continue') : t('skipForNow')}</button>`;
        break;
      case 5: {
        const granted = notifPerm() === 'granted';
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">🔔</div><h1>${t('onbNotifQ')}</h1><p>${t('onbNotifSub')}</p>
          ${granted ? `<p class="pill ok">${t('notifOn')}</p>` : `<button class="btn lav block" data-act="onbnotif">${t('enableNotif')}</button>`}`;
        next = `<button class="btn ${granted ? '' : 'soft'} block" data-act="onbnext">${granted ? t('continue') : t('later')}</button>`;
        break;
      }
      default:
        stage = `<div class="center">${mascot(120, { species: o.pet, cls: 'bob', equip: {} })}</div>
          <h1 class="center">${te('onbDoneT', { n: o.name })}</h1><p class="center">${te('onbDoneSub', { p: o.petName })}</p>
          ${o.focus.includes('study') ? `<section class="card flat"><div class="card-t">🎓 ${t('onbSchoolQ')}</div><p class="small mt-s">${t('onbSchoolSub')}</p>
            <button class="btn block mt-s" data-act="onbfinish" data-to="school">${t('onbSchoolBtn')}</button></section>` : ''}`;
        next = `<button class="btn ${o.focus.includes('study') ? 'soft' : ''} block" data-act="onbfinish" data-to="today">${t('onbGo')}</button>`;
    }
    return `<div class="onb">${dots}<div class="stage">${stage}</div><div class="foot">${next}${back}</div></div>`;
  }
  // Saves what the current step's fields hold before moving on.
  function onbCollect() {
    const o = onbState();
    const v = (id) => { const el = $('#' + id); return el ? el.value.trim() : null; };
    if (o.step === 1 && v('oname') != null) o.name = v('oname') || 'Dilara';
    if (o.step === 2 && v('opetname') != null) o.petName = v('opetname') || PET_DEFAULT_NAMES[o.pet];
    if (o.step === 3) { if (isHm(v('owake'))) o.wake = v('owake'); if (isHm(v('osleep'))) o.sleep = v('osleep'); }
  }
  function onbFinish(to) {
    const o = onbState();
    onbCollect();
    Object.assign(S.settings, { name: o.name, pet: o.pet, petName: o.petName, wake: o.wake, sleep: o.sleep });
    S.routines.morning.time = minToHm(hmToMin(o.wake) + 30);
    S.routines.evening.time = minToHm(hmToMin(o.sleep) - 60);
    o.focus.forEach((k) => {
      const area = FOCUS_AREAS.find((a) => a[0] === k);
      (area ? area[2] : []).forEach((hb) => {
        const name = hb.name[li()];
        if (S.habits.some((h) => sameText(h.name, name))) return;
        S.habits.push({ id: uid(), name, emoji: hb.emoji, routine: hb.routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: ymd(), minutes: hb.minutes || 0, target: hb.target || 1, unit: hb.unit ? hb.unit[li()] : '' });
      });
    });
    S.onboarded = true;
    ui.onb = null;
    save();
    document.body.classList.remove('no-tabs');
    celebrate('mid');
    if (to === 'school') { ui.schoolSeg = 'courses'; go('school'); afterNav(() => courseForm(null)); }
    else go('today');
  }
  /* ---------- notifications & reminders ---------- */
  let swReg = null;
  // implicit: asked on the side of another action (starting the timer, saving a reminder). Then a "blocked" note
  // shows at most once per visit, so it never nags; the explicit buttons in Settings always explain.
  let notifNoted = false;
  // Android app: the phone's answers, refreshed at start and whenever Bloom comes back to the front.
  const nativeState = { perm: 'prompt', exact: 'granted', battery: true, widgets: 0, canPin: false };
  // 'granted' | 'denied' | 'default' | 'none', the same in the browser and in the app
  function notifPerm() {
    if (IS_NATIVE) return nativeState.perm === 'granted' ? 'granted' : nativeState.perm === 'denied' ? 'denied' : 'default';
    return 'Notification' in window ? Notification.permission : 'none';
  }
  const normPerm = (p) => (p === 'granted' || p === 'denied' ? p : 'prompt');
  async function askNotif(implicit) {
    const note = (k) => { if (!implicit || !notifNoted) toast(t(k)); notifNoted = true; return false; };
    if (IS_NATIVE) {
      nativeState.perm = normPerm(await NATIVE.notifState());
      if (nativeState.perm === 'denied') return note('notifDeniedApp');
      if (nativeState.perm !== 'granted') nativeState.perm = normPerm(await NATIVE.requestNotif());
      const el = $('#nstatus');
      if (el) el.textContent = notifStatus();
      if (nativeState.perm === 'granted') { planNative(); return true; }
      return false;
    }
    if (!('Notification' in window)) return note('notifUnsupported');
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return note('notifDenied');
    let p = 'default';
    try { p = await Notification.requestPermission(); } catch (e) { /* older browsers */ }
    const el = $('#nstatus');
    if (el) el.textContent = notifStatus();
    return p === 'granted';
  }
  async function notify(title, body, tag) {
    if (IS_NATIVE) {
      // the timer's end is already scheduled with the phone (see nativeReminders), so it isn't shown twice
      if (tag !== 'bloom-timer' && notifPerm() === 'granted') NATIVE.notifyNow(title, body, tag);
      return;
    }
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: S.settings.haptics ? [120, 60, 120] : [], renotify: true };
    try {
      const reg = swReg || (navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()));
      if (reg) { await reg.showNotification(title, opts); return; }
    } catch (e) { /* fall back below */ }
    try { new Notification(title, opts); } catch (e) { /* not allowed here */ }
  }

  // What an exam or hand-in reminder says, the evening before ('eve') and on the day ('day'): [title, body].
  function examReminder(e, when) {
    const s = examTitle(e), eve = when === 'eve';
    if (isHandIn(e)) return [t(eve ? 'dueTomorrowN' : 'dueTodayN', { s }), [eve ? '' : e.time, t('dueBody')].filter(Boolean).join(' · ')];
    if (eve) return [t('examTomorrowN', { s }), [e.time, e.place].filter(Boolean).join(' · ') || t('goodLuck')];
    return [t('examTodayN', { s }), `${e.time ? e.time + ' · ' : ''}${t('goodLuck')}`];
  }

  /* ---------- Android app: reminders, widget, updates ---------- */
  // Every reminder of the coming week, handed to the phone so they arrive even when Bloom is closed.
  // The same rules as checkReminders() below, which the browser version runs while the page is open.
  function nativeReminders() {
    const out = [], today = ymd(), now = Date.now();
    const at = (day, hm) => { const d = parseYmd(day), m = hmToMin(hm); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.getTime(); };
    for (let i = 0; i < 7; i++) {
      const day = addDays(today, i);
      tasksOn(day).forEach((x) => {
        if (x.done || !x.remind || !isHm(x.time)) return;
        out.push({ key: `t-${x.id}-${day}`, at: at(day, x.time), title: t('reminderTask'), body: `${x.time} · ${x.title}`, tab: 'today', type: 'task' });
      });
      ROUTINES.forEach((r) => {
        const R = S.routines[r];
        if (!R.remind || !isHm(R.time)) return;
        const left = routineHabits(r, day).filter((h) => !h.log[day]);
        if (left.length) out.push({ key: `r-${r}-${day}`, at: at(day, R.time), title: `${ROUTINE_EMOJI[r]} ${t('routineTime', { r: t(r) })}`, body: left.map((h) => `${h.emoji} ${h.name}`).join(' · '), tab: 'today', type: 'later' });
      });
      if (S.settings.classRemind) classesOn(day).forEach((c) => {
        if (!c.c || !isHm(c.start)) return;
        out.push({ key: `c-${c.id}-${day}`, at: at(day, c.start) - 10 * 60000, title: t('classSoon', { c: c.c.name, n: 10 }), body: [c.start, c.c.room].filter(Boolean).join(' · '), tab: 'school' });
      });
      const ms = S.settings.morning !== false && morningSummary(day);
      if (ms) out.push({ key: `m-${day}`, at: at(day, isHm(S.settings.wake) ? S.settings.wake : '08:00'), title: ms[0], body: ms[1], tab: 'today' });
    }
    S.exams.forEach((e) => {
      if (!e.remind || !isYmd(e.date) || handedIn(e)) return;
      const dd = daysBetween(today, e.date);
      if (dd < 0 || dd > 8) return;
      const eve = examReminder(e, 'eve'), day = examReminder(e, 'day');
      out.push({ key: `x-${e.id}-eve`, at: at(addDays(e.date, -1), '20:00'), title: eve[0], body: eve[1], tab: 'school' });
      const from = isHm(e.time) ? Math.max(hmToMin('07:30'), hmToMin(e.time) - 120) : hmToMin('07:30');
      out.push({ key: `x-${e.id}-day`, at: at(e.date, minToHm(from)), title: day[0], body: day[1], tab: 'school' });
    });
    const T = S.timer;
    if (T && T.running && T.endsAt) {
      const focus = T.mode === 'focus';
      const plant = plantFor({ full: true, minutes: Math.round(modeLen('focus') / 60) });
      out.push({ key: 'bloom-timer', timer: true, at: T.endsAt, title: focus ? t('focusDone', { p: plant }) : t('breakDone'), body: focus ? t('focusDoneBody') : '📚', tab: 'focus' });
    }
    return out.filter((x) => x.at > now + 3000).sort((a, b) => a.at - b.at).slice(0, 60);
  }
  // Called after every save: waits a moment so a burst of changes becomes one update.
  function planNative(now) {
    if (!IS_NATIVE) return;
    clearTimeout(NQ.plan);
    NQ.plan = setTimeout(() => {
      if (notifPerm() === 'granted') NATIVE.sync(nativeReminders());
      NATIVE.widget(widgetPayload());
      // a reminder snoozed from its notification doesn't come back once the task is done or deleted here
      NATIVE.snoozes().then((list) => {
        const stale = list.filter((x) => !reminderOpen(x.key)).map((x) => x.id);
        if (stale.length) NATIVE.dropSnoozes(stale);
      });
    }, now ? 0 : 1200);
  }
  // The morning notification for a day: [title, body], or null when the day has nothing worth a message.
  function morningSummary(day) {
    const rel = (d) => { const n = daysBetween(day, d); return n === 0 ? t('today') : n === 1 ? t('tomorrow') : wdLong(dow(d)); };
    const parts = [];
    const open = tasksOn(day).filter((x) => !x.done).length;
    if (open) parts.push(t('mTasks', { n: open }));
    const cls = classesOn(day).filter((c) => c.c && isHm(c.start));
    if (cls.length) parts.push(t(cls.length > 1 ? 'mClassesN' : 'mClass1', { n: cls.length, f: `${cls[0].start} ${cls[0].c.name}` }));
    const ex = S.exams.filter((e) => isYmd(e.date) && !handedIn(e) && daysBetween(day, e.date) >= 0 && daysBetween(day, e.date) <= 6)
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];
    if (ex) parts.push(`${isHandIn(ex) ? '📌' : '📅'} ${rel(ex.date)}: ${examTitle(ex)}`);
    const sp = (S.specials || []).map((x) => ({ x, d: specialNext(x, day) })).filter((o) => o.d && daysBetween(day, o.d) <= 3).sort((a, b) => (a.d < b.d ? -1 : 1))[0];
    if (sp) parts.push(`🎉 ${rel(sp.d)}: ${sp.x.title}`);
    if (!parts.length) return null;
    return [t('morningTitle'), parts.join(' · ')];
  }
  // Is the thing a reminder was about still open? (t-<task id>-<day>, r-<routine>-<day>; anything else: yes)
  function reminderOpen(key) {
    let m = /^t-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(key || '');
    if (m) { const f = findTask(m[1]); return !!f && (f.rec ? !f.rec.done[f.date] : !f.task.done); }
    m = /^r-(\w+)-(\d{4}-\d{2}-\d{2})$/.exec(key || '');
    if (m && ROUTINES.includes(m[1])) return routineHabits(m[1], m[2]).some((h) => !h.log[m[2]]);
    return true;
  }
  // "Done" pressed on a task's reminder: tick it (never un-tick). True when something changed.
  function doneFromReminder(key) {
    const m = /^t-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(key || '');
    const f = m && findTask(m[1]);
    if (!f) return false;
    if (f.rec) { if (f.rec.done[f.date]) return false; f.rec.done[f.date] = true; return true; }
    const x = f.task;
    if (x.done) return false;
    x.done = true;
    x.doneAt = Date.now();
    (x.sub || []).forEach((st) => { st.done = true; });
    return true;
  }
  // Buttons pressed on reminders while Bloom was closed are applied when it opens.
  async function applyNativeActions() {
    if (!IS_NATIVE || !S.onboarded) return;
    const list = await NATIVE.takeActions();
    const n = list.filter((a) => a && a.a === 'done' && doneFromReminder(a.key)).length;
    if (!n) return;
    save();
    if (!modalOpen) render();
    checkRewards();
    toast(t('doneFromNotif', { n }));
  }
  const nativeNames = () => ({ rem: t('chReminders'), remDesc: t('chRemindersDesc'), timer: t('chTimer'), done: t('actDone'), snooze: t('actSnooze'), notes: t('chNotes', { from: fromName() }), notesDesc: t('chNotesDesc', { from: fromName() }) });
  // What the home screen widget shows: a week of days, so it stays right after midnight without opening the app.
  function widgetPayload() {
    const today = ymd(), days = {};
    for (let i = 0; i < 8; i++) {
      const d = addDays(today, i), date = parseYmd(d);
      const list = tasksOn(d), open = list.filter((x) => !x.done);
      days[d] = {
        l: date.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' }),
        w: date.toLocaleDateString(locale(), { weekday: 'long' }),
        c: classesOn(d).filter((c) => c.c && isHm(c.start)).map((c) => [c.start, isHm(c.end) ? c.end : minToHm(hmToMin(c.start) + 40), c.c.name, c.c.room || '']),
        t: [list.length - open.length, list.length, open.slice(0, 12).map((x) => x.title), open.slice(0, 12).map((x) => x.id)],
      };
    }
    const exams = S.exams.filter((e) => isYmd(e.date) && e.date >= today && !handedIn(e)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))
      .slice(0, 5).map((e) => [examTitle(e), e.date, isHm(e.time) ? e.time : '', isHandIn(e) ? 1 : 0]);
    return {
      v: 1, pet: PET_EMOJI[S.settings.pet] || '🐰', streak: currentBestStreak(), days, exams,
      s: { today: t('today'), now: t('wNow'), next: t('wNext'), tomorrow: t('tomorrow'), exam: t('wExam'), due: t('wDue'), examToday: t('wExamToday'),
        examTomorrow: t('wExamTomorrow'), inDays: t('wInDays', { n: '{n}' }), tasks: t('wTasks'), noTasks: t('wNoTasks'), allDone: t('wAllDone'), nextTask: t('wNextTask') },
    };
  }
  async function refreshNativeState() {
    if (!IS_NATIVE) return;
    const [perm, exact, battery, w] = await Promise.all([NATIVE.notifState(), NATIVE.exactState(), NATIVE.battery(), NATIVE.widgetInfo()]);
    const before = JSON.stringify(nativeState);
    Object.assign(nativeState, { perm: normPerm(perm), exact, battery, widgets: w.count || 0, canPin: !!w.canPin });
    if (before !== JSON.stringify(nativeState) && ui.tab === 'me' && ui.me === 'settings' && !modalOpen) render();
  }
  // A tap on a reminder or on the widget opens the right place.
  function nativeAction(a) {
    if (!S.onboarded || !a) return;
    if (a.button === 'bg-done') { if (doneFromReminder(a.key)) { save(); render(); checkRewards(); } return; }
    if (a.action === 'newtask') { go('today'); afterNav(() => quickAdd('task')); return; }
    if (a.action === 'share') { go('today'); afterNav(() => quickAdd(null, a.text)); return; }
    const tab = a.tab || a.action;
    go(['school', 'focus', 'growth', 'me'].includes(tab) ? tab : 'today');
  }
  async function addWidget() {
    await refreshNativeState();
    if (nativeState.canPin && (await NATIVE.pinWidget())) return;
    openModal(`<h2>🧩 ${t('widgetTitle')}</h2><p class="small mt-s">${t('widgetHowTo')}</p>
      <div class="actions"><button class="btn" data-act="close">${t('ok')}</button></div>`, null, { label: t('widgetTitle') });
  }
  // New versions are GitHub releases of this repository; at most one check every 12 hours.
  let updateInfo = null;
  async function checkUpdate(force) {
    if (!IS_NATIVE) return;
    const last = Number(localStorage.getItem('bloom-update-check') || 0);
    if (!force && Date.now() - last < 12 * 3600 * 1000) {
      try { updateInfo = JSON.parse(localStorage.getItem('bloom-update') || 'null'); } catch (e) { updateInfo = null; }
    } else {
      const r = await NATIVE.latest();
      if (r) { localStorage.setItem('bloom-update-check', String(Date.now())); localStorage.setItem('bloom-update', JSON.stringify(r)); updateInfo = r; }
    }
    const fresh = !!(updateInfo && updateInfo.code > NATIVE.code);
    if (force) toast(fresh ? t('updateReady') : t('upToDate'));
    if (fresh && !modalOpen && (ui.tab === 'today' || (ui.tab === 'me' && ui.me === 'settings'))) render();
  }
  const updateReady = () => !!(IS_NATIVE && updateInfo && updateInfo.code > NATIVE.code && updateInfo.url);
  function updateCard() {
    // "Later" quiets every update for 3 days, so a newer release doesn't bring the card straight back.
    const later = S.hints.updLater;
    if (!updateReady() || (later && daysBetween(later, ymd()) < 3)) return '';
    return `<section class="card hero teaser row">
      <div class="grow"><div class="card-t">${t('updateReady')}</div><div class="small">${te('updateSub', { v: updateInfo.version })}</div></div>
      <button class="btn sm" data-act="update">${t('updateBtn')}</button>
      <button class="btn ghost sm" data-act="updatelater" aria-label="${t('later')}">✕</button></section>`;
  }


  // Runs every 20 seconds while the app is open and whenever it comes back to the foreground.
  function checkReminders() {
    if (IS_NATIVE) return;
    const now = new Date(), today = ymd(now), nm = now.getHours() * 60 + now.getMinutes();
    let changed = false;
    const within = (m, win) => nm >= m && nm - m <= (win || 60);
    const fire = (key, title, body) => { S.notified[key] = today; changed = true; notify(title, body, key); };

    tasksOn(today).forEach((x) => {
      if (x.done || !x.remind || !x.time) return;
      const key = 't-' + x.id;
      if (!S.notified[key] && within(hmToMin(x.time))) fire(key, t('reminderTask'), `${x.time} · ${x.title}`);
    });
    ROUTINES.forEach((r) => {
      const R = S.routines[r];
      const key = `r-${r}-${today}`;
      if (!R.remind || S.notified[key] || !within(hmToMin(R.time))) return;
      const left = routineHabits(r, today).filter((h) => !h.log[today]);
      S.notified[key] = today;
      changed = true;
      if (left.length) notify(`${ROUTINE_EMOJI[r]} ${t('routineTime', { r: t(r) })}`, left.map((h) => `${h.emoji} ${h.name}`).join(' · '), key);
    });
    // exams: the evening before at 20:00, and on the day two hours before (not before 07:30)
    S.exams.forEach((e) => {
      if (!e.remind || handedIn(e)) return;
      const dd = daysBetween(today, e.date);
      if (dd === 1) {
        const key = `x-${e.id}-eve`;
        if (!S.notified[key] && within(20 * 60, 180)) fire(key, ...examReminder(e, 'eve'));
      } else if (dd === 0) {
        const key = `x-${e.id}-day`;
        const from = e.time ? Math.max(hmToMin('07:30'), hmToMin(e.time) - 120) : hmToMin('07:30');
        const until = e.time ? hmToMin(e.time) : 12 * 60;
        if (!S.notified[key] && nm >= from && nm <= until) fire(key, ...examReminder(e, 'day'));
      }
    });
    // classes: 10 minutes before, if she turned it on
    if (S.settings.classRemind) classesOn(today).forEach((c) => {
      const key = `c-${c.id}-${today}`, st = hmToMin(c.start);
      if (!S.notified[key] && nm >= st - 10 && nm < st) fire(key, t('classSoon', { c: c.c.name, n: st - nm }), [c.start, c.c.room].filter(Boolean).join(' · '));
    });
    Object.keys(S.notified).forEach((k) => { if (S.notified[k] < addDays(today, -3)) { delete S.notified[k]; changed = true; } });
    if (changed) save();
  }

  function loop() {
    const T = S.timer;
    if (T && T.running && Date.now() >= T.endsAt) timerComplete();
    tickTimerUI();
    updateTitle();
    const tab = $('#tabbar .tab[data-k="focus"] .tl');
    if (tab) {
      const want = T && T.running ? `${pad(Math.floor(remainingSec(T) / 60))}:${pad(remainingSec(T) % 60)}` : t('tab_focus');
      if (tab.textContent !== want) tab.textContent = want;
    }
  }
  let lastDay = ymd(), lastMin = -1;
  function slowLoop() {
    checkReminders();
    checkSurprises();
    const d = ymd();
    if (d !== lastDay) {
      if (ui.date === lastDay) ui.date = d;
      lastDay = d;
      syncJourney();
      if (IS_NATIVE) planNative(true);
      if (!modalOpen && !sw) render();
      return;
    }
    // keep "now / next class" badges fresh on Today
    const m = nowMin();
    if (m !== lastMin && ui.tab === 'today' && S.courses.length && !modalOpen && !sw && !document.hidden) { lastMin = m; render(); }
  }

  /* ---------- assistant: questions and quick capture through Claude ----------
     The app sends her message with a short text summary of her app (no journal, no notes from Yağız) to
     Bloom's Worker (ai-worker/), which holds the API key and answers { reply, actions }. Each action is
     checked again here, saved, and shown as a chip she can undo. */
  const AI_MAX_CHAT = 30;
  const aiUrl = () => String((window.BLOOM_FIREBASE_CONFIG && window.BLOOM_FIREBASE_CONFIG.aiUrl) || '');
  const aiReady = () => /^https:\/\//.test(aiUrl());
  const aiBusy = { on: false };
  const clipTxt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

  // What she has in the app, as plain lines the model can read. Dates are YYYY-MM-DD with the weekday.
  function aiContext() {
    const today = ymd(), L = [];
    const day = (d) => `${d} ${wd(dow(d))}`;
    if (S.courses.length) {
      L.push('Courses (weekly class times; absences used/limit):');
      S.courses.forEach((c) => {
        const times = S.slots.filter((s) => s.course === c.id).sort((a, b) => a.day - b.day || String(a.start).localeCompare(b.start))
          .map((s) => `${wd(s.day)} ${s.start}-${s.end}`).join(', ');
        const a = courseAttendance(c.id);
        L.push(`- ${c.name}${times ? ' · ' + times : ''}${c.room ? ' · room ' + c.room : ''}${c.teacher ? ' · ' + c.teacher : ''}${c.limit ? ` · absences ${a.n}/${c.limit}` : ''}`);
      });
    }
    const ups = upcomingExams().filter((e) => daysBetween(today, e.date) <= 120).slice(0, 25);
    if (ups.length) {
      L.push('Upcoming exams and hand-ins:');
      ups.forEach((e) => {
        const p = e.studyGoal || (e.topics || []).length ? studyPlan(e) : null;
        const plan = p ? ` · study plan: ${e.studyGoal ? `${fmtMins(p.studied)} of ${fmtMins(e.studyGoal)} done` : ''}${p.topics.length ? `${e.studyGoal ? '; ' : ''}topics ${p.topics.map((x) => (x.done ? '✓' : '') + x.t).join(', ')}` : ''}` : '';
        L.push(`- ${day(e.date)}${e.time ? ' ' + e.time : ''} · ${examTitle(e)}${isHandIn(e) ? ' (to hand in)' : ''}${e.place ? ' · ' + e.place : ''}${e.note ? ' · ' + e.note : ''}${plan}`);
      });
    }
    const graded = gradeSubjects().filter((x) => x.g.graded.length);
    if (graded.length) {
      L.push('Grades:');
      graded.forEach(({ name, g }) => L.push(`- ${name}: ${g.graded.map((e) => `${kindLabel(e.kind) || e.date} ${fmtScore(scoreOf(e))}${g.weighted ? ` (${g.w(e)}%)` : ''}`).join(', ')}; average ${fmtScore(g.avg)}; target ${g.target}`
        + (g.open.length && g.need != null ? `; needs ${Math.max(0, Math.ceil(g.need))} on average in the ${g.open.length} exam(s) left` : '')));
    }
    const overdue = S.tasks.filter((x) => !x.done && x.date < today && x.date >= addDays(today, -14));
    const taskLine = (x) => `- ${x.done ? '✓ ' : ''}${x.time ? x.time + ' ' : ''}${x.title}${x.priority > 1 ? ' (important)' : ''}`;
    if (overdue.length) { L.push('Overdue tasks:'); overdue.slice(0, 10).forEach((x) => L.push(`- ${day(x.date)} ${x.title}`)); }
    for (let i = 0; i < 8; i++) {
      const d = addDays(today, i), list = tasksOn(d);
      if (list.length) { L.push(`Tasks ${i === 0 ? 'today' : 'on'} ${day(d)} (✓ = done):`); list.slice(0, 12).forEach((x) => L.push(taskLine(x))); }
    }
    if (S.recurring.length) L.push('Repeating tasks: ' + S.recurring.map((r) => `${r.title} (${r.days.length === 7 ? 'every day' : r.days.map((x) => wd(x)).join(' ')}${r.time ? ' ' + r.time : ''})`).join('; '));
    if (S.habits.length) {
      L.push('Habits (today):');
      S.habits.slice(0, 20).forEach((h) => {
        const due = isDue(h, today), n = habitCount(h, today), tg = h.target || 1;
        L.push(`- ${h.emoji} ${h.name}${h.routine !== 'any' ? ` · ${h.routine}` : ''}${h.days.length < 7 ? ` · ${h.days.map((x) => wd(x)).join(' ')}` : ''}${tg > 1 ? ` · ${tg} ${h.unit || ''}`.trimEnd() + ' a day' : ''}`
          + (due ? ` · today ${h.log[today] ? 'done' : tg > 1 ? `${n}/${tg}` : 'not yet'}` : ' · not today'));
      });
    }
    const ws = mondayOf(today), by = {};
    S.study.filter((x) => x.date >= ws && x.date <= today).forEach((x) => { const k = x.subject || '—'; by[k] = (by[k] || 0) + x.minutes; });
    const week = Object.entries(by).sort((a, b) => b[1] - a[1]);
    if (week.length) L.push(`Focus/study time: today ${fmtMins(studyOn(today))}; this week ${week.map(([k, m]) => `${k} ${fmtMins(m)}`).join(', ')}`);
    const notes = S.notes.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated).slice(0, 15);
    if (notes.length) {
      L.push('Her notes (newest first):');
      notes.forEach((n) => { const c = n.course && courseById(n.course); L.push(`- ${noteTitle(n)}${c ? ` [${c.name}]` : ''}: ${String(n.body || '').replace(/\s+/g, ' ').slice(0, 220)}`); });
    }
    const sp = (S.specials || []).map((x) => ({ x, d: specialNext(x) })).filter((o) => o.d).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 10);
    if (sp.length) { L.push('Special days:'); sp.forEach(({ x, d }) => L.push(`- ${day(d)} ${x.title}${x.yearly ? ' (every year)' : ''}`)); }
    return L.join('\n').slice(0, 11500);
  }
  // The next date a special day falls on, from today (or from the given day); yearly ones roll over to next year.
  function specialNext(x, from) {
    const today = from || ymd();
    if (!isYmd(x.date)) return null;
    if (!x.yearly) return x.date >= today ? x.date : null;
    const md = x.date.slice(5), y = Number(today.slice(0, 4));
    const fix = (yy) => (md === '02-29' && !(yy % 4 === 0 && (yy % 100 !== 0 || yy % 400 === 0)) ? `${yy}-02-28` : `${yy}-${md}`);
    return fix(y) >= today ? fix(y) : fix(y + 1);
  }
  function aiNow() {
    const d = new Date();
    return `${ymd(d)} ${wdLong(d.getDay())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* applying what the assistant suggests: every field is checked again, then saved with a way back */
  const aiCourse = (name) => S.courses.find((c) => sameText(c.name, name));
  const isEmoji = (s) => /\p{Extended_Pictographic}/u.test(s) && !/[A-Za-z0-9]/.test(s);
  function applyAiAction(a) {
    if (!a || typeof a !== 'object') return null;
    const today = ymd(), short = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
    if (a.type === 'task') {
      const title = clipTxt(a.title, 120);
      if (!title) return null;
      const date = isYmd(a.date) ? a.date : today, time = isHm(a.time) ? a.time : '';
      if (S.tasks.some((x) => !x.done && x.date === date && sameText(x.title, title))) return null; // already there
      const id = uid();
      S.tasks.push({ id, title, date, time, priority: a.important ? 2 : 1, remind: !!time, done: false, sub: [] });
      return { k: 'task', id, icon: '✏️', label: `${title} · ${relDay(date)}${time ? ' ' + time : ''}` };
    }
    if (a.type === 'exam') {
      const subject = clipTxt(a.subject, 40);
      if (!subject || !isYmd(a.date)) return null;
      const c = aiCourse(subject), kind = EXAM_KINDS.includes(a.kind) ? a.kind : 'other';
      if (S.exams.some((x) => x.date === a.date && x.kind === kind && sameText(x.subject, c ? c.name : subject))) return null;
      const e = { id: uid(), subject: c ? c.name : subject, kind, date: a.date, time: isHm(a.time) ? a.time : '', place: clipTxt(a.place, 40), note: clipTxt(a.note, 120),
        remind: true, grade: '', weight: DEFAULT_WEIGHT[kind] || 0, topics: [] };
      S.exams.push(e);
      return { k: 'exam', id: e.id, icon: isHandIn(e) ? '📌' : '📅', label: `${examTitle(e)} · ${short(e.date)}${e.time ? ' ' + e.time : ''}` };
    }
    if (a.type === 'note') {
      const title = clipTxt(a.title, 80), body = clipTxt(a.body, 5000);
      if (!title && !body) return null;
      const c = a.course ? aiCourse(a.course) : null;
      const n = { id: uid(), title, body, color: '', pinned: false, course: c ? c.id : '', created: Date.now(), updated: Date.now() };
      S.notes.unshift(n);
      return { k: 'note', id: n.id, icon: '📝', label: noteTitle(n) };
    }
    if (a.type === 'grade') {
      const v = Number(a.grade), subject = clipTxt(a.subject, 40);
      if (!subject || !Number.isFinite(v) || v < 0 || v > 100) return null;
      const c = aiCourse(subject), kind = EXAM_KINDS.includes(a.kind) ? a.kind : 'other';
      const txt = (Math.round(v * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 });
      // the latest exam of that kind without a grade, else the latest one, else a new record for today
      const list = S.exams.filter((e) => sameText(e.subject, subject) && e.kind === kind).sort((x, y) => (x.date < y.date ? 1 : -1));
      let e = list.find((x) => x.date <= today && scoreOf(x) == null) || list.find((x) => x.date <= today) || list.find((x) => scoreOf(x) == null);
      const rec = { k: 'grade', icon: '📊', created: !e, prev: e ? e.grade || '' : '' };
      if (e) e.grade = txt;
      else { e = { id: uid(), subject: c ? c.name : subject, kind, date: today, time: '', place: '', note: '', remind: false, grade: txt, weight: DEFAULT_WEIGHT[kind] || 0, topics: [] }; S.exams.push(e); }
      return { ...rec, id: e.id, label: `${examTitle(e)} · ${txt}` };
    }
    if (a.type === 'habit') {
      const name = clipTxt(a.name, 40);
      if (!name || S.habits.some((x) => sameText(x.name, name))) return null;
      const days = Array.isArray(a.days) ? [...new Set(a.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
      const target = clamp(Math.round(Number(a.target) || 1), 1, 30);
      const emoji = isEmoji(clipTxt(a.emoji, 12)) ? clipTxt(a.emoji, 12) : '⭐';
      const h = { id: uid(), name, emoji, routine: ROUTINES.includes(a.routine) ? a.routine : 'any', days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
        log: {}, created: today, minutes: 0, target, unit: target > 1 ? clipTxt(a.unit, 20) : '' };
      S.habits.push(h);
      return { k: 'habit', id: h.id, icon: h.emoji, label: name };
    }
    if (a.type === 'special') {
      const title = clipTxt(a.title, 60);
      if (!title || !isYmd(a.date) || S.specials.some((x) => x.date === a.date && sameText(x.title, title))) return null;
      const x = { id: uid(), title, date: a.date, yearly: !!a.yearly, emoji: specialEmojiFor(title), created: Date.now() };
      S.specials.push(x);
      return { k: 'special', id: x.id, icon: x.emoji, label: `${title} · ${short(specialNext(x) || x.date)}` };
    }
    return null;
  }
  function undoAiAction(r) {
    const drop = (k) => { S[k] = S[k].filter((x) => x.id !== r.id); };
    if (r.k === 'task') drop('tasks');
    else if (r.k === 'exam') drop('exams');
    else if (r.k === 'note') drop('notes');
    else if (r.k === 'habit') drop('habits');
    else if (r.k === 'special') drop('specials');
    else if (r.k === 'grade') {
      if (r.created) drop('exams');
      else { const e = S.exams.find((x) => x.id === r.id); if (e) e.grade = r.prev || ''; }
    }
    r.undone = true;
  }
  // A chip's thing may have been deleted by hand since: then there's nothing to undo.
  function aiActAlive(r) {
    const k = { task: 'tasks', exam: 'exams', note: 'notes', habit: 'habits', special: 'specials', grade: 'exams' }[r.k];
    return !!k && S[k].some((x) => x.id === r.id);
  }

  /* the chat in the + sheet */
  function aiChatHtml() {
    const chat = S.aiChat.slice(-8);
    if (!chat.length) {
      const ex = [t('aiEx1'), t('aiEx2'), t('aiEx3'), t('aiEx4')];
      return `<div class="bub bot">${te('aiHello')}</div>
        <div class="ai-ex">${ex.map((x) => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <p class="tiny ai-privacy">🔒 ${te('aiPrivacy', { from: fromName() })}</p>`;
    }
    return chat.map((m) => {
      const acts = (m.acts || []).map((r, i) => {
        const alive = !r.undone && aiActAlive(r);
        return `<div class="ai-act ${alive ? '' : 'off'}"><span class="grow ai-lbl">${esc(r.icon)} <b>${t('aiKind_' + r.k)}</b> · ${esc(r.label)}</span>
          ${alive ? `<button type="button" class="ai-undo" data-m="${m.id}" data-i="${i}">${t('undo')}</button>` : `<span class="tiny">${r.undone ? t('aiUndone') : ''}</span>`}</div>`;
      }).join('');
      const bot = m.err ? `<div class="bub bot err">${esc(t('aiErr_' + m.err, { from: fromName() }))}${m.err === 'net' || m.err === 'busy' ? ` <button type="button" class="ai-retry" data-m="${m.id}">${t('aiRetry')}</button>` : ''}</div>`
        : m.a == null ? `<div class="bub bot typing" aria-label="${t('aiThinking')}"><i></i><i></i><i></i></div>` : `<div class="bub bot">${esc(m.a)}</div>`;
      return `<div class="bub me">${esc(m.q)}</div>${bot}${acts ? `<div class="ai-acts">${acts}</div>` : ''}`;
    }).join('');
  }
  function aiRefresh() {
    const box = $('#aichat');
    if (!box) return;
    box.innerHTML = aiChatHtml();
    box.scrollTop = box.scrollHeight;
  }
  function assistantSheet(carry) {
    openModal(`${qaModes('ai')}
      <div class="ai-chat mt" id="aichat" aria-live="polite">${aiChatHtml()}</div>
      <div class="ai-input">
        <textarea class="inp ai-box" id="aitext" rows="1" maxlength="1500" enterkeyhint="send" placeholder="${t('aiPh')}" aria-label="${t('aiPh')}" autofocus>${esc(carry || '')}</textarea>
        <button type="button" class="btn ai-send" id="aisend" aria-label="${t('aiSend')}">➤</button>
      </div>`, (el) => {
      const box = $('#aichat', el), inp = $('#aitext', el);
      box.scrollTop = box.scrollHeight;
      bindQaModes(el, () => inp.value);
      const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; };
      inp.addEventListener('input', grow);
      const send = () => {
        const q = inp.value.trim();
        if (!q || aiBusy.on) return;
        inp.value = ''; grow();
        aiAsk(q);
      };
      $('#aisend', el).addEventListener('click', send);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      box.addEventListener('click', (e) => {
        const ex = e.target.closest('[data-ex]');
        if (ex) { inp.value = ex.dataset.ex; grow(); inp.focus(); return; }
        const un = e.target.closest('.ai-undo');
        if (un) {
          const m = S.aiChat.find((x) => x.id === un.dataset.m), r = m && m.acts[Number(un.dataset.i)];
          if (r) { undoAiAction(r); save(); aiRefresh(); sfx.tick(); renderAfterModal = true; }
          return;
        }
        const re = e.target.closest('.ai-retry');
        if (re && !aiBusy.on) {
          const m = S.aiChat.find((x) => x.id === re.dataset.m);
          if (m) { S.aiChat = S.aiChat.filter((x) => x !== m); aiAsk(m.q); }
        }
      });
      grow();
      return () => { if (S.aiChat.some((m) => (m.acts || []).length)) renderAfterModal = true; };
    }, { label: t('qaAi') });
  }
  async function aiAsk(q) {
    const m = { id: uid(), q: q.slice(0, 1500), a: null, acts: [], at: Date.now() };
    // the last few exchanges of the past half hour, so "and tomorrow?" makes sense
    const recent = S.aiChat.filter((x) => x.a && !x.err && Date.now() - x.at < 30 * 60 * 1000).slice(-3).map((x) => ({ q: x.q, a: x.a }));
    S.aiChat.push(m);
    if (S.aiChat.length > AI_MAX_CHAT) S.aiChat = S.aiChat.slice(-AI_MAX_CHAT);
    aiRefresh();
    const space = localStorage.getItem('bloom-space') || '';
    let err = '';
    if (!navigator.onLine) err = 'net';
    else if (!space) err = 'not_paired';
    if (!err) {
      aiBusy.on = true;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 75000);
      try {
        const r = await fetch(aiUrl(), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
          body: JSON.stringify({ space, lang: S.settings.lang, message: m.q, context: aiContext(), now: aiNow(), recent }),
        });
        const data = await r.json().catch(() => ({}));
        if (data && typeof data.reply === 'string' && !data.error) {
          m.a = data.reply.slice(0, 6000) || '✓';
          m.acts = (Array.isArray(data.actions) ? data.actions : []).slice(0, 12).map(applyAiAction).filter(Boolean);
          if (m.acts.length) { sfx.pop(); haptic(12); checkRewards(); } else sfx.tick();
        } else err = ['not_paired', 'not_ready', 'busy', 'refusal', 'too_long'].includes(data && data.error) ? data.error : 'failed';
      } catch (e) {
        err = 'net';
      } finally {
        clearTimeout(timer);
        aiBusy.on = false;
      }
    }
    if (err) { m.err = err; m.a = ''; }
    save();
    aiRefresh();
    if (!$('#aichat') && (m.acts.length || err)) { render(); if (m.acts.length) toast(t('aiSavedN', { n: m.acts.length })); }
  }
  /* ---------- encrypted cloud backup ----------
     Her data is encrypted on the phone with a key made from her backup code before it leaves the device.
     The server (and Yağız) only ever see an unreadable blob. Without the code nobody can restore it. */
  const B64 = {
    enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
    dec(b) { return Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); },
  };
  const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newBackupCode() {
    const r = crypto.getRandomValues(new Uint8Array(12));
    const s = Array.from(r, (b) => CODE_ABC[b & 31]).join('');
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
  }
  const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fmtCode = (c) => { const n = normCode(c); return n.length === 12 ? `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}` : n; };
  async function backupKeys(code) {
    const enc = new TextEncoder();
    const n = normCode(code);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('bloom-id:' + n)));
    const id = Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
    const base = await crypto.subtle.importKey('raw', enc.encode(n), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('bloom-backup-v1'), iterations: 150000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { id, key };
  }
  async function gzip(u8, compress) {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([u8]).stream().pipeThrough(compress ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function encryptState(code, state) {
    const { id, key } = await backupKeys(code);
    let data = new TextEncoder().encode(JSON.stringify(state));
    let z = 0;
    const c = await gzip(data, true).catch(() => null);
    if (c) { data = c; z = 1; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
    return { id, doc: { v: 1, iv: B64.enc(iv), data: B64.enc(ct), at: Date.now(), z } };
  }
  async function decryptDoc(code, doc) {
    const { key } = await backupKeys(code);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B64.dec(doc.iv) }, key, B64.dec(doc.data)));
    const raw = doc.z ? await gzip(pt, false) : pt;
    return JSON.parse(new TextDecoder().decode(raw));
  }
  function backupErrText(code) {
    if (code === 'permission-denied') return t('backupErrRules');
    if (code === 'unavailable' || code === 'offline' || code === 'deadline-exceeded') return t('backupErrNet');
    if (code === 'not-found') return t('backupNotFound');
    if (code === 'OperationError' || code === 'bad-code') return t('backupBadCode');
    return t('backupErrGeneric', { c: code });
  }
  let backupTimer = null, backupBusy = false;
  function scheduleBackup(soon) {
    if (!S.backup || !S.backup.on || !S.backup.code) return;
    clearTimeout(backupTimer);
    backupTimer = setTimeout(() => runBackup(false), soon ? 300 : 10000);
  }
  function quietSave() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* storage full */ } }
  function showBackupStatus() {
    if (ui.tab !== 'me' || ui.me !== 'settings') return;
    if (modalOpen) { renderAfterModal = true; return; }
    const a = document.activeElement;
    if (a && a.matches && a.matches('input, textarea')) return; // don't disturb typing
    render();
  }
  async function runBackup(manual) {
    const R = window.BLOOM_REMOTE;
    if (!R || !R.backupPut || !S.backup.on || !S.backup.code) { if (manual) toast(t('backupUnavailable')); return false; }
    if (backupBusy) { scheduleBackup(); return false; }
    if (navigator.onLine === false) { if (manual) toast(t('backupErrNet')); return false; }
    backupBusy = true;
    try {
      await syncOnce(manual);
      S.backup.err = null;
      quietSave();
      if (manual) toast(t('backupDone'));
      return true;
    } catch (e) {
      S.backup.err = (e && (e.code || e.name)) || 'error';
      quietSave();
      if (manual) toast(backupErrText(S.backup.err));
      return false;
    } finally {
      backupBusy = false;
      showBackupStatus();
    }
  }
  function backupToggle() {
    if (S.backup.on) { S.backup.on = false; S.backup.err = null; save(); render(); return; }
    if (!window.crypto || !crypto.subtle) { toast(t('backupUnavailable')); return; }
    if (!S.backup.code) S.backup.code = newBackupCode();
    S.backup.on = true;
    save(); render();
    runBackup(true);
    openModal(`<div class="center" style="font-size:44px" aria-hidden="true">🔐</div>
      <h3 class="center">${t('backupCodeT')}</h3>
      <div class="codebox big"><b>${esc(S.backup.code)}</b></div>
      <p class="small">${t('backupCodeLong')}</p>
      <div class="actions"><button class="btn soft" data-act="copycode">${t('copy')}</button><button class="btn" data-act="close">${t('notedIt')}</button></div>`, null, { label: t('backupCodeT') });
  }
  function restoreSheet() {
    openModal(`<h3>☁️ ${t('restoreFromCode')}</h3>
      <p class="small">${t('restoreDesc')}</p>
      <label class="f" for="rcode">${t('backupCode')}</label>
      <input class="inp big code-inp" id="rcode" maxlength="20" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" autofocus>
      <div class="err" id="rerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="rgo">${t('restoreBtn')}</button></div>`, (el) => {
      const inp = $('#rcode', el), err = $('#rerr', el), btn = $('#rgo', el);
      inp.addEventListener('input', () => { err.textContent = ''; });
      btn.addEventListener('click', async () => {
        const code = fmtCode(inp.value);
        if (normCode(code).length !== 12) { err.textContent = t('backupBadCode'); inp.focus(); return; }
        const R = window.BLOOM_REMOTE;
        if (!R || !R.backupGet) { err.textContent = t('backupUnavailable'); return; }
        btn.disabled = true; btn.textContent = t('loading');
        try {
          const { id } = await backupKeys(code);
          const doc = await R.backupGet(id);
          if (!doc) throw Object.assign(new Error('nf'), { code: 'not-found' });
          let data;
          try { data = await decryptDoc(code, doc); } catch (e) { throw Object.assign(new Error('bad'), { code: 'bad-code' }); }
          const when = new Date(doc.at).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
          const hasMine = S.onboarded && (S.habits.length || S.tasks.length || S.study.length || S.notes.length || S.exams.length);
          const linkTo = (mode) => {
            closeModal();
            const mine = syncable(S);
            const keepTheme = {};
            LOCAL_SETTINGS.forEach((k) => { keepTheme[k] = S.settings[k]; });
            const remote = syncable(data);
            S = migrate(mode === 'merge' ? mergeStates(null, mine, remote) : remote);
            Object.assign(S.settings, keepTheme);
            S.backup = { on: true, code, lastAt: doc.at, err: null };
            S.onboarded = true;
            syncResetTo(remote);
            save(); applyTheme(); go('today'); toast(t(mode === 'merge' ? 'syncLinked' : 'restored'));
            if (mode === 'merge') scheduleBackup(true);
          };
          if (!hasMine) { linkTo('replace'); return; }
          openModal(`<div class="center" style="font-size:44px" aria-hidden="true">🔗</div>
            <h3 class="center">${t('syncFoundT')}</h3>
            <p class="small center">${t('syncFoundBody', { t: when })}</p>
            <div class="stack mt-s"><button class="btn" id="lmerge">${t('syncMerge')}</button>
            <button class="btn soft" id="lrepl">${t('syncReplace')}</button>
            <button class="btn ghost" data-act="close">${t('cancel')}</button></div>`, (m) => {
            $('#lmerge', m).addEventListener('click', () => linkTo('merge'));
            $('#lrepl', m).addEventListener('click', () => linkTo('replace'));
          }, { label: t('syncFoundT') });
        } catch (e) {
          err.textContent = backupErrText((e && (e.code || e.name)) || 'error');
          btn.disabled = false; btn.textContent = t('restoreBtn');
        }
      });
    }, { label: t('restoreFromCode') });
  }

  /* ---------- sample data so the beta can be tried right away ---------- */
  function loadDemo() {
    const today = ymd(), d = (n) => addDays(today, n), mon = mondayOf(today);
    const keep = { lang: S.settings.lang, theme: S.settings.theme };
    S = defaults();
    setBase(null);
    Object.assign(S.settings, keep, { name: 'Dilara', pet: 'bunny', petName: 'Pamuk' });
    S.onboarded = true;
    const C = (name, color, room, teacher, slots, limit, goal) => {
      const id = uid();
      S.courses.push({ id, name, color, room, teacher, limit, goal });
      slots.forEach(([day, start, end]) => S.slots.push({ id: uid(), course: id, day, start, end }));
      return id;
    };
    C('Matematik', COURSE_COLORS[0], 'B204', 'Ayşe Hoca', [[1, '09:00', '10:30'], [3, '09:00', '10:30'], [5, '13:00', '14:30']], 4, 240);
    C('Fizik', COURSE_COLORS[4], 'Lab 2', '', [[1, '11:00', '12:30'], [4, '10:00', '11:30']], 4, 120);
    C('Kimya', COURSE_COLORS[2], 'C101', '', [[2, '09:30', '11:00'], [4, '14:00', '15:30']], 3, 90);
    C('Edebiyat', COURSE_COLORS[1], 'A12', '', [[2, '13:00', '14:30'], [5, '09:00', '10:30']], 0, 0);
    C('İngilizce', COURSE_COLORS[3], 'Online', '', [[3, '14:00', '15:00']], 0, 60);
    const [mat, fiz, kim] = S.courses;
    const X = (subject, kind, date, extra) => S.exams.push({ id: uid(), subject, kind, date, time: '', place: '', note: '', remind: true, grade: '', weight: 0, topics: [], ...extra });
    X(mat.name, 'midterm', d(3), { time: '10:00', place: 'B204', note: 'Türev ve integral', weight: 40, studyGoal: 360, planFrom: d(-5),
      topics: [{ id: uid(), t: 'Türev', done: true }, { id: uid(), t: 'İntegral', done: false }, { id: uid(), t: 'Limit', done: false }] });
    X(mat.name, 'final', d(38), { weight: 60 });
    X(fiz.name, 'hw', d(1), { time: '23:59', note: 'Lab raporu' });
    X(fiz.name, 'midterm', d(-20), { grade: '58', weight: 40 });
    X(fiz.name, 'final', d(31), { weight: 60 });
    X(fiz.name, 'quiz', d(9), { time: '11:00', place: 'Lab 2' });
    X('İngilizce', 'pres', d(6));
    X(kim.name, 'midterm', d(-18), { grade: '74', weight: 40 });
    X(kim.name, 'final', d(24), { weight: 60 });
    X('Edebiyat', 'quiz', d(-6), { time: '09:00', place: 'A12', grade: '92' });
    const N = (title, body, extra) => S.notes.push({ id: uid(), title, body, color: '', pinned: false, course: '', created: Date.now(), updated: Date.now(), ...extra });
    N('Kitap listesi', 'Küçük Prens\nSimyacı\nKürk Mantolu Madonna', { color: 'lav', pinned: true, course: S.courses[3].id });
    N('Fizik formülleri', 'F = m·a\nv = x / t\nE = m·c²', { course: fiz.id, updated: Date.now() - 86400000 });
    N('Doğum günü fikirleri', 'kolye? fotoğraf albümü?', { color: 'pink', updated: Date.now() - 3 * 86400000 });
    for (let i = 1; i <= 10; i++) { const dd = d(-i); classesOn(dd).forEach((c) => { S.att[attKey(dd, c.id)] = i === 4 && c.c.name === 'Fizik' ? 'n' : 'y'; }); }
    const H = (name, emoji, routine, extra) => { const h = { id: uid(), name, emoji, routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: d(-14), minutes: 0, target: 1, ...extra }; S.habits.push(h); return h; };
    const water = H('Su iç', '💧', 'any', { target: 8, unit: 'bardak' });
    const stretch = H('5 dakika esne', '🧘‍♀️', 'morning', { minutes: 5 });
    const bed = H('Yatağını topla', '🛏️', 'morning');
    const read = H('10 sayfa kitap oku', '📖', 'evening');
    const skin = H('Cilt bakımı', '🧴', 'evening');
    for (let i = 1; i <= 12; i++) { [water, stretch, bed, read, skin].forEach((h, k) => { if ((i + k) % 5 !== 0 || i < 5) h.log[d(-i)] = true; }); }
    water.cnt = { [today]: 5 };
    stretch.log[today] = true;
    S.tasks.push({ id: uid(), title: 'Matematik ödevini bitir', date: today, time: '16:30', priority: 2, remind: true, done: false, sub: [{ id: uid(), t: 'Türev soruları', done: true }, { id: uid(), t: 'İntegral soruları', done: false }, { id: uid(), t: 'Kontrol et', done: false }] });
    S.tasks.push({ id: uid(), title: 'Kütüphaneden kitabı al', date: today, time: '', priority: 1, remind: false, done: false, sub: [] });
    S.tasks.push({ id: uid(), title: 'Annemi ara', date: today, time: '20:00', priority: 1, remind: true, done: true, sub: [] });
    S.tasks.push({ id: uid(), title: 'Fizik notlarını temize çek', date: d(-1), time: '', priority: 1, remind: false, done: false, sub: [] });
    S.tasks.push({ id: uid(), title: 'Kimya lab raporu', date: d(2), time: '', priority: 2, remind: false, done: false, sub: [] });
    S.recurring.push({ id: uid(), title: 'Yarının çantasını hazırla', time: '21:30', priority: 1, remind: true, days: [0, 1, 2, 3, 4], start: d(-10), done: {}, skip: {} });
    for (let i = 0; i < 7; i++) {
      const dd = addDays(mon, i);
      if (dd > today) break;
      [['Matematik', 25], ['Fizik', 50], ['Kimya', 25], ['Matematik', 90]].slice(0, (i % 3) + 1).forEach(([s, m], k) => S.study.push({ date: dd, minutes: m, subject: s, full: k !== 2, at: Date.now() }));
    }
    for (let i = 1; i <= 9; i++) S.journal[d(-i)] = { mood: [4, 3, 3, 2, 4, 3, 1, 3, 4][i - 1], text: '', g: [] };
    S.inbox.push({ id: 'demo-note', text: 'Sınavına çok iyi hazırlanıyorsun, seninle gurur duyuyorum 💕', from: fromName(), at: Date.now() - 3600000, date: today });
    S.surprises.push({ id: 'demo-gift', text: 'Bu hafta çok çalıştın. Cumartesi en sevdiğin kafeye gidiyoruz ☕🍰', from: fromName(), at: Date.now(), cond: { k: 'focus', n: 3, date: today }, base: { focus: fullSessions() - 1, tasks: 0 }, opened: null, notified: false });
    S.challenges.push({ id: (CONTENT.challenges[0] || {}).id || 'water', start: d(-4), log: { [d(-4)]: true, [d(-3)]: true, [d(-2)]: true, [d(-1)]: true } });
    S.coinsSpent = 0;
    S.owned = ['cap'];
    S.equip = { head: 'bow', face: null, neck: null, room: 'pink' };
    S.badgesSeen = null;
    checkRewards(true);
    ui.date = today;
    save();
  }
  /* ---------- sync between her devices (phone + tablet) ----------
     Built on the encrypted backup: every device that has the same backup code reads the latest
     encrypted copy, merges it with its own data and writes the result back. The server still only
     sees ciphertext. The merge is three-way against the copy this device last synced ("base"), so
     an edit on one device and a different edit on the other both survive, and a delete on one side
     only wins when the other side didn't touch that thing. */
  const SYNC_BASE_KEY = STORE_KEY + '-syncbase';
  // Kept per device: never sent, never overwritten by the other device.
  const LOCAL_KEYS = ['backup', 'timer', 'notified', 'petJoyAt'];
  const LOCAL_SETTINGS = ['lang', 'theme', 'sfx', 'haptics', 'ambient'];
  // Running totals: both devices' additions count.
  const COUNTERS = ['coinsSpent', 'coinsBonus', 'chCheckins'];
  const SYNC_EVERY = 30000;

  function syncable(s) {
    const o = JSON.parse(JSON.stringify(s));
    LOCAL_KEYS.forEach((k) => { delete o[k]; });
    if (o.settings) LOCAL_SETTINGS.forEach((k) => { delete o.settings[k]; });
    return o;
  }
  function loadBase() { try { return JSON.parse(localStorage.getItem(SYNC_BASE_KEY) || 'null'); } catch (e) { return null; } }
  function setBase(o) { try { if (o) localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_BASE_KEY); } catch (e) { /* full */ } }

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  // Items in lists are matched by id; things without an id (study sessions, chat lines) by their content.
  const itemKey = (x) => (isObj(x) && x.id != null ? 'i:' + x.id : 'j:' + JSON.stringify(x));

  function merge3(b, l, r) {
    if (same(l, r)) return l;
    if (b !== undefined && same(b, l)) return r;
    if (b !== undefined && same(b, r)) return l;
    if (isObj(l) && isObj(r)) return mergeObj(isObj(b) ? b : undefined, l, r);
    if (Array.isArray(l) && Array.isArray(r)) return mergeArr(Array.isArray(b) ? b : undefined, l, r);
    return l; // both changed the same simple value: this device wins
  }
  // keep a key/item that only one side has unless the other side deleted it and this side left it alone
  function keepOne(hasBase, baseV, v) { return !hasBase || !same(baseV, v); }
  function mergeObj(b, l, r) {
    const out = {};
    const keys = [...new Set([...Object.keys(l), ...Object.keys(r)])];
    keys.forEach((k) => {
      const inL = k in l, inR = k in r, inB = !!b && k in b;
      if (inL && inR) out[k] = merge3(inB ? b[k] : undefined, l[k], r[k]);
      else if (inL) { if (keepOne(inB, inB && b[k], l[k])) out[k] = l[k]; }
      else if (keepOne(inB, inB && b[k], r[k])) out[k] = r[k];
    });
    return out;
  }
  function mergeArr(b, l, r) {
    const idx = (a) => { const m = new Map(); (a || []).forEach((x) => m.set(itemKey(x), x)); return m; };
    const B = b ? idx(b) : null, Lm = idx(l), Rm = idx(r);
    const out = [];
    const take = (k, inL, inR) => {
      const inB = !!B && B.has(k);
      if (inL && inR) out.push(merge3(inB ? B.get(k) : undefined, Lm.get(k), Rm.get(k)));
      else if (inL) { if (keepOne(inB, inB && B.get(k), Lm.get(k))) out.push(Lm.get(k)); }
      else if (keepOne(inB, inB && B.get(k), Rm.get(k))) out.push(Rm.get(k));
    };
    Lm.forEach((_, k) => take(k, true, Rm.has(k)));
    Rm.forEach((_, k) => { if (!Lm.has(k)) take(k, false, true); });
    return out;
  }
  function mergeStates(base, local, remote) {
    const m = merge3(base || undefined, local, remote);
    COUNTERS.forEach((k) => {
      const l = Number(local[k]) || 0, r = Number(remote[k]) || 0;
      m[k] = base ? Math.max(0, l + r - (Number(base[k]) || 0)) : Math.max(l, r);
    });
    return m;
  }

  // Put a merged copy in place, keeping this device's own keys.
  function applySynced(data) {
    const keep = {};
    LOCAL_KEYS.forEach((k) => { keep[k] = S[k]; });
    const ks = {};
    LOCAL_SETTINGS.forEach((k) => { ks[k] = S.settings[k]; });
    S = migrate(data);
    Object.assign(S, keep);
    Object.assign(S.settings, ks);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* full */ }
    scheduleTogether();
    if (IS_NATIVE) planNative();
  }
  // Don't swap the data out from under an open sheet or a half-typed field.
  function canApply() {
    if (modalOpen) return false;
    const a = document.activeElement;
    return !(a && a.matches && a.matches('input, textarea, select'));
  }

  let syncForce = false, syncPollTimer = null;
  // Pull the latest copy, merge it in, and write back if this device has something new.
  // Returns true when everything is in sync.
  async function syncOnce(manual) {
    const R = window.BLOOM_REMOTE;
    const code = S.backup.code;
    const { id } = await backupKeys(code);
    const doc = syncForce ? null : await R.backupGet(id);
    if (S.backup.code !== code || !S.backup.on) return false;
    let base = loadBase();
    if (doc && doc.at !== S.backup.lastAt) {
      // another device wrote since we last synced
      let remote;
      try { remote = syncable(await decryptDoc(code, doc)); } catch (e) { throw Object.assign(new Error('bad'), { code: 'bad-code' }); }
      if (!canApply()) { if (manual) toast(t('syncLater')); syncSoon(4000); return false; }
      const merged = mergeStates(base, syncable(S), remote);
      applySynced(merged);
      S.backup.lastAt = doc.at;
      base = remote;
      setBase(remote);
      ui.syncedAt = Date.now();
      syncRender();
    } else if (doc && !base) {
      // first sync on this device since the feature arrived: what's on the server is what we last wrote
      try { base = syncable(await decryptDoc(code, doc)); setBase(base); } catch (e) { /* treat as no base */ }
    }
    const mine = syncable(S);
    if (doc && !syncForce && base && same(base, mine)) return true; // nothing new here
    const { doc: out } = await encryptState(code, mine);
    await R.backupPut(id, out);
    syncForce = false;
    S.backup.lastAt = out.at;
    setBase(mine);
    return true;
  }
  function syncRender() {
    if (!S.onboarded) return;
    if (modalOpen) { renderAfterModal = true; return; }
    render();
  }
  function syncSoon(ms) { if (S.backup.on && S.backup.code) { clearTimeout(backupTimer); backupTimer = setTimeout(() => runBackup(false), ms); } }
  function syncPoll() {
    clearInterval(syncPollTimer);
    syncPollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && S.backup.on && S.backup.code && !backupBusy) runBackup(false);
    }, SYNC_EVERY);
  }
  // After a file import or a restore, this device's data is the truth: next sync writes it as-is.
  function syncResetTo(state, lastAt) {
    setBase(state ? syncable(state) : null);
    if (lastAt !== undefined) S.backup.lastAt = lastAt;
  }
  /* ---------- navigation: tabs, sub-pages and the phone's back button ---------- */
  const navStack = []; // pages to return to, one per history entry we added
  let navQueue = [], navWait = null;
  const snap = () => ({ tab: ui.tab, me: ui.me, focusSub: ui.focusSub, fs: ui.fs });
  function flushNav() { const q = navQueue; navQueue = []; q.forEach((fn) => fn()); }
  function histGo(n) {
    if (!n) return;
    ignorePop++;
    clearTimeout(navWait);
    navWait = setTimeout(() => { ignorePop = 0; flushNav(); }, 600); // safety net if the browser never answers
    history.go(n);
  }
  function afterNav(fn) { if (ignorePop > 0) navQueue.push(fn); else fn(); }
  function stopTransient() { stopBreath(); }
  // tab: today | school | focus | growth | me. sub: a sub-page of me/focus, or the segment of school/growth.
  function go(tab, sub) {
    if (modalOpen) { closeModal(); afterNav(() => go(tab, sub)); return; }
    if (ignorePop > 0) { afterNav(() => go(tab, sub)); return; }
    stopTransient();
    const isSub = !!sub && (tab === 'me' || tab === 'focus');
    if (tab === 'school' && sub) ui.schoolSeg = sub;
    if (tab === 'growth' && sub) ui.growthSeg = sub;
    if (tab === 'today' && !isSub) {
      if (navStack.length) { histGo(-navStack.length); navStack.length = 0; }
    } else if (!isSub) {
      if (!navStack.length) { navStack.push(snap()); history.pushState({ bloom: 'page' }, ''); }
      else if (navStack.length > 1) { histGo(-(navStack.length - 1)); navStack.length = 1; }
    } else {
      navStack.push(snap());
      history.pushState({ bloom: 'page' }, '');
    }
    ui.tab = tab;
    ui.me = tab === 'me' && isSub ? sub : null;
    ui.focusSub = tab === 'focus' && isSub ? sub : null;
    ui.fs = false;
    render();
    window.scrollTo(0, 0);
  }
  function openFullscreen() {
    navStack.push(snap());
    history.pushState({ bloom: 'page' }, '');
    ui.fs = true;
    render();
    window.scrollTo(0, 0);
  }
  function goBack() {
    if (navStack.length) history.back();
    else go(ui.tab === 'today' ? 'today' : ui.tab);
  }
  window.addEventListener('popstate', () => {
    if (ignorePop > 0) {
      ignorePop--;
      if (!ignorePop) { clearTimeout(navWait); flushNav(); }
      return;
    }
    if (modalOpen) { closeModal(true); return; }
    const prev = navStack.pop();
    if (!prev) return;
    stopTransient();
    Object.assign(ui, prev);
    render();
    window.scrollTo(0, 0);
  });

  /* ---------- render ---------- */
  function renderTabs() {
    const tabs = [['today', '🌷'], ['school', '🎓'], ['focus', '⏳'], ['growth', '🌱'], ['me', PET_EMOJI[S.settings.pet] || '🐰']];
    const soon = upcomingExams().some((e) => daysBetween(ymd(), e.date) <= 3);
    $('#tabbar').innerHTML = tabs.map(([k, i]) => `<button class="tab ${ui.tab === k ? 'active' : ''}" data-act="tab" data-k="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>
      <span class="ti" aria-hidden="true">${i}${k === 'school' && soon ? '<span class="tdot"></span>' : ''}</span><span class="tl">${t('tab_' + k)}</span></button>`).join('');
  }
  function animatePage(key) {
    if (key === render.key) return;
    render.key = key;
    const v = $('#view');
    v.style.animation = 'none';
    void v.offsetWidth;
    v.style.animation = '';
  }
  function render() {
    document.documentElement.lang = S.settings.lang;
    const v = $('#view');
    if (!S.onboarded) {
      document.body.classList.add('no-tabs');
      $('#tabbar').innerHTML = '';
      v.innerHTML = viewOnboarding();
      animatePage('onb' + onbState().step);
      return;
    }
    document.body.classList.toggle('no-tabs', ui.tab === 'focus' && ui.fs);
    renderTabs();
    if (!(ui.tab === 'me' && ui.me === 'breathe')) stopBreath();
    checkRewards();
    const map = { today: viewToday, school: viewSchool, focus: viewFocus, growth: viewGrowth, me: viewMe };
    v.innerHTML = (map[ui.tab] || viewToday)();
    animatePage([ui.tab, ui.me, ui.focusSub, ui.fs].join('|'));
    if (ui.tab === 'focus') tickTimerUI();
    loop();
    soundSync();
  }

  /* ---------- actions (event delegation) ---------- */
  function cycleAtt(d, id) {
    const k = attKey(d, id), v = S.att[k] || '';
    const next = v === '' ? 'y' : v === 'y' ? 'n' : '';
    if (next) S.att[k] = next; else delete S.att[k];
    save(); render();
    if (next === 'y') { sfx.pop(); haptic(12); checkRewards(); } else sfx.tick();
    // after an absence, say how many are left when the course has a limit and it is getting close
    const slot = S.slots.find((x) => x.id === id), c = slot && courseById(slot.course);
    if (next === 'n' && c && c.limit) {
      const left = c.limit - courseAttendance(c.id).n;
      if (left <= 2) toast(left <= 0 ? t('absOverToast', { c: c.name }) : t('absLeftToast', { c: c.name, n: left }));
    }
  }
  const actions = {
    tab: ({ k }) => {
      if (k === 'today' && ui.tab === 'today') { ui.date = ymd(); render(); window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); return; }
      go(k);
    },
    go: ({ tab, sub }) => go(tab, sub || null),
    back: () => goBack(),
    overlay: (_, el, e) => { if (e.target === el) closeModal(); },
    close: () => closeModal(),
    toastaction: () => { const a = toastAction; toastAction = null; $('#toast').classList.remove('show'); if (a && a.fn) a.fn(); },
    hint: ({ k }) => { S.hints[k] = true; save(); render(); },
    pickday: ({ d }) => { ui.date = d; if (ui.tab !== 'today') go('today'); else render(); },
    shiftday: ({ n }) => { ui.date = addDays(ui.date, Number(n)); render(); },
    calday: ({ d }) => { ui.date = d; go('today'); },
    calmonth: ({ n }) => {
      const m = ui.calMonth || ymd().slice(0, 7);
      const dt = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + Number(n), 1);
      const next = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
      if (next > ymd().slice(0, 7)) return;
      ui.calMonth = next; render();
    },
    quickadd: () => quickAdd(),
    edittask: ({ id }) => taskForm(id),
    toggletask: ({ id }) => toggleTask(id),
    newspecial: () => specialForm(),
    editspecial: ({ id }) => { const sp = S.specials.find((x) => x.id === id); if (sp) specialForm(sp); },
    movetoday: ({ id }) => {
      const x = S.tasks.find((y) => y.id === id); if (!x) return;
      const prev = x.date;
      x.date = ymd(); delete S.notified['t-' + id]; save(); render();
      toast(t('movedTo', { d: t('today') }), { label: t('undo'), fn: () => { x.date = prev; save(); render(); } });
    },
    movealltoday: () => {
      const today = ymd(), list = S.tasks.filter((x) => !x.done && x.date < today), prev = list.map((x) => x.date);
      list.forEach((x) => { x.date = today; delete S.notified['t-' + x.id]; });
      save(); render();
      toast(t('movedN', { n: list.length }), { label: t('undo'), fn: () => { list.forEach((x, i) => { x.date = prev[i]; }); save(); render(); } });
    },
    showdone: () => { ui.showDone = true; render(); },
    att: ({ d, id }) => cycleAtt(d, id),
    togglehabit: ({ id, d }) => toggleHabit(id, d),
    newhabit: () => habitForm(null),
    newhabitfor: ({ r }) => habitForm({ name: '', emoji: '🌸', routine: r, days: [0, 1, 2, 3, 4, 5, 6], minutes: 0, target: 1, _new: true }),
    edithabit: ({ id }) => { const h = S.habits.find((x) => x.id === id); if (h) habitForm(h); },
    routinesettings: () => routineSettings(),
    playroutine: ({ r }) => routinePlayer(r),
    schoolseg: ({ k }) => { ui.schoolSeg = k; render(); },
    growthseg: ({ k }) => { ui.growthSeg = k; render(); },
    newcourse: () => courseForm(null),
    editcourse: ({ id }) => { const c = courseById(id); if (c) courseForm(c); },
    newexam: () => examForm(null),
    editexam: ({ id }) => { const e = S.exams.find((x) => x.id === id); if (e) examForm(e); },
    togglepast: () => { ui.showPastExams = !ui.showPastExams; render(); },
    newnote: () => noteForm(null),
    opennote: ({ id }) => openNote(id),
    notecourse: ({ id }) => { ui.noteCourse = id || ''; render(); },
    examdone: ({ id }) => {
      const e = S.exams.find((x) => x.id === id);
      if (!e) return;
      e.done = !e.done;
      save(); render();
      if (e.done) { sfx.pop(); haptic(12); toast(t('handedInToast', { s: examTitle(e) })); checkRewards(); } else sfx.tick();
    },
    plantopic: ({ e, id }) => {
      const ex = S.exams.find((x) => x.id === e), tp = ex && (ex.topics || []).find((x) => x.id === id);
      if (!tp) return;
      tp.done = true;
      save(); render(); sfx.pop(); haptic(12);
      toast(t('topicDoneToast', { s: tp.t }), { label: t('undo'), fn: () => { tp.done = false; save(); render(); } });
    },
    studystart: ({ id }) => {
      const e = S.exams.find((x) => x.id === id);
      if (!e) return;
      const T = timerState();
      if (!T.running) {
        T.mode = 'focus'; T.subject = e.subject; ui.timerSubject = e.subject;
        T.remaining = modeLen('focus'); T.running = true; T.endsAt = Date.now() + T.remaining * 1000; T.startedAt = Date.now();
        ensureAudio(); askNotif(true); save(); sfx.tick();
      }
      go('focus');
    },
    morningsum: () => {
      S.settings.morning = S.settings.morning === false;
      save(); render();
      if (S.settings.morning) askNotif(true);
    },
    classremind: async () => {
      S.settings.classRemind = !S.settings.classRemind;
      save(); render();
      if (S.settings.classRemind) askNotif(true);
    },
    tmode: ({ m }) => {
      const T = timerState();
      if (T.running) return;
      T.mode = m; T.remaining = modeLen(m); save(); render();
    },
    tstart: () => {
      const T = timerState();
      ensureAudio();
      if (T.running) {
        T.remaining = remainingSec(T); T.running = false; T.endsAt = null;
      } else {
        const inp = $('#tsubject');
        if (inp) { T.subject = inp.value.trim(); ui.timerSubject = T.subject; }
        if (T.remaining <= 0) T.remaining = modeLen(T.mode);
        T.running = true; T.endsAt = Date.now() + T.remaining * 1000;
        if (!T.startedAt) T.startedAt = Date.now();
        askNotif(true);
      }
      save(); render(); sfx.tick();
    },
    treset: () => {
      const T = timerState();
      if (T.mode === 'focus') logStudy(Math.floor((modeLen('focus') - remainingSec(T)) / 60), false);
      T.running = false; T.endsAt = null; T.remaining = modeLen(T.mode); T.startedAt = null;
      save(); render();
    },
    tsubj: ({ s }) => { const T = timerState(); if (T.running) return; T.subject = s; ui.timerSubject = s; save(); render(); },
    tsound: ({ s }) => { S.settings.ambient = s; ensureAudio(); save(); render(); },
    fs: () => openFullscreen(),
    newgoal: () => goalForm(null),
    editgoal: ({ id }) => { const g = S.goals.find((x) => x.id === id); if (g) goalForm(g); },
    togglegoal: ({ id }) => { ui.openGoal = ui.openGoal === id ? null : id; render(); },
    togglems: ({ g, id }) => {
      const goal = S.goals.find((x) => x.id === g), m = goal && goal.milestones.find((x) => x.id === id);
      if (!m) return;
      m.done = !m.done; save(); render();
      if (m.done) { if (goalPct(goal) === 100) { celebrate('big'); toast(t('goalDone')); } else celebrate('small'); checkRewards(); }
    },
    addms: ({ g }) => {
      const goal = S.goals.find((x) => x.id === g), inp = $('#ms-' + g);
      const v = inp && inp.value.trim();
      if (!goal || !v) return;
      goal.milestones.push({ id: uid(), title: v.slice(0, 80), done: false }); save(); render();
      const ni = $('#ms-' + g); if (ni) ni.focus();
    },
    delms: ({ g, id }) => { const goal = S.goals.find((x) => x.id === g); if (!goal) return; goal.milestones = goal.milestones.filter((m) => m.id !== id); save(); render(); },
    letter: ({ id, i }) => openLetter(id, Number(i)),
    startjourney: ({ id }) => startJourney(id),
    leavejourney: () => confirmSheet(t('journeyLeaveQ'), '', t('journeyLeave'), () => { S.journey = null; save(); render(); }),
    chjoin: ({ id }) => { S.challenges = S.challenges.filter((x) => x.id !== id); S.challenges.push({ id, start: ymd(), log: {} }); save(); render(); toast('🥇 ' + chById(id).name[li()]); },
    chleave: ({ id }) => confirmSheet(t('chLeaveQ'), chById(id) ? chById(id).name[li()] : '', t('chLeave'), () => { S.challenges = S.challenges.filter((x) => x.id !== id); save(); render(); }),
    chcheck: ({ id }) => chCheck(id),
    breathmode: ({ m }) => { ui.breath = m; stopBreath(); render(); },
    breathstart: () => startBreath(),
    breathstop: () => { stopBreath(); render(); },
    gift: ({ id }) => openGift(id),
    loveback: ({ id, gift }) => {
      const R = window.BLOOM_REMOTE;
      if (gift) {
        const s = S.surprises.find((x) => x.id === id); if (!s || s.loved) return;
        s.loved = Date.now(); save(); showGiftNote(s);
      } else {
        const n = S.inbox.find((x) => x.id === id); if (!n || n.loved) return;
        n.loved = Date.now(); save(); render();
      }
      confetti(40); sfx.pop(); haptic(15);
      if (R && R.sendHeart && !String(id).startsWith('demo-')) R.sendHeart(id);
    },
    oldnotes: () => olderNotesSheet(),
    opensummary: ({ ws }) => { S.hints['sum-' + ws] = true; ui.sumWs = ws; save(); go('me', 'summary'); },
    sumweek: ({ n }) => { const cur = mondayOf(ymd()); const v = addDays(ui.sumWs || cur, Number(n)); ui.sumWs = v > cur ? cur : v; render(); },
    sharesummary: ({ ws }) => shareSummary(ws),
    petpoke: () => petPoke(),
    petcare: ({ k }) => petCare(k),
    advent: () => adventSheet(),
    shopslot: ({ k }) => { ui.shopSlot = k; render(); },
    shopitem: ({ id }) => shopItem(id),
    pickpet: ({ p }) => {
      const old = S.settings.pet || 'bunny';
      if (!S.settings.petName || S.settings.petName === PET_DEFAULT_NAMES[old]) S.settings.petName = PET_DEFAULT_NAMES[p];
      S.settings.pet = p; save(); render(); sfx.pop();
    },
    mood: ({ i }) => { const d = ymd(); S.journal[d] = { ...(S.journal[d] || { text: '' }), mood: Number(i) }; save(); render(); sfx.pop(); },
    theme: ({ k }) => { S.settings.theme = k; applyTheme(); save(); render(); },
    lang: ({ l }) => { onbCollectIfOpen(); S.settings.lang = l; save(); render(); if (IS_NATIVE) { NATIVE.setChannels(nativeNames()); planNative(true); notesWatch(); } },
    sfx: () => { S.settings.sfx = !S.settings.sfx; save(); if (S.settings.sfx) { ensureAudio(); sfx.pop(); } render(); },
    haptics: () => { S.settings.haptics = !S.settings.haptics; save(); haptic(30); render(); },
    enablenotif: async () => { await askNotif(); render(); },
    testnotif: async () => { if (await askNotif()) notify('Bloom 🌸', t('testBody'), 'bloom-test'); },
    pair: () => {
      const v = (($('#spair') || {}).value || '').trim();
      if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.pair) window.BLOOM_REMOTE.pair(v, applyInbox, applyTogether);
      else if (v) localStorage.setItem('bloom-space', v); else localStorage.removeItem('bloom-space');
      notesWatch();
      render();
      if (v) toast('💌 ' + t('pairedOk', { from: fromName() }));
    },
    backuptoggle: () => backupToggle(),
    backupnow: () => runBackup(true),
    copycode: async () => {
      const c = S.backup.code || '';
      try { if (IS_NATIVE) await NATIVE.copy(c); else await navigator.clipboard.writeText(c); toast(t('copied')); } catch (e) { toast(c); }
    },
    restore: () => restoreSheet(),
    export: () => {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      if (IS_NATIVE) { NATIVE.shareFile(`bloom-yedek-${ymd()}.json`, blob, t('exportData')).catch(() => toast(t('fileShareFail'))); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `bloom-yedek-${ymd()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    reset: () => confirmSheet(t('resetData'), t('resetConfirm'), t('yesReset'), () => {
      const lang = S.settings.lang;
      S = defaults(); S.settings.lang = lang;
      syncResetTo(null);
      ui.date = ymd(); ui.onb = null;
      save(); applyTheme(); go('today');
    }),
    demodata: () => confirmSheet(t('demoData'), t('demoConfirm'), t('demoLoad'), () => { loadDemo(); applyTheme(); go('today'); toast(t('demoLoaded')); }),
    replayonb: () => { ui.onb = null; S.onboarded = false; save(); go('today'); },
    notifsettings: () => { if (IS_NATIVE) NATIVE.openNotifSettings(); },
    exactsettings: () => { if (IS_NATIVE) NATIVE.openExactSettings(); },
    battery: () => { if (IS_NATIVE) NATIVE.askBattery(); },
    addwidget: () => addWidget(),
    update: () => { if (updateReady()) NATIVE.openUrl(updateInfo.url); },
    updatelater: () => { S.hints.updLater = ymd(); save(); render(); },
    checkupdate: () => checkUpdate(true),
    installnow: async () => { if (!deferredInstall) return; deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch (e) { /* dismissed */ } deferredInstall = null; render(); },
    onbnext: () => { onbCollect(); const o = onbState(); o.step = Math.min(ONB_STEPS - 1, o.step + 1); render(); focusFirst(); },
    onbback: () => { onbCollect(); const o = onbState(); o.step = Math.max(0, o.step - 1); render(); },
    onbpet: ({ p }) => {
      onbCollect();
      const o = onbState();
      if (!o.petName || o.petName === PET_DEFAULT_NAMES[o.pet]) o.petName = PET_DEFAULT_NAMES[p];
      o.pet = p; render(); sfx.pop();
    },
    onbfocus: ({ k }) => {
      const o = onbState();
      if (o.focus.includes(k)) o.focus = o.focus.filter((x) => x !== k);
      else if (o.focus.length >= 3) { toast(t('max3')); return; }
      else o.focus.push(k);
      render();
    },
    onbnotif: async () => { await askNotif(); render(); },
    onbfinish: ({ to }) => onbFinish(to),
  };
  function onbCollectIfOpen() { if (!S.onboarded) onbCollect(); }
  function focusFirst() { const el = $('#view input:not([type=time])'); if (el && !('ontouchstart' in window)) el.focus(); }

  let swipeGuard = 0;
  document.addEventListener('click', (e) => {
    if (Date.now() - swipeGuard < 450 && e.target.closest('.swipe')) { e.preventDefault(); e.stopPropagation(); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const fn = actions[el.dataset.act];
    if (!fn) return;
    if (S.settings.sfx || (S.settings.ambient && S.settings.ambient !== 'off')) ensureAudio();
    const data = { ...el.dataset };
    if (ignorePop > 0 && el.dataset.act !== 'toastaction') { navQueue.push(() => fn(data, el, e)); return; }
    fn(data, el, e);
  });
  // Enter/space on things that look like buttons; Enter in one-line fields with a matching action
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute && el.getAttribute('role') === 'button' && el.dataset.act) { e.preventDefault(); el.click(); return; }
    if (e.key === 'Enter' && el.dataset && el.dataset.enter && actions[el.dataset.enter]) { e.preventDefault(); actions[el.dataset.enter]({ ...el.dataset }, el, e); return; }
    if (e.key === 'Enter' && S.onboarded === false && el.id && ['oname', 'opetname'].includes(el.id)) { e.preventDefault(); actions.onbnext(); }
  });

  /* swipe a task: right = done, left = tomorrow (a repeating task skips the day) */
  let sw = null;
  const SWIPE_AT = 90;
  document.addEventListener('pointerdown', (e) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || modalOpen) return;
    const wrap = e.target.closest('.swipe');
    if (!wrap) return;
    sw = { wrap, item: $('.item', wrap), id: wrap.dataset.id, x0: e.clientX, y0: e.clientY, dx: 0, lock: null, pid: e.pointerId, armed: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
    if (!sw.lock) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      sw.lock = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
      if (sw.lock === 'y') { sw = null; return; }
      sw.wrap.classList.add('dragging');
      try { sw.wrap.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
    }
    const w = sw.wrap.offsetWidth;
    sw.dx = dx;
    sw.item.style.transform = `translateX(${clamp(dx, -w, w)}px)`;
    sw.wrap.dataset.dir = dx >= 0 ? 'right' : 'left';
    const armed = Math.abs(dx) >= SWIPE_AT;
    if (armed !== sw.armed) { sw.armed = armed; sw.wrap.classList.toggle('armed', armed); if (armed) haptic(8); }
  });
  function endSwipe(e, cancel) {
    if (!sw || (e && e.pointerId !== sw.pid)) return;
    const s = sw;
    sw = null;
    if (s.lock !== 'x') return;
    swipeGuard = Date.now();
    s.wrap.classList.remove('dragging', 'armed');
    if (!cancel && Math.abs(s.dx) >= SWIPE_AT) {
      const dir = s.dx > 0 ? 1 : -1;
      s.item.style.transform = `translateX(${dir * s.wrap.offsetWidth}px)`;
      if (!S.hints.swipe) S.hints.swipe = true;
      setTimeout(() => { if (dir > 0) toggleTask(s.id, true); else postponeTask(s.id); }, reduceMotion() ? 0 : 170);
    } else s.item.style.transform = '';
  }
  document.addEventListener('pointerup', (e) => endSwipe(e));
  document.addEventListener('pointercancel', (e) => endSwipe(e, true));

  /* fields that save as she types */
  let jTimer = null;
  document.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'jtext') {
      const d = ymd();
      S.journal[d] = { ...(S.journal[d] || { mood: null }), text: e.target.value };
      clearTimeout(jTimer);
      jTimer = setTimeout(() => { save(); const s = $('#jsaved'); if (s) s.textContent = t('saved'); }, 500);
    } else if (/^g[012]$/.test(id)) {
      const d = ymd(), j = (S.journal[d] = { ...(S.journal[d] || { mood: null, text: '' }) });
      j.g = (j.g || ['', '', '']).slice();
      j.g[Number(id[1])] = e.target.value;
      clearTimeout(jTimer);
      jTimer = setTimeout(save, 500);
    } else if (id === 'spet') {
      S.settings.petName = e.target.value.trim() || PET_DEFAULT_NAMES[S.settings.pet] || 'Pamuk'; save();
    } else if (id === 'sname') {
      S.settings.name = e.target.value.trim() || 'Dilara'; save();
    } else if (id === 'tsubject') {
      ui.timerSubject = e.target.value.trim();
    } else if (id === 'nsearch') {
      ui.noteQ = e.target.value;
      const box = $('#notelist');
      if (box) box.innerHTML = notesListHtml();
    }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (['sfocus', 'sshort', 'slong'].includes(id)) {
      const key = { sfocus: 'focus', sshort: 'short', slong: 'long' }[id];
      const max = { focus: 180, short: 60, long: 90 }[key];
      const v = clamp(Math.round(Number(e.target.value) || S.settings[key]), 1, max);
      S.settings[key] = v; e.target.value = v;
      const T = S.timer;
      if (T && !T.running && T.mode === key) T.remaining = modeLen(key);
      save();
    } else if ((id === 'swake' || id === 'ssleep') && isHm(e.target.value)) {
      S.settings[id === 'swake' ? 'wake' : 'sleep'] = e.target.value; save();
    } else if (id === 'importfile' && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!data || !Array.isArray(data.habits) || !Array.isArray(data.tasks)) throw new Error('bad');
          confirmSheet(t('importData'), t('importConfirm'), t('importData'), () => {
            const keepBackup = S.backup;
            S = migrate(data);
            S.backup = keepBackup;
            S.onboarded = true;
            syncForce = true;
            save(); applyTheme(); go('today'); toast(t('imported'));
          });
        } catch (err) { toast(t('importFail')); }
      };
      reader.readAsText(e.target.files[0]);
      e.target.value = '';
    }
  });
  /* ---------- boot ---------- */
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (ui.tab === 'me' && ui.me === 'install') render(); });
  window.addEventListener('online', () => scheduleBackup(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { if (S.backup.on) scheduleBackup(true); return; }
    notesShown();
    if (S.backup.on && S.backup.code) syncSoon(400);
    loop();
    checkReminders();
    syncJourney();
    if (lastDay !== ymd()) slowLoop();
    else if (!modalOpen && !sw && S.onboarded) render();
  });

  if (!IS_NATIVE && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then((r) => { swReg = r; }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'open-tab' && e.data.tab && S.onboarded) go(e.data.tab);
    });
  }
  const params = new URLSearchParams(location.search);
  // Clean the address first, so the pages and sheets opened below don't inherit ?tab=… / ?k=… in their history entries.
  const shared = ['title', 'text', 'url'].map((k) => (params.get(k) || '').trim()).filter((v, i, a) => v && a.indexOf(v) === i).join('\n');
  if (['tab', 'action', 'k', 'title', 'text', 'url'].some((k) => params.has(k))) history.replaceState(history.state, '', location.pathname);
  if (params.get('k')) {
    localStorage.setItem('bloom-space', params.get('k').trim());
    setTimeout(() => toast('💌 ' + t('pairedOk', { from: fromName() })), 900);
  }
  applyTheme();
  petNoteVisit();
  syncPoll();
  syncSoon(1500);
  syncJourney();
  window.BLOOM_APPLY_INBOX = applyInbox;
  window.BLOOM_APPLY_TOGETHER = applyTogether;
  if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.start) { try { window.BLOOM_REMOTE.start(applyInbox, applyTogether); } catch (e) { /* remote unavailable */ } }
  if (S.badgesSeen == null) checkRewards(true);
  quietSave();
  render();
  if (S.onboarded) {
    const tab = params.get('tab');
    if (tab && ['school', 'focus', 'growth', 'me'].includes(tab)) go(tab);
    else if (tab === 'timer' || (S.timer && S.timer.running)) go('focus');
    if (params.get('action') === 'newtask') quickAdd('task');
    else if (shared) quickAdd(null, shared.slice(0, 2000));
  }
  if (IS_NATIVE) {
    // Android app: reminders are scheduled with the phone, the widget gets fresh data, taps open the right tab.
    NATIVE.setChannels(nativeNames());
    NATIVE.onAction(nativeAction);
    NATIVE.onResume(() => { nativeHidden = false; notesShown(); syncSoon(600); applyNativeActions(); refreshNativeState().then(() => planNative(true)); setTimeout(() => checkUpdate(false), 1500); });
    NATIVE.onPause(() => { nativeHidden = true; planNative(true); if (S.backup.on) scheduleBackup(true); });
    notesWatch();
    applyNativeActions();
    refreshNativeState().then(() => planNative(true));
    setTimeout(() => checkUpdate(false), 4000);
  }
  loop();
  checkReminders();
  setInterval(loop, 1000);
  setInterval(slowLoop, 20000);
  if (IS_BETA) window.__bloomTest = { parseQuick, state: () => S, weekStats, encryptState, decryptDoc, newBackupCode, applyInbox, applyTogether, pushTogether, surpriseProgress, save, runBackup, mergeStates };
})();
