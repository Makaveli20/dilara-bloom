// Yağız's panel: sign in, send notes, tasks and surprise boxes to Dilara's app, see hearts.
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

// The space code is derived from Yağız's account, so the panel works the same on every device.
let currentUid = null;
function spaceCode() { return 'b' + currentUid; }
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
const GIFT_QUICK = ['Hafta sonu en sevdiğin kafeye gidiyoruz ☕🍰', 'Akşam sana çikolata getiriyorum 🍫', 'Film gecesi, filmi sen seçiyorsun 🎬', 'Bir dileğini yerine getireceğim 🧞‍♂️'];
// Surprise boxes stay locked in Dilara's app until the condition is met. Only the new version (v2) shows them.
const GIFT_KINDS = {
  date: { chip: '📅 Bir tarihte', lbl: '' },
  focus: { chip: '⏳ Odak seansı', lbl: 'Kaç odak seansı bitirsin?' },
  tasks: { chip: '✅ Görev', lbl: 'Kaç görev bitirsin?' },
  streak: { chip: '🔥 Alışkanlık serisi', lbl: 'Kaç günlük seri yapsın?' },
};
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
function giftCondText(c) {
  if (!c) return '';
  if (c.k === 'date') return `🔒 ${new Date(c.date + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} günü açılır`;
  if (c.k === 'focus') return `🔒 ${c.n} odak seansı`;
  if (c.k === 'tasks') return `🔒 ${c.n} görev`;
  if (c.k === 'streak') return `🔒 ${c.n} günlük seri`;
  return '';
}

function renderPanel(user) {
  currentUid = user.uid;
  $('#app').innerHTML = `
    <div class="top"><div><h1 class="hello" style="font-size:24px">💌 Bloom Panel</h1><div class="sub">${esc(user.email)}</div></div>
      <button class="btn ghost" id="out">Çıkış</button></div>
    <div class="card">
      <div class="seg"><button class="on" data-m="note">💌 Not</button><button data-m="task">📝 Görev</button><button data-m="surprise">🎁 Sürpriz</button></div>
      <textarea class="inp mt" id="txt" maxlength="1000" placeholder="Dilara’ya ne yazmak istersin?"></textarea>
      <div class="chips mt" id="quick">${QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="chips mt hidden" id="gquick">${GIFT_QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="mt hidden" id="giftopts">
        <label class="f">Kutu ne zaman açılsın?</label>
        <div class="chips" id="gk">${Object.entries(GIFT_KINDS).map(([k, v], i) => `<button class="chip ${i ? '' : 'on'}" data-k="${k}">${v.chip}</button>`).join('')}</div>
        <div class="row mt" id="gdaterow"><div class="grow"><label class="f" for="gdate">Açılacağı gün</label><input class="inp" type="date" id="gdate" min="${ymd()}" value="${addDays(ymd(), 1)}"></div></div>
        <div class="row mt hidden" id="gnrow"><div class="grow"><label class="f" for="gn" id="gnlbl"></label><input class="inp" type="number" id="gn" min="1" max="100" inputmode="numeric" value="3"></div></div>
        <div class="small mt">Kutu Dilara’nın Bugün ekranında kilitli durur, ilerlemesini görür; şart tamamlanınca açılmaya hazır olur. Sürpriz kutular uygulamanın yeni sürümünde görünür.</div>
      </div>
      <div class="row mt hidden" id="taskopts">
        <div class="grow"><label class="f">Tarih</label><input class="inp" type="date" id="tdate" value="${ymd()}"></div>
        <div class="grow"><label class="f">Saat (isteğe bağlı)</label><input class="inp" type="time" id="ttime"></div>
      </div>
      <button class="btn block mt" id="send">Gönder 💌</button>
    </div>
    <h2 class="sec">Gönderilenler</h2>
    <div id="list"><div class="empty">Yükleniyor…</div></div>
    <div class="card mt"><div style="font-weight:800">🔗 Dilara’nın bağlantı linki</div>
      <div class="small mt">Dilara bu linki bir kez telefonunda açınca uygulaması sana bağlanır. Ya da uygulamada Ayarlar’daki bağlantı kodu kısmına kodu yazabilir.</div>
      <input class="inp mt" readonly value="${esc(appUrl())}" id="plink">
      <div class="row mt"><b class="grow">Kod: ${esc(spaceCode())}</b><button class="btn alt" id="copy">Kopyala</button></div></div>`;
  let mode = 'note', gk = 'date';
  const PH = { note: 'Dilara’ya ne yazmak istersin?', task: 'Örn. Akşam 8’de film 🎬', surprise: 'Kutunun içinde ne yazsın? Örn. Hafta sonu sürpriz bir yere gidiyoruz 🎈' };
  document.querySelectorAll('.seg button').forEach((b) => b.onclick = () => {
    mode = b.dataset.m;
    document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    $('#taskopts').classList.toggle('hidden', mode !== 'task');
    $('#quick').classList.toggle('hidden', mode !== 'note');
    $('#gquick').classList.toggle('hidden', mode !== 'surprise');
    $('#giftopts').classList.toggle('hidden', mode !== 'surprise');
    $('#txt').placeholder = PH[mode];
    $('#send').textContent = mode === 'surprise' ? 'Kutuyu gönder 🎁' : 'Gönder 💌';
  });
  $('#gk').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    gk = b.dataset.k;
    document.querySelectorAll('#gk button').forEach((x) => x.classList.toggle('on', x === b));
    $('#gdaterow').classList.toggle('hidden', gk !== 'date');
    $('#gnrow').classList.toggle('hidden', gk === 'date');
    $('#gnlbl').textContent = GIFT_KINDS[gk].lbl;
  };
  const fill = (e) => { const b = e.target.closest('button'); if (b) $('#txt').value = b.textContent; };
  $('#quick').onclick = fill;
  $('#gquick').onclick = fill;
  $('#out').onclick = () => signOut(auth);
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(appUrl()); toast('Kopyalandı 📋'); } catch (e) { $('#plink').select(); } };
  $('#send').onclick = async () => {
    const text = $('#txt').value.trim();
    if (!text) { $('#txt').focus(); return; }
    const item = { type: mode, text, from: cfg.fromName || 'Yağız', at: Date.now(), heart: null };
    if (mode === 'task') { item.date = $('#tdate').value || ymd(); item.time = $('#ttime').value || ''; }
    if (mode === 'surprise') {
      if (gk === 'date') {
        const d = $('#gdate').value;
        if (!d || d < ymd()) { toast('Bugün ya da sonrası bir gün seç 📅'); $('#gdate').focus(); return; }
        item.cond = { k: 'date', n: 1, date: d };
      } else {
        const n = Math.round(Number($('#gn').value));
        if (!(n >= 1 && n <= 100)) { toast('1 ile 100 arası bir sayı yaz'); $('#gn').focus(); return; }
        item.cond = { k: gk, n, date: ymd() };
      }
    }
    $('#send').disabled = true;
    try { await addDoc(collection(db, 'spaces', spaceCode(), 'items'), item); $('#txt').value = ''; toast(mode === 'surprise' ? 'Kutu gönderildi 🎁' : 'Gönderildi 💌'); }
    catch (e) { toast('Gönderilemedi: ' + (e.code || e.message)); }
    $('#send').disabled = false;
  };
  const q = query(collection(db, 'spaces', spaceCode(), 'items'), orderBy('at', 'desc'), limit(50));
  unsub = onSnapshot(q, (snap) => {
    if (snap.empty) { $('#list').innerHTML = '<div class="empty"><span class="big">💌</span>Henüz bir şey göndermedin.</div>'; return; }
    $('#list').innerHTML = snap.docs.map((d) => {
      const x = d.data();
      const when = new Date(x.at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const icon = x.type === 'task' ? '📝' : x.type === 'surprise' ? '🎁' : '💌';
      return `<div class="item"><div class="emoji">${icon}</div>
        <div class="body"><div class="title">${esc(x.text)}</div>
        <div class="meta"><span>${when}</span>${x.type === 'task' ? `<span>📅 ${esc(x.date)} ${esc(x.time || '')}</span>` : ''}${x.type === 'surprise' ? `<span>${esc(giftCondText(x.cond))}</span>` : ''}${x.heart ? `<span style="color:#e9779f">💗 ${x.type === 'surprise' ? 'Açtı, kalp gönderdi' : 'Kalp gönderdi'}</span>` : ''}</div></div>
        <button class="btn ghost" data-del="${d.id}">✕</button></div>`;
    }).join('');
    document.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => deleteDoc(doc(db, 'spaces', spaceCode(), 'items', b.dataset.del)));
  }, (e) => { $('#list').innerHTML = `<div class="empty">Liste okunamadı: ${esc(e.code)}</div>`; });
}

onAuthStateChanged(auth, (u) => (u ? renderPanel(u) : renderLogin()));
