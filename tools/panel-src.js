// Yağız's panel: sign in, send notes and tasks to Dilara's app, see hearts.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore, collection, addDoc, deleteDoc, doc, query, orderBy, limit, onSnapshot } from 'firebase/firestore';

const cfg = window.BLOOM_FIREBASE_CONFIG;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }

if (!cfg || !cfg.apiKey) {
  $('#app').innerHTML = '<div class="card center"><h2>⚙️</h2><p>Firebase ayarları henüz eklenmedi.</p></div>';
  throw new Error('no config');
}
const app = initializeApp(cfg);
const auth = getAuth(app);
const db = getFirestore(app);
setPersistence(auth, browserLocalPersistence);

function spaceCode() {
  let c = localStorage.getItem('bloom-panel-space');
  if (!c) {
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    c = Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
    localStorage.setItem('bloom-panel-space', c);
  }
  return c;
}
const appUrl = () => new URL('./?k=' + spaceCode(), location.href).href;

let unsub = null;
function renderLogin(err) {
  if (unsub) { unsub(); unsub = null; }
  $('#app').innerHTML = `
    <form class="card" id="lf"><h1 class="hello" style="font-size:24px">💌 Bloom Panel</h1>
    <div class="sub">Dilara’ya not ve görev gönder</div>
    <label class="f">E-posta</label><input class="inp" id="em" type="email" autocomplete="username">
    <label class="f">Şifre</label><input class="inp" id="pw" type="password" autocomplete="current-password">
    ${err ? `<div class="small mt" style="color:#e0557a">${esc(err)}</div>` : ''}
    <button class="btn block mt" id="login" type="submit">Giriş yap</button></form>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    try { await signInWithEmailAndPassword(auth, $('#em').value.trim(), $('#pw').value); }
    catch (e) { renderLogin(e.code === 'auth/invalid-credential' ? 'E-posta ya da şifre yanlış.' : 'Giriş olmadı: ' + (e.code || e.message)); }
  };
}

const QUICK = ['Seni seviyorum 💕', 'Bugün harika geçecek ✨', 'Su içmeyi unutma 💧', 'Seninle gurur duyuyorum 🌸', 'Çalışırken mola vermeyi unutma ☕', 'İyi geceler, tatlı rüyalar 🌙'];

function renderPanel(user) {
  $('#app').innerHTML = `
    <div class="top"><div><h1 class="hello" style="font-size:24px">💌 Bloom Panel</h1><div class="sub">${esc(user.email)}</div></div>
      <button class="btn ghost" id="out">Çıkış</button></div>
    <div class="card">
      <div class="seg"><button class="on" data-m="note">💌 Not</button><button data-m="task">📝 Görev</button></div>
      <textarea class="inp mt" id="txt" maxlength="1000" placeholder="Dilara’ya ne yazmak istersin?"></textarea>
      <div class="chips mt" id="quick">${QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="row mt hidden" id="taskopts">
        <div class="grow"><label class="f">Tarih</label><input class="inp" type="date" id="tdate" value="${ymd()}"></div>
        <div class="grow"><label class="f">Saat (isteğe bağlı)</label><input class="inp" type="time" id="ttime"></div>
      </div>
      <button class="btn block mt" id="send">Gönder 💌</button>
    </div>
    <h2 class="sec">Gönderilenler</h2>
    <div id="list"><div class="empty">Yükleniyor…</div></div>
    <div class="card mt"><div style="font-weight:800">🔗 Dilara’nın bağlantı linki</div>
      <div class="small mt">Dilara bu linki bir kez telefonunda açınca uygulaması sana bağlanır. Ya da uygulamada Daha → Ayarlar → Bağlantı kodu kısmına kodu yazabilir.</div>
      <input class="inp mt" readonly value="${esc(appUrl())}" id="plink">
      <div class="row mt"><b class="grow">Kod: ${esc(spaceCode())}</b><button class="btn alt" id="copy">Kopyala</button></div></div>`;
  let mode = 'note';
  document.querySelectorAll('.seg button').forEach((b) => b.onclick = () => {
    mode = b.dataset.m;
    document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    $('#taskopts').classList.toggle('hidden', mode !== 'task');
    $('#quick').classList.toggle('hidden', mode !== 'note');
    $('#txt').placeholder = mode === 'task' ? 'Örn. Akşam 8’de film 🎬' : 'Dilara’ya ne yazmak istersin?';
  });
  $('#quick').onclick = (e) => { const b = e.target.closest('button'); if (b) $('#txt').value = b.textContent; };
  $('#out').onclick = () => signOut(auth);
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(appUrl()); toast('Kopyalandı 📋'); } catch (e) { $('#plink').select(); } };
  $('#send').onclick = async () => {
    const text = $('#txt').value.trim();
    if (!text) { $('#txt').focus(); return; }
    const item = { type: mode, text, from: cfg.fromName || 'Yağız', at: Date.now(), heart: null };
    if (mode === 'task') { item.date = $('#tdate').value || ymd(); item.time = $('#ttime').value || ''; }
    $('#send').disabled = true;
    try { await addDoc(collection(db, 'spaces', spaceCode(), 'items'), item); $('#txt').value = ''; toast('Gönderildi 💌'); }
    catch (e) { toast('Gönderilemedi: ' + (e.code || e.message)); }
    $('#send').disabled = false;
  };
  const q = query(collection(db, 'spaces', spaceCode(), 'items'), orderBy('at', 'desc'), limit(50));
  unsub = onSnapshot(q, (snap) => {
    if (snap.empty) { $('#list').innerHTML = '<div class="empty"><span class="big">💌</span>Henüz bir şey göndermedin.</div>'; return; }
    $('#list').innerHTML = snap.docs.map((d) => {
      const x = d.data();
      const when = new Date(x.at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return `<div class="item"><div class="emoji">${x.type === 'task' ? '📝' : '💌'}</div>
        <div class="body"><div class="title">${esc(x.text)}</div>
        <div class="meta"><span>${when}</span>${x.type === 'task' ? `<span>📅 ${esc(x.date)} ${esc(x.time || '')}</span>` : ''}${x.heart ? '<span style="color:#e9779f">💗 Kalp gönderdi</span>' : ''}</div></div>
        <button class="btn ghost" data-del="${d.id}">✕</button></div>`;
    }).join('');
    document.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => deleteDoc(doc(db, 'spaces', spaceCode(), 'items', b.dataset.del)));
  }, (e) => { $('#list').innerHTML = `<div class="empty">Liste okunamadı: ${esc(e.code)}</div>`; });
}

onAuthStateChanged(auth, (u) => (u ? renderPanel(u) : renderLogin()));
