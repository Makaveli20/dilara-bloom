  /* ---------- quick add: "yarın 16:30 kütüphane", "her pazartesi spor", "cuma 14.00 sınav !" ---------- */
  const NB = '(?<![\\p{L}\\p{N}])', NA = '(?![\\p{L}\\p{N}])';
  const SUF = "(?:['’]?(?:ya|ye|na|ne|a|e|da|de|ta|te|dan|den|tan|ten|ki)(?: kadar)?)?";
  const DAY_NAMES = { pazartesi: 1, pazar: 0, salı: 2, sali: 2, çarşamba: 3, carsamba: 3, perşembe: 4, persembe: 4, cumartesi: 6, cuma: 5,
    monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 0 };
  const DAY_RE = 'pazartesi|pazar|salı|sali|çarşamba|carsamba|perşembe|persembe|cumartesi|cuma|monday|tuesday|wednesday|thursday|friday|saturday|sunday';
  const MONTHS = { ocak: 1, oca: 1, şubat: 2, şub: 2, subat: 2, mart: 3, mar: 3, nisan: 4, nis: 4, mayıs: 5, mayis: 5, may: 5, haziran: 6, haz: 6, temmuz: 7, tem: 7,
    ağustos: 8, agustos: 8, ağu: 8, eylül: 9, eylul: 9, eyl: 9, ekim: 10, eki: 10, kasım: 11, kasim: 11, kas: 11, aralık: 12, aralik: 12, ara: 12,
    january: 1, jan: 1, february: 2, feb: 2, march: 3, april: 4, apr: 4, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
    september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12 };
  const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
  const CTX = { sabah: 'morning', 'öğleden sonra': 'afternoon', öğlen: 'noon', öğle: 'noon', akşam: 'evening', gece: 'night',
    morning: 'morning', noon: 'noon', afternoon: 'afternoon', evening: 'evening', night: 'night', tonight: 'evening' };
  const CTX_RE = 'öğleden sonra|öğlen|öğle|sabah|akşam|gece|morning|afternoon|evening|night';
  const CTX_DEFAULT = { morning: '09:00', noon: '12:00', afternoon: '15:00', evening: '19:00', night: '22:00' };
  const DATE_WORD_RE = new RegExp(`${NB}(?:bugün|yarın|today|tomorrow|tonight|haftaya|${DAY_RE})`, 'u');

  function to24(h, m, ctx, bare) {
    if (h > 23 || m > 59) return null;
    if (ctx === 'am' || ctx === 'morning') { if (h === 12) h = 0; }
    else if (ctx === 'pm' || ctx === 'afternoon' || ctx === 'evening') { if (h < 12) h += 12; }
    else if (ctx === 'night') { if (h >= 5 && h < 12) h += 12; }
    else if (ctx === 'noon') { if (h < 5) h += 12; }
    else if (bare && h >= 1 && h <= 6) h += 12; // "3'te" or "3:30" almost always means the afternoon
    return `${pad(h)}:${pad(m)}`;
  }
  function validYmd(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? ymd(dt) : null;
  }
  function nextDow(base, wdIdx, nextWeek) {
    if (nextWeek) return addDays(mondayOf(base), 7 + ((wdIdx + 6) % 7));
    let diff = (wdIdx - dow(base) + 7) % 7;
    if (diff === 0) diff = 7;
    return addDays(base, diff);
  }

  // Pulls a date, time, repetition and priority out of a typed task. `ignore` holds kinds the user switched off.
  function parseQuick(text, ignore, base) {
    ignore = ignore || new Set();
    base = base || ymd();
    const orig = String(text || '');
    let work = trLower(orig);
    if (work.length !== orig.length) work = orig.toLowerCase();
    const spans = [];
    const out = { date: null, time: null, days: null, prio: false, ctxTime: null };
    const mark = (s, e) => { spans.push([s, e]); work = work.slice(0, s) + ' '.repeat(e - s) + work.slice(e); };
    const each = (re, fn) => {
      re.lastIndex = 0;
      const found = [];
      let m;
      while ((m = re.exec(work))) { found.push({ m, i: m.index }); if (!m[0].length) re.lastIndex++; }
      found.forEach(({ m, i }) => { if (work.slice(i, i + m[0].length) !== m[0]) return; if (fn(m) !== false) mark(i, i + m[0].length); });
    };
    const dayList = (s) => s.split(/\s*(?:,|\bve\b|\band\b)\s*/u).map((w) => DAY_NAMES[w.trim()]).filter((v) => v != null);

    // 1) repetition
    if (!ignore.has('repeat')) {
      const set = (days) => { if (!out.days) { out.days = days; return true; } return false; };
      // weekdays/weekends first, so "hafta içi her gün" means Monday to Friday, not every day
      const EVERY = '(?:\\s+her\\s*gün(?:ü)?|\\s+every\\s*day)?';
      each(new RegExp(`${NB}(?:(?:her\\s+)?hafta\\s*içi(?:leri)?|every\\s+weekday|weekdays)${EVERY}${NA}`, 'gu'), () => set([1, 2, 3, 4, 5]));
      each(new RegExp(`${NB}(?:(?:her\\s+)?hafta\\s*sonu|hafta\\s*sonları|every\\s+weekend|weekends)${EVERY}${NA}`, 'gu'), () => set([0, 6]));
      each(new RegExp(`${NB}(?:her\\s*gün(?:ü)?|every\\s*day|everyday|daily)${NA}`, 'gu'), () => set([0, 1, 2, 3, 4, 5, 6]));
      each(new RegExp(`${NB}(?:her|every)\\s+((?:${DAY_RE})(?:\\s*(?:,|ve|and)\\s*(?:${DAY_RE}))*)(?:\\s+günü)?${NA}`, 'gu'), (m) => set(dayList(m[1])));
      each(new RegExp(`${NB}(${DAY_RE})(?:leri|ları|lari|s)${NA}`, 'gu'), (m) => set([DAY_NAMES[m[1]]]));
    }
    // 2) times
    const hasDateWord = DATE_WORD_RE.test(work);
    if (!ignore.has('time')) {
      const setT = (v) => { if (v && !out.time) { out.time = v; return true; } return false; };
      each(new RegExp(`${NB}(?:(?:(bu)\\s+)?(${CTX_RE})\\s+)?(?:(saat|at)\\s+)?(\\d{1,2})(?:([:.])(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?(['’]?(?:da|de|ta|te|dan|den|tan|ten|a|e|ya|ye)(?: kadar)?)?(?![\\p{L}\\p{N}]|[./]\\d)`, 'gu'), (m) => {
        const [, bu, ctxW, saat, hs, sep, mms, ap, suf] = m;
        const h = Number(hs), mm = mms ? Number(mms) : 0;
        const loc = suf && /^['’]?(da|de|ta|te)$/.test(suf);
        const ctx = ap ? (ap[0] === 'a' ? 'am' : 'pm') : ctxW ? CTX[ctxW] : null;
        if (sep === '.') {
          // "16.30" is a time; "10.12" is 10 December unless a day or a repetition was named, or "saat" was written
          const asTime = saat || mm > 12 || mms === '00' || hasDateWord || out.days || h > 31;
          if (!asTime) return false;
        }
        if (!(sep || ap || saat || ctxW || loc)) return false;
        const v = to24(h, mm, ctx, !ctx && hs.length === 1 && (!!sep || loc || !!saat));
        if (!setT(v)) return false;
        out.timeAmb = !ctx && h <= 12;
        if (bu && !ignore.has('date') && !out.date) out.date = base; // "bu akşam 8"
        return true;
      });
      each(new RegExp(`${NB}(?:öğlen|noon)${NA}(?=\\s*$)`, 'gu'), () => setT('12:00'));
    }
    // 3) dates
    if (!ignore.has('date')) {
      const setD = (v, ctxW) => {
        if (!v || out.date) return false;
        out.date = v;
        if (ctxW && CTX[ctxW]) out.ctxTime = CTX_DEFAULT[CTX[ctxW]];
        return true;
      };
      const C = `(?:\\s+(${CTX_RE}))?`;
      each(new RegExp(`${NB}(?:bu\\s+(akşam|gece|sabah)|tonight)${NA}`, 'gu'), (m) => setD(base, m[1] || 'evening'));
      each(new RegExp(`${NB}(?:öbür\\s*gün|ertesi\\s*gün|yarından\\s+sonra|day\\s+after\\s+tomorrow)${SUF}${C}${NA}`, 'gu'), (m) => setD(addDays(base, 2), m[1]));
      each(new RegExp(`${NB}(?:bugün|today)${SUF}${C}${NA}`, 'gu'), (m) => setD(base, m[1]));
      each(new RegExp(`${NB}(?:yarın|tomorrow)${SUF}${C}${NA}`, 'gu'), (m) => setD(addDays(base, 1), m[1]));
      each(new RegExp(`${NB}(?:haftaya|gelecek\\s+hafta|next)\\s+(${DAY_RE})(?:\\s+günü)?${SUF}${NA}`, 'gu'), (m) => setD(nextDow(base, DAY_NAMES[m[1]], true)));
      each(new RegExp(`${NB}(?:haftaya|gelecek\\s+hafta|next\\s+week)${NA}`, 'gu'), () => setD(addDays(base, 7)));
      each(new RegExp(`${NB}(${DAY_RE})(?:\\s+günü|${SUF})${C}${NA}`, 'gu'), (m) => {
        if (m[1] === 'pazar' && m[0].trim() !== 'pazar' && !/günü/.test(m[0])) return false; // "pazara git" = go to the market
        return setD(nextDow(base, DAY_NAMES[m[1]], false), m[2]);
      });
      const yr = (d, m, y) => {
        const by = Number(base.slice(0, 4));
        if (y) return validYmd(y < 100 ? 2000 + y : y, m, d);
        const v = validYmd(by, m, d);
        return v && v < base ? validYmd(by + 1, m, d) : v;
      };
      each(new RegExp(`${NB}(\\d{1,2})\\s+(${MONTH_RE})(?:\\s+(\\d{4}))?${SUF}${NA}`, 'gu'), (m) => setD(yr(Number(m[1]), MONTHS[m[2]], m[3] && Number(m[3]))));
      each(new RegExp(`${NB}(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?${NA}`, 'gu'), (m) => setD(yr(Number(m[2]), MONTHS[m[1]])));
      each(new RegExp(`${NB}(\\d{1,2})([./])(\\d{1,2})(?:\\2(\\d{4}|\\d{2}))?${SUF}(?![\\p{L}\\p{N}]|[./]\\d)`, 'gu'), (m) => setD(yr(Number(m[1]), Number(m[3]), m[4] && Number(m[4]))));
    }
    // 4) priority: a separate "!" or "!!"
    if (!ignore.has('prio')) each(/(^|\s)(!{1,3})(?=\s|$)/g, () => { if (out.prio) return false; out.prio = true; return true; });

    if (!out.time && out.ctxTime && !ignore.has('time')) out.time = out.ctxTime;
    // "tonight at 8": the day word says evening, so 8 means 20:00
    else if (out.time && out.timeAmb && out.ctxTime && out.ctxTime >= '15:00' && out.time < '12:00') out.time = minToHm(hmToMin(out.time) + 720);
    let title = orig;
    spans.sort((a, b) => b[0] - a[0]).forEach(([s, e]) => { title = title.slice(0, s) + ' ' + title.slice(e); });
    title = title.replace(/\s+/g, ' ').replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '').trim();
    // "yarın 15:00 fizik ödevi" leaves "fizik ödevi": start it with a capital, as a typed title would (but not "iPhone")
    if (spans.some(([s0]) => s0 === 0) && /^\p{Ll}(?!\p{Lu})/u.test(title)) title = title.charAt(0).toLocaleUpperCase('tr-TR') + title.slice(1);
    return { title, date: out.date, time: out.time, days: out.days, prio: out.prio };
  }

  /* shared task fields (quick add details and the edit sheet) */
  const REPEATS = [['none', null], ['daily', [0, 1, 2, 3, 4, 5, 6]], ['weekdays', [1, 2, 3, 4, 5]], ['custom', null]];
  function repeatKind(days) {
    if (!days || !days.length) return 'none';
    const s = days.slice().sort().join();
    if (s === '0,1,2,3,4,5,6') return 'daily';
    if (s === '1,2,3,4,5') return 'weekdays';
    return 'custom';
  }
  function taskFieldsHtml(x) {
    const rk = repeatKind(x.days);
    return `<div class="row">
        <div class="grow"><label class="f" for="fdate" id="fdatel">${rk === 'none' ? t('date') : t('startDate')}</label><input class="inp" type="date" id="fdate" value="${x.date || ymd()}"></div>
        <div class="grow"><label class="f" for="ftime">${t('timeOpt')}</label><input class="inp" type="time" id="ftime" value="${x.time || ''}"></div>
      </div>
      <label class="f">${t('priority')}</label>
      <div class="seg" id="fprio"><button type="button" data-p="1" class="${x.priority !== 2 ? 'on' : ''}" aria-pressed="${x.priority !== 2}">${t('normal')}</button><button type="button" data-p="2" class="${x.priority === 2 ? 'on' : ''}" aria-pressed="${x.priority === 2}">❗ ${t('important')}</button></div>
      <label class="f">🔁 ${t('repeat')}</label>
      <div class="seg" id="frep">${REPEATS.map(([k]) => `<button type="button" data-r="${k}" class="${rk === k ? 'on' : ''}" aria-pressed="${rk === k}">${t('rep_' + k)}</button>`).join('')}</div>
      <div class="days mt-s ${rk === 'custom' ? '' : 'hidden'}" id="fdays">${DAY_ORDER.map((d) => `<button type="button" data-d="${d}" class="${(x.days || []).includes(d) ? 'on' : ''}" aria-pressed="${(x.days || []).includes(d)}">${esc(wd(d))}</button>`).join('')}</div>
      <div class="setrow"><div><div class="lbl">🔔 ${t('remind')}</div><div class="desc">${t('remindDesc')}</div></div>
        <button type="button" class="switch ${x.remind ? 'on' : ''}" id="fremind" role="switch" aria-checked="${!!x.remind}" aria-label="${t('remind')}"></button></div>
      <div id="fsubwrap" class="${rk === 'none' ? '' : 'hidden'}">
        <label class="f">☑️ ${t('subtasks')}</label>
        <div id="fsubs">${(x.sub || []).map((s) => subRowHtml(s)).join('')}</div>
        <div class="row mt-s"><input class="inp grow" id="fsubin" maxlength="80" placeholder="${t('addSubtask')}" aria-label="${t('addSubtask')}" autocomplete="off" enterkeyhint="enter">
          <button type="button" class="iconbtn" id="fsubadd" aria-label="${t('add')}">＋</button></div>
      </div>`;
  }
  const subRowHtml = (s) => `<div class="subtask ${s.done ? 'done' : ''}" data-sid="${esc(s.id)}"><button type="button" class="check ${s.done ? 'on' : ''}" data-sub="toggle" aria-label="${esc(s.t)}" aria-pressed="${!!s.done}">${s.done ? '✓' : ''}</button>
    <span>${esc(s.t)}</span><button type="button" class="iconbtn flat sm-x" data-sub="rm" aria-label="${t('del')}: ${esc(s.t)}">✕</button></div>`;
  // Wires the fields; returns get() for their values and set() to fill fields she has not touched.
  function bindTaskFields(el, x) {
    let prio = x.priority === 2 ? 2 : 1, remind = !!x.remind, rk = repeatKind(x.days);
    const days = new Set(x.days && x.days.length ? x.days : [dow(x.date || ymd())]);
    const subs = (x.sub || []).map((s) => ({ ...s }));
    const touched = {};
    const segPick = (sel, attr, val) => $$(sel + ' button', el).forEach((b) => { const on = b.dataset[attr] === String(val); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const showRepeat = () => {
      $('#fdays', el).classList.toggle('hidden', rk !== 'custom');
      $('#fsubwrap', el).classList.toggle('hidden', rk !== 'none');
      $('#fdatel', el).textContent = rk === 'none' ? t('date') : t('startDate');
    };
    const syncDays = () => $$('#fdays button', el).forEach((b) => { const on = days.has(Number(b.dataset.d)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('#fprio', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; prio = Number(b.dataset.p); touched.prio = true; segPick('#fprio', 'p', prio); });
    $('#frep', el).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      rk = b.dataset.r; touched.repeat = true;
      if (rk === 'custom' && !days.size) days.add(dow($('#fdate', el).value || ymd()));
      segPick('#frep', 'r', rk); syncDays(); showRepeat();
    });
    $('#fdays', el).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = Number(b.dataset.d);
      if (days.has(d)) { if (days.size > 1) days.delete(d); } else days.add(d);
      touched.repeat = true; syncDays();
    });
    $('#fremind', el).addEventListener('click', (e) => {
      remind = !remind; touched.remind = true;
      e.currentTarget.classList.toggle('on', remind); e.currentTarget.setAttribute('aria-checked', remind);
      if (remind) askNotif(true);
    });
    $('#fdate', el).addEventListener('input', () => { touched.date = true; });
    $('#ftime', el).addEventListener('input', () => {
      touched.time = true;
      if ($('#ftime', el).value && !touched.remind && !remind) { remind = true; $('#fremind', el).classList.add('on'); $('#fremind', el).setAttribute('aria-checked', true); }
    });
    const subBox = $('#fsubs', el), subIn = $('#fsubin', el);
    const addSub = () => {
      const v = subIn.value.trim(); if (!v) return;
      const s = { id: uid(), t: v.slice(0, 80), done: false };
      subs.push(s); subBox.insertAdjacentHTML('beforeend', subRowHtml(s)); subIn.value = ''; subIn.focus();
    };
    $('#fsubadd', el).addEventListener('click', addSub);
    subIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } });
    subBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sub]'); if (!b) return;
      const row = b.closest('.subtask'), s = subs.find((y) => y.id === row.dataset.sid); if (!s) return;
      if (b.dataset.sub === 'rm') { subs.splice(subs.indexOf(s), 1); row.remove(); return; }
      s.done = !s.done; row.classList.toggle('done', s.done); b.classList.toggle('on', s.done); b.textContent = s.done ? '✓' : ''; b.setAttribute('aria-pressed', s.done);
      if (s.done) sfx.tick();
    });
    return {
      get() {
        const dsel = rk === 'none' ? null : rk === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : rk === 'weekdays' ? [1, 2, 3, 4, 5] : [...days].sort();
        const time = $('#ftime', el).value || '';
        return { date: $('#fdate', el).value || ymd(), time, priority: prio, remind: remind && !!time, days: dsel, sub: subs };
      },
      set(p) { // values from the quick-add parser
        if (!touched.date) $('#fdate', el).value = p.date || x.date || ymd();
        if (!touched.time) {
          $('#ftime', el).value = p.time || '';
          if (!touched.remind) { remind = !!p.time; $('#fremind', el).classList.toggle('on', remind); $('#fremind', el).setAttribute('aria-checked', remind); }
        }
        if (!touched.prio) { prio = p.prio ? 2 : 1; segPick('#fprio', 'p', prio); }
        if (!touched.repeat) {
          rk = repeatKind(p.days);
          if (p.days) { days.clear(); p.days.forEach((d) => days.add(d)); }
          segPick('#frep', 'r', rk); syncDays(); showRepeat();
        }
      },
    };
  }
  function makeTask(title, v) {
    if (v.days) {
      const start = v.date && v.date >= ymd() ? v.date : ymd();
      S.recurring.push({ id: uid(), title, time: v.time, priority: v.priority, remind: v.remind, days: v.days, start, done: {}, skip: {} });
      return start;
    }
    S.tasks.push({ id: uid(), title, date: v.date, time: v.time, priority: v.priority, remind: v.remind, done: false, sub: v.sub || [] });
    return v.date;
  }
  // The + sheet: a task (the default) or a note, picked with the tabs on top. Text she typed moves along when she switches.
  function qaModes(mode) {
    const modes = [['task', '✏️ ' + t('qaTask')], ['note', '📝 ' + t('qaNote')]];
    if (aiReady()) modes.push(['ai', '✨ ' + t('qaAi')]);
    return `<div class="seg qa-seg" role="tablist" aria-label="${t('qaWhat')}">${modes.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === mode}" class="${k === mode ? 'on' : ''}" data-m="${k}">${l}</button>`).join('')}</div>`;
  }
  function bindQaModes(el, text) {
    $('.qa-seg', el).addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (b && !b.classList.contains('on')) { S.hints.qaMode = b.dataset.m; save(); quickAdd(b.dataset.m, text()); }
    });
  }
  function quickNote(carry) {
    let course = '';
    openModal(`${qaModes('note')}
      <textarea class="inp mt" id="qnote" rows="5" maxlength="5000" placeholder="${t('qaNotePh')}" aria-label="${t('qaNote')}" autofocus>${esc(carry || '')}</textarea>
      ${S.courses.length ? `<label class="f">${t('noteCourse')}</label>${courseChips('qncourse', '')}` : ''}
      <div class="err" id="qnerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="qnsave">${t('save')}</button></div>`, (el) => {
      const box = $('#qnote', el);
      bindQaModes(el, () => box.value);
      bindCourseChips($('#qncourse', el), (id) => { course = id; });
      $('#qnsave', el).addEventListener('click', () => {
        if (!box.value.trim()) { $('#qnerr', el).textContent = t('errNote'); box.focus(); return; }
        const n = makeNote(box.value, course);
        save(); closeModal(); sfx.pop(); render();
        toast(t('noteSaved'), { label: t('open'), fn: () => openNote(n.id) });
      });
    }, { label: t('qaNote') });
  }
  // With no mode given, the sheet opens on the tab she used last.
  function quickAdd(mode, carry) {
    mode = mode || S.hints.qaMode || 'task';
    if (mode === 'note') return quickNote(carry);
    if (mode === 'ai' && aiReady()) return assistantSheet(carry);
    const base = ui.date;
    const ignore = new Set();
    openModal(`${qaModes('task')}
      <input class="inp big mt" id="qtext" maxlength="160" value="${esc(String(carry || '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 160))}" placeholder="${t('qaPh')}" autocomplete="off" enterkeyhint="done" aria-label="${t('title')}" aria-describedby="qhint" autofocus>
      <div class="chips mt-s" id="qchips" aria-live="polite"></div>
      <p class="tiny mt-s" id="qhint">${t('qaHint')}</p>
      <button type="button" class="detail-toggle" id="qmore" aria-expanded="false" aria-controls="qdetails">${t('details')} ▸</button>
      <div id="qdetails" class="hidden">${taskFieldsHtml({ date: base, time: '', priority: 1, remind: false, days: null, sub: [] })}</div>
      <div class="err" id="qerr" role="alert"></div>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="qsave">${t('add')}</button></div>`, (el) => {
      const f = bindTaskFields(el, { date: base, priority: 1, days: null, sub: [] });
      const inp = $('#qtext', el), chips = $('#qchips', el);
      let parsed = parseQuick('', ignore, base);
      const refresh = () => {
        parsed = parseQuick(inp.value, ignore, base);
        const c = [];
        if (parsed.days) c.push(['repeat', '🔁 ' + repeatLabel(parsed.days)]);
        if (parsed.date) c.push(['date', '📅 ' + relDay(parsed.date)]);
        if (parsed.time) c.push(['time', '⏰ ' + parsed.time]);
        if (parsed.prio) c.push(['prio', '❗ ' + t('important')]);
        chips.innerHTML = c.map(([k, l]) => `<button type="button" class="chip on" data-k="${k}" aria-label="${esc(l)}: ${t('undoParse')}">${esc(l)} <span class="x" aria-hidden="true">✕</span></button>`).join('');
        f.set(parsed);
      };
      chips.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; ignore.add(b.dataset.k); refresh(); inp.focus(); });
      inp.addEventListener('input', () => { if (!inp.value.trim()) ignore.clear(); refresh(); });
      $('#qmore', el).addEventListener('click', (e) => {
        const box = $('#qdetails', el), open = box.classList.toggle('hidden') === false;
        e.currentTarget.setAttribute('aria-expanded', open);
        e.currentTarget.textContent = `${t('details')} ${open ? '▾' : '▸'}`;
      });
      const submit = () => {
        const title = (parsed.title || inp.value).trim();
        if (!title) { $('#qerr', el).textContent = t('errTitle'); inp.focus(); return; }
        const d = makeTask(title.slice(0, 120), f.get());
        save(); closeModal();
        if (d !== ui.date && !f.get().days) toast(t('addedFor', { d: relDay(d) }), { label: t('see'), fn: () => { ui.date = d; render(); } });
        else sfx.pop();
        render();
      };
      $('#qsave', el).addEventListener('click', submit);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      bindQaModes(el, () => inp.value);
      refresh();
    }, { label: t('newTask') });
  }

  // Edit sheet for a task or for one day of a repeating task.
  function taskForm(id) {
    const found = findTask(id);
    if (!found) return;
    const rec = found.rec, x = rec ? { ...rec, date: found.date } : found.task;
    const instDate = found.date;
    openModal(`
      <h3>${t('editTask')} ✏️</h3>
      <label class="f" for="ftitle">${t('title')}</label>
      <input class="inp" id="ftitle" maxlength="120" value="${esc(x.title)}" autocomplete="off">
      ${x.from ? `<p class="tiny mt-s">💌 ${te('fromTask2', { from: x.from })}</p>` : ''}
      ${rec ? `<p class="tiny mt-s">🔁 ${t('recurringNote')}</p>` : ''}
      ${taskFieldsHtml({ ...x, date: rec ? rec.start : x.date, days: rec ? rec.days : null })}
      <div class="err" id="ferr" role="alert"></div>
      <div class="actions wrap3">
        <button class="btn danger" id="fdel">${t('del')}</button>
        ${!rec && !x.done ? `<button class="btn soft" id="fpost">${t('postpone')}</button>` : ''}
        <button class="btn" id="fsave">${t('save')}</button>
      </div>`, (el) => {
      const f = bindTaskFields(el, { ...x, date: rec ? rec.start : x.date, days: rec ? rec.days : null });
      const title = $('#ftitle', el);
      const submit = () => {
        const v = f.get();
        const tt = title.value.trim();
        if (!tt) { $('#ferr', el).textContent = t('errTitle'); title.focus(); return; }
        if (rec) {
          if (!v.days) {
            // no longer repeating: end the series and keep this day as a normal task
            rec.end = addDays(instDate, -1);
            S.tasks.push({ id: uid(), title: tt, date: instDate, time: v.time, priority: v.priority, remind: v.remind, done: !!rec.done[instDate], sub: [] });
            delete rec.done[instDate];
          } else {
            if (rec.time !== v.time) Object.keys(S.notified).filter((k) => k.startsWith('t-' + rec.id)).forEach((k) => delete S.notified[k]);
            Object.assign(rec, { title: tt, time: v.time, priority: v.priority, remind: v.remind, days: v.days });
          }
        } else if (v.days) {
          S.tasks = S.tasks.filter((y) => y !== x);
          makeTask(tt, v);
        } else {
          if (x.time !== v.time || x.date !== v.date) delete S.notified['t-' + x.id];
          Object.assign(x, { title: tt, date: v.date, time: v.time, priority: v.priority, remind: v.remind, sub: v.sub });
        }
        save(); closeModal(); render();
      };
      $('#fsave', el).addEventListener('click', submit);
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      const post = $('#fpost', el);
      if (post) post.addEventListener('click', () => { closeModal(); postponeTask(x.id); });
      $('#fdel', el).addEventListener('click', () => {
        if (!rec) {
          closeModal();
          deleteTask(x.id);
          return;
        }
        openModal(`<h3>${t('delRecQ')}</h3><p class="small">${esc(rec.title)}</p>
          <div class="stack mt"><button class="btn soft block" id="dskip">${t('skipOnly', { d: relDay(instDate) })}</button>
          <button class="btn danger block" id="dall">${t('delSeries')}</button>
          <button class="btn ghost block" data-act="close">${t('cancel')}</button></div>`, (el2) => {
          $('#dskip', el2).addEventListener('click', () => { rec.skip[instDate] = true; delete rec.done[instDate]; save(); closeModal(); render(); toast(t('skipped')); });
          $('#dall', el2).addEventListener('click', () => { S.recurring = S.recurring.filter((r) => r !== rec); save(); closeModal(); render(); toast(t('deleted')); });
        }, { label: t('delRecQ') });
      });
    }, { label: t('editTask') });
  }
  function deleteTask(id) {
    const i = S.tasks.findIndex((y) => y.id === id);
    if (i < 0) return;
    const [x] = S.tasks.splice(i, 1);
    save(); render();
    toast(t('deleted'), { label: t('undo'), fn: () => { S.tasks.splice(Math.min(i, S.tasks.length), 0, x); save(); render(); } });
  }
  function postponeTask(id) {
    const found = findTask(id);
    if (!found) return;
    if (found.rec) {
      const r = found.rec, d = found.date;
      r.skip[d] = true; save(); render();
      toast(t('skippedDay', { d: relDay(d) }), { label: t('undo'), fn: () => { delete r.skip[d]; save(); render(); } });
      return;
    }
    const x = found.task, prev = x.date;
    const next = addDays(x.date < ymd() ? ymd() : x.date, 1);
    x.date = next;
    delete S.notified['t-' + x.id];
    save(); render();
    toast(t('movedTo', { d: relDay(next) }), { label: t('undo'), fn: () => { x.date = prev; save(); render(); } });
  }
  function toggleTask(id, fromSwipe) {
    const found = findTask(id);
    if (!found) return;
    let done, undo;
    if (found.rec) {
      const r = found.rec, d = found.date, was = !!r.done[d];
      if (was) delete r.done[d]; else r.done[d] = true;
      done = !was;
      undo = () => { if (was) r.done[d] = true; else delete r.done[d]; save(); render(); };
    } else {
      const x = found.task;
      // remember everything a tick changes, so "Undo" puts the sub-steps back as they were too
      const before = { done: x.done, doneAt: x.doneAt, sub: (x.sub || []).map((s) => s.done) };
      x.done = !x.done;
      x.doneAt = x.done ? Date.now() : null;
      if (x.done && x.sub && x.sub.length) x.sub.forEach((s) => { s.done = true; });
      done = x.done;
      undo = () => {
        x.done = before.done; x.doneAt = before.doneAt;
        (x.sub || []).forEach((s, i) => { if (i < before.sub.length) s.done = before.sub[i]; });
        save(); render();
      };
    }
    save(); render();
    if (done) {
      const d = found.rec ? found.date : found.task.date;
      const p = dayProgress(d);
      const undoAct = fromSwipe ? { label: t('undo'), fn: undo } : null;
      if (p.total && p.done === p.total) { celebrate('big'); toast(t('allDone'), undoAct); }
      else { celebrate(fromSwipe ? 'small' : 'mid'); if (fromSwipe) toast(t('taskDoneShort'), undoAct); }
      checkRewards();
    }
  }

  /* habits, goals, routines */
  function habitForm(habit) {
    const isNew = !habit || habit._new;
    const h = habit || { name: '', emoji: '🌸', routine: 'morning', days: [0, 1, 2, 3, 4, 5, 6], minutes: 0, target: 1 };
    const MINS = [0, 1, 2, 5, 10, 15, 20, 30];
    openModal(`
      <h3>${isNew ? t('addHabit') : t('editHabit')} 🌱</h3>
      ${h.together ? `<p class="small tg-note">👫 ${te('tgFormNote', { from: h.from || fromName() })}</p>` : ''}
      <label class="f" for="hname">${t('habitName')}</label>
      <input class="inp" id="hname" maxlength="60" value="${esc(h.name)}" autocomplete="off" ${isNew ? 'autofocus' : ''}>
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="hemoji">${EMOJIS.map((e) => `<button type="button" class="${e === h.emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === h.emoji}">${e}</button>`).join('')}</div>
      <label class="f">${t('routine')}</label>
      <div class="seg" id="hroutine">${[...ROUTINES, 'any'].map((r) => `<button type="button" data-r="${r}" class="${h.routine === r ? 'on' : ''}" aria-pressed="${h.routine === r}" aria-label="${t(r)}">${ROUTINE_EMOJI[r]}<span class="seg-l"> ${t(r)}</span></button>`).join('')}</div>
      <label class="f">🎯 ${t('target')}</label>
      <div class="chips" id="htarget">${[1, 2, 3, 4, 5, 6, 8, 10].map((m) => `<button type="button" class="chip ${(h.target || 1) === m ? 'on' : ''}" data-m="${m}" aria-pressed="${(h.target || 1) === m}">${m === 1 ? t('once') : m}</button>`).join('')}</div>
      <input class="inp mt-s ${(h.target || 1) > 1 ? '' : 'hidden'}" id="hunit" maxlength="20" placeholder="${t('unitPh')}" aria-label="${t('unit')}" value="${esc(h.unit || '')}">
      <label class="f">⏱ ${t('duration')}</label>
      <div class="chips" id="hmin">${MINS.map((m) => `<button type="button" class="chip ${(h.minutes || 0) === m ? 'on' : ''}" data-m="${m}" aria-pressed="${(h.minutes || 0) === m}">${m ? m : t('none')}</button>`).join('')}</div>
      <label class="f">${t('days')}</label>
      <div class="days" id="hdays">${DAY_ORDER.map((d) => `<button type="button" data-d="${d}" class="${h.days.includes(d) ? 'on' : ''}" aria-pressed="${h.days.includes(d)}">${esc(wd(d))}</button>`).join('')}</div>
      <div class="err" id="herr" role="alert"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" data-act="close">${t('cancel')}</button>` : `<button class="btn danger" id="hdel">${t('del')}</button>`}
        <button class="btn" id="hsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = h.emoji, routine = h.routine, minutes = h.minutes || 0, target = h.target || 1;
      const days = new Set(h.days);
      const pick = (sel, b) => $$(sel + ' button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      $('#htarget', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; target = Number(b.dataset.m); pick('#htarget', b); $('#hunit', el).classList.toggle('hidden', target < 2); });
      $('#hmin', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; minutes = Number(b.dataset.m); pick('#hmin', b); });
      $('#hemoji', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; emoji = b.dataset.e; pick('#hemoji', b); });
      $('#hroutine', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; routine = b.dataset.r; pick('#hroutine', b); });
      $('#hdays', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const d = Number(b.dataset.d);
        if (days.has(d)) { if (days.size > 1) days.delete(d); } else days.add(d);
        b.classList.toggle('on', days.has(d)); b.setAttribute('aria-pressed', days.has(d));
      });
      $('#hsave', el).addEventListener('click', () => {
        const name = $('#hname', el).value.trim();
        if (!name) { $('#herr', el).textContent = t('errHabit'); $('#hname', el).focus(); return; }
        const data = { name, emoji, routine, minutes, target, unit: target > 1 ? $('#hunit', el).value.trim() : '', days: [...days].sort() };
        if (!isNew) Object.assign(habit, data);
        else S.habits.push({ id: uid(), log: {}, created: ymd(), ...data });
        save(); closeModal(); render(); sfx.pop();
      });
      if (!isNew) $('#hdel', el).addEventListener('click', () => confirmSheet(t('delHabitQ'), h.emoji + ' ' + h.name, t('del'), () => {
        S.habits = S.habits.filter((x) => x.id !== habit.id); save(); render(); toast(t('deleted'));
      }));
    }, { label: isNew ? t('addHabit') : t('editHabit') });
  }
  function goalForm(goal) {
    const g = goal || { title: '', emoji: '🎯', deadline: '' };
    openModal(`
      <h3>${goal ? t('editGoal') : t('addGoal')} 🎯</h3>
      <label class="f" for="gtitle">${t('goalTitle')}</label>
      <input class="inp" id="gtitle" maxlength="80" value="${esc(g.title)}" autocomplete="off" ${goal ? '' : 'autofocus'}>
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="gemoji">${EMOJIS.map((e) => `<button type="button" class="${e === g.emoji ? 'on' : ''}" data-e="${e}" aria-pressed="${e === g.emoji}">${e}</button>`).join('')}</div>
      <label class="f" for="gdeadline">${t('deadline')}</label>
      <input class="inp" type="date" id="gdeadline" value="${g.deadline || ''}">
      ${goal ? '' : `<label class="f" for="gms">${t('milestones')}</label><textarea class="inp" id="gms" placeholder="${t('msPh')}"></textarea>`}
      <div class="err" id="gerr" role="alert"></div>
      <div class="actions">
        ${goal ? `<button class="btn danger" id="gdel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="gsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = g.emoji;
      $('#gemoji', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        emoji = b.dataset.e;
        $$('#gemoji button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      });
      $('#gsave', el).addEventListener('click', () => {
        const title = $('#gtitle', el).value.trim();
        if (!title) { $('#gerr', el).textContent = t('errGoal'); $('#gtitle', el).focus(); return; }
        const data = { title, emoji, deadline: $('#gdeadline', el).value };
        if (goal) Object.assign(goal, data);
        else {
          const ms = ($('#gms', el).value || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => ({ id: uid(), title: s.slice(0, 80), done: false }));
          const ng = { id: uid(), milestones: ms, created: ymd(), ...data };
          S.goals.push(ng);
          ui.openGoal = ng.id;
        }
        save(); closeModal(); render(); sfx.pop();
      });
      if (goal) $('#gdel', el).addEventListener('click', () => confirmSheet(t('delGoalQ'), goal.emoji + ' ' + goal.title, t('del'), () => {
        S.goals = S.goals.filter((x) => x.id !== goal.id); save(); render(); toast(t('deleted'));
      }));
    }, { label: goal ? t('editGoal') : t('addGoal') });
  }
  function routineSettings() {
    openModal(`
      <h3>⏰ ${t('routineSettings')}</h3>
      ${ROUTINES.map((r) => `<div class="setrow"><div class="row"><span class="emoji" aria-hidden="true">${ROUTINE_EMOJI[r]}</span><div><div class="lbl">${t(r)}</div>
        <input class="inp time-sm mt-s" type="time" data-r="${r}" value="${S.routines[r].time}" aria-label="${t(r)}"></div></div>
        <button type="button" class="switch ${S.routines[r].remind ? 'on' : ''}" data-sw="${r}" role="switch" aria-checked="${!!S.routines[r].remind}" aria-label="${t('remind')}: ${t(r)}"></button></div>`).join('')}
      <p class="tiny">${t('notifHint')}</p>
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn" id="rsave">${t('save')}</button></div>`, (el) => {
      const rem = Object.fromEntries(ROUTINES.map((r) => [r, S.routines[r].remind]));
      $$('[data-sw]', el).forEach((b) => b.addEventListener('click', () => {
        const r = b.dataset.sw; rem[r] = !rem[r];
        b.classList.toggle('on', rem[r]); b.setAttribute('aria-checked', rem[r]);
        if (rem[r]) askNotif(true);
      }));
      $('#rsave', el).addEventListener('click', () => {
        ROUTINES.forEach((r) => {
          const v = el.querySelector(`input[data-r="${r}"]`).value || S.routines[r].time;
          if (v !== S.routines[r].time) Object.keys(S.notified).filter((k) => k.startsWith('r-' + r)).forEach((k) => delete S.notified[k]);
          S.routines[r] = { time: v, remind: rem[r] };
        });
        save(); closeModal(); render();
      });
    }, { label: t('routineSettings') });
  }
  function routinePlayer(r) {
    const d = ui.tab === 'today' ? ui.date : ymd();
    const all = routineHabits(r, d);
    const queue = all.filter((h) => !h.log[d]);
    if (!all.length || !queue.length) {
      openModal(`<div class="player">${mascot(110, { cls: 'bob' })}<div class="pn">${all.length ? t('allDoneRoutine') : t('routineEmpty')}</div>
        <div class="actions"><button class="btn soft" data-act="close">${t('close')}</button><button class="btn lav" data-act="newhabitfor" data-r="${r}">＋ ${t('addHabit')}</button></div></div>`, null, { label: t(r) });
      return;
    }
    let i = 0, iv = null;
    const step = (sheet) => {
      clearInterval(iv);
      if (i >= queue.length) {
        const all2 = all.every((h) => h.log[d]);
        sheet.innerHTML = `<div class="grab"></div><div class="player">${mascot(120, { cls: 'bob' })}<div class="pn">${all2 ? t('routineDone') : t('routineDoneSome')}</div>
          <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div></div>`;
        if (all2) celebrate('big');
        return;
      }
      const h = queue[i];
      const counted = (h.target || 1) > 1;
      const cntLbl = () => `+1 (${habitCount(h, d)}/${h.target}${h.unit ? ' ' + esc(h.unit) : ''})`;
      sheet.innerHTML = `<div class="grab"></div><div class="player">
        <div class="pstep">${ROUTINE_EMOJI[r]} ${t(r)} · ${i + 1}/${queue.length}</div>
        <div class="pe" aria-hidden="true">${h.emoji}</div><div class="pn">${esc(h.name)}</div>
        ${streakOf(h) ? `<div class="streak mt-s">🔥 ${t('streakN', { n: streakOf(h) })}</div>` : ''}
        ${h.minutes ? `<div class="ptimer" id="ptime" aria-live="polite">${pad(h.minutes)}:00</div><button class="btn lav" id="ptstart">⏱ ${t('startTimer')}</button>` : ''}
        <div class="actions"><button class="btn soft" id="pskip">${t('skip')}</button><button class="btn mint" id="pdone">${counted ? cntLbl() : t('doneStep')}</button></div></div>`;
      if (h.minutes) $('#ptstart', sheet).onclick = (e) => {
        e.currentTarget.classList.add('hidden');
        ensureAudio();
        const end = Date.now() + h.minutes * 60000;
        iv = setInterval(() => {
          const left = Math.max(0, Math.round((end - Date.now()) / 1000));
          const el = $('#ptime', sheet);
          if (!el) { clearInterval(iv); return; }
          el.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
          if (!left) { clearInterval(iv); sfx.chime(); haptic([200, 100, 200]); el.textContent = t('timeUp'); notify(t('timeUp'), `${h.emoji} ${h.name}`, 'bloom-habit'); }
        }, 250);
      };
      $('#pdone', sheet).onclick = () => {
        if (counted) {
          h.cnt = h.cnt || {};
          h.cnt[d] = (h.cnt[d] || 0) + 1;
          if (h.cnt[d] < h.target) { save(); $('#pdone', sheet).textContent = cntLbl(); haptic(10); sfx.tick(); render(); return; }
        }
        h.log[d] = true; save(); i++; haptic(20); sfx.pop(); step(sheet); render(); checkRewards();
      };
      $('#pskip', sheet).onclick = () => { i++; step(sheet); };
    };
    openModal('', (sheet) => { step(sheet); return () => clearInterval(iv); }, { label: t(r) });
  }
  function toggleHabit(id, d) {
    const h = S.habits.find((x) => x.id === id);
    if (!h) return;
    if ((h.target || 1) > 1) {
      h.cnt = h.cnt || {};
      if (h.log[d]) { delete h.log[d]; h.cnt[d] = 0; }
      else {
        h.cnt[d] = (h.cnt[d] || 0) + 1;
        if (h.cnt[d] >= h.target) h.log[d] = true;
        else { haptic(10); sfx.tick(); save(); render(); return; }
      }
    } else if (h.log[d]) delete h.log[d];
    else h.log[d] = true;
    save(); render();
    if (h.log[d]) {
      const p = dayProgress(d);
      if (p.total && p.done === p.total) { celebrate('big'); toast(t('allDone')); }
      else if (h.together && (h.his || {})[d]) { celebrate('big'); toast(t('tgBothToast', { from: h.from || fromName() })); }
      else celebrate('small');
      checkRewards();
    }
  }
