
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
