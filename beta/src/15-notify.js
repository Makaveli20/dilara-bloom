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
