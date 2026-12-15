// Dilara's side: listens for notes/tasks Yağız sends and sends hearts back.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, orderBy, limit, onSnapshot, doc, updateDoc } from 'firebase/firestore';

const cfg = window.BLOOM_FIREBASE_CONFIG;
const params = new URLSearchParams(location.search);
if (params.get('k')) localStorage.setItem('bloom-space', params.get('k').trim());
const space = () => localStorage.getItem('bloom-space');

let db = null;
function getDb() {
  if (!db && cfg && cfg.apiKey) db = getFirestore(initializeApp(cfg));
  return db;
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
    const q = query(collection(d, 'spaces', sp, 'items'), orderBy('at', 'desc'), limit(40));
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
};
if (window.BLOOM_APPLY_INBOX) window.BLOOM_REMOTE.start(window.BLOOM_APPLY_INBOX);
