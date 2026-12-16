/* Bloom's Android side. Bundled by esbuild into www/native.js and loaded before app.js (see scripts/prepare-www.mjs).
   Inside the app it sets window.BloomNative; in a normal browser it does nothing, so the web version is unaffected.
   app.js talks only to window.BloomNative (search for IS_NATIVE / NATIVE there). */
import { App } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';

const Bloom = registerPlugin('Bloom'); // android/app/src/main/java/com/makaveli20/bloom/BloomPlugin.java
const BUILD = window.BLOOM_BUILD || { version: '2.0.0-dev', code: 0 };
const REPO = 'Makaveli20/dilara-bloom';
// Channel settings (sound, importance) can't change once created, so a new sound needs a new id.
const CH_REMIND = 'bloom-reminders-1';
const CH_TIMER = 'bloom-timer-1';
const CH_NOTES = 'bloom-notes-1'; // Yağız's notes while the app is closed (BloomNotesWorker.java posts on it)
const ICON = { smallIcon: 'ic_stat_bloom', iconColor: '#D9568E' };
const TIMER_ID = 42;
const SENT_KEY = 'bloom-native-sched'; // what was last handed to the phone: id -> signature
// Buttons on reminders. Ids starting with "bg-" are handled in the background by BloomActionReceiver.java
// (see scripts/patch-plugins.mjs); if that patch ever stops applying, they open the app and onAction handles them.
const ACT_TYPES = { task: ['bg-done', 'bg-snooze'], later: ['bg-snooze'] };
const SNOOZE_MS = 10 * 60 * 1000;
const SNOOZE_IDS = [900, 1000]; // ids for a snooze made here (fallback only); re-planning leaves them alone

// A stable 31-bit id per reminder key, so re-planning replaces instead of duplicating.
function idFor(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return 1000 + ((h >>> 0) % 2000000000);
}
const quiet = (p) => Promise.resolve(p).catch(() => undefined);
const tabFor = (tag) => (tag === 'bloom-timer' ? 'focus' : /^[xc]-/.test(tag || '') ? 'school' : 'today');

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

if (Capacitor.isNativePlatform()) {
  let channelsReady = Promise.resolve();
  let chain = Promise.resolve();
  let actTitles = { 'bg-done': '✓', 'bg-snooze': '⏰ 10' };

  async function permission() {
    try { return (await LocalNotifications.checkPermissions()).display; } catch (e) { return 'denied'; }
  }

  async function doSync(list) {
    if ((await permission()) !== 'granted') return;
    await channelsReady;
    let exact = true;
    try { exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (e) { /* older Android: always exact */ }
    let prev = {};
    try { prev = JSON.parse(localStorage.getItem(SENT_KEY) || '{}') || {}; } catch (e) { prev = {}; }
    const pending = new Set(((await LocalNotifications.getPending()).notifications || []).map((n) => n.id));
    const next = {}, add = [];
    list.forEach((it) => {
      const id = it.timer ? TIMER_ID : idFor(it.key);
      const acts = ACT_TYPES[it.type] || null;
      const sig = `${it.at}|${it.title}|${it.body}|${acts ? it.type + ':' + acts.map((a) => actTitles[a]).join(',') : ''}`;
      next[id] = sig;
      if (prev[id] === sig && pending.has(id)) return;
      add.push({
        id, title: it.title, body: it.body, largeBody: it.body, ...ICON,
        channelId: it.timer ? CH_TIMER : CH_REMIND,
        // without the exact-alarm permission, schedule inexactly instead of opening the settings screen each time
        schedule: { at: new Date(it.at), allowWhileIdle: true },
        isExactNotification: exact,
        autoCancel: true,
        ...(acts ? { actionTypeId: 'bloom-' + it.type } : {}),
        // acts: the buttons again, for a snoozed reminder that the phone shows by itself 10 minutes later
        extra: { tab: it.tab || 'today', key: it.key, ...(acts ? { acts: acts.map((a) => [a, actTitles[a]]) } : {}) },
      });
    });
    const gone = [...pending].filter((id) => !(id in next) && !(id >= SNOOZE_IDS[0] && id < SNOOZE_IDS[1])).map((id) => ({ id }));
    if (gone.length) await LocalNotifications.cancel({ notifications: gone });
    if (add.length) await LocalNotifications.schedule({ notifications: add });
    localStorage.setItem(SENT_KEY, JSON.stringify(next));
  }

  const N = {
    native: true,
    version: BUILD.version,
    code: BUILD.code,

    /* notifications */
    notifState: permission, // 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale'
    async requestNotif() {
      try { return (await LocalNotifications.requestPermissions()).display; } catch (e) { return 'denied'; }
    },
    async exactState() {
      try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch (e) { return 'granted'; }
    },
    openExactSettings: () => quiet(LocalNotifications.changeExactNotificationSetting()),
    openNotifSettings: () => quiet(Bloom.openNotificationSettings()),
    async battery() {
      try { return !!(await Bloom.batteryStatus()).unrestricted; } catch (e) { return true; }
    },
    askBattery: () => quiet(Bloom.requestUnrestrictedBattery()),
    setChannels(names) {
      if (names.done) actTitles = { 'bg-done': names.done, 'bg-snooze': names.snooze };
      channelsReady = Promise.all([
        LocalNotifications.registerActionTypes({
          types: Object.keys(ACT_TYPES).map((k) => ({ id: 'bloom-' + k, actions: ACT_TYPES[k].map((a) => ({ id: a, title: actTitles[a] })) })),
        }),
        LocalNotifications.createChannel({ id: CH_REMIND, name: names.rem, description: names.remDesc || '', importance: 4, visibility: 1, vibration: true, lights: true, lightColor: '#E889B0', sound: 'bloom_chime.wav' }),
        LocalNotifications.createChannel({ id: CH_TIMER, name: names.timer, importance: 4, visibility: 1, vibration: true, sound: 'bloom_timer.wav' }),
        ...(names.notes ? [LocalNotifications.createChannel({ id: CH_NOTES, name: names.notes, description: names.notesDesc || '', importance: 4, visibility: 1, vibration: true, lights: true, lightColor: '#E889B0', sound: 'bloom_chime.wav' })] : []),
      ]).catch(() => undefined);
      return channelsReady;
    },
    // list: [{ key, at (ms), title, body, tab, timer? }]. Calls are queued so two plans never interleave.
    sync(list) {
      chain = chain.then(() => doSync(list)).catch(() => undefined);
      return chain;
    },
    async notifyNow(title, body, tag) {
      await channelsReady;
      // shown right away, so no alarm is involved (isExactNotification: false keeps the plugin from asking for one)
      return quiet(LocalNotifications.schedule({ notifications: [{ id: idFor('now-' + (tag || title)), title, body, ...ICON, channelId: CH_REMIND, autoCancel: true, isExactNotification: false, extra: { tab: tabFor(tag) } }] }));
    },
    // Taps on reminders and on the widget: cb({ tab }), cb({ action: 'today' | 'school' | 'focus' | 'newtask' }),
    // cb({ action: 'share', text }) for text shared from another app, or cb({ button: 'bg-done', key }) when a
    // reminder button opened the app (only if the background handling isn't built in).
    onAction(cb) {
      quiet(LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
        const n = (e && e.notification) || {};
        const x = n.extra || {};
        const button = e && e.actionId;
        if (button === 'bg-snooze') {
          // the same reminder again in 10 minutes, then back to where she was
          const id = SNOOZE_IDS[0] + (Math.abs(Number(n.id) || 0) % (SNOOZE_IDS[1] - SNOOZE_IDS[0]));
          quiet(LocalNotifications.schedule({ notifications: [{ ...n, id, schedule: { at: new Date(Date.now() + SNOOZE_MS), allowWhileIdle: true } }] }).then(() => App.minimizeApp()));
          return;
        }
        if (button === 'bg-done') { cb({ button, key: x.key || '' }); quiet(App.minimizeApp()); return; }
        cb({ tab: x.tab || 'today' });
      }));
      quiet(Bloom.addListener('action', (e) => cb({ action: e && e.action, text: (e && e.text) || '' })));
    },
    // Reminder buttons pressed while Bloom was closed: [{ a: 'done', key, at }]
    async takeActions() {
      try { return (await Bloom.takeActions()).actions || []; } catch (e) { return []; }
    },
    async snoozes() {
      try { return (await Bloom.snoozes()).snoozes || []; } catch (e) { return []; }
    },
    dropSnoozes: (ids) => quiet(Bloom.dropSnoozes({ ids })),
    // Yağız's notes while Bloom is closed: { space, project, strings, lastAt?, kick? } (BloomNotesWorker.java)
    watchNotes: (opts) => quiet(channelsReady.then(() => Bloom.watchNotes(opts))),
    unwatchNotes: () => quiet(Bloom.unwatchNotes()),
    onResume: (cb) => quiet(App.addListener('resume', cb)),
    onPause: (cb) => quiet(App.addListener('pause', cb)),

    /* home screen widget */
    widget: (payload) => quiet(Bloom.updateWidget({ data: JSON.stringify(payload) })),
    async widgetInfo() {
      try { return await Bloom.widgetInfo(); } catch (e) { return { count: 0, canPin: false }; }
    },
    async pinWidget() {
      try { return !!(await Bloom.pinWidget()).value; } catch (e) { return false; }
    },

    /* sharing, links, look */
    copy: (text) => Clipboard.write({ string: text }),
    // Saves the file in the app's cache and opens Android's share sheet (WhatsApp, Drive, Files…).
    async shareFile(name, blob, title) {
      const data = await blobToBase64(blob);
      const res = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
      try {
        await Share.share({ title, files: [res.uri], dialogTitle: title });
      } catch (e) {
        if (!/cancel/i.test(String((e && e.message) || e))) throw e; // closing the share sheet isn't an error
      }
    },
    openUrl: (url) => quiet(Bloom.openUrl({ url })),
    setBars(dark) {
      quiet(SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }));
    },

    /* updates: every build is a GitHub release with Bloom.apk attached */
    async latest() {
      try {
        const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!r.ok) return null;
        const j = await r.json();
        const tag = String(j.tag_name || '');
        const asset = (j.assets || []).find((a) => /\.apk$/i.test(a.name || ''));
        return { code: Number(tag.split('.').pop()) || 0, version: tag.replace(/^v/, ''), url: asset ? asset.browser_download_url : j.html_url };
      } catch (e) {
        return null;
      }
    },
  };

  // Back at the first screen: put the app away like other Android apps do (Capacitor's default is to do nothing).
  quiet(App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else quiet(App.minimizeApp());
  }));

  window.BloomNative = N;
}
