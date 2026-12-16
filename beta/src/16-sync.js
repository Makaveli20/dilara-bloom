  /* ---------- sync between her devices (phone + tablet) ----------
     Built on the encrypted backup: every device that has the same backup code reads the latest
     encrypted copy, merges it with its own data and writes the result back. The server still only
     sees ciphertext. The merge is three-way against the copy this device last synced ("base"), so
     an edit on one device and a different edit on the other both survive, and a delete on one side
     only wins when the other side didn't touch that thing. */
  const SYNC_BASE_KEY = STORE_KEY + '-syncbase';
  // Kept per device: never sent, never overwritten by the other device.
  const LOCAL_KEYS = ['backup', 'timer', 'notified', 'petJoyAt'];
  const LOCAL_SETTINGS = ['lang', 'theme', 'sfx', 'haptics', 'ambient'];
  // Running totals: both devices' additions count.
  const COUNTERS = ['coinsSpent', 'coinsBonus', 'chCheckins'];
  const SYNC_EVERY = 30000;

  function syncable(s) {
    const o = JSON.parse(JSON.stringify(s));
    LOCAL_KEYS.forEach((k) => { delete o[k]; });
    if (o.settings) LOCAL_SETTINGS.forEach((k) => { delete o.settings[k]; });
    return o;
  }
  function loadBase() { try { return JSON.parse(localStorage.getItem(SYNC_BASE_KEY) || 'null'); } catch (e) { return null; } }
  function setBase(o) { try { if (o) localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_BASE_KEY); } catch (e) { /* full */ } }

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  // Items in lists are matched by id; things without an id (study sessions, chat lines) by their content.
  const itemKey = (x) => (isObj(x) && x.id != null ? 'i:' + x.id : 'j:' + JSON.stringify(x));

  function merge3(b, l, r) {
    if (same(l, r)) return l;
    if (b !== undefined && same(b, l)) return r;
    if (b !== undefined && same(b, r)) return l;
    if (isObj(l) && isObj(r)) return mergeObj(isObj(b) ? b : undefined, l, r);
    if (Array.isArray(l) && Array.isArray(r)) return mergeArr(Array.isArray(b) ? b : undefined, l, r);
    return l; // both changed the same simple value: this device wins
  }
  // keep a key/item that only one side has unless the other side deleted it and this side left it alone
  function keepOne(hasBase, baseV, v) { return !hasBase || !same(baseV, v); }
  function mergeObj(b, l, r) {
    const out = {};
    const keys = [...new Set([...Object.keys(l), ...Object.keys(r)])];
    keys.forEach((k) => {
      const inL = k in l, inR = k in r, inB = !!b && k in b;
      if (inL && inR) out[k] = merge3(inB ? b[k] : undefined, l[k], r[k]);
      else if (inL) { if (keepOne(inB, inB && b[k], l[k])) out[k] = l[k]; }
      else if (keepOne(inB, inB && b[k], r[k])) out[k] = r[k];
    });
    return out;
  }
  function mergeArr(b, l, r) {
    const idx = (a) => { const m = new Map(); (a || []).forEach((x) => m.set(itemKey(x), x)); return m; };
    const B = b ? idx(b) : null, Lm = idx(l), Rm = idx(r);
    const out = [];
    const take = (k, inL, inR) => {
      const inB = !!B && B.has(k);
      if (inL && inR) out.push(merge3(inB ? B.get(k) : undefined, Lm.get(k), Rm.get(k)));
      else if (inL) { if (keepOne(inB, inB && B.get(k), Lm.get(k))) out.push(Lm.get(k)); }
      else if (keepOne(inB, inB && B.get(k), Rm.get(k))) out.push(Rm.get(k));
    };
    Lm.forEach((_, k) => take(k, true, Rm.has(k)));
    Rm.forEach((_, k) => { if (!Lm.has(k)) take(k, false, true); });
    return out;
  }
  function mergeStates(base, local, remote) {
    const m = merge3(base || undefined, local, remote);
    COUNTERS.forEach((k) => {
      const l = Number(local[k]) || 0, r = Number(remote[k]) || 0;
      m[k] = base ? Math.max(0, l + r - (Number(base[k]) || 0)) : Math.max(l, r);
    });
    return m;
  }

  // Put a merged copy in place, keeping this device's own keys.
  function applySynced(data) {
    const keep = {};
    LOCAL_KEYS.forEach((k) => { keep[k] = S[k]; });
    const ks = {};
    LOCAL_SETTINGS.forEach((k) => { ks[k] = S.settings[k]; });
    S = migrate(data);
    Object.assign(S, keep);
    Object.assign(S.settings, ks);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* full */ }
    scheduleTogether();
    if (IS_NATIVE) planNative();
  }
  // Don't swap the data out from under an open sheet or a half-typed field.
  function canApply() {
    if (modalOpen) return false;
    const a = document.activeElement;
    return !(a && a.matches && a.matches('input, textarea, select'));
  }

  let syncForce = false, syncPollTimer = null;
  // Pull the latest copy, merge it in, and write back if this device has something new.
  // Returns true when everything is in sync.
  async function syncOnce(manual) {
    const R = window.BLOOM_REMOTE;
    const code = S.backup.code;
    const { id } = await backupKeys(code);
    const doc = syncForce ? null : await R.backupGet(id);
    if (S.backup.code !== code || !S.backup.on) return false;
    let base = loadBase();
    if (doc && doc.at !== S.backup.lastAt) {
      // another device wrote since we last synced
      let remote;
      try { remote = syncable(await decryptDoc(code, doc)); } catch (e) { throw Object.assign(new Error('bad'), { code: 'bad-code' }); }
      if (!canApply()) { if (manual) toast(t('syncLater')); syncSoon(4000); return false; }
      const merged = mergeStates(base, syncable(S), remote);
      applySynced(merged);
      S.backup.lastAt = doc.at;
      base = remote;
      setBase(remote);
      ui.syncedAt = Date.now();
      syncRender();
    } else if (doc && !base) {
      // first sync on this device since the feature arrived: what's on the server is what we last wrote
      try { base = syncable(await decryptDoc(code, doc)); setBase(base); } catch (e) { /* treat as no base */ }
    }
    const mine = syncable(S);
    if (doc && !syncForce && base && same(base, mine)) return true; // nothing new here
    const { doc: out } = await encryptState(code, mine);
    await R.backupPut(id, out);
    syncForce = false;
    S.backup.lastAt = out.at;
    setBase(mine);
    return true;
  }
  function syncRender() {
    if (!S.onboarded) return;
    if (modalOpen) { renderAfterModal = true; return; }
    render();
  }
  function syncSoon(ms) { if (S.backup.on && S.backup.code) { clearTimeout(backupTimer); backupTimer = setTimeout(() => runBackup(false), ms); } }
  function syncPoll() {
    clearInterval(syncPollTimer);
    syncPollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && S.backup.on && S.backup.code && !backupBusy) runBackup(false);
    }, SYNC_EVERY);
  }
  // After a file import or a restore, this device's data is the truth: next sync writes it as-is.
  function syncResetTo(state, lastAt) {
    setBase(state ? syncable(state) : null);
    if (lastAt !== undefined) S.backup.lastAt = lastAt;
  }
