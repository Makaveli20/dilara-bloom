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
