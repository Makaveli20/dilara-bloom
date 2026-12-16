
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
  const upcomingExams = () => S.exams.filter((e) => e.date >= ymd()).sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
  const pastExams = () => S.exams.filter((e) => e.date < ymd()).sort((a, b) => (a.date < b.date ? 1 : -1));
  function examUrgency(e) {
    const n = daysBetween(ymd(), e.date);
    return n <= 3 ? 'hot' : n <= 7 ? 'warm' : '';
  }
  function examCountdown(e) {
    const n = daysBetween(ymd(), e.date);
    if (n === 0) return t('examToday');
    if (n === 1) return t('examTomorrow');
    return t('inDays', { n });
  }
  const EXAM_KINDS = ['midterm', 'final', 'quiz', 'mock', 'pres', 'hw', 'other'];
  const kindLabel = (k) => (EXAM_KINDS.includes(k) ? (k === 'other' ? '' : t('kind_' + k)) : String(k || ''));
  const examTitle = (e) => [e.subject, kindLabel(e.kind)].filter(Boolean).join(' · ');
  // All subjects she can pick for the timer, exams or goals: courses first, then subjects she has used.
  function knownSubjects() {
    const list = S.courses.map((c) => c.name);
    S.study.slice().reverse().forEach((x) => { if (x.subject && !list.some((y) => sameText(y, x.subject))) list.push(x.subject); });
    return list.slice(0, 10);
  }
