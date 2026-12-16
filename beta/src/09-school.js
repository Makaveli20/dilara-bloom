  /* ---------- School: weekly program, courses, exams ---------- */
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  function viewSchool() {
    const seg = ui.schoolSeg;
    const weekMins = S.slots.filter((s) => courseById(s.course)).reduce((a, s) => a + Math.max(0, hmToMin(s.end) - hmToMin(s.start)), 0);
    const ups = upcomingExams();
    const sub = S.courses.length ? t('schoolSub', { n: S.courses.length, t: fmtMins(weekMins) }) : '';
    const body = seg === 'exams' ? examsView() : seg === 'courses' ? coursesView() : programView();
    return `
      <div class="top"><div><h1 class="hello">${t('school')} 🎓</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></div>
      <div class="seg" role="tablist">${['program', 'courses', 'exams'].map((k) => `<button role="tab" aria-selected="${seg === k}" class="${seg === k ? 'on' : ''}" data-act="schoolseg" data-k="${k}">${t('seg_' + k)}${k === 'exams' && ups.length ? ` · ${ups.length}` : ''}</button>`).join('')}</div>
      <div class="segbody">${body}</div>
      <button class="fab" data-act="${seg === 'exams' ? 'newexam' : 'newcourse'}" aria-label="${seg === 'exams' ? t('addExam') : t('addCourse')}">＋</button>`;
  }
  function programView() {
    if (!S.courses.length) return emptyState('🗓️', t('noCourses'), 'newcourse', t('addCourse'));
    const today = ymd(), tdow = dow(today);
    const days = DAY_ORDER.filter((i) => slotsOnDow(i).length);
    const remind = `<section class="card"><div class="setrow"><div><div class="lbl">🔔 ${t('classRemind')}</div><div class="desc">${t('classRemindDesc')}</div></div>
      <button class="switch ${S.settings.classRemind ? 'on' : ''}" data-act="classremind" role="switch" aria-checked="${!!S.settings.classRemind}" aria-label="${t('classRemind')}"></button></div></section>`;
    if (!days.length) return `<div class="empty">${t('noSlots')}</div>${remind}`;
    return days.map((i) => {
      const isToday = i === tdow;
      const date = addDays(mondayOf(today), (i + 6) % 7);
      const rows = classesOn(date).map((c) => classRow(c, date, isToday ? 'live' : 'plain', 'edit')).join('');
      return `<h2 class="sec"><span>${esc(wdLong(i))}${isToday ? ` <span class="pill soft">${t('today')}</span>` : ''}</span><small>${t('classesN', { n: slotsOnDow(i).length })}</small></h2>
        <section class="card list-card">${rows}</section>`;
    }).join('') + remind;
  }
  function coursesView() {
    if (!S.courses.length) return emptyState('🎓', t('noCourses'), 'newcourse', t('addCourse'));
    const ws = mondayOf(ymd()), we = addDays(ws, 6);
    return S.courses.map((c) => {
      const a = courseAttendance(c.id);
      const mins = courseWeeklyMinutes(c.id);
      const studied = studyBetween(ws, we, c.name);
      let attPill = '';
      if (c.limit) {
        const left = c.limit - a.n;
        attPill = `<span class="pill ${left <= 0 ? 'hot' : left <= 1 ? 'warm' : 'soft'}">${left <= 0 ? t('absOver') : t('absLeft', { n: left })}</span>`;
      }
      const info = [mins ? t('perWeek', { t: fmtMins(mins) }) : t('noTimesYet'), c.room, c.teacher].filter(Boolean).map(esc).join(' · ');
      return `<button class="card course-card" data-act="editcourse" data-id="${c.id}">
        <span class="row"><span class="cdot" style="background:${esc(c.color)}" aria-hidden="true"></span><span class="grow card-t ellipsis">${esc(c.name)}</span>${attPill}</span>
        <span class="small block mt-s">${info}</span>
        <span class="row mt-s small"><span>✓ ${t('attendedN', { n: a.y })}</span><span>✗ ${t('missedN', { n: a.n })}</span></span>
        ${c.goal ? `<span class="goalrow"><span>📚 ${t('studyGoalWeek')}</span><b>${esc(fmtMins(studied))} / ${esc(fmtMins(c.goal))}</b><span class="pbarw"><i style="width:${clamp((studied / c.goal) * 100, 0, 100)}%"></i></span></span>` : ''}
      </button>`;
    }).join('') + `<p class="tiny center mt">${t('attHint')}</p>`;
  }
  function examRow(e, past) {
    const bits = [wdLong(dow(e.date)), e.time, e.place].filter(Boolean).map(esc).join(' · ');
    const right = past ? (e.grade ? `<span class="pill ok">${esc(e.grade)}</span>` : '') : `<span class="pill ${examUrgency(e)}">${esc(examCountdown(e))}</span>`;
    return `<button class="card examrow ${past ? 'past' : ''}" data-act="editexam" data-id="${e.id}">
      <span class="datebadge" aria-hidden="true"><span class="d">${parseYmd(e.date).getDate()}</span><span class="m">${esc(monthShort(e.date))}</span></span>
      <span class="grow"><span class="class-name block ellipsis">${esc(examTitle(e))}</span><span class="small block">${bits}</span>
      ${e.note ? `<span class="tiny block ellipsis">📝 ${esc(e.note)}</span>` : ''}</span>${right}</button>`;
  }
  function examsView() {
    const ups = upcomingExams(), past = pastExams();
    let html = '';
    if (!ups.length) html += emptyState('📅', t('noExams'), 'newexam', t('addExam'));
    else {
      let month = '';
      ups.forEach((e) => {
        const m = e.date.slice(0, 7);
        if (m !== month) { month = m; html += `<h3 class="month-h">${esc(parseYmd(e.date).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</h3>`; }
        html += examRow(e);
      });
    }
    if (past.length) {
      html += `<button class="more-row mt" data-act="togglepast" aria-expanded="${!!ui.showPastExams}">${t('pastExams', { n: past.length })} ${ui.showPastExams ? '▴' : '▾'}</button>`;
      if (ui.showPastExams) html += past.map((e) => examRow(e, true)).join('');
    }
    return html;
  }

  /* course form: name, colour, weekly class times, room, teacher, absence limit, weekly study goal */
  function slotRowHtml(s) {
    return `<div class="slot-row">
      <select aria-label="${t('day')}" data-f="day">${DAY_ORDER.map((d) => `<option value="${d}" ${s.day === d ? 'selected' : ''}>${esc(wd(d))}</option>`).join('')}</select>
      <input type="time" value="${s.start}" aria-label="${t('startTime')}" data-f="start" required>
      <input type="time" value="${s.end}" aria-label="${t('endTime')}" data-f="end" required>
      <button type="button" class="iconbtn flat" data-rm="1" aria-label="${t('removeSlot')}">✕</button>
      <input type="hidden" data-f="id" value="${esc(s.id)}"></div>`;
  }
  function courseForm(course) {
    const c = course || { name: '', color: COURSE_COLORS[S.courses.length % COURSE_COLORS.length], room: '', teacher: '', limit: 0, goal: 0 };
    const slots = course ? S.slots.filter((s) => s.course === course.id).sort((a, b) => (DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)) || (a.start < b.start ? -1 : 1))
      : [{ id: uid(), day: 1, start: '09:00', end: '09:50' }];
    openModal(`
      <h3>${course ? t('editCourse') : t('addCourse')} 🎓</h3>
      <label class="f" for="cname">${t('courseName')}</label>
      <input class="inp" id="cname" maxlength="40" value="${esc(c.name)}" placeholder="${t('courseNamePh')}" autocomplete="off" ${course ? '' : 'autofocus'}>
      <label class="f">${t('color')}</label>
      <div class="colors" id="ccolors">${COURSE_COLORS.map((col, i) => `<button type="button" data-c="${col}" class="${col === c.color ? 'on' : ''}" style="background:${col}" aria-label="${t('colorN', { n: i + 1 })}" aria-pressed="${col === c.color}"></button>`).join('')}</div>
      <label class="f">${t('classTimes')}</label>
      <div class="slot-head tiny"><span>${t('day')}</span><span>${t('startTime')}</span><span>${t('endTime')}</span><span></span></div>
      <div id="cslots">${slots.map(slotRowHtml).join('')}</div>
      <button type="button" class="detail-toggle" id="caddslot">＋ ${t('addSlot')}</button>
      <div class="row">
        <div class="grow"><label class="f" for="croom">${t('room')}</label><input class="inp" id="croom" maxlength="30" value="${esc(c.room || '')}" placeholder="${t('roomPh')}"></div>
        <div class="grow"><label class="f" for="cteacher">${t('teacher')}</label><input class="inp" id="cteacher" maxlength="40" value="${esc(c.teacher || '')}"></div>
      </div>
      <div class="row">
        <div class="grow"><label class="f" for="climit">${t('absLimit')}</label><input class="inp" id="climit" type="number" inputmode="numeric" min="0" max="99" value="${c.limit || ''}" placeholder="—"></div>
        <div class="grow"><label class="f" for="cgoal">${t('weeklyGoalH')}</label><input class="inp" id="cgoal" type="number" inputmode="decimal" min="0" max="80" step="0.5" value="${c.goal ? +(c.goal / 60).toFixed(1) : ''}" placeholder="—"></div>
      </div>
      <div class="err" id="cerr" role="alert"></div>
      <div class="actions">
        ${course ? `<button class="btn danger" id="cdel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="csave">${t('save')}</button>
      </div>`, (el) => {
      let color = c.color;
      $('#ccolors', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        color = b.dataset.c;
        $$('#ccolors button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      });
      const box = $('#cslots', el);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rm]');
        if (b) { b.closest('.slot-row').remove(); return; }
        // with a mouse there is no clock icon here (it is hidden to save room), so open the picker on click
        if (e.target.type === 'time' && e.target.showPicker && window.matchMedia('(pointer: fine)').matches) { try { e.target.showPicker(); } catch (x) { /* not allowed */ } }
      });
      box.addEventListener('change', (e) => {
        if (e.target.dataset.f !== 'start') return;
        const row = e.target.closest('.slot-row'), endEl = row.querySelector('[data-f="end"]');
        if (isHm(e.target.value) && (!isHm(endEl.value) || endEl.value <= e.target.value)) endEl.value = minToHm(hmToMin(e.target.value) + 50);
      });
      $('#caddslot', el).addEventListener('click', () => {
        const rows = $$('.slot-row', box);
        const last = rows[rows.length - 1];
        let s = { id: uid(), day: 1, start: '09:00', end: '09:50' };
        if (last) {
          const ld = Number(last.querySelector('[data-f="day"]').value);
          s = { id: uid(), day: DAY_ORDER[(DAY_ORDER.indexOf(ld) + 1) % 7], start: last.querySelector('[data-f="start"]').value || '09:00', end: last.querySelector('[data-f="end"]').value || '09:50' };
        }
        box.insertAdjacentHTML('beforeend', slotRowHtml(s));
      });
      const err = (m) => { $('#cerr', el).textContent = m; };
      $('#csave', el).addEventListener('click', () => {
        const name = $('#cname', el).value.trim();
        if (!name) { err(t('errCourseName')); $('#cname', el).focus(); return; }
        if (S.courses.some((x) => x !== course && sameText(x.name, name))) { err(t('errCourseDup')); return; }
        const rows = $$('.slot-row', box).map((r) => ({
          id: r.querySelector('[data-f="id"]').value || uid(), day: Number(r.querySelector('[data-f="day"]').value),
          start: r.querySelector('[data-f="start"]').value, end: r.querySelector('[data-f="end"]').value,
        }));
        const bad = rows.find((s) => !isHm(s.start) || !isHm(s.end) || s.end <= s.start);
        if (bad) { err(t('errSlot')); return; }
        const data = {
          name, color, room: $('#croom', el).value.trim(), teacher: $('#cteacher', el).value.trim(),
          limit: clamp(Math.round(Number($('#climit', el).value) || 0), 0, 99),
          goal: Math.round(clamp(Number(String($('#cgoal', el).value).replace(',', '.')) || 0, 0, 80) * 60),
        };
        let id;
        if (course) {
          const oldName = course.name;
          Object.assign(course, data);
          id = course.id;
          // keep exam subjects in step with a renamed course
          if (!sameText(oldName, name)) S.exams.forEach((x) => { if (sameText(x.subject, oldName)) x.subject = name; });
        } else { id = uid(); S.courses.push({ id, ...data }); }
        S.slots = S.slots.filter((s) => s.course !== id).concat(rows.map((s) => ({ ...s, course: id })));
        save(); closeModal(); render();
        sfx.pop();
        if (!course) toast(t('courseAdded'));
      });
      if (course) $('#cdel', el).addEventListener('click', () => confirmSheet(t('delCourseQ', { c: course.name }), t('delCourseBody'), t('del'), () => {
        S.courses = S.courses.filter((x) => x.id !== course.id);
        S.slots = S.slots.filter((s) => s.course !== course.id);
        save(); render(); toast(t('deleted'));
      }));
    }, { label: course ? t('editCourse') : t('addCourse') });
  }

  /* exam form */
  function examForm(exam) {
    const e = exam || { subject: '', kind: 'midterm', date: '', time: '', place: '', note: '', remind: true, grade: '' };
    const subs = knownSubjects();
    openModal(`
      <h3>${exam ? t('editExam') : t('addExam')} 📅</h3>
      <label class="f" for="esubject">${t('examSubject')}</label>
      <input class="inp" id="esubject" maxlength="40" value="${esc(e.subject)}" placeholder="${t('subjectPh')}" autocomplete="off" ${exam || subs.length ? '' : 'autofocus'}>
      ${subs.length ? `<div class="chips mt-s" id="esubs">${subs.map((s) => `<button type="button" class="chip ${sameText(s, e.subject) ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <label class="f">${t('examKind')}</label>
      <div class="chips" id="ekind">${EXAM_KINDS.map((k) => `<button type="button" class="chip ${e.kind === k ? 'on' : ''}" data-k="${k}" aria-pressed="${e.kind === k}">${t('kind_' + k)}</button>`).join('')}</div>
      <div class="row">
        <div class="grow"><label class="f" for="edate">${t('date')}</label><input class="inp" type="date" id="edate" value="${e.date || ''}" required></div>
        <div class="grow"><label class="f" for="etime">${t('timeOpt')}</label><input class="inp" type="time" id="etime" value="${e.time || ''}"></div>
      </div>
      <label class="f" for="eplace">${t('place')}</label><input class="inp" id="eplace" maxlength="40" value="${esc(e.place || '')}" placeholder="${t('placePh')}">
      <label class="f" for="enote">${t('examNote')}</label><input class="inp" id="enote" maxlength="120" value="${esc(e.note || '')}" placeholder="${t('examNotePh')}">
      ${exam && exam.date <= ymd() ? `<label class="f" for="egrade">${t('grade')}</label><input class="inp" id="egrade" maxlength="12" value="${esc(e.grade || '')}" placeholder="${t('gradePh')}">` : ''}
      <div class="setrow"><div><div class="lbl">🔔 ${t('examRemind')}</div><div class="desc">${t('examRemindDesc')}</div></div>
        <button type="button" class="switch ${e.remind ? 'on' : ''}" id="eremind" role="switch" aria-checked="${!!e.remind}" aria-label="${t('examRemind')}"></button></div>
      <div class="err" id="eerr" role="alert"></div>
      <div class="actions">
        ${exam ? `<button class="btn danger" id="edel">${t('del')}</button>` : `<button class="btn soft" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="esave">${t('save')}</button>
      </div>`, (el) => {
      let kind = e.kind, remind = !!e.remind;
      const subj = $('#esubject', el);
      const sb = $('#esubs', el);
      if (sb) sb.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        subj.value = b.dataset.s;
        $$('#esubs button', el).forEach((x) => x.classList.toggle('on', x === b));
      });
      subj.addEventListener('input', () => { if (sb) $$('#esubs button', el).forEach((x) => x.classList.toggle('on', sameText(x.dataset.s, subj.value))); });
      $('#ekind', el).addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        kind = b.dataset.k;
        $$('#ekind button', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      });
      $('#eremind', el).addEventListener('click', (ev) => {
        remind = !remind;
        ev.currentTarget.classList.toggle('on', remind);
        ev.currentTarget.setAttribute('aria-checked', remind);
        if (remind) askNotif(true);
      });
      $('#esave', el).addEventListener('click', () => {
        const subject = subj.value.trim();
        const date = $('#edate', el).value;
        if (!subject) { $('#eerr', el).textContent = t('errExamSubject'); subj.focus(); return; }
        if (!isYmd(date)) { $('#eerr', el).textContent = t('errExamDate'); $('#edate', el).focus(); return; }
        const data = { subject, kind, date, time: $('#etime', el).value || '', place: $('#eplace', el).value.trim(), note: $('#enote', el).value.trim(), remind };
        const g = $('#egrade', el);
        if (g) data.grade = g.value.trim();
        if (exam) {
          if (exam.date !== data.date || exam.time !== data.time) Object.keys(S.notified).filter((k) => k.startsWith('x-' + exam.id)).forEach((k) => delete S.notified[k]);
          Object.assign(exam, data);
        } else S.exams.push({ id: uid(), grade: '', ...data });
        save(); closeModal(); render();
        sfx.pop();
        if (!exam) toast(data.date >= ymd() ? t('examAdded', { c: lc(examCountdown(data)) }) : t('saved'));
      });
      if (exam) $('#edel', el).addEventListener('click', () => confirmSheet(t('delExamQ'), examTitle(exam), t('del'), () => {
        S.exams = S.exams.filter((x) => x.id !== exam.id);
        save(); render(); toast(t('deleted'));
      }));
    }, { label: exam ? t('editExam') : t('addExam') });
  }

  // Swaps the open sheet for a yes/no question.
  function confirmSheet(title, body, yesLabel, onYes) {
    openModal(`<h3>${esc(title)}</h3>${body ? `<p class="small">${esc(body)}</p>` : ''}
      <div class="actions"><button class="btn soft" data-act="close">${t('cancel')}</button><button class="btn danger" id="cyes">${esc(yesLabel)}</button></div>`, (el) => {
      $('#cyes', el).addEventListener('click', () => { closeModal(); onYes(); });
    }, { label: title });
  }
