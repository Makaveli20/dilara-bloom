  /* ---------- encrypted cloud backup ----------
     Her data is encrypted on the phone with a key made from her backup code before it leaves the device.
     The server (and Yağız) only ever see an unreadable blob. Without the code nobody can restore it. */
  const B64 = {
    enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
    dec(b) { return Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); },
  };
  const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newBackupCode() {
    const r = crypto.getRandomValues(new Uint8Array(12));
    const s = Array.from(r, (b) => CODE_ABC[b & 31]).join('');
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
  }
  const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fmtCode = (c) => { const n = normCode(c); return n.length === 12 ? `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}` : n; };
  async function backupKeys(code) {
    const enc = new TextEncoder();
    const n = normCode(code);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('bloom-id:' + n)));
    const id = Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
    const base = await crypto.subtle.importKey('raw', enc.encode(n), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('bloom-backup-v1'), iterations: 150000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { id, key };
  }
  async function gzip(u8, compress) {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([u8]).stream().pipeThrough(compress ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function encryptState(code, state) {
    const { id, key } = await backupKeys(code);
    let data = new TextEncoder().encode(JSON.stringify(state));
    let z = 0;
    const c = await gzip(data, true).catch(() => null);
    if (c) { data = c; z = 1; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
    return { id, doc: { v: 1, iv: B64.enc(iv), data: B64.enc(ct), at: Date.now(), z } };
  }
  async function decryptDoc(code, doc) {
    const { key } = await backupKeys(code);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B64.dec(doc.iv) }, key, B64.dec(doc.data)));
    const raw = doc.z ? await gzip(pt, false) : pt;
    return JSON.parse(new TextDecoder().decode(raw));
  }
  function backupErrText(code) {
    if (code === 'permission-denied') return t('backupErrRules');
    if (code === 'unavailable' || code === 'offline' || code === 'deadline-exceeded') return t('backupErrNet');
    if (code === 'not-found') return t('backupNotFound');
    if (code === 'OperationError' || code === 'bad-code') return t('backupBadCode');
    return t('backupErrGeneric', { c: code });
  }
  let backupTimer = null, backupBusy = false;
  function scheduleBackup(soon) {
    if (!S.backup || !S.backup.on || !S.backup.code) return;
    clearTimeout(backupTimer);
    backupTimer = setTimeout(() => runBackup(false), soon ? 300 : 10000);
  }
  function quietSave() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* storage full */ } }
  function showBackupStatus() {
    if (ui.tab !== 'me' || ui.me !== 'settings') return;
    if (modalOpen) { renderAfterModal = true; return; }
    const a = document.activeElement;
    if (a && a.matches && a.matches('input, textarea')) return; // don't disturb typing
    render();
  }
  async function runBackup(manual) {
    const R = window.BLOOM_REMOTE;
    if (!R || !R.backupPut || !S.backup.on || !S.backup.code) { if (manual) toast(t('backupUnavailable')); return false; }
    if (backupBusy) { scheduleBackup(); return false; }
    if (navigator.onLine === false) { if (manual) toast(t('backupErrNet')); return false; }
    backupBusy = true;
    try {
      await syncOnce(manual);
      S.backup.err = null;
      quietSave();
      if (manual) toast(t('backupDone'));
      return true;
    } catch (e) {
      S.backup.err = (e && (e.code || e.name)) || 'error';
      quietSave();
      if (manual) toast(backupErrText(S.backup.err));
      return false;
    } finally {
      backupBusy = false;
      showBackupStatus();
    }
  }
  function backupToggle() {
    if (S.backup.on) { S.backup.on = false; S.backup.err = null; save(); render(); return; }
    if (!window.crypto || !crypto.subtle) { toast(t('backupUnavailable')); return; }
    if (!S.backup.code) S.backup.code = newBackupCode();
    S.backup.on = true;
    save(); render();
    runBackup(true);
    openModal(`<div class="center" style="font-size:44px" aria-hidden="true">🔐</div>
      <h3 class="center">${t('backupCodeT')}</h3>
      <div class="codebox big"><b>${esc(S.backup.code)}</b></div>
      <p class="small">${t('backupCodeLong')}</p>
      <div class="actions"><button class="btn soft" data-act="copycode">${t('copy')}</button><button class="btn" data-act="close">${t('notedIt')}</button></div>`, null, { label: t('backupCodeT') });
  }
  function restoreSheet() {
    openModal(`<h3>☁️ ${t('restoreFromCode')}</h3>
      <p class="small">${t('restoreDesc')}</p>
      <label class="f" for="rcode">${t('backupCode')}</label>
      <input class="inp big code-inp" id="rcode" maxlength="20" placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" autofocus>
      <div class="err" id="rerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="rgo">${t('restoreBtn')}</button></div>`, (el) => {
      const inp = $('#rcode', el), err = $('#rerr', el), btn = $('#rgo', el);
      inp.addEventListener('input', () => { err.textContent = ''; });
      btn.addEventListener('click', async () => {
        const code = fmtCode(inp.value);
        if (normCode(code).length !== 12) { err.textContent = t('backupBadCode'); inp.focus(); return; }
        const R = window.BLOOM_REMOTE;
        if (!R || !R.backupGet) { err.textContent = t('backupUnavailable'); return; }
        btn.disabled = true; btn.textContent = t('loading');
        try {
          const { id } = await backupKeys(code);
          const doc = await R.backupGet(id);
          if (!doc) throw Object.assign(new Error('nf'), { code: 'not-found' });
          let data;
          try { data = await decryptDoc(code, doc); } catch (e) { throw Object.assign(new Error('bad'), { code: 'bad-code' }); }
          const when = new Date(doc.at).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
          const hasMine = S.onboarded && (S.habits.length || S.tasks.length || S.study.length || S.notes.length || S.exams.length);
          const linkTo = (mode) => {
            closeModal();
            const mine = syncable(S);
            const keepTheme = {};
            LOCAL_SETTINGS.forEach((k) => { keepTheme[k] = S.settings[k]; });
            const remote = syncable(data);
            S = migrate(mode === 'merge' ? mergeStates(null, mine, remote) : remote);
            Object.assign(S.settings, keepTheme);
            S.backup = { on: true, code, lastAt: doc.at, err: null };
            S.onboarded = true;
            syncResetTo(remote);
            save(); applyTheme(); go('today'); toast(t(mode === 'merge' ? 'syncLinked' : 'restored'));
            if (mode === 'merge') scheduleBackup(true);
          };
          if (!hasMine) { linkTo('replace'); return; }
          openModal(`<div class="center" style="font-size:44px" aria-hidden="true">🔗</div>
            <h3 class="center">${t('syncFoundT')}</h3>
            <p class="small center">${t('syncFoundBody', { t: when })}</p>
            <div class="stack mt-s"><button class="btn" id="lmerge">${t('syncMerge')}</button>
            <button class="btn soft" id="lrepl">${t('syncReplace')}</button>
            <button class="btn ghost" data-act="close">${t('cancel')}</button></div>`, (m) => {
            $('#lmerge', m).addEventListener('click', () => linkTo('merge'));
            $('#lrepl', m).addEventListener('click', () => linkTo('replace'));
          }, { label: t('syncFoundT') });
        } catch (e) {
          err.textContent = backupErrText((e && (e.code || e.name)) || 'error');
          btn.disabled = false; btn.textContent = t('restoreBtn');
        }
      });
    }, { label: t('restoreFromCode') });
  }

  /* ---------- sample data so the beta can be tried right away ---------- */
  function loadDemo() {
    const today = ymd(), d = (n) => addDays(today, n), mon = mondayOf(today);
    const keep = { lang: S.settings.lang, theme: S.settings.theme };
    S = defaults();
    setBase(null);
    Object.assign(S.settings, keep, { name: 'Dilara', pet: 'bunny', petName: 'Pamuk' });
    S.onboarded = true;
    const C = (name, color, room, teacher, slots, limit, goal) => {
      const id = uid();
      S.courses.push({ id, name, color, room, teacher, limit, goal });
      slots.forEach(([day, start, end]) => S.slots.push({ id: uid(), course: id, day, start, end }));
      return id;
    };
    C('Matematik', COURSE_COLORS[0], 'B204', 'Ayşe Hoca', [[1, '09:00', '10:30'], [3, '09:00', '10:30'], [5, '13:00', '14:30']], 4, 240);
    C('Fizik', COURSE_COLORS[4], 'Lab 2', '', [[1, '11:00', '12:30'], [4, '10:00', '11:30']], 4, 120);
    C('Kimya', COURSE_COLORS[2], 'C101', '', [[2, '09:30', '11:00'], [4, '14:00', '15:30']], 3, 90);
    C('Edebiyat', COURSE_COLORS[1], 'A12', '', [[2, '13:00', '14:30'], [5, '09:00', '10:30']], 0, 0);
    C('İngilizce', COURSE_COLORS[3], 'Online', '', [[3, '14:00', '15:00']], 0, 60);
    const [mat, fiz, kim] = S.courses;
    const X = (subject, kind, date, extra) => S.exams.push({ id: uid(), subject, kind, date, time: '', place: '', note: '', remind: true, grade: '', weight: 0, topics: [], ...extra });
    X(mat.name, 'midterm', d(3), { time: '10:00', place: 'B204', note: 'Türev ve integral', weight: 40, studyGoal: 360, planFrom: d(-5),
      topics: [{ id: uid(), t: 'Türev', done: true }, { id: uid(), t: 'İntegral', done: false }, { id: uid(), t: 'Limit', done: false }] });
    X(mat.name, 'final', d(38), { weight: 60 });
    X(fiz.name, 'hw', d(1), { time: '23:59', note: 'Lab raporu' });
    X(fiz.name, 'midterm', d(-20), { grade: '58', weight: 40 });
    X(fiz.name, 'final', d(31), { weight: 60 });
    X(fiz.name, 'quiz', d(9), { time: '11:00', place: 'Lab 2' });
    X('İngilizce', 'pres', d(6));
    X(kim.name, 'midterm', d(-18), { grade: '74', weight: 40 });
    X(kim.name, 'final', d(24), { weight: 60 });
    X('Edebiyat', 'quiz', d(-6), { time: '09:00', place: 'A12', grade: '92' });
    const N = (title, body, extra) => S.notes.push({ id: uid(), title, body, color: '', pinned: false, course: '', created: Date.now(), updated: Date.now(), ...extra });
    N('Kitap listesi', 'Küçük Prens\nSimyacı\nKürk Mantolu Madonna', { color: 'lav', pinned: true, course: S.courses[3].id });
    N('Fizik formülleri', 'F = m·a\nv = x / t\nE = m·c²', { course: fiz.id, updated: Date.now() - 86400000 });
    N('Doğum günü fikirleri', 'kolye? fotoğraf albümü?', { color: 'pink', updated: Date.now() - 3 * 86400000 });
    for (let i = 1; i <= 10; i++) { const dd = d(-i); classesOn(dd).forEach((c) => { S.att[attKey(dd, c.id)] = i === 4 && c.c.name === 'Fizik' ? 'n' : 'y'; }); }
    const H = (name, emoji, routine, extra) => { const h = { id: uid(), name, emoji, routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: d(-14), minutes: 0, target: 1, ...extra }; S.habits.push(h); return h; };
    const water = H('Su iç', '💧', 'any', { target: 8, unit: 'bardak' });
    const stretch = H('5 dakika esne', '🧘‍♀️', 'morning', { minutes: 5 });
    const bed = H('Yatağını topla', '🛏️', 'morning');
    const read = H('10 sayfa kitap oku', '📖', 'evening');
    const skin = H('Cilt bakımı', '🧴', 'evening');
    for (let i = 1; i <= 12; i++) { [water, stretch, bed, read, skin].forEach((h, k) => { if ((i + k) % 5 !== 0 || i < 5) h.log[d(-i)] = true; }); }
    water.cnt = { [today]: 5 };
    stretch.log[today] = true;
    S.tasks.push({ id: uid(), title: 'Matematik ödevini bitir', date: today, time: '16:30', priority: 2, remind: true, done: false, sub: [{ id: uid(), t: 'Türev soruları', done: true }, { id: uid(), t: 'İntegral soruları', done: false }, { id: uid(), t: 'Kontrol et', done: false }] });
    S.tasks.push({ id: uid(), title: 'Kütüphaneden kitabı al', date: today, time: '', priority: 1, remind: false, done: false, sub: [] });
    S.tasks.push({ id: uid(), title: 'Annemi ara', date: today, time: '20:00', priority: 1, remind: true, done: true, sub: [] });
    S.tasks.push({ id: uid(), title: 'Fizik notlarını temize çek', date: d(-1), time: '', priority: 1, remind: false, done: false, sub: [] });
    S.tasks.push({ id: uid(), title: 'Kimya lab raporu', date: d(2), time: '', priority: 2, remind: false, done: false, sub: [] });
    S.recurring.push({ id: uid(), title: 'Yarının çantasını hazırla', time: '21:30', priority: 1, remind: true, days: [0, 1, 2, 3, 4], start: d(-10), done: {}, skip: {} });
    for (let i = 0; i < 7; i++) {
      const dd = addDays(mon, i);
      if (dd > today) break;
      [['Matematik', 25], ['Fizik', 50], ['Kimya', 25], ['Matematik', 90]].slice(0, (i % 3) + 1).forEach(([s, m], k) => S.study.push({ date: dd, minutes: m, subject: s, full: k !== 2, at: Date.now() }));
    }
    for (let i = 1; i <= 9; i++) S.journal[d(-i)] = { mood: [4, 3, 3, 2, 4, 3, 1, 3, 4][i - 1], text: '', g: [] };
    S.inbox.push({ id: 'demo-note', text: 'Sınavına çok iyi hazırlanıyorsun, seninle gurur duyuyorum 💕', from: fromName(), at: Date.now() - 3600000, date: today });
    S.surprises.push({ id: 'demo-gift', text: 'Bu hafta çok çalıştın. Cumartesi en sevdiğin kafeye gidiyoruz ☕🍰', from: fromName(), at: Date.now(), cond: { k: 'focus', n: 3, date: today }, base: { focus: fullSessions() - 1, tasks: 0 }, opened: null, notified: false });
    S.challenges.push({ id: (CONTENT.challenges[0] || {}).id || 'water', start: d(-4), log: { [d(-4)]: true, [d(-3)]: true, [d(-2)]: true, [d(-1)]: true } });
    S.coinsSpent = 0;
    S.owned = ['cap'];
    S.equip = { head: 'bow', face: null, neck: null, room: 'pink' };
    S.badgesSeen = null;
    checkRewards(true);
    ui.date = today;
    save();
  }
