
  /* ---------- assistant: questions and quick capture through Claude ----------
     The app sends her message with a short text summary of her app (no journal, no notes from Yağız) to
     Bloom's Worker (ai-worker/), which holds the API key and answers { reply, actions }. Each action is
     checked again here, saved, and shown as a chip she can undo. */
  const AI_MAX_CHAT = 30;
  const aiUrl = () => String((window.BLOOM_FIREBASE_CONFIG && window.BLOOM_FIREBASE_CONFIG.aiUrl) || '');
  const aiReady = () => /^https:\/\//.test(aiUrl());
  const aiBusy = { on: false };
  const clipTxt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

  // What she has in the app, as plain lines the model can read. Dates are YYYY-MM-DD with the weekday.
  function aiContext() {
    const today = ymd(), L = [];
    const day = (d) => `${d} ${wd(dow(d))}`;
    if (S.courses.length) {
      L.push('Courses (weekly class times; absences used/limit):');
      S.courses.forEach((c) => {
        const times = S.slots.filter((s) => s.course === c.id).sort((a, b) => a.day - b.day || String(a.start).localeCompare(b.start))
          .map((s) => `${wd(s.day)} ${s.start}-${s.end}`).join(', ');
        const a = courseAttendance(c.id);
        L.push(`- ${c.name}${times ? ' · ' + times : ''}${c.room ? ' · room ' + c.room : ''}${c.teacher ? ' · ' + c.teacher : ''}${c.limit ? ` · absences ${a.n}/${c.limit}` : ''}`);
      });
    }
    const ups = upcomingExams().filter((e) => daysBetween(today, e.date) <= 120).slice(0, 25);
    if (ups.length) {
      L.push('Upcoming exams and hand-ins:');
      ups.forEach((e) => {
        const p = e.studyGoal || (e.topics || []).length ? studyPlan(e) : null;
        const plan = p ? ` · study plan: ${e.studyGoal ? `${fmtMins(p.studied)} of ${fmtMins(e.studyGoal)} done` : ''}${p.topics.length ? `${e.studyGoal ? '; ' : ''}topics ${p.topics.map((x) => (x.done ? '✓' : '') + x.t).join(', ')}` : ''}` : '';
        L.push(`- ${day(e.date)}${e.time ? ' ' + e.time : ''} · ${examTitle(e)}${isHandIn(e) ? ' (to hand in)' : ''}${e.place ? ' · ' + e.place : ''}${e.note ? ' · ' + e.note : ''}${plan}`);
      });
    }
    const graded = gradeSubjects().filter((x) => x.g.graded.length);
    if (graded.length) {
      L.push('Grades:');
      graded.forEach(({ name, g }) => L.push(`- ${name}: ${g.graded.map((e) => `${kindLabel(e.kind) || e.date} ${fmtScore(scoreOf(e))}${g.weighted ? ` (${g.w(e)}%)` : ''}`).join(', ')}; average ${fmtScore(g.avg)}; target ${g.target}`
        + (g.open.length && g.need != null ? `; needs ${Math.max(0, Math.ceil(g.need))} on average in the ${g.open.length} exam(s) left` : '')));
    }
    const overdue = S.tasks.filter((x) => !x.done && x.date < today && x.date >= addDays(today, -14));
    const taskLine = (x) => `- ${x.done ? '✓ ' : ''}${x.time ? x.time + ' ' : ''}${x.title}${x.priority > 1 ? ' (important)' : ''}`;
    if (overdue.length) { L.push('Overdue tasks:'); overdue.slice(0, 10).forEach((x) => L.push(`- ${day(x.date)} ${x.title}`)); }
    for (let i = 0; i < 8; i++) {
      const d = addDays(today, i), list = tasksOn(d);
      if (list.length) { L.push(`Tasks ${i === 0 ? 'today' : 'on'} ${day(d)} (✓ = done):`); list.slice(0, 12).forEach((x) => L.push(taskLine(x))); }
    }
    if (S.recurring.length) L.push('Repeating tasks: ' + S.recurring.map((r) => `${r.title} (${r.days.length === 7 ? 'every day' : r.days.map((x) => wd(x)).join(' ')}${r.time ? ' ' + r.time : ''})`).join('; '));
    if (S.habits.length) {
      L.push('Habits (today):');
      S.habits.slice(0, 20).forEach((h) => {
        const due = isDue(h, today), n = habitCount(h, today), tg = h.target || 1;
        L.push(`- ${h.emoji} ${h.name}${h.routine !== 'any' ? ` · ${h.routine}` : ''}${h.days.length < 7 ? ` · ${h.days.map((x) => wd(x)).join(' ')}` : ''}${tg > 1 ? ` · ${tg} ${h.unit || ''}`.trimEnd() + ' a day' : ''}`
          + (due ? ` · today ${h.log[today] ? 'done' : tg > 1 ? `${n}/${tg}` : 'not yet'}` : ' · not today'));
      });
    }
    const ws = mondayOf(today), by = {};
    S.study.filter((x) => x.date >= ws && x.date <= today).forEach((x) => { const k = x.subject || '—'; by[k] = (by[k] || 0) + x.minutes; });
    const week = Object.entries(by).sort((a, b) => b[1] - a[1]);
    if (week.length) L.push(`Focus/study time: today ${fmtMins(studyOn(today))}; this week ${week.map(([k, m]) => `${k} ${fmtMins(m)}`).join(', ')}`);
    const notes = S.notes.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated).slice(0, 15);
    if (notes.length) {
      L.push('Her notes (newest first):');
      notes.forEach((n) => { const c = n.course && courseById(n.course); L.push(`- ${noteTitle(n)}${c ? ` [${c.name}]` : ''}: ${String(n.body || '').replace(/\s+/g, ' ').slice(0, 220)}`); });
    }
    const sp = (S.specials || []).map((x) => ({ x, d: specialNext(x) })).filter((o) => o.d).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 10);
    if (sp.length) { L.push('Special days:'); sp.forEach(({ x, d }) => L.push(`- ${day(d)} ${x.title}${x.yearly ? ' (every year)' : ''}`)); }
    return L.join('\n').slice(0, 11500);
  }
  // The next date a special day falls on, from today (or from the given day); yearly ones roll over to next year.
  function specialNext(x, from) {
    const today = from || ymd();
    if (!isYmd(x.date)) return null;
    if (!x.yearly) return x.date >= today ? x.date : null;
    const md = x.date.slice(5), y = Number(today.slice(0, 4));
    const fix = (yy) => (md === '02-29' && !(yy % 4 === 0 && (yy % 100 !== 0 || yy % 400 === 0)) ? `${yy}-02-28` : `${yy}-${md}`);
    return fix(y) >= today ? fix(y) : fix(y + 1);
  }
  function aiNow() {
    const d = new Date();
    return `${ymd(d)} ${wdLong(d.getDay())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* applying what the assistant suggests: every field is checked again, then saved with a way back */
  const aiCourse = (name) => S.courses.find((c) => sameText(c.name, name));
  const isEmoji = (s) => /\p{Extended_Pictographic}/u.test(s) && !/[A-Za-z0-9]/.test(s);
  function applyAiAction(a) {
    if (!a || typeof a !== 'object') return null;
    const today = ymd(), short = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
    if (a.type === 'task') {
      const title = clipTxt(a.title, 120);
      if (!title) return null;
      const date = isYmd(a.date) ? a.date : today, time = isHm(a.time) ? a.time : '';
      if (S.tasks.some((x) => !x.done && x.date === date && sameText(x.title, title))) return null; // already there
      const id = uid();
      S.tasks.push({ id, title, date, time, priority: a.important ? 2 : 1, remind: !!time, done: false, sub: [] });
      return { k: 'task', id, icon: '✏️', label: `${title} · ${relDay(date)}${time ? ' ' + time : ''}` };
    }
    if (a.type === 'exam') {
      const subject = clipTxt(a.subject, 40);
      if (!subject || !isYmd(a.date)) return null;
      const c = aiCourse(subject), kind = EXAM_KINDS.includes(a.kind) ? a.kind : 'other';
      if (S.exams.some((x) => x.date === a.date && x.kind === kind && sameText(x.subject, c ? c.name : subject))) return null;
      const e = { id: uid(), subject: c ? c.name : subject, kind, date: a.date, time: isHm(a.time) ? a.time : '', place: clipTxt(a.place, 40), note: clipTxt(a.note, 120),
        remind: true, grade: '', weight: DEFAULT_WEIGHT[kind] || 0, topics: [] };
      S.exams.push(e);
      return { k: 'exam', id: e.id, icon: isHandIn(e) ? '📌' : '📅', label: `${examTitle(e)} · ${short(e.date)}${e.time ? ' ' + e.time : ''}` };
    }
    if (a.type === 'note') {
      const title = clipTxt(a.title, 80), body = clipTxt(a.body, 5000);
      if (!title && !body) return null;
      const c = a.course ? aiCourse(a.course) : null;
      const n = { id: uid(), title, body, color: '', pinned: false, course: c ? c.id : '', created: Date.now(), updated: Date.now() };
      S.notes.unshift(n);
      return { k: 'note', id: n.id, icon: '📝', label: noteTitle(n) };
    }
    if (a.type === 'grade') {
      const v = Number(a.grade), subject = clipTxt(a.subject, 40);
      if (!subject || !Number.isFinite(v) || v < 0 || v > 100) return null;
      const c = aiCourse(subject), kind = EXAM_KINDS.includes(a.kind) ? a.kind : 'other';
      const txt = (Math.round(v * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 });
      // the latest exam of that kind without a grade, else the latest one, else a new record for today
      const list = S.exams.filter((e) => sameText(e.subject, subject) && e.kind === kind).sort((x, y) => (x.date < y.date ? 1 : -1));
      let e = list.find((x) => x.date <= today && scoreOf(x) == null) || list.find((x) => x.date <= today) || list.find((x) => scoreOf(x) == null);
      const rec = { k: 'grade', icon: '📊', created: !e, prev: e ? e.grade || '' : '' };
      if (e) e.grade = txt;
      else { e = { id: uid(), subject: c ? c.name : subject, kind, date: today, time: '', place: '', note: '', remind: false, grade: txt, weight: DEFAULT_WEIGHT[kind] || 0, topics: [] }; S.exams.push(e); }
      return { ...rec, id: e.id, label: `${examTitle(e)} · ${txt}` };
    }
    if (a.type === 'habit') {
      const name = clipTxt(a.name, 40);
      if (!name || S.habits.some((x) => sameText(x.name, name))) return null;
      const days = Array.isArray(a.days) ? [...new Set(a.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
      const target = clamp(Math.round(Number(a.target) || 1), 1, 30);
      const emoji = isEmoji(clipTxt(a.emoji, 12)) ? clipTxt(a.emoji, 12) : '⭐';
      const h = { id: uid(), name, emoji, routine: ROUTINES.includes(a.routine) ? a.routine : 'any', days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
        log: {}, created: today, minutes: 0, target, unit: target > 1 ? clipTxt(a.unit, 20) : '' };
      S.habits.push(h);
      return { k: 'habit', id: h.id, icon: h.emoji, label: name };
    }
    if (a.type === 'special') {
      const title = clipTxt(a.title, 60);
      if (!title || !isYmd(a.date) || S.specials.some((x) => x.date === a.date && sameText(x.title, title))) return null;
      const x = { id: uid(), title, date: a.date, yearly: !!a.yearly, emoji: specialEmojiFor(title), created: Date.now() };
      S.specials.push(x);
      return { k: 'special', id: x.id, icon: x.emoji, label: `${title} · ${short(specialNext(x) || x.date)}` };
    }
    return null;
  }
  function undoAiAction(r) {
    const drop = (k) => { S[k] = S[k].filter((x) => x.id !== r.id); };
    if (r.k === 'task') drop('tasks');
    else if (r.k === 'exam') drop('exams');
    else if (r.k === 'note') drop('notes');
    else if (r.k === 'habit') drop('habits');
    else if (r.k === 'special') drop('specials');
    else if (r.k === 'grade') {
      if (r.created) drop('exams');
      else { const e = S.exams.find((x) => x.id === r.id); if (e) e.grade = r.prev || ''; }
    }
    r.undone = true;
  }
  // A chip's thing may have been deleted by hand since: then there's nothing to undo.
  function aiActAlive(r) {
    const k = { task: 'tasks', exam: 'exams', note: 'notes', habit: 'habits', special: 'specials', grade: 'exams' }[r.k];
    return !!k && S[k].some((x) => x.id === r.id);
  }

  /* the chat in the + sheet */
  function aiChatHtml() {
    const chat = S.aiChat.slice(-8);
    if (!chat.length) {
      const ex = [t('aiEx1'), t('aiEx2'), t('aiEx3'), t('aiEx4')];
      return `<div class="bub bot">${te('aiHello')}</div>
        <div class="ai-ex">${ex.map((x) => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <p class="tiny ai-privacy">🔒 ${te('aiPrivacy', { from: fromName() })}</p>`;
    }
    return chat.map((m) => {
      const acts = (m.acts || []).map((r, i) => {
        const alive = !r.undone && aiActAlive(r);
        return `<div class="ai-act ${alive ? '' : 'off'}"><span class="grow ai-lbl">${esc(r.icon)} <b>${t('aiKind_' + r.k)}</b> · ${esc(r.label)}</span>
          ${alive ? `<button type="button" class="ai-undo" data-m="${m.id}" data-i="${i}">${t('undo')}</button>` : `<span class="tiny">${r.undone ? t('aiUndone') : ''}</span>`}</div>`;
      }).join('');
      const bot = m.err ? `<div class="bub bot err">${esc(t('aiErr_' + m.err, { from: fromName() }))}${m.err === 'net' || m.err === 'busy' ? ` <button type="button" class="ai-retry" data-m="${m.id}">${t('aiRetry')}</button>` : ''}</div>`
        : m.a == null ? `<div class="bub bot typing" aria-label="${t('aiThinking')}"><i></i><i></i><i></i></div>` : `<div class="bub bot">${esc(m.a)}</div>`;
      return `<div class="bub me">${esc(m.q)}</div>${bot}${acts ? `<div class="ai-acts">${acts}</div>` : ''}`;
    }).join('');
  }
  function aiRefresh() {
    const box = $('#aichat');
    if (!box) return;
    box.innerHTML = aiChatHtml();
    box.scrollTop = box.scrollHeight;
  }
  function assistantSheet(carry) {
    openModal(`${qaModes('ai')}
      <div class="ai-chat mt" id="aichat" aria-live="polite">${aiChatHtml()}</div>
      <div class="ai-input">
        <textarea class="inp ai-box" id="aitext" rows="1" maxlength="1500" enterkeyhint="send" placeholder="${t('aiPh')}" aria-label="${t('aiPh')}" autofocus>${esc(carry || '')}</textarea>
        <button type="button" class="btn ai-send" id="aisend" aria-label="${t('aiSend')}">➤</button>
      </div>`, (el) => {
      const box = $('#aichat', el), inp = $('#aitext', el);
      box.scrollTop = box.scrollHeight;
      bindQaModes(el, () => inp.value);
      const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; };
      inp.addEventListener('input', grow);
      const send = () => {
        const q = inp.value.trim();
        if (!q || aiBusy.on) return;
        inp.value = ''; grow();
        aiAsk(q);
      };
      $('#aisend', el).addEventListener('click', send);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      box.addEventListener('click', (e) => {
        const ex = e.target.closest('[data-ex]');
        if (ex) { inp.value = ex.dataset.ex; grow(); inp.focus(); return; }
        const un = e.target.closest('.ai-undo');
        if (un) {
          const m = S.aiChat.find((x) => x.id === un.dataset.m), r = m && m.acts[Number(un.dataset.i)];
          if (r) { undoAiAction(r); save(); aiRefresh(); sfx.tick(); renderAfterModal = true; }
          return;
        }
        const re = e.target.closest('.ai-retry');
        if (re && !aiBusy.on) {
          const m = S.aiChat.find((x) => x.id === re.dataset.m);
          if (m) { S.aiChat = S.aiChat.filter((x) => x !== m); aiAsk(m.q); }
        }
      });
      grow();
      return () => { if (S.aiChat.some((m) => (m.acts || []).length)) renderAfterModal = true; };
    }, { label: t('qaAi') });
  }
  async function aiAsk(q) {
    const m = { id: uid(), q: q.slice(0, 1500), a: null, acts: [], at: Date.now() };
    // the last few exchanges of the past half hour, so "and tomorrow?" makes sense
    const recent = S.aiChat.filter((x) => x.a && !x.err && Date.now() - x.at < 30 * 60 * 1000).slice(-3).map((x) => ({ q: x.q, a: x.a }));
    S.aiChat.push(m);
    if (S.aiChat.length > AI_MAX_CHAT) S.aiChat = S.aiChat.slice(-AI_MAX_CHAT);
    aiRefresh();
    const space = localStorage.getItem('bloom-space') || '';
    let err = '';
    if (!navigator.onLine) err = 'net';
    else if (!space) err = 'not_paired';
    if (!err) {
      aiBusy.on = true;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 75000);
      try {
        const r = await fetch(aiUrl(), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
          body: JSON.stringify({ space, lang: S.settings.lang, message: m.q, context: aiContext(), now: aiNow(), recent }),
        });
        const data = await r.json().catch(() => ({}));
        if (data && typeof data.reply === 'string' && !data.error) {
          m.a = data.reply.slice(0, 6000) || '✓';
          m.acts = (Array.isArray(data.actions) ? data.actions : []).slice(0, 12).map(applyAiAction).filter(Boolean);
          if (m.acts.length) { sfx.pop(); haptic(12); checkRewards(); } else sfx.tick();
        } else err = ['not_paired', 'not_ready', 'busy', 'refusal', 'too_long'].includes(data && data.error) ? data.error : 'failed';
      } catch (e) {
        err = 'net';
      } finally {
        clearTimeout(timer);
        aiBusy.on = false;
      }
    }
    if (err) { m.err = err; m.a = ''; }
    save();
    aiRefresh();
    if (!$('#aichat') && (m.acts.length || err)) { render(); if (m.acts.length) toast(t('aiSavedN', { n: m.acts.length })); }
  }
