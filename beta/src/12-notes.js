
  /* ---------- notes: her own notebook (class notes, ideas, lists) ---------- */
  const NOTE_COLORS = ['', 'pink', 'lav', 'mint', 'sky', 'peach', 'lemon'];
  // Without a title, the first line of the text stands in for it.
  const noteTitle = (n) => (n.title || '').trim() || String(n.body || '').trim().split('\n')[0].slice(0, 60) || t('untitledNote');
  function noteWhen(ts) {
    const d = new Date(ts), day = ymd(d), n = daysBetween(ymd(), day);
    if (n === 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return n === -1 ? t('yesterday') : fmtDate(day, { day: 'numeric', month: 'short' });
  }
  // A short first line followed by more text becomes the title.
  function makeNote(text, course, extra) {
    const lines = String(text || '').trim().split('\n');
    const title = lines.length > 1 && lines[0].trim().length <= 60 ? lines.shift().trim() : '';
    const now = Date.now();
    const n = { id: uid(), title, body: lines.join('\n').trim().slice(0, 5000), color: '', pinned: false, course: course || '', created: now, updated: now, ...(extra || {}) };
    S.notes.unshift(n);
    return n;
  }
  function notesFiltered() {
    const q = lc((ui.noteQ || '').trim());
    return S.notes.filter((n) => (!ui.noteCourse || n.course === ui.noteCourse) && (!q || lc(`${n.title || ''}\n${n.body || ''}`).includes(q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
  }
  function noteCard(n) {
    const c = n.course && courseById(n.course);
    const rest = (n.title ? String(n.body || '') : String(n.body || '').trim().split('\n').slice(1).join('\n')).trim();
    return `<button class="note-card ${n.color ? 'nc-' + n.color : ''}" data-act="opennote" data-id="${n.id}">
      <span class="nt">${n.pinned ? `<span class="npin" aria-label="${t('pinned')}">📌</span> ` : ''}${esc(noteTitle(n))}</span>
      ${rest ? `<span class="nb">${esc(rest)}</span>` : ''}
      <span class="nf">${c ? `<span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)} · ` : ''}${esc(noteWhen(n.updated))}</span>
    </button>`;
  }
  function notesListHtml() {
    const list = notesFiltered();
    if (!list.length) return `<div class="empty small-empty">${t('noNotesFound')}</div>`;
    return `<div class="notegrid">${list.map(noteCard).join('')}</div>`;
  }
  function viewNotes() {
    const head = subHead(t('notes') + ' 📝');
    if (!S.notes.length) { ui.noteQ = ''; ui.noteCourse = ''; return head + emptyState('📝', t('noNotes'), 'newnote', t('addNote')); }
    const courses = S.courses.filter((c) => S.notes.some((n) => n.course === c.id));
    if (ui.noteCourse && !courses.some((c) => c.id === ui.noteCourse)) ui.noteCourse = '';
    const searchable = S.notes.length >= 6;
    if (!searchable) ui.noteQ = '';
    const search = searchable ? `<input class="inp" id="nsearch" type="search" enterkeyhint="search" autocomplete="off" value="${esc(ui.noteQ || '')}" placeholder="🔍 ${t('searchNotes')}" aria-label="${t('searchNotes')}">` : '';
    const chips = courses.length ? `<div class="chips ${searchable ? 'mt-s' : ''}" role="group" aria-label="${t('noteCourse')}">
      <button type="button" class="chip ${ui.noteCourse ? '' : 'on'}" data-act="notecourse" data-id="" aria-pressed="${!ui.noteCourse}">${t('notesAll')}</button>
      ${courses.map((c) => `<button type="button" class="chip ${ui.noteCourse === c.id ? 'on' : ''}" data-act="notecourse" data-id="${c.id}" aria-pressed="${ui.noteCourse === c.id}"><span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)}</button>`).join('')}</div>` : '';
    return `${head}${search}${chips}<div id="notelist" class="${search || chips ? 'mt' : ''}">${notesListHtml()}</div>
      <button class="fab" data-act="newnote" aria-label="${t('addNote')}">＋</button>`;
  }
  function courseChips(id, selected) {
    return S.courses.length ? `<div class="chips" id="${id}" role="group" aria-label="${t('noteCourse')}">${S.courses.map((c) => `<button type="button" class="chip ${selected === c.id ? 'on' : ''}" data-id="${c.id}" aria-pressed="${selected === c.id}"><span class="cdot sm" style="background:${esc(c.color)}" aria-hidden="true"></span>${esc(c.name)}</button>`).join('')}</div>` : '';
  }
  // Tapping a selected course chip again unlinks it. Returns the chosen course id through onPick.
  function bindCourseChips(box, onPick) {
    if (!box) return;
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const on = !b.classList.contains('on');
      $$('button', box).forEach((x) => { const sel = x === b && on; x.classList.toggle('on', sel); x.setAttribute('aria-pressed', sel); });
      onPick(on ? b.dataset.id : '');
    });
  }

  /* the editor: everything saves as she types, so closing the sheet never loses a word */
  function noteForm(note) {
    const isNew = !note;
    const now = Date.now();
    const n = note || { id: uid(), title: '', body: '', color: '', pinned: false, course: ui.noteCourse || '', created: now, updated: now };
    let added = !isNew, discard = false, timer = null;
    openModal(`
      <input class="inp note-title" id="ntitle" maxlength="80" value="${esc(n.title)}" placeholder="${t('noteTitlePh')}" aria-label="${t('noteTitlePh')}" autocomplete="off">
      <textarea class="inp note-body mt-s" id="nbody" maxlength="5000" placeholder="${t('noteBodyPh')}" aria-label="${t('noteBodyPh')}" ${isNew ? 'autofocus' : ''}>${esc(n.body)}</textarea>
      <div class="note-tools mt-s">
        <div class="ncolors" role="radiogroup" aria-label="${t('color')}">${NOTE_COLORS.map((c, i) => `<button type="button" class="ncolor ${c ? 'nc-' + c : 'nc-none'} ${n.color === c ? 'on' : ''}" data-c="${c}" role="radio" aria-checked="${n.color === c}" aria-label="${t('colorN', { n: i + 1 })}"></button>`).join('')}</div>
        <button type="button" class="chip ${n.pinned ? 'on' : ''}" id="npin" aria-pressed="${!!n.pinned}">📌 ${t('pin')}</button>
      </div>
      ${S.courses.length ? `<label class="f">${t('noteCourse')}</label>${courseChips('ncourse', n.course)}` : ''}
      <div class="tiny mt-s" id="nsaved" aria-live="polite"></div>
      <div class="actions">
        ${isNew ? `<button class="btn soft" id="ncancel">${t('cancel')}</button>` : `<button class="btn danger" id="ndel">${t('del')}</button>`}
        <button class="btn" data-act="close">${t('doneBtn')}</button>
      </div>`, (el) => {
      const title = $('#ntitle', el), body = $('#nbody', el), saved = $('#nsaved', el);
      const commit = () => {
        n.title = title.value.trim(); n.body = body.value; n.updated = Date.now();
        if (!added && (n.title || n.body.trim())) { S.notes.unshift(n); added = true; }
        if (!added) return;
        clearTimeout(timer);
        timer = setTimeout(() => { save(); saved.textContent = t('saved'); }, 400);
      };
      title.addEventListener('input', commit);
      body.addEventListener('input', commit);
      $('.ncolors', el).addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        n.color = b.dataset.c;
        $$('.ncolor', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
        commit();
      });
      $('#npin', el).addEventListener('click', (ev) => {
        n.pinned = !n.pinned;
        ev.currentTarget.classList.toggle('on', n.pinned); ev.currentTarget.setAttribute('aria-pressed', n.pinned);
        commit();
      });
      bindCourseChips($('#ncourse', el), (id) => { n.course = id; commit(); });
      if (isNew) $('#ncancel', el).addEventListener('click', () => { discard = true; closeModal(); });
      else $('#ndel', el).addEventListener('click', () => {
        const idx = S.notes.indexOf(n);
        confirmSheet(t('delNoteQ'), noteTitle(n), t('del'), () => {
          S.notes = S.notes.filter((x) => x !== n);
          save(); render();
          toast(t('deleted'), { label: t('undo'), fn: () => { S.notes.splice(Math.max(0, idx), 0, n); save(); render(); } });
        });
      });
      return () => {
        clearTimeout(timer);
        if (added && (discard || (!n.title && !String(n.body).trim()))) S.notes = S.notes.filter((x) => x !== n);
        if (added) save();
        renderAfterModal = true;
      };
    }, { label: isNew ? t('addNote') : t('editNote') });
  }
  function openNote(id) {
    const n = S.notes.find((x) => x.id === id);
    if (!n) return;
    if (ui.tab !== 'me' || ui.me !== 'notes') { go('me', 'notes'); afterNav(() => noteForm(n)); } else noteForm(n);
  }
