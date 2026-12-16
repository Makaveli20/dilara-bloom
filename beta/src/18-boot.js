  /* ---------- boot ---------- */
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (ui.tab === 'me' && ui.me === 'install') render(); });
  window.addEventListener('online', () => scheduleBackup(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { if (S.backup.on) scheduleBackup(true); return; }
    notesShown();
    if (S.backup.on && S.backup.code) syncSoon(400);
    loop();
    checkReminders();
    syncJourney();
    if (lastDay !== ymd()) slowLoop();
    else if (!modalOpen && !sw && S.onboarded) render();
  });

  if (!IS_NATIVE && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then((r) => { swReg = r; }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'open-tab' && e.data.tab && S.onboarded) go(e.data.tab);
    });
  }
  const params = new URLSearchParams(location.search);
  // Clean the address first, so the pages and sheets opened below don't inherit ?tab=… / ?k=… in their history entries.
  const shared = ['title', 'text', 'url'].map((k) => (params.get(k) || '').trim()).filter((v, i, a) => v && a.indexOf(v) === i).join('\n');
  if (['tab', 'action', 'k', 'title', 'text', 'url'].some((k) => params.has(k))) history.replaceState(history.state, '', location.pathname);
  if (params.get('k')) {
    localStorage.setItem('bloom-space', params.get('k').trim());
    setTimeout(() => toast('💌 ' + t('pairedOk', { from: fromName() })), 900);
  }
  applyTheme();
  petNoteVisit();
  syncPoll();
  syncSoon(1500);
  syncJourney();
  window.BLOOM_APPLY_INBOX = applyInbox;
  window.BLOOM_APPLY_TOGETHER = applyTogether;
  if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.start) { try { window.BLOOM_REMOTE.start(applyInbox, applyTogether); } catch (e) { /* remote unavailable */ } }
  if (S.badgesSeen == null) checkRewards(true);
  quietSave();
  render();
  if (S.onboarded) {
    const tab = params.get('tab');
    if (tab && ['school', 'focus', 'growth', 'me'].includes(tab)) go(tab);
    else if (tab === 'timer' || (S.timer && S.timer.running)) go('focus');
    if (params.get('action') === 'newtask') quickAdd('task');
    else if (shared) quickAdd(null, shared.slice(0, 2000));
  }
  if (IS_NATIVE) {
    // Android app: reminders are scheduled with the phone, the widget gets fresh data, taps open the right tab.
    NATIVE.setChannels(nativeNames());
    NATIVE.onAction(nativeAction);
    NATIVE.onResume(() => { nativeHidden = false; notesShown(); syncSoon(600); applyNativeActions(); refreshNativeState().then(() => planNative(true)); setTimeout(() => checkUpdate(false), 1500); });
    NATIVE.onPause(() => { nativeHidden = true; planNative(true); if (S.backup.on) scheduleBackup(true); });
    notesWatch();
    applyNativeActions();
    refreshNativeState().then(() => planNative(true));
    setTimeout(() => checkUpdate(false), 4000);
  }
  loop();
  checkReminders();
  setInterval(loop, 1000);
  setInterval(slowLoop, 20000);
  if (IS_BETA) window.__bloomTest = { parseQuick, state: () => S, weekStats, encryptState, decryptDoc, newBackupCode, applyInbox, applyTogether, pushTogether, surpriseProgress, save, runBackup, mergeStates };
})();
