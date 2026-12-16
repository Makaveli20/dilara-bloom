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
