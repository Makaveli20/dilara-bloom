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
