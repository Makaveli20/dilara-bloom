  /* ---------- pet life: moods, care, seasonal wardrobe and the holidays, the living garden ----------
     S.care: { 'YYYY-MM-DD': { f: 1, p: 1 } } (fed / played that day, last 14 days), S.coinsBonus: coins from care and
     the holiday calendar, S.advent: { y: year, o: { day: reward } }, S.lastDay: the last day Bloom was opened. */

  // Seasons (Turkey): winter Dec–Feb, spring Mar–May, summer Jun–Aug, autumn Sep–Nov. The holidays: 1 Dec – 6 Jan.
  function seasonOf(d = ymd()) { const m = Number(d.slice(5, 7)); return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'; }
  function isHoliday(d = ymd()) { const md = d.slice(5); return md >= '12-01' || md <= '01-06'; }
  const SEASON_IC = { winter: '❄️', spring: '🌸', summer: '☀️', autumn: '🍂', xmas: '🎄' };
  const inSeason = (it, d = ymd()) => !it.season || (it.season === 'xmas' ? isHoliday(d) : seasonOf(d) === it.season);

  // Seasonal things: on sale only in their season (the holiday ones in the holiday weeks); once hers, they stay.
  SHOP.push(
    { id: 'santahat', slot: 'head', ic: '🎅', price: 0, season: 'xmas', name: ['Noel Baba şapkası', 'Santa hat'] },
    { id: 'antlers', slot: 'head', ic: '🦌', price: 40, season: 'xmas', name: ['Geyik boynuzu', 'Reindeer antlers'] },
    { id: 'bell', slot: 'neck', ic: '🔔', price: 30, season: 'xmas', name: ['Çıngırak', 'Jingle bell'] },
    { id: 'xmasscarf', slot: 'neck', ic: '🧣', price: 35, season: 'xmas', name: ['Yılbaşı atkısı', 'Holiday scarf'] },
    { id: 'xmas', slot: 'room', ic: '🎄', price: 60, season: 'xmas', name: ['Yılbaşı odası', 'Holiday room'] },
    { id: 'partyhat', slot: 'head', ic: '🥳', advent: 31, name: ['Yeni yıl şapkası', 'New Year hat'] },
    { id: 'earmuffs', slot: 'head', ic: '🎧', price: 35, season: 'winter', name: ['Kulaklık', 'Earmuffs'] },
    { id: 'snowy', slot: 'room', ic: '⛄', price: 60, season: 'winter', name: ['Karlı bahçe', 'Snowy garden'] },
    { id: 'blossom', slot: 'head', ic: '🌸', price: 35, season: 'spring', name: ['Sakura tacı', 'Blossom crown'] },
    { id: 'spring', slot: 'room', ic: '🌷', price: 60, season: 'spring', name: ['Bahar çayırı', 'Spring meadow'] },
    { id: 'sunflower', slot: 'head', ic: '🌻', price: 35, season: 'summer', name: ['Ayçiçeği', 'Sunflower'] },
    { id: 'leafcrown', slot: 'head', ic: '🍁', price: 35, season: 'autumn', name: ['Yaprak tacı', 'Leaf crown'] },
    { id: 'autumn', slot: 'room', ic: '🍂', price: 60, season: 'autumn', name: ['Sonbahar ormanı', 'Autumn woods'] },
  );
  Object.assign(ROOM_DECO, {
    xmas: [['🎄', 6, 44], ['🎁', 14, 70], ['⭐', 84, 32], ['🎁', 84, 70]],
    snowy: [['⛄', 8, 52], ['❄️', 84, 34], ['🌲', 84, 60]],
    spring: [['🌷', 8, 66], ['🦋', 82, 36], ['🌸', 86, 64]],
    autumn: [['🍁', 8, 40], ['🍄', 10, 70], ['🍂', 84, 64], ['🎃', 86, 34]],
  });
  Object.assign(ITEM_SVG, {
    santahat: (g) => `<path d="M33 ${g.top + 3} q15 -30 36 -14 q8 6 6 16z" fill="#e8455e"/><circle cx="77" cy="${g.top + 6}" r="4.5" fill="#fff"/><rect x="30" y="${g.top}" width="42" height="8" rx="4" fill="#fff"/>`,
    antlers: (g) => ['M38', 'M62'].map((m, i) => { const s = i ? 1 : -1; return `<path d="${m} ${g.top + 4} q${s * 2} -12 ${s * 8} -18 m${-s * 3} 6 q${s * 5} -2 ${s * 8} -8 m${-s * 7} 4 q${-s * 2} -4 ${-s * 1} -8" stroke="#a97650" stroke-width="3.2" fill="none" stroke-linecap="round"/>`; }).join(''),
    bell: (g) => `<path d="M32 ${g.chin - 6} q18 10 36 0" stroke="#e8455e" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M45 ${g.chin + 5} q0 -9 5 -9 q5 0 5 9z" fill="#ffd36e" stroke="#e9ad2f" stroke-width="1"/><circle cx="50" cy="${g.chin + 6}" r="1.8" fill="#e9ad2f"/>`,
    xmasscarf: (g) => `<path d="M30 ${g.chin - 4} q20 9 40 0 l0 6 q-20 9 -40 0z" fill="#e8455e"/><path d="M36 ${g.chin - 1} l0 6 M44 ${g.chin + 1} l0 6 M52 ${g.chin + 1} l0 6 M60 ${g.chin} l0 6" stroke="#fff" stroke-width="2.4"/><path d="M60 ${g.chin + 1} l5 10 l-8 0z" fill="#3fa36b"/>`,
    partyhat: (g) => `<path d="M42 ${g.top + 3} l9 -24 l9 24z" fill="#9c84e0"/><path d="M45 ${g.top - 5} l12 0 M47 ${g.top - 11} l8 0" stroke="#ffd36e" stroke-width="2.4"/><circle cx="51" cy="${g.top - 22}" r="3.2" fill="#ff8fb1"/>`,
    earmuffs: (g) => `<path d="M26 ${g.eyeY - 6} q24 -${g.eyeY - g.top + 12} 48 0" stroke="#c9b6f2" stroke-width="3.5" fill="none"/><circle cx="24" cy="${g.eyeY - 2}" r="8" fill="#ffc7d9"/><circle cx="76" cy="${g.eyeY - 2}" r="8" fill="#ffc7d9"/>`,
    blossom: (g) => flower(36, g.top + 4, '#ffc7d9', 0.9) + flower(50, g.top - 1, '#ffe0ec', 1) + flower(64, g.top + 4, '#ffc7d9', 0.9),
    sunflower: (g) => `<g transform="translate(68 ${g.top + 4})">${[0, 40, 80, 120, 160, 200, 240, 280, 320].map((r) => `<ellipse rx="2.6" ry="6" cy="-6" fill="#ffc93c" transform="rotate(${r})"/>`).join('')}<circle r="4.5" fill="#8a5a2b"/></g>`,
    leafcrown: (g) => [[34, 6, '#f39a2a', -30], [43, 1, '#e8553a', -10], [57, 1, '#f3c13a', 10], [66, 6, '#e8553a', 30]].map(([x, y, c, r]) => `<path transform="translate(${x} ${g.top + y}) rotate(${r})" d="M0 -8 q6 4 0 9 q-6 -5 0 -9z" fill="${c}"/>`).join(''),
  });

  /* moods: happy, sleep, joy (just finished something), miss (back after two days or more) */
  let petMissing = false;
  function petNoteVisit() {
    const today = ymd();
    if (S.lastDay && daysBetween(S.lastDay, today) >= 2) petMissing = true;
    if (S.lastDay !== today) { S.lastDay = today; quietSave(); }
  }
  function petMoodNow() {
    const base = petMood();
    if (base === 'sleep') return 'sleep';
    if (petMissing) return 'miss';
    if (S.petJoyAt && Date.now() - S.petJoyAt < 20 * 60000) return 'joy';
    return 'happy';
  }
  const petCheer = () => { S.petJoyAt = Date.now(); petMissing = false; };

  /* care: a treat and a game each day, a little love and coins back; nothing bad happens if she skips */
  const TREATS = { bunny: '🥕', llama: '🌿', capy: '🍊' };
  const TOYS = { bunny: '🧶', llama: '🎈', capy: '🫧' };
  const careToday = () => S.care[ymd()] || {};
  function careLove() {
    let n = 0;
    for (let i = 0; i < 3; i++) { const c = S.care[addDays(ymd(), -i)] || {}; n += (c.f ? 1 : 0) + (c.p ? 1 : 0); }
    return Math.min(5, n);
  }
  function careRow() {
    const c = careToday(), sp = S.settings.pet || 'bunny', love = careLove();
    return `<div class="care">
      <button class="btn sm ${c.f ? 'soft' : ''}" data-act="petcare" data-k="f" ${c.f ? 'aria-disabled="true"' : ''}>${TREATS[sp]} ${c.f ? t('careFed') : t('careFeed')}</button>
      <button class="btn sm ${c.p ? 'soft' : ''}" data-act="petcare" data-k="p" ${c.p ? 'aria-disabled="true"' : ''}>${TOYS[sp]} ${c.p ? t('carePlayed') : t('carePlay')}</button>
      <span class="love" role="img" aria-label="${esc(t('loveAria', { n: love }))}">${'💗'.repeat(love)}${'🤍'.repeat(5 - love)}</span></div>`;
  }
  function petCare(k) {
    const d = ymd();
    const c = S.care[d] || (S.care[d] = {});
    if (c[k]) { toast(t(k === 'f' ? 'careFedAlready' : 'carePlayedAlready')); return; }
    c[k] = 1;
    Object.keys(S.care).forEach((x) => { if (x < addDays(d, -13)) delete S.care[x]; });
    S.coinsBonus = (S.coinsBonus || 0) + 2;
    petCheer();
    save();
    const sp = S.settings.pet || 'bunny';
    const stage = $('.room .stage');
    if (stage && !reduceMotion()) {
      const f = document.createElement('span');
      f.className = 'fly ' + (k === 'f' ? 'feed' : 'toy');
      f.textContent = k === 'f' ? TREATS[sp] : TOYS[sp];
      stage.appendChild(f);
    }
    sfx.coin(); haptic(15);
    setTimeout(() => { render(); petHearts(); petSay(t(k === 'f' ? 'petFed' : 'petPlayed')); }, reduceMotion() ? 0 : 750);
    toast(t('careCoins'));
  }

  /* the room: a word from the pet, floating hearts, snow in winter rooms and in the holiday weeks */
  function petSay(text) {
    const stage = $('.room .stage');
    if (!stage) return;
    const old = $('.bubble', stage);
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = 'bubble';
    b.setAttribute('role', 'status');
    b.textContent = text;
    stage.appendChild(b);
    clearTimeout(petSay.tm);
    petSay.tm = setTimeout(() => b.remove(), 4500);
  }
  function petHearts(n = 3) {
    const stage = $('.room .stage');
    if (!stage || reduceMotion()) return;
    for (let i = 0; i < n; i++) {
      const h = document.createElement('span');
      h.className = 'heartfly';
      h.textContent = ['💗', '💕', '✨'][i % 3];
      h.style.left = 38 + Math.random() * 24 + '%';
      h.style.animationDelay = i * 140 + 'ms';
      stage.appendChild(h);
      setTimeout(() => h.remove(), 1600 + i * 140);
    }
  }
  const snowHtml = (n = 14) => `<div class="snow" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:-${(i * 1.3) % 7}s;animation-duration:${6 + (i % 4)}s">❄</i>`).join('')}</div>`;
  const roomSnows = (room) => room === 'xmas' || room === 'snowy' || (isHoliday() && room !== 'beach');

  /* holiday calendar (1–31 December): a little box a day; days she missed can still be opened */
  function adventState() {
    const y = Number(ymd().slice(0, 4));
    if (!S.advent || S.advent.y !== y) S.advent = { y, o: {} };
    return S.advent;
  }
  const adventOn = () => ymd().slice(5, 7) === '12';
  const adventReward = (day) => (day === 31 ? 'partyhat' : day % 6 === 0 || day === 24 ? 10 : 3 + (day % 3));
  function adventCard() {
    if (!adventOn()) return '';
    const A = adventState(), today = Number(ymd().slice(8));
    const ready = Array.from({ length: today }, (_, i) => i + 1).filter((d) => !A.o[d]).length;
    return `<button class="card advent" data-act="advent"><span class="adv-ic" aria-hidden="true">🎄</span>
      <span class="grow"><span class="block card-t">${t('adventTitle')}</span><span class="small block">${ready ? t('adventReady', { n: ready }) : t('adventDone')}</span></span>
      ${ready ? `<span class="pill hot">${ready}</span>` : '<span aria-hidden="true">✓</span>'}</button>`;
  }
  function adventSheet() {
    const A = adventState(), today = Number(ymd().slice(8));
    const cell = (d) => {
      const got = A.o[d];
      if (got) return `<button class="adv-door open" data-g="${d}" aria-label="${d} ✓ ${esc(A.g && A.g[d] || '')}"><b>${d}</b><span>${got === 'partyhat' ? '🥳' : '🪙' + got}</span></button>`;
      if (d > today) return `<button class="adv-door locked" disabled aria-label="${d} 🔒"><b>${d}</b></button>`;
      return `<button class="adv-door ${d === today ? 'today' : ''}" data-d="${d}" aria-label="${esc(t('adventOpen', { n: d }))}"><b>${d}</b><span>🎁</span></button>`;
    };
    openModal(`<h3>🎄 ${t('adventTitle')}</h3><p class="small">${t('adventHint')}</p>
      <div class="adv-grid">${Array.from({ length: 31 }, (_, i) => cell(i + 1)).join('')}</div>
      <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div>`, (el) => {
      el.querySelector('.adv-grid').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-d]');
        if (b) return adventDay(Number(b.dataset.d));
        const g = ev.target.closest('[data-g]');
        const goal = g && A.g && A.g[g.dataset.g];
        if (goal) toast('✓ ' + goal);
      });
    }, { label: t('adventTitle') });
  }

  // Each box opens with a small personal goal for that day (not the pet or the garden): she does it, then opens it.
  function adventDay(d) {
    const A = adventState();
    if (A.o[d] || d > Number(ymd().slice(8))) return;
    const goals = L().advGoals || I18N.tr.advGoals;
    const goal = goals[(d - 1) % goals.length];
    openModal(`<div class="center adv-big" aria-hidden="true">🎁</div>
      <h3 class="center">${t('adventDayT', { n: d })}</h3>
      <p class="small center">${t('adventGoalLead')}</p>
      <div class="card adv-goal center">${esc(goal)}</div>
      <div class="actions"><button class="btn soft" id="advback">${t('adventLater')}</button><button class="btn" id="advdo">✓ ${t('adventDid')}</button></div>`, (el) => {
      $('#advback', el).addEventListener('click', () => adventSheet());
      $('#advdo', el).addEventListener('click', () => {
        if (A.o[d]) return;
        const r = adventReward(d);
        A.o[d] = r;
        A.g = A.g || {};
        A.g[d] = goal;
        if (r === 'partyhat') { if (!S.owned.includes('partyhat')) S.owned.push('partyhat'); }
        else S.coinsBonus = (S.coinsBonus || 0) + r;
        petCheer();
        save();
        sfx.coin(); haptic(15);
        adventSheet();
        render();
        if (r === 'partyhat') { confetti(90); toast(t('adventHat')); } else { confetti(30); toast(t('adventCoins', { n: r })); }
      });
    }, { label: t('adventDayT', { n: d }) });
  }

  /* the garden: every focus session leaves a plant for good; now and then a rare flower */
  const RARE = [['🌺', ['Hibiskus', 'Hibiscus']], ['🪷', ['Nilüfer', 'Lotus']], ['🌹', ['Gül', 'Rose']], ['🍀', ['Dört yapraklı yonca', 'Four-leaf clover']], ['💮', ['Beyaz çiçek', 'White flower']]];
  function rareOf(x) {
    if (!x.full || !x.at) return null;
    let h = 2166136261;
    const s = String(x.at);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h >>>= 0;
    return h % 100 < 8 ? RARE[(h >>> 8) % RARE.length] : null;
  }
  const plantOf = (x) => { const r = rareOf(x); return r ? r[0] : plantFor(x); };
  const isNight = () => { const h = new Date().getHours(); return h < 7 || h >= 20; };
  // The pet strolls along the bottom of the garden and waters a flower now and then.
  const gardenPet = () => `<span class="gpet" aria-hidden="true">${mascot(40, { mood: isNight() ? 'sleep' : 'happy' })}<i class="drop">💧</i></span>`;
  function gardenExtras(n) {
    const night = isNight(), season = seasonOf();
    let out = `<span class="sun" aria-hidden="true">${night ? '🌙' : '☀️'}</span>`;
    if (n >= 5) out += night ? '<span class="bug fly1" aria-hidden="true">✨</span><span class="bug fly2" aria-hidden="true">✨</span>' : '<span class="bug fly1" aria-hidden="true">🦋</span>';
    if (n >= 15 && !night) out += '<span class="bug fly2" aria-hidden="true">🐝</span>';
    if (season === 'winter') out += snowHtml(10);
    else if (season === 'autumn') out += `<div class="snow leaves" aria-hidden="true">${[12, 48, 80].map((x, i) => `<i style="left:${x}%;animation-delay:-${i * 2.5}s">🍂</i>`).join('')}</div>`;
    return out + gardenPet();
  }
  function rareFound() {
    const found = new Set();
    S.study.forEach((x) => { const r = rareOf(x); if (r) found.add(r[0]); });
    return found;
  }
  // after a focus session: a word if a rare flower grew
  function rareToast(x) {
    const r = rareOf(x);
    if (r) setTimeout(() => { toast(t('rareGrew', { f: r[0] + ' ' + r[1][li()] })); confetti(50); }, 2600);
  }
