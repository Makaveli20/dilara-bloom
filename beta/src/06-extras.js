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
