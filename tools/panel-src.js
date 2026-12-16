// Yağız's panel: sign in, send notes, tasks, surprise boxes and special days to Dilara's app, start habits to do
// together (each of them ticks their own days), see hearts.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore, collection, addDoc, deleteDoc, updateDoc, doc, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';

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
// Special days: the app knows these icons (anything else gets one from the words, e.g. "doğum günü" -> 🎂)
const SPECIAL_EMOJI = ['🎂', '💕', '🎉', '🎁', '✈️', '🎓', '🎵', '🌸', '🏖️', '⭐'];
const SPECIAL_QUICK = ['🎂 Doğum günü', '💕 Yıldönümümüz', '✈️ Tatil', '🎵 Konser', '🎓 Mezuniyet'];
const TOGETHER_QUICK = ['📚 Kitap oku', '💧 2 litre su iç', '🚶 Yürüyüş yap', '🧘 10 dk meditasyon', '🏃 Spor yap', '📵 Yatmadan önce telefonsuz', '🌙 Erken yat'];
// "📚 Kitap oku" -> ['📚', 'Kitap oku']; no emoji at the start -> ['', text]
function splitEmoji(text) {
  const m = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u.exec(text);
  return m ? [m[1], text.slice(m[0].length).trim()] : ['', text];
}
const longDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
// Together habits: the last 60 days of ticks are kept; "both" counts the days in a row they each did it.
const TG_DAYS = 60;
function tgStreak(his, her) {
  let d = ymd();
  if (!(his[d] && her[d])) d = addDays(d, -1);
  let n = 0;
  while (his[d] && her[d] && n < TG_DAYS) { n++; d = addDays(d, -1); }
  return n;
}
function tgDots(m) {
  let out = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(ymd(), -i);
    out += `<i class="${m[d] ? 'on' : ''}" title="${esc(longDate(d))}"></i>`;
  }
  return out;
}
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
      <div class="seg five">${[['note', '💌', 'Not'], ['task', '📝', 'Görev'], ['surprise', '🎁', 'Sürpriz'], ['special', '🎉', 'Özel gün'], ['together', '👫', 'Birlikte']]
        .map(([m, e, l], i) => `<button class="${i ? '' : 'on'}" data-m="${m}" aria-pressed="${!i}"><b aria-hidden="true">${e}</b>${l}</button>`).join('')}</div>
      <textarea class="inp mt" id="txt" maxlength="1000" placeholder="Dilara’ya ne yazmak istersin?"></textarea>
      <div class="chips mt" id="quick">${QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="chips mt hidden" id="gquick">${GIFT_QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="chips mt hidden" id="squick">${SPECIAL_QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="chips mt hidden" id="tquick">${TOGETHER_QUICK.map((q) => `<button class="chip">${esc(q)}</button>`).join('')}</div>
      <div class="mt hidden" id="spopts">
        <label class="f" for="sdate">Tarih</label><input class="inp" type="date" id="sdate">
        <div class="row mt"><div class="grow"><b>🔁 Her yıl</b><div class="small">Doğum günü ve yıldönümü gibi her yıl tekrar eder</div></div>
          <button type="button" class="switch on" id="syearly" role="switch" aria-checked="true" aria-label="Her yıl"></button></div>
        <div class="small mt">Dilara’nın uygulamasında Özel günler listesine girer; bir hafta kala Bugün ekranında geri sayım başlar.</div>
      </div>
      <div class="small mt hidden" id="tgopts">Dilara’nın alışkanlıklarına eklenir. Her gün ikiniz de kendi işaretinizi koyarsınız ve birbirinizinkini görürsünüz: sen burada, o uygulamada.</div>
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
    <div id="tgwrap" class="hidden"><h2 class="sec">👫 Birlikte</h2><div id="tglist"></div></div>
    <h2 class="sec">Gönderilenler</h2>
    <div id="list"><div class="empty">Yükleniyor…</div></div>
    <div class="card mt"><div style="font-weight:800">🔗 Dilara’nın bağlantı linki</div>
      <div class="small mt">Dilara bu linki bir kez telefonunda açınca uygulaması sana bağlanır. Ya da uygulamada Ayarlar’daki bağlantı kodu kısmına kodu yazabilir.</div>
      <input class="inp mt" readonly value="${esc(appUrl())}" id="plink">
      <div class="row mt"><b class="grow">Kod: ${esc(spaceCode())}</b><button class="btn alt" id="copy">Kopyala</button></div></div>`;
  let mode = 'note', gk = 'date';
  let yearly = true;
  const PH = {
    note: 'Dilara’ya ne yazmak istersin?', task: 'Örn. Akşam 8’de film 🎬', surprise: 'Kutunun içinde ne yazsın? Örn. Hafta sonu sürpriz bir yere gidiyoruz 🎈',
    special: 'Ne var? Örn. Annemin doğum günü', together: 'Birlikte ne yapalım? Örn. 📚 Her gün 20 sayfa kitap',
  };
  const SEND = { surprise: 'Kutuyu gönder 🎁', special: 'Özel günü ekle 🎉', together: 'Birlikte başlayalım 👫' };
  document.querySelectorAll('.seg button').forEach((b) => b.onclick = () => {
    mode = b.dataset.m;
    document.querySelectorAll('.seg button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $('#taskopts').classList.toggle('hidden', mode !== 'task');
    $('#quick').classList.toggle('hidden', mode !== 'note');
    $('#gquick').classList.toggle('hidden', mode !== 'surprise');
    $('#giftopts').classList.toggle('hidden', mode !== 'surprise');
    $('#squick').classList.toggle('hidden', mode !== 'special');
    $('#spopts').classList.toggle('hidden', mode !== 'special');
    $('#tquick').classList.toggle('hidden', mode !== 'together');
    $('#tgopts').classList.toggle('hidden', mode !== 'together');
    $('#txt').placeholder = PH[mode];
    $('#txt').maxLength = mode === 'special' || mode === 'together' ? 60 : 1000;
    $('#send').textContent = SEND[mode] || 'Gönder 💌';
  });
  $('#syearly').onclick = (e) => { yearly = !yearly; e.currentTarget.classList.toggle('on', yearly); e.currentTarget.setAttribute('aria-checked', yearly); };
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
  $('#squick').onclick = fill;
  $('#tquick').onclick = fill;
  $('#out').onclick = () => signOut(auth);
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(appUrl()); toast('Kopyalandı 📋'); } catch (e) { $('#plink').select(); } };
  $('#send').onclick = async () => {
    const text = $('#txt').value.trim();
    if (!text) { $('#txt').focus(); return; }
    const item = { type: mode, text, from: cfg.fromName || 'Yağız', at: Date.now(), heart: null };
    if (mode === 'task') { item.date = $('#tdate').value || ymd(); item.time = $('#ttime').value || ''; }
    if (mode === 'special' || mode === 'together') {
      const [emoji, rest] = splitEmoji(text);
      if (!rest) { toast('Bir isim de yaz 🙂'); $('#txt').focus(); return; }
      item.text = rest;
      if (mode === 'together') Object.assign(item, { emoji: emoji || '👫', his: {}, her: {} });
      else {
        const d = $('#sdate').value;
        if (!d) { toast('Bir tarih seç 📅'); $('#sdate').focus(); return; }
        if (!yearly && d < ymd()) { toast('Bu tarih geçti. Her yıl tekrarlıyorsa “Her yıl”ı aç.'); $('#sdate').focus(); return; }
        Object.assign(item, { date: d, yearly });
        if (SPECIAL_EMOJI.includes(emoji)) item.emoji = emoji;
      }
    }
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
    const DONE = { surprise: 'Kutu gönderildi 🎁', special: 'Özel gün eklendi 🎉', together: 'Dilara’nın alışkanlıklarına eklendi 👫' };
    try { await addDoc(collection(db, 'spaces', spaceCode(), 'items'), item); $('#txt').value = ''; toast(DONE[mode] || 'Gönderildi 💌'); }
    catch (e) { toast('Gönderilemedi: ' + (e.code || e.message)); }
    $('#send').disabled = false;
  };
  const items = collection(db, 'spaces', spaceCode(), 'items');
  const del = (id) => deleteDoc(doc(db, 'spaces', spaceCode(), 'items', id)).catch((e) => toast('Silinemedi: ' + (e.code || e.message)));
  const icons = { task: '📝', surprise: '🎁', special: '🎉', note: '💌' };
  const unsubList = onSnapshot(query(items, orderBy('at', 'desc'), limit(50)), (snap) => {
    const docs = snap.docs.filter((d) => d.data().type !== 'together');
    if (!docs.length) { $('#list').innerHTML = '<div class="empty"><span class="big">💌</span>Henüz bir şey göndermedin.</div>'; return; }
    $('#list').innerHTML = docs.map((d) => {
      const x = d.data();
      const when = new Date(x.at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const icon = x.type === 'special' && x.emoji ? x.emoji : icons[x.type] || '💌';
      return `<div class="item"><div class="emoji">${esc(icon)}</div>
        <div class="body"><div class="title">${esc(x.text)}</div>
        <div class="meta"><span>${when}</span>${x.type === 'task' ? `<span>📅 ${esc(x.date)} ${esc(x.time || '')}</span>` : ''}${x.type === 'surprise' ? `<span>${esc(giftCondText(x.cond))}</span>` : ''}${x.type === 'special' && x.date ? `<span>📅 ${esc(longDate(x.date))}${x.yearly ? ' · her yıl' : ''}</span>` : ''}${x.heart ? `<span style="color:#e9779f">💗 ${x.type === 'surprise' ? 'Açtı, kalp gönderdi' : 'Kalp gönderdi'}</span>` : ''}</div></div>
        <button class="btn ghost" data-del="${d.id}" aria-label="Sil">✕</button></div>`;
    }).join('');
    document.querySelectorAll('#list [data-del]').forEach((b) => b.onclick = () => del(b.dataset.del));
  }, (e) => { $('#list').innerHTML = `<div class="empty">Liste okunamadı: ${esc(e.code)}</div>`; });
  // Together habits: both rows of the last 7 days, the days in a row they both did it, and his tick for today
  const unsubTg = onSnapshot(query(items, where('type', '==', 'together')), (snap) => {
    const docs = snap.docs.slice().sort((a, b) => (b.data().at || 0) - (a.data().at || 0));
    $('#tgwrap').classList.toggle('hidden', !docs.length);
    $('#tglist').innerHTML = docs.map((d) => {
      const x = d.data(), his = x.his || {}, her = x.her || {}, today = ymd(), n = tgStreak(his, her);
      return `<div class="card tgcard">
        <div class="row"><span class="tg-emoji" aria-hidden="true">${esc(x.emoji || '👫')}</span><b class="grow">${esc(x.text)}</b>
          <button class="btn ghost" data-tgdel="${d.id}" aria-label="Kaldır">✕</button></div>
        <div class="tgrows mt">
          <span class="small">Sen</span><span class="tgdays">${tgDots(his)}</span>
          <span class="small">Dilara</span><span class="tgdays her">${tgDots(her)}</span></div>
        <div class="row mt"><span class="small grow">${n ? `💞 ${n} gün üst üste ikiniz de` : her[today] ? '✓ Dilara bugün yaptı, sıra sende' : his[today] ? 'Sen yaptın, Dilara henüz yapmadı' : 'Bugün henüz ikiniz de yapmadınız'}</span>
          <button class="btn ${his[today] ? 'alt' : ''}" data-tg="${d.id}" aria-pressed="${!!his[today]}">${his[today] ? '✓ Bugün yaptım' : 'Bugün yaptım'}</button></div>
      </div>`;
    }).join('');
    document.querySelectorAll('[data-tg]').forEach((b) => b.onclick = async () => {
      const x = (docs.find((d) => d.id === b.dataset.tg) || { data: () => ({}) }).data();
      const today = ymd(), from = addDays(today, -(TG_DAYS - 1)), his = {};
      Object.keys(x.his || {}).forEach((k) => { if (k >= from && k !== today && x.his[k] === true) his[k] = true; });
      if (!(x.his || {})[today]) his[today] = true;
      b.disabled = true;
      try { await updateDoc(doc(db, 'spaces', spaceCode(), 'items', b.dataset.tg), { his }); if (his[today]) toast((x.her || {})[today] ? 'İkiniz de yaptınız 💞' : 'Harika! Dilara da görecek 👫'); }
      catch (e) { toast('Kaydedilemedi: ' + (e.code || e.message)); b.disabled = false; }
    });
    document.querySelectorAll('[data-tgdel]').forEach((b) => b.onclick = () => {
      if (confirm('Bu ortak alışkanlık kaldırılsın mı? Dilara’da kendi alışkanlığı olarak kalır.')) del(b.dataset.tgdel);
    });
  }, (e) => { $('#tglist').innerHTML = `<div class="empty">Liste okunamadı: ${esc(e.code)}</div>`; $('#tgwrap').classList.remove('hidden'); });
  unsub = () => { unsubList(); unsubTg(); };
}

onAuthStateChanged(auth, (u) => (u ? renderPanel(u) : renderLogin()));
