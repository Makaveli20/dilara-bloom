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
