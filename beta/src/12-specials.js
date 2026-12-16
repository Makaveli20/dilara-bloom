  /* ---------- special days: birthdays, anniversaries, trips. A countdown on Today (a week before), the list in Me ----------
     S.specials: { id, title, date (YYYY-MM-DD), yearly, emoji, created, from? }. Yağız can add them from his panel
     (ids "r-…"), and the assistant can too. */
  const SPECIAL_EMOJI = ['🎂', '💕', '🎉', '🎁', '✈️', '🎓', '🎵', '🌸', '🏖️', '⭐'];
  function specialEmojiFor(title) {
    const s = trLower(title || '');
    if (/doğum|birthday|bday/.test(s)) return '🎂';
    if (/yıl ?dönüm|anniversary|sevgililer|valentine|buluşma|date night/.test(s)) return '💕';
    if (/tatil|gezi|seyahat|uçuş|trip|holiday|flight|travel/.test(s)) return '✈️';
    if (/konser|concert|festival/.test(s)) return '🎵';
    if (/mezuniyet|graduation/.test(s)) return '🎓';
    return '🎉';
  }
  // Upcoming special days with their next date and days left, nearest first. One-off days that have passed drop out.
  function specialsUpcoming() {
    const today = ymd();
    return S.specials.map((x) => ({ x, d: specialNext(x) })).filter((o) => o.d)
      .map((o) => ({ ...o, n: daysBetween(today, o.d) })).sort((a, b) => a.n - b.n || String(a.x.title).localeCompare(String(b.x.title)));
  }
  const specialLeft = (n) => (n === 0 ? t('spToday') : n === 1 ? t('tomorrow') : t('spInDays', { n }));
  // Today: the nearest special day, only in its last week, and a little party on the day itself.
  function specialCard() {
    const up = specialsUpcoming()[0];
    if (!up || up.n > 7) return '';
    const { x, n, d } = up;
    if (n === 0 && S.hints['sp-' + x.id] !== d) {
      S.hints['sp-' + x.id] = d;
      quietSave();
      setTimeout(() => { confetti(40); sfx.chime(); }, 500);
    }
    return `<button class="card specialrow ${n === 0 ? 'on' : ''}" data-act="go" data-tab="me" data-sub="specials" aria-label="${esc(`${x.title}, ${specialLeft(n)}`)}">
      <span class="sp-emoji" aria-hidden="true">${esc(x.emoji || '🎉')}</span>
      <span class="grow"><span class="block sp-t ellipsis">${n === 0 ? te('spTodayTitle', { s: x.title }) : esc(x.title)}</span>
        <span class="tiny block">${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
      ${n === 0 ? '' : `<span class="pill ${n <= 1 ? 'hot' : 'soft'} nowrap">${esc(specialLeft(n))}</span>`}</button>`;
  }
  function specialRow(o) {
    const { x, n, d } = o;
    const when = fmtDate(d, { day: 'numeric', month: 'long', ...(x.yearly || d.slice(0, 4) === ymd().slice(0, 4) ? {} : { year: 'numeric' }) });
    return `<button class="card specialrow" data-act="editspecial" data-id="${esc(x.id)}">
      <span class="sp-emoji" aria-hidden="true">${esc(x.emoji || '🎉')}</span>
      <span class="grow"><span class="block sp-t ellipsis">${esc(x.title)}</span>
        <span class="tiny block">${esc(when)}${x.yearly ? ' · ' + t('spYearly') : ''}${x.from ? ' · 💌 ' + esc(x.from) : ''}</span></span>
      <span class="pill ${n <= 1 ? 'hot' : n <= 7 ? '' : 'soft'} nowrap">${esc(specialLeft(n))}</span></button>`;
  }
  function viewSpecials() {
    const head = subHead(t('specials') + ' 🎉');
    const list = specialsUpcoming();
    if (!list.length) return head + emptyState('🎂', t('noSpecials'), 'newspecial', t('addSpecial'));
    return `${head}<p class="small">${t('specialsHint')}</p><div class="mt">${list.map(specialRow).join('')}</div>
      <button class="fab" data-act="newspecial" aria-label="${t('addSpecial')}">＋</button>`;
  }
  function specialForm(sp) {
    const isNew = !sp;
    const x = sp ? { ...sp } : { title: '', date: '', yearly: true, emoji: '' };
    let yearly = !!x.yearly, emoji = x.emoji || '', picked = !!x.emoji;
    openModal(`
      <h3>${isNew ? t('addSpecial') : t('editSpecial')} 🎉</h3>
      <label class="f" for="sptitle">${t('spWhat')}</label>
      <input class="inp" id="sptitle" maxlength="60" value="${esc(x.title)}" placeholder="${t('spWhatPh')}" autocomplete="off" ${isNew ? 'autofocus' : ''}>
      <label class="f" for="spdate">${t('date')}</label>
      <input class="inp" type="date" id="spdate" value="${esc(x.date)}">
      <div class="setrow"><div><div class="lbl">🔁 ${t('spYearlyQ')}</div><div class="desc">${t('spYearlyDesc')}</div></div>
        <button type="button" class="switch ${yearly ? 'on' : ''}" id="spyearly" role="switch" aria-checked="${yearly}" aria-label="${t('spYearlyQ')}"></button></div>
      <label class="f">${t('icon')}</label>
      <div class="emojipick sp-pick" id="spemoji">${SPECIAL_EMOJI.map((e) => `<button type="button" class="${e === emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div>
      <div class="err" id="sperr" role="alert"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" data-act="close">${t('cancel')}</button>` : `<button class="btn danger" id="spdel">${t('del')}</button>`}
        <button class="btn" id="spsave">${t('save')}</button>
      </div>`, (el) => {
      const title = $('#sptitle', el), box = $('#spemoji', el);
      const mark = () => box.querySelectorAll('button').forEach((b) => { const on = b.dataset.e === emoji; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      // until she picks one herself, the icon follows what she types (doğum günü → 🎂)
      title.addEventListener('input', () => { if (!picked) { emoji = specialEmojiFor(title.value); mark(); } });
      box.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; emoji = b.dataset.e; picked = true; mark(); });
      $('#spyearly', el).addEventListener('click', (ev) => { yearly = !yearly; ev.currentTarget.classList.toggle('on', yearly); ev.currentTarget.setAttribute('aria-checked', yearly); });
      $('#spsave', el).addEventListener('click', () => {
        const name = title.value.trim(), date = $('#spdate', el).value;
        const err = !name ? t('errSpTitle') : !isYmd(date) ? t('errSpDate') : !yearly && date < ymd() ? t('errSpPast') : '';
        if (err) { $('#sperr', el).textContent = err; (name ? $('#spdate', el) : title).focus(); return; }
        const data = { title: name, date, yearly, emoji: emoji || specialEmojiFor(name) };
        if (sp) Object.assign(sp, data);
        else S.specials.push({ id: uid(), created: Date.now(), ...data });
        save();
        closeModal();
        render();
        const next = specialNext(sp || data), n = next ? daysBetween(ymd(), next) : -1;
        toast(n < 0 ? t('saved') : t('spSaved', { d: n > 1 ? t('spLeft', { n }) : specialLeft(n) }));
      });
      if (!isNew) $('#spdel', el).addEventListener('click', () => {
        const idx = S.specials.indexOf(sp);
        confirmSheet(t('delSpecialQ'), sp.title, t('del'), () => {
          S.specials = S.specials.filter((y) => y !== sp);
          save(); render();
          toast(t('deleted'), { label: t('undo'), fn: () => { S.specials.splice(Math.max(0, idx), 0, sp); save(); render(); } });
        });
      });
      if (!picked && x.title) { emoji = specialEmojiFor(x.title); mark(); }
    }, { label: isNew ? t('addSpecial') : t('editSpecial') });
  }
