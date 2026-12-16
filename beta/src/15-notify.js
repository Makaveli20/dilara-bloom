  /* ---------- notifications & reminders ---------- */
  let swReg = null;
  // implicit: asked on the side of another action (starting the timer, saving a reminder). Then a "blocked" note
  // shows at most once per visit, so it never nags; the explicit buttons in Settings always explain.
  let notifNoted = false;
  async function askNotif(implicit) {
    const note = (k) => { if (!implicit || !notifNoted) toast(t(k)); notifNoted = true; return false; };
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
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: S.settings.haptics ? [120, 60, 120] : [], renotify: true };
    try {
      const reg = swReg || (navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()));
      if (reg) { await reg.showNotification(title, opts); return; }
    } catch (e) { /* fall back below */ }
    try { new Notification(title, opts); } catch (e) { /* not allowed here */ }
  }

  // Runs every 20 seconds while the app is open and whenever it comes back to the foreground.
  function checkReminders() {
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
      if (!e.remind) return;
      const dd = daysBetween(today, e.date);
      if (dd === 1) {
        const key = `x-${e.id}-eve`;
        if (!S.notified[key] && within(20 * 60, 180)) fire(key, t('examTomorrowN', { s: examTitle(e) }), [e.time, e.place].filter(Boolean).join(' · ') || t('goodLuck'));
      } else if (dd === 0) {
        const key = `x-${e.id}-day`;
        const from = e.time ? Math.max(hmToMin('07:30'), hmToMin(e.time) - 120) : hmToMin('07:30');
        const until = e.time ? hmToMin(e.time) : 12 * 60;
        if (!S.notified[key] && nm >= from && nm <= until) fire(key, t('examTodayN', { s: examTitle(e) }), `${e.time ? e.time + ' · ' : ''}${t('goodLuck')}`);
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
      if (!modalOpen && !sw) render();
      return;
    }
    // keep "now / next class" badges fresh on Today
    const m = nowMin();
    if (m !== lastMin && ui.tab === 'today' && S.courses.length && !modalOpen && !sw && !document.hidden) { lastMin = m; render(); }
  }
