
  /* ---------- pet drawing ---------- */
  const PET_DEFAULT_NAMES = { bunny: 'Pamuk', llama: 'Lami', capy: 'Kapi' };
  const PET_EMOJI = { bunny: '🐰', llama: '🦙', capy: '🦫' };
  const GEO = {
    bunny: { top: 30, eyeY: 54, eyeDX: 12, cheekY: 66, cheekDX: 21, chin: 91 },
    llama: { top: 23, eyeY: 58, eyeDX: 11, cheekY: 68, cheekDX: 20, chin: 92 },
    capy: { top: 35, eyeY: 57, eyeDX: 14, cheekY: 66, cheekDX: 26, chin: 90 },
  };
  const flower = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map((r) => `<ellipse rx="3.2" ry="5" cy="-4" fill="${c}" transform="rotate(${r})"/>`).join('')}<circle r="2.6" fill="#ffd36e"/></g>`;
  const ITEM_SVG = {
    bow: (g) => `<g transform="translate(67 ${g.top + 5}) rotate(15)"><path d="M0 0 l-11 -7 l0 14z" fill="#ff7fa8"/><path d="M0 0 l11 -7 l0 14z" fill="#ff7fa8"/><circle r="3.5" fill="#ff5c93"/></g>`,
    flowercrown: (g) => flower(33, g.top + 5, '#ffb3cf') + flower(43, g.top + 1, '#c9b6f2') + flower(57, g.top + 1, '#a8e6cf') + flower(67, g.top + 5, '#ffb3cf'),
    crown: (g) => `<path d="M35 ${g.top + 4} l4 -15 l8 10 l3 -14 l3 14 l8 -10 l4 15z" fill="#ffd36e" stroke="#e9ad2f" stroke-width="1.5" stroke-linejoin="round"/><circle cx="50" cy="${g.top - 7}" r="2.4" fill="#ff8fb1"/><circle cx="40" cy="${g.top - 3}" r="1.8" fill="#9c84e0"/><circle cx="60" cy="${g.top - 3}" r="1.8" fill="#9c84e0"/>`,
    beret: (g) => `<ellipse cx="47" cy="${g.top + 1}" rx="21" ry="8" fill="#e85a7a"/><circle cx="47" cy="${g.top - 7}" r="2.6" fill="#c23f5f"/>`,
    tophat: (g) => `<ellipse cx="50" cy="${g.top + 2}" rx="19" ry="4.5" fill="#3f3247"/><rect x="39" y="${g.top - 18}" width="22" height="20" rx="3" fill="#3f3247"/><rect x="39" y="${g.top - 5}" width="22" height="4" fill="#ff7fa8"/>`,
    cap: (g) => `<path d="M34 ${g.top + 4} a16 15 0 0 1 32 0z" fill="#7fb8f0"/><path d="M60 ${g.top + 3} q14 -1 18 4 q-10 2 -18 0z" fill="#5f9fe0"/><circle cx="50" cy="${g.top - 10}" r="2.2" fill="#5f9fe0"/>`,
    gradcap: (g) => `<path d="M50 ${g.top - 12} l24 8 l-24 8 l-24 -8z" fill="#3f3247"/><path d="M38 ${g.top - 1} l0 6 q12 6 24 0 l0 -6 l-12 4z" fill="#56465f"/><path d="M73 ${g.top - 4} l0 12" stroke="#ffd36e" stroke-width="2"/><circle cx="73" cy="${g.top + 9}" r="2.4" fill="#ffd36e"/>`,
    strawhat: (g) => `<ellipse cx="50" cy="${g.top + 2}" rx="27" ry="6.5" fill="#f3d28b" stroke="#ddb565" stroke-width="1"/><ellipse cx="50" cy="${g.top - 3}" rx="14" ry="9" fill="#f6dc9c"/><rect x="36" y="${g.top - 3}" width="28" height="4" rx="2" fill="#ff8fb1"/>`,
    glasses: (g) => `<g fill="none" stroke="#5b4b66" stroke-width="2.2"><circle cx="${50 - g.eyeDX}" cy="${g.eyeY}" r="8"/><circle cx="${50 + g.eyeDX}" cy="${g.eyeY}" r="8"/><path d="M${50 - g.eyeDX + 8} ${g.eyeY} q${g.eyeDX - 8} -4 ${2 * g.eyeDX - 16} 0"/></g>`,
    sunglasses: (g) => `<g fill="#3f3247"><rect x="${50 - g.eyeDX - 9}" y="${g.eyeY - 6}" width="18" height="12" rx="5"/><rect x="${50 + g.eyeDX - 9}" y="${g.eyeY - 6}" width="18" height="12" rx="5"/><rect x="${50 - g.eyeDX + 8}" y="${g.eyeY - 3}" width="${2 * g.eyeDX - 16}" height="2.5"/></g><path d="M${50 - g.eyeDX - 5} ${g.eyeY - 3} l4 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
    hearts: (g) => [50 - g.cheekDX, 50 + g.cheekDX].map((x) => `<path transform="translate(${x} ${g.cheekY})" d="M0 3 c-4 -3 -6 -6 -3 -8 c2 -1 3 0 3 1 c0 -1 1 -2 3 -1 c3 2 1 5 -3 8z" fill="#ff6f9c"/>`).join(''),
    stars: (g) => [[50 - g.cheekDX - 3, g.cheekY - 9], [50 + g.cheekDX + 2, g.cheekY - 11]].map(([x, y]) => `<path transform="translate(${x} ${y})" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/>`).join(''),
    scarf: (g) => `<path d="M30 ${g.chin - 4} q20 9 40 0 l0 6 q-20 9 -40 0z" fill="#ff8fb1"/><path d="M60 ${g.chin + 1} l5 9 l-8 0z" fill="#ff7aa3"/>`,
    bowtie: (g) => `<g transform="translate(50 ${g.chin - 1})"><path d="M0 0 l-10 -6 l0 12z" fill="#9c84e0"/><path d="M0 0 l10 -6 l0 12z" fill="#9c84e0"/><circle r="3" fill="#7d63c9"/></g>`,
    necklace: (g) => `<path d="M33 ${g.chin - 6} q17 12 34 0" fill="none" stroke="#f3d28b" stroke-width="1.5"/>${[36, 43, 50, 57, 64].map((x, i) => `<circle cx="${x}" cy="${g.chin - 6 + [2.6, 5.4, 6.3, 5.4, 2.6][i]}" r="2.6" fill="${['#ffb3cf', '#c9b6f2', '#fff', '#c9b6f2', '#ffb3cf'][i]}"/>`).join('')}`,
  };

  function petMood() {
    const h = new Date().getHours(), m = h * 60 + new Date().getMinutes();
    const sl = hmToMin(S.settings.sleep || '23:30'), wk = hmToMin(S.settings.wake || '08:00');
    const asleep = sl > wk ? (m >= sl || m < wk) : (m >= sl && m < wk);
    return asleep ? 'sleep' : 'happy';
  }

  // opts: { mood, species, equip, cls }
  function mascot(size = 74, opts = {}) {
    const species = opts.species || S.settings.pet || 'bunny';
    const g = GEO[species] || GEO.bunny;
    const mood = opts.mood || 'happy';
    const equip = opts.equip || S.equip || {};
    const sleep = mood === 'sleep', joy = mood === 'joy', miss = mood === 'miss';
    // joy: happy closed eyes (^ ^) and sparkles; miss: a little tear
    const eyes = sleep
      ? `<path d="M${50 - g.eyeDX - 5} ${g.eyeY} q5 4 10 0 M${50 + g.eyeDX - 5} ${g.eyeY} q5 4 10 0" stroke="#4a3b52" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : joy
      ? `<path d="M${50 - g.eyeDX - 5} ${g.eyeY + 2} q5 -7 10 0 M${50 + g.eyeDX - 5} ${g.eyeY + 2} q5 -7 10 0" stroke="#4a3b52" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : `<circle cx="${50 - g.eyeDX}" cy="${g.eyeY}" r="5" fill="#4a3b52"/><circle cx="${50 + g.eyeDX}" cy="${g.eyeY}" r="5" fill="#4a3b52"/><circle cx="${52 - g.eyeDX}" cy="${g.eyeY - 2}" r="1.8" fill="#fff"/><circle cx="${52 + g.eyeDX}" cy="${g.eyeY - 2}" r="1.8" fill="#fff"/>`;
    const cheeks = `<circle cx="${50 - g.cheekDX}" cy="${g.cheekY}" r="6" fill="#ffc2d4" opacity=".8"/><circle cx="${50 + g.cheekDX}" cy="${g.cheekY}" r="6" fill="#ffc2d4" opacity=".8"/>`;
    let body = '';
    if (species === 'llama') {
      body = `<ellipse cx="33" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(-18 33 26)"/>
        <ellipse cx="33" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(-18 33 27)"/>
        <ellipse cx="67" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(18 67 26)"/>
        <ellipse cx="67" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(18 67 27)"/>
        <ellipse cx="50" cy="62" rx="28" ry="31" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2"/>
        <circle cx="40" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="60" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="50" cy="32" r="9.5" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/>
        <ellipse cx="50" cy="77" rx="14" ry="10" fill="#f6e3cc"/>
        ${cheeks}${eyes}<path d="M44 77 q3 4 6 0 q3 4 6 0" stroke="#7a4b5f" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    } else if (species === 'capy') {
      body = `<circle cx="27" cy="39" r="7" fill="#a97650"/><circle cx="27" cy="39" r="3.5" fill="#86593b"/>
        <circle cx="73" cy="39" r="7" fill="#a97650"/><circle cx="73" cy="39" r="3.5" fill="#86593b"/>
        <rect x="16" y="35" width="68" height="56" rx="27" fill="#c8936a" stroke="#a97650" stroke-width="2"/>
        <ellipse cx="50" cy="75" rx="22" ry="13" fill="#b27e57"/>
        <ellipse cx="44" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/><ellipse cx="56" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/>
        ${cheeks}${eyes}<path d="M45 80 q5 4 10 0" stroke="#5a3a28" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${equip.head ? '' : '<circle cx="50" cy="29" r="8" fill="#ffb347" stroke="#f39a2a" stroke-width="1.5"/><path d="M50 21 q4 -5 9 -2 q-4 4 -9 2z" fill="#7cc26a"/>'}`;
    } else {
      const mouth = miss
        ? '<path d="M44 69 q6 -5 12 0" stroke="#7a4b5f" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : sleep
        ? '<path d="M44 66 q6 4 12 0" stroke="#7a4b5f" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : '<path d="M42 64 q8 9 16 0" stroke="#7a4b5f" stroke-width="3" fill="#ff9fb8" stroke-linecap="round"/>';
      body = `<ellipse cx="34" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(-12 34 22)"/>
        <ellipse cx="34" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(-12 34 24)"/>
        <ellipse cx="66" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(12 66 22)"/>
        <ellipse cx="66" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(12 66 24)"/>
        <circle cx="50" cy="60" r="32" fill="#fff" stroke="#f3c6d6" stroke-width="2"/>${cheeks}${eyes}${mouth}`;
    }
    const extra = joy
      ? `<path transform="translate(${50 - g.eyeDX - 14} ${g.eyeY - 14})" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/><path transform="translate(${50 + g.eyeDX + 14} ${g.eyeY - 16}) scale(.8)" d="M0 -4 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#ffd36e"/>`
      : miss ? `<path d="M${50 + g.eyeDX + 2} ${g.eyeY + 5} q-3 5 0 7 q3 -2 0 -7z" fill="#8fd0ff"/><path d="M${50 - g.eyeDX - 6} ${g.eyeY - 9} l8 -2 M${50 + g.eyeDX + 6} ${g.eyeY - 9} l-8 -2" stroke="#4a3b52" stroke-width="2" stroke-linecap="round"/>` : '';
    const acc = ['neck', 'face', 'head'].map((slot) => (equip[slot] && ITEM_SVG[equip[slot]] ? ITEM_SVG[equip[slot]](g) : '')).join('');
    const zzz = sleep && opts.zzz ? '<text x="74" y="22" font-size="13" font-weight="800" fill="#9c84e0">z</text><text x="82" y="13" font-size="10" font-weight="800" fill="#9c84e0">z</text>' : '';
    return `<svg class="mascot ${opts.cls || ''}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${body}${extra}${acc}${zzz}</svg>`;
  }

  /* ---------- XP, level, coins ---------- */
  function xpTotal() {
    const habitLogs = S.habits.reduce((a, h) => a + Object.values(h.log).filter(Boolean).length, 0);
    const ms = S.goals.reduce((a, g) => a + g.milestones.filter((m) => m.done).length, 0);
    const chIns = S.challenges.reduce((a, c) => a + Object.keys(c.log || {}).length, 0) + (S.chCheckins || 0);
    const attended = Object.values(S.att).filter((v) => v === 'y').length;
    return habitLogs * 10 + tasksDoneTotal() * 5 + fullSessions() * 15 + journalDays().length * 5 + ms * 10
      + S.journeysDone.length * 50 + S.challengesDone.length * 40 + chIns * 5 + attended * 3;
  }
  const xpFor = (l) => 25 * (l - 1) * l; // 0, 50, 150, 300, 500, 750...
  function petLevel() {
    const xp = xpTotal();
    let level = 1;
    while (xp >= xpFor(level + 1)) level++;
    const cur = xpFor(level), next = xpFor(level + 1);
    return { xp, level, into: xp - cur, need: next - cur, pct: Math.round(((xp - cur) / (next - cur)) * 100) };
  }
  const coinsEarned = () => Math.floor(xpTotal() / 5) + (S.coinsBonus || 0);
  const coins = () => Math.max(0, coinsEarned() - (S.coinsSpent || 0));
  const petStage = (lvl) => (L().stages || I18N.tr.stages)[lvl >= 7 ? 3 : lvl >= 5 ? 2 : lvl >= 3 ? 1 : 0];

  // Wardrobe: gifts unlock with level, the rest are bought with coins.
  const SHOP = [
    { id: 'bow', slot: 'head', ic: '🎀', gift: 2, name: ['Kurdele', 'Bow'] },
    { id: 'flowercrown', slot: 'head', ic: '🌼', gift: 4, name: ['Çiçek tacı', 'Flower crown'] },
    { id: 'crown', slot: 'head', ic: '👑', gift: 7, name: ['Prenses tacı', 'Princess crown'] },
    { id: 'beret', slot: 'head', ic: '🎨', price: 40, name: ['Bere', 'Beret'] },
    { id: 'cap', slot: 'head', ic: '🧢', price: 30, name: ['Şapka', 'Cap'] },
    { id: 'strawhat', slot: 'head', ic: '👒', price: 50, name: ['Hasır şapka', 'Straw hat'] },
    { id: 'tophat', slot: 'head', ic: '🎩', price: 70, name: ['Silindir', 'Top hat'] },
    { id: 'gradcap', slot: 'head', ic: '🎓', price: 90, name: ['Mezuniyet kepi', 'Grad cap'] },
    { id: 'hearts', slot: 'face', ic: '💗', gift: 3, name: ['Kalpler', 'Hearts'] },
    { id: 'stars', slot: 'face', ic: '✨', price: 30, name: ['Yıldızlar', 'Stars'] },
    { id: 'glasses', slot: 'face', ic: '👓', price: 40, name: ['Gözlük', 'Glasses'] },
    { id: 'sunglasses', slot: 'face', ic: '🕶️', price: 50, name: ['Güneş gözlüğü', 'Sunglasses'] },
    { id: 'bowtie', slot: 'neck', ic: '🎀', price: 30, name: ['Papyon', 'Bow tie'] },
    { id: 'scarf', slot: 'neck', ic: '🧣', price: 40, name: ['Atkı', 'Scarf'] },
    { id: 'necklace', slot: 'neck', ic: '📿', price: 55, name: ['Kolye', 'Necklace'] },
    { id: 'pink', slot: 'room', ic: '🎀', price: 0, name: ['Pembe oda', 'Pink room'] },
    { id: 'garden', slot: 'room', ic: '🌷', price: 60, name: ['Bahçe', 'Garden'] },
    { id: 'night', slot: 'room', ic: '🌙', price: 60, name: ['Yıldızlı gece', 'Starry night'] },
    { id: 'library', slot: 'room', ic: '📚', price: 70, name: ['Kütüphane', 'Library'] },
    { id: 'beach', slot: 'room', ic: '🏖️', price: 80, name: ['Sahil', 'Beach'] },
  ];
  const ROOM_DECO = {
    // [emoji, left %, top %]: kept out of the top band, where the pet's name and the coins sit
    pink: [['🎀', 10, 40], ['💕', 84, 36]], garden: [['🌷', 8, 66], ['🌼', 84, 64], ['☀️', 84, 30]], night: [['⭐', 10, 34], ['✨', 24, 48], ['🌙', 84, 30]],
    library: [['📚', 8, 40], ['🕯️', 86, 36], ['📖', 82, 66]], beach: [['🌴', 6, 46], ['🐚', 84, 68], ['☀️', 84, 30]],
  };
  const itemOwned = (it, lvl) => (it.price === 0 && !it.season) || (it.gift ? lvl >= it.gift : S.owned.includes(it.id));

  /* ---------- badges ---------- */
  function routineCompletedEver(r) {
    for (let i = 0; i < 120; i++) {
      const d = addDays(ymd(), -i);
      const hs = routineHabits(r, d);
      if (hs.length && hs.every((h) => h.log[d])) return true;
    }
    return false;
  }
  const goalsDone = () => S.goals.filter((g) => g.milestones.length && g.milestones.every((m) => m.done)).length;
  const BADGES = [
    ['first_habit', '🌱', ['İlk adım', 'First step'], ['İlk alışkanlığını tamamla', 'Complete your first habit'], () => S.habits.some((h) => Object.values(h.log).some(Boolean))],
    ['morning', '🌅', ['Sabah insanı', 'Morning person'], ['Sabah rutininin hepsini bitir', 'Finish a whole morning routine'], () => routineCompletedEver('morning')],
    ['evening', '🌙', ['Gece kuşu', 'Night owl'], ['Akşam rutininin hepsini bitir', 'Finish a whole evening routine'], () => routineCompletedEver('evening')],
    ['streak3', '🔥', ['3 gün seri', '3-day streak'], ['Bir alışkanlıkta 3 gün seri yap', 'Reach a 3-day streak'], () => maxStreak() >= 3],
    ['streak7', '💪', ['1 hafta seri', '1-week streak'], ['7 gün seri yap', 'Reach a 7-day streak'], () => maxStreak() >= 7],
    ['streak30', '👑', ['30 gün seri', '30-day streak'], ['30 gün seri yap', 'Reach a 30-day streak'], () => maxStreak() >= 30],
    ['focus1', '⏳', ['İlk odak', 'First focus'], ['Bir odak seansını bitir', 'Finish a focus session'], () => fullSessions() >= 1],
    ['garden10', '🌷', ['Bahçıvan', 'Gardener'], ['Bahçende 10 çiçek olsun', 'Grow 10 flowers'], () => fullSessions() >= 10],
    ['study10h', '📚', ['Çalışkan arı', 'Busy bee'], ['Toplam 10 saat çalış', 'Study 10 hours in total'], () => studyTotal() >= 600],
    ['tasks10', '✅', ['İş bitirici', 'Go-getter'], ['10 görev tamamla', 'Complete 10 tasks'], () => tasksDoneTotal() >= 10],
    ['tasks50', '🏅', ['Süper üretken', 'Super productive'], ['50 görev tamamla', 'Complete 50 tasks'], () => tasksDoneTotal() >= 50],
    ['classes10', '🎓', ['Derslerin yıldızı', 'Class star'], ['10 derse katıl', 'Attend 10 classes'], () => Object.values(S.att).filter((v) => v === 'y').length >= 10],
    ['goal1', '🏆', ['Hayal gerçek oldu', 'Dream come true'], ['Bir hedefi tamamla', 'Complete a goal'], () => goalsDone() >= 1],
    ['journal7', '📔', ['Sevgili günlük', 'Dear diary'], ['7 gün günlük yaz', 'Journal on 7 days'], () => journalDays().length >= 7],
    ['challenge1', '🥇', ['Meydan okuyan', 'Challenger'], ['Bir meydan okumayı tamamla', 'Complete a challenge'], () => S.challengesDone.length >= 1],
    ['journey1', '🗺️', ['Gezgin', 'Explorer'], ['Bir yolculuğu tamamla', 'Complete a journey'], () => S.journeysDone.length >= 1],
  ];
  const earnedBadges = () => BADGES.filter((b) => { try { return b[4](); } catch (e) { return false; } }).map((b) => b[0]);

  function checkRewards(silent) {
    const earned = earnedBadges();
    const lvl = petLevel().level;
    if (S.badgesSeen == null || silent) { S.badgesSeen = earned; S.levelSeen = lvl; return; }
    const fresh = earned.filter((id) => !S.badgesSeen.includes(id));
    let delay = 600;
    if (fresh.length) {
      const b = BADGES.find((x) => x[0] === fresh[0]);
      setTimeout(() => { toast(t('newBadge', { b: b[1] + ' ' + b[2][li()] })); confetti(70); sfx.success(); }, delay);
      delay += 2600;
      S.badgesSeen = S.badgesSeen.concat(fresh);
    }
    if (lvl > (S.levelSeen || 1)) {
      const gift = SHOP.find((it) => it.gift && it.gift > (S.levelSeen || 1) && it.gift <= lvl);
      setTimeout(() => {
        toast(gift ? t('levelUpGift', { n: lvl, g: gift.ic + ' ' + gift.name[li()] }) : t('levelUp', { n: lvl }), { label: t('see'), fn: () => go('me', 'pet') });
        confetti(110); sfx.success();
      }, delay);
    }
    const changed = fresh.length || lvl > (S.levelSeen || 1);
    S.levelSeen = Math.max(lvl, S.levelSeen || 1);
    if (changed) save();
  }

  // What the pet says when tapped: useful first, sweet otherwise.
  function petLine() {
    const d = ymd();
    if (petMood() === 'sleep') return t('petSleep');
    if (petMissing) { petMissing = false; return t('petMissed'); }
    const lines = [];
    if (isHoliday()) lines.push(t(ymd().slice(5) >= '12-25' || ymd().slice(5) <= '01-06' ? 'petNewYear' : 'petXmas'));
    const water = habitsDue(d).find((h) => (h.target || 1) > 1 && !h.log[d]);
    if (water) lines.push(t('petCount', { e: water.emoji, n: habitCount(water, d), t: water.target, h: water.name }));
    const ex = upcomingExams()[0];
    if (ex && daysBetween(d, ex.date) <= 3) lines.push(t('petExam', { s: examTitle(ex), c: lc(examCountdown(ex)) }));
    const left = tasksOn(d).filter((x) => !x.done).length;
    const p = dayProgress(d);
    if (p.total && p.done === p.total) lines.push(t('petAllDone'));
    else if (left) lines.push(t('petTasksLeft', { n: left }));
    const cls = classesOn(d).find((c) => hmToMin(c.start) > nowMin());
    if (cls) lines.push(t('petNextClass', { c: cls.c.name, time: cls.start }));
    const sweet = L().petSweet || I18N.tr.petSweet;
    lines.push(sweet[Math.floor(Math.random() * sweet.length)]);
    return lines[Math.floor(Math.random() * Math.min(lines.length, 2))] || lines[0];
  }
