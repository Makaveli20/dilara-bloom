  /* ---------- habits together with Yağız, and his notes while Bloom is closed ----------
     A "together" item from his panel becomes one of her habits (id "tg-<item id>", h.together = item id).
     His days arrive in item.his and are kept in h.his; her days go back to item.her (only for these habits,
     the last 60 days), so each of them sees the other's tick. If he removes it, it stays as her own habit. */
  const TG_DAYS = 60;
  const cleanDays = (m) => {
    const out = {};
    if (m && typeof m === 'object') Object.keys(m).sort().forEach((d) => { if (isYmd(d) && m[d] === true) out[d] = true; });
    return out;
  };
  // items: every together item of the space (a separate query, so old ones don't drop out of the latest-60 list)
  function applyTogether(items, fromCache) {
    const today = ymd();
    const live = new Set();
    let changed = false, added = null, hisNow = null;
    (items || []).forEach((it) => {
      if (!it || !it.id || it.type !== 'together') return;
      live.add(it.id);
      const his = cleanDays(it.his);
      let h = S.habits.find((x) => x.together === it.id);
      if (!h) {
        if (S.inboxSeen[it.id]) return; // she removed it: don't bring it back
        const name = String(it.text || '').trim().slice(0, 60);
        if (!name) return;
        S.inboxSeen[it.id] = Date.now();
        h = {
          id: 'tg-' + it.id, name, emoji: String(it.emoji || '').slice(0, 8) || '👫', routine: 'any', days: [0, 1, 2, 3, 4, 5, 6],
          log: {}, created: today, minutes: 0, target: 1, together: it.id, his, from: String(it.from || fromName()).slice(0, 30),
        };
        S.habits.push(h);
        changed = true;
        added = h;
        return;
      }
      if (JSON.stringify(h.his || {}) !== JSON.stringify(his)) {
        if (his[today] && !(h.his || {})[today] && !h.log[today]) hisNow = h;
        h.his = his;
        changed = true;
      }
    });
    // removed from his panel (only trusted when the list came from the server, not from an offline cache)
    if (!fromCache) {
      S.habits.forEach((h) => {
        if (h.together && !live.has(h.together)) { delete h.together; delete h.his; changed = true; }
      });
    }
    if (!changed) return;
    save();
    render();
    if (added) {
      announce(t('tgNewToast', { from: added.from, s: added.name }), added.name, 'bloom-from');
      sfx.pop();
    } else if (hisNow) {
      toast(t('tgHisToast', { from: hisNow.from, s: hisNow.name }));
    }
  }
  // Her ticks on together habits go back to his panel (after a short pause, so quick taps make one write).
  let tgTimer = 0;
  const tgSent = {};
  function scheduleTogether() {
    if (!S.habits.some((h) => h.together)) return;
    clearTimeout(tgTimer);
    tgTimer = setTimeout(pushTogether, 1200);
  }
  function pushTogether() {
    const R = window.BLOOM_REMOTE;
    if (!R || !R.setTogether || !localStorage.getItem('bloom-space')) return;
    const from = addDays(ymd(), -(TG_DAYS - 1));
    S.habits.forEach((h) => {
      if (!h.together) return;
      const her = {};
      Object.keys(h.log).sort().forEach((d) => { if (h.log[d] && d >= from && isYmd(d)) her[d] = true; });
      const sig = JSON.stringify(her);
      if (tgSent[h.together] === sig) return;
      tgSent[h.together] = sig;
      Promise.resolve(R.setTogether(h.together, her)).catch(() => { delete tgSent[h.together]; });
    });
  }
  // On her habit row: what he did that day
  function togetherMeta(h, d) {
    const his = (h.his || {})[d];
    if (his && h.log[d]) return `<span class="tg on">💞 ${t('tgBoth')}</span>`;
    if (his) return `<span class="tg on">👫 ${te('tgHisDone', { from: h.from || fromName() })}</span>`;
    return `<span class="tg">👫 ${te('tgWith', { from: h.from || fromName() })}</span>`;
  }

  /* While Bloom is on screen a toast is enough. In the background the browser version shows a notification; the
     Android app leaves that to its background check (BloomNotesWorker.java), which also works with the app closed.
     The app tells it the newest item it has shown ("at" in the panel's clock), so nothing is announced twice. */
  let nativeHidden = false, notesAtSeen = 0, notesAtSent = 0;
  const appHidden = () => document.visibilityState === 'hidden' || nativeHidden;
  function announce(m, body, tag) {
    toast(m);
    if (!appHidden()) return;
    if (IS_NATIVE) notesWatch({ kick: true });
    else notify(m, body, tag);
  }
  function notesSeen(items) {
    (items || []).forEach((it) => { const at = Number(it && it.at) || 0; if (at > notesAtSeen) notesAtSeen = at; });
    if (!appHidden()) notesShown();
  }
  function notesShown() {
    if (!IS_NATIVE || notesAtSeen <= notesAtSent) return;
    notesAtSent = notesAtSeen;
    notesWatch({ lastAt: notesAtSeen });
  }
  function notesWatch(extra) {
    if (!IS_NATIVE || !NATIVE.watchNotes) return;
    const cfg = window.BLOOM_FIREBASE_CONFIG || {};
    const space = localStorage.getItem('bloom-space');
    if (!space || !cfg.projectId) { NATIVE.unwatchNotes(); return; }
    const from = fromName();
    NATIVE.watchNotes({
      space, project: cfg.projectId, ...extra,
      strings: {
        note: t('fromNew', { from }), task: t('fromTask', { from }), surprise: t('giftNew', { from }), surpriseBody: t('giftNewBody'),
        special: t('fromSpecial', { from }), together: t('tgNewTitle', { from }), channel: t('chNotes', { from }),
      },
    });
  }
