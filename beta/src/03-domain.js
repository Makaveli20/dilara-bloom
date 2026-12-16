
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
