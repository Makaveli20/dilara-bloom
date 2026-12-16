// Beta (v2) version of remote.js: the same notes/tasks/hearts API as tools/remote-src.js, plus surprises
// (they arrive as items like notes) and the end-to-end encrypted cloud backup in /backups/{id}.
// The app encrypts the backup on the phone before calling backupPut; the server only ever sees ciphertext.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, orderBy, limit, onSnapshot, doc, updateDoc, setDoc, getDoc } from 'firebase/firestore';

const cfg = window.BLOOM_FIREBASE_CONFIG;
const params = new URLSearchParams(location.search);
if (params.get('k')) localStorage.setItem('bloom-space', params.get('k').trim());
const space = () => localStorage.getItem('bloom-space');

let db = null;
function getDb() {
  if (!db && cfg && cfg.apiKey) db = getFirestore(initializeApp(cfg));
  return db;
}
function needDb() {
  const d = getDb();
  if (!d) throw Object.assign(new Error('Firebase is not configured'), { code: 'unavailable' });
  return d;
}

let unsub = null;
window.BLOOM_REMOTE = {
  fromName: (cfg && cfg.fromName) || 'Yağız',
  configured: !!(cfg && cfg.apiKey),
  paired: () => !!space(),
  start(apply) {
    if (unsub) { unsub(); unsub = null; }
    const d = getDb(); const sp = space();
    if (!d || !sp) return;
    const q = query(collection(d, 'spaces', sp, 'items'), orderBy('at', 'desc'), limit(60));
    unsub = onSnapshot(q, (snap) => {
      const items = snap.docs.map((x) => ({ id: x.id, ...x.data() })).reverse();
      apply(items);
    }, (err) => console.warn('bloom remote', err && err.code));
  },
  pair(code, apply) {
    if (code) localStorage.setItem('bloom-space', code.trim()); else localStorage.removeItem('bloom-space');
    this.start(apply);
  },
  sendHeart(id) {
    const d = getDb(); const sp = space();
    if (!d || !sp) return;
    updateDoc(doc(d, 'spaces', sp, 'items', id), { heart: Date.now() }).catch((e) => console.warn('bloom heart', e && e.code));
  },
  // data: { v, iv, data, at, z } with data = base64 AES-GCM ciphertext. Resolves when the server has it.
  backupPut(id, data) {
    return setDoc(doc(needDb(), 'backups', id), data);
  },
  // Resolves to the stored { v, iv, data, at, z } or null when there is no backup for this id.
  async backupGet(id) {
    const snap = await getDoc(doc(needDb(), 'backups', id));
    return snap.exists() ? snap.data() : null;
  },
};
if (window.BLOOM_APPLY_INBOX) window.BLOOM_REMOTE.start(window.BLOOM_APPLY_INBOX);
