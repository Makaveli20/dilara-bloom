  /* ---------- shared view bits ---------- */
  function subHead(title, extra) {
    return `<div class="top"><div class="row grow"><button class="iconbtn" data-act="back" aria-label="${t('back')}">‹</button><h1 class="hello ellipsis">${title}</h1></div>${extra || ''}</div>`;
  }
  function emptyState(icon, text, act, label) {
    return `<div class="empty"><span class="big" aria-hidden="true">${icon}</span>${text}${act ? `<div class="mt"><button class="btn" data-act="${act}">＋ ${label}</button></div>` : ''}</div>`;
  }
  function greeting() {
    const h = new Date().getHours();
    return t(h < 5 ? 'gn' : h < 12 ? 'gm' : h < 18 ? 'gd' : h < 22 ? 'ge' : 'gn');
  }
  const hashStr = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const stickerFor = (d) => STICKERS[hashStr(d) % STICKERS.length];
  // a day earns a sticker when everything is done ('full'), a small one from half way ('half')
  const stickerKind = (d) => { const p = dayProgress(d); return !p.total ? null : p.done === p.total ? 'full' : p.pct >= 50 ? 'half' : null; };
  const dayFull = (d) => stickerKind(d) === 'full';

  /* ---------- school at a glance ---------- */
  function examGlance() {
    const ups = upcomingExams();
    if (!ups.length) return '';
    const e = ups[0];
    // the one after it, if it is close too (within two weeks), on its own short line
    const nxt = ups[1] && daysBetween(ymd(), ups[1].date) <= 14 ? ups[1] : null;
    const bits = [wdLong(dow(e.date)), e.time, e.place].filter(Boolean).map(esc);
    return `<button class="card exam-glance" data-act="go" data-tab="school" data-sub="exams">
      <span class="datebadge" aria-hidden="true"><span class="d">${parseYmd(e.date).getDate()}</span><span class="m">${esc(monthShort(e.date))}</span></span>
      <span class="grow"><span class="eg-top"><span class="tiny">${t(isHandIn(e) ? 'nextDue' : 'nextExam')}</span><span class="pill ${examUrgency(e)}">${esc(examCountdown(e))}</span></span>
        <span class="class-name ellipsis block">${esc(examTitle(e))}</span>
        <span class="small block">${bits.join(' · ')}</span>
        ${nxt ? `<span class="tiny block then-exam ellipsis">${te('thenExam', { s: examTitle(nxt), d: fmtDate(nxt.date, { day: 'numeric', month: 'short' }) })}</span>` : ''}</span></button>`;
  }
  // Today's share of each exam's study plan: minutes to study and the next topic, with a start button.
  function studyPlanCard() {
    const list = planExams().slice(0, 3);
    if (!list.length) return '';
    const rows = list.map((e) => {
      const p = studyPlan(e);
      const when = p.left === 0 ? t(isHandIn(e) ? 'dueTodayLbl' : 'examToday') : t('inDays', { n: p.left });
      let mins = '';
      if (e.studyGoal) mins = p.todayGoal && p.todayLeft === 0 ? `<span class="ok-txt">✓ ${t('planDoneToday')}</span>`
        : p.todayGoal ? `${t('planToday', { t: fmtMins(p.todayLeft) })}${p.doneToday ? ` <span class="tiny">· ${t('planDid', { t: fmtMins(p.doneToday) })}</span>` : ''}` : `<span class="ok-txt">✓ ${t('planGoalMet')}</span>`;
      const topic = p.nextTopic ? `<span class="plan-topic"><button class="mini-check" data-act="plantopic" data-e="${e.id}" data-id="${p.nextTopic.id}" aria-label="${te('topicDoneAria', { s: p.nextTopic.t })}"></button>
        <span class="ellipsis">${te('nextTopic', { s: p.nextTopic.t })}</span><span class="tiny">${p.topicsDone}/${p.topics.length}</span></span>` : '';
      return `<div class="plan-row"><div class="grow">
          <div class="row"><span class="class-name ellipsis grow">${esc(examTitle(e))}</span><span class="pill ${examUrgency(e)}">${esc(when)}</span></div>
          ${mins ? `<div class="small mt-xs">${mins}</div>` : ''}${topic}</div>
        <button class="btn sm" data-act="studystart" data-id="${e.id}" aria-label="${te('startStudy', { s: e.subject })}">▶</button></div>`;
    }).join('');
    return `<section class="card plan-card"><div class="card-h"><h2 class="card-t">📚 ${t('studyPlanToday')}</h2></div>${rows}</section>`;
  }
  function attButton(c, d) {
    const k = attKey(d, c.id), v = S.att[k] || '';
    const label = v === 'y' ? t('attYes') : v === 'n' ? t('attNo') : t('attAsk');
    return `<button class="att ${v}" data-act="att" data-d="${d}" data-id="${c.id}" aria-label="${esc(c.c.name)}: ${esc(label)}">${v === 'y' ? '✓' : v === 'n' ? '✗' : ''}</button>`;
  }
  // A class row. mode 'live' = today (badges + attendance), 'mini' = a compact preview line.
  function classRow(c, d, mode, act) {
    const isToday = d === ymd();
    const st = hmToMin(c.start), en = hmToMin(c.end), now = nowMin();
    let badge = '', past = false;
    if (mode === 'live' && isToday) {
      if (now >= st && now < en) badge = `<span class="now-badge">${t('nowLbl')}</span>`;
      else if (now >= en) past = true;
      else if ((classesOn(d).find((x) => hmToMin(x.start) > now) || {}).id === c.id) badge = `<span class="next-badge">${st - now <= 60 ? t('inMin', { n: st - now }) : t('nextLbl')}</span>`;
    }
    const where = [c.c.room, act === 'edit' ? c.c.teacher : ''].filter(Boolean).map(esc).join(' · ');
    const attend = mode === 'live' && isToday ? (now >= st ? attButton(c, d) : '<span class="att-ph" aria-hidden="true"></span>') : '';
    const open = act === 'edit' ? `data-act="editcourse" data-id="${c.c.id}"` : 'data-act="go" data-tab="school"';
    return `<div class="class-row ${mode === 'mini' ? 'mini' : ''} ${past ? 'past' : ''}">
      <span class="class-time">${c.start}${mode === 'mini' ? '' : `<small>${c.end}</small>`}</span>
      <span class="cbar" style="background:${esc(c.c.color)}" aria-hidden="true"></span>
      <button class="grow class-main" ${open}><span class="class-name">${esc(c.c.name)}</span>${badge}${where ? `<span class="tiny block">${where}</span>` : ''}</button>
      ${attend}</div>`;
  }
  function nextClassDay(from) {
    for (let i = 1; i <= 7; i++) { const d = addDays(from, i); if (classesOn(d).length) return d; }
    return null;
  }
  function classesCard() {
    if (!S.courses.length) {
      if (S.exams.length || S.hints.school) return '';
      return `<section class="card hint-card"><div class="row"><span class="emoji" aria-hidden="true">🎓</span>
        <div class="grow"><div class="card-t">${t('schoolHintT')}</div><div class="small">${t('schoolHint')}</div></div>
        <button class="iconbtn flat" data-act="hint" data-k="school" aria-label="${t('close')}">✕</button></div>
        <button class="btn soft block mt" data-act="go" data-tab="school">${t('schoolHintBtn')}</button></section>`;
    }
    const today = ymd();
    const todays = classesOn(today);
    const nd = nextClassDay(today);
    const ndLabel = nd ? (daysBetween(today, nd) === 1 ? t('tomorrow') : wdLong(dow(nd))) : '';
    let body = '';
    if (todays.length) body += `<div class="class-day">${t('today')}</div>${todays.map((c) => classRow(c, today, 'live')).join('')}`;
    else body += `<div class="class-day">${t('today')}</div><div class="small none-line">${t('noClassToday')}</div>`;
    if (nd) body += `<div class="class-day">${esc(ndLabel)}${daysBetween(today, nd) > 1 ? ` · ${esc(fmtDate(nd, { day: 'numeric', month: 'short' }))}` : ''}</div>${classesOn(nd).map((c) => classRow(c, nd, 'mini')).join('')}`;
    return `<section class="card school-card">
      <div class="card-h"><h2 class="card-t">🎓 ${t('classes')}</h2><button class="link" data-act="go" data-tab="school">${t('fullProgram')} ›</button></div>
      ${body}</section>`;
  }

  /* ---------- plan: week strip, routines, habits, tasks ---------- */
  function weekStrip(sel) {
    const start = mondayOf(sel), today = ymd();
    let html = '';
    for (let i = 0; i < 7; i++) {
      const ds = addDays(start, i);
      const stk = ds <= today && dayFull(ds) ? stickerFor(ds) : '';
      html += `<button class="wd ${ds === sel ? 'sel' : ''} ${ds === today ? 'today' : ''}" data-act="pickday" data-d="${ds}" aria-label="${esc(fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'long' }))}"${ds === sel ? ' aria-current="date"' : ''}>
        <span class="l">${esc(wd(dow(ds)))}</span><span class="n">${parseYmd(ds).getDate()}</span><span class="st">${stk}</span></button>`;
    }
    return `<div class="week">${html}</div>`;
  }
  function routineCards(d) {
    return ROUTINES.map((r) => {
      const hs = routineHabits(r, d);
      const done = hs.filter((h) => h.log[d]).length;
      const pct = hs.length ? (done / hs.length) * 100 : 0;
      return `<button class="rcard ${r} ${hs.length && done === hs.length ? 'done' : ''}" data-act="playroutine" data-r="${r}">
        <span class="re" aria-hidden="true">${ROUTINE_EMOJI[r]}</span>
        <span><span class="rn block">${t(r)}</span><span class="rs block">${done}/${hs.length} · ${S.routines[r].time}</span>
        <span class="bar block"><i style="width:${pct}%"></i></span></span></button>`;
    }).join('');
  }
  function habitRow(h, d, compact) {
    const on = !!h.log[d];
    const st = streakOf(h);
    let grid = '';
    if (!compact) {
      grid = '<div class="grid7" aria-hidden="true">';
      for (let i = 6; i >= 0; i--) {
        const ds = addDays(ymd(), -i);
        const due = h.days.includes(dow(ds));
        grid += `<span class="${h.log[ds] ? 'on' : due ? '' : 'off'}">${esc(wd(dow(ds)).charAt(0))}</span>`;
      }
      grid += '</div>';
    }
    const counted = (h.target || 1) > 1;
    const c = habitCount(h, d);
    const meta = [];
    if (st) meta.push(`<span class="streak">🔥 ${t('streakN', { n: st })}</span>`);
    if (!compact) meta.push(`<span>${ROUTINE_EMOJI[h.routine]} ${t(h.routine)}</span>`);
    if (h.minutes) meta.push(`<span>⏱ ${esc(fmtMins(h.minutes))}</span>`);
    if (counted) meta.push(`<span>🎯 ${h.target}${h.unit ? ' ' + esc(h.unit) : ''}</span>`);
    if (h.together) meta.push(togetherMeta(h, d));
    let control = '';
    if (isDue(h, d)) {
      control = counted && !on
        ? `<button class="cnt" data-act="togglehabit" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)} +1 (${c}/${h.target})"><span><b>${c}</b>/${h.target}</span><i style="height:${(c / h.target) * 100}%"></i></button>`
        : `<button class="check ${on ? 'on' : ''}" data-act="togglehabit" data-id="${h.id}" data-d="${d}" aria-label="${esc(h.name)}" aria-pressed="${on}">${on ? '✓' : ''}</button>`;
    }
    return `<div class="item ${on && compact ? 'done' : ''}">
      <div class="emoji" aria-hidden="true">${h.emoji}</div>
      <div class="body" data-act="edithabit" data-id="${h.id}" role="button" tabindex="0"><div class="title">${esc(h.name)}</div>
        ${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}${grid}</div>
      ${control}</div>`;
  }
  const repeatLabel = (days) => {
    const ds = (days || []).slice().sort();
    if (ds.length === 7) return t('everyDay');
    if (ds.join() === '1,2,3,4,5') return t('repWeekdays');
    if (ds.join() === '0,6') return t('repWeekends');
    return [1, 2, 3, 4, 5, 6, 0].filter((i) => ds.includes(i)).map((i) => wd(i)).join(', ');
  };
  function taskItem(x, opts = {}) {
    const today = ymd();
    const subs = x.sub || [];
    const meta = [];
    if (x.priority === 2) meta.push(`<span class="imp">❗ ${t('important')}</span>`);
    if (opts.leftover) meta.push(`<span>📅 ${esc(relDay(x.date))}</span>`);
    if (x.time) meta.push(`<span>⏰ ${x.time}${x.remind ? ' 🔔' : ''}</span>`);
    if (x.recurring) { const r = S.recurring.find((y) => y.id === x.rid); meta.push(`<span>🔁 ${esc(repeatLabel(r && r.days))}</span>`); }
    if (subs.length) meta.push(`<span>☑️ ${subs.filter((s) => s.done).length}/${subs.length}</span>`);
    if (x.from) meta.push(`<span>💌 ${esc(x.from)}</span>`);
    const item = `<div class="item ${x.done ? 'done' : ''} ${x.priority === 2 && !x.done ? 'prio2' : ''}">
      <button class="check ${x.done ? 'on' : ''}" data-act="toggletask" data-id="${esc(x.id)}" aria-label="${esc(x.title)}" aria-pressed="${!!x.done}">${x.done ? '✓' : ''}</button>
      <div class="body" data-act="edittask" data-id="${esc(x.id)}" role="button" tabindex="0"><div class="title">${esc(x.title)}</div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>
      ${opts.leftover ? `<button class="btn soft sm" data-act="movetoday" data-id="${esc(x.id)}">${t('moveToday')}</button>` : ''}</div>`;
    if (opts.leftover || x.done) return item;
    const leftLbl = x.recurring ? t('swipeSkip') + ' ⤼' : (x.date === today ? t('swipeTomorrow') : t('swipeNextDay')) + ' ⏭';
    return `<div class="swipe" data-id="${esc(x.id)}">
      <div class="swipe-bg right" aria-hidden="true"><span>✓ ${t('swipeDone')}</span></div>
      <div class="swipe-bg left" aria-hidden="true"><span>${leftLbl}</span></div>
      ${item}</div>`;
  }
  function tasksBlock(d) {
    const ts = tasksOn(d);
    const open = ts.filter((x) => !x.done), done = ts.filter((x) => x.done);
    const hint = open.length && !S.hints.swipe ? `<div class="swipe-hint"><span aria-hidden="true">👆</span><span>${t('swipeHint')}</span><button data-act="hint" data-k="swipe" aria-label="${t('close')}">✕</button></div>` : '';
    let list = '';
    if (!ts.length) list = `<div class="empty small-empty">${t(d === ymd() ? 'noTasksToday' : 'noTasks')}</div>`;
    else {
      list = open.map((x) => taskItem(x)).join('');
      if (!open.length) list += `<div class="all-done">${t('allTasksDone')}</div>`;
      if (done.length > 2 && !ui.showDone) list += `<button class="more-row" data-act="showdone">${t('doneN', { n: done.length })} ▾</button>`;
      else list += done.map((x) => taskItem(x)).join('');
    }
    return `<h2 class="sec">${t('tasks')} <small>${done.length}/${ts.length}</small></h2>${hint}${list}`;
  }
  function leftoversBlock() {
    const today = ymd();
    const left = S.tasks.filter((x) => !x.done && x.date < today).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!left.length) return '';
    return `<h2 class="sec">${t('leftover')} ${left.length > 1 ? `<button class="link" data-act="movealltoday">${t('moveAllToday')}</button>` : ''}</h2>
      ${left.slice(0, 8).map((x) => taskItem(x, { leftover: true })).join('')}
      ${left.length > 8 ? `<div class="tiny center">${t('andMore', { n: left.length - 8 })}</div>` : ''}`;
  }
  function summaryTeaser() {
    const now = new Date(), day = now.getDay();
    const show = (day === 0 && now.getHours() >= 18) || day === 1;
    if (!show) return '';
    const ws = day === 1 ? addDays(mondayOf(ymd()), -7) : mondayOf(ymd());
    if (S.hints['sum-' + ws]) return '';
    return `<section class="card hero teaser row"><span class="emoji on-color" aria-hidden="true">🎀</span>
      <div class="grow"><div class="card-t">${t('weekReady')}</div><div class="small">${t('weekReadySub')}</div></div>
      <button class="btn sm" data-act="opensummary" data-ws="${ws}">${t('see')}</button></section>`;
  }

  function viewToday() {
    const today = ymd();
    const d = ui.date;
    const p = dayProgress(today);
    const anyHabits = routineHabits('any', d);
    const isToday = d === today;
    const weekLabel = parseYmd(mondayOf(d)).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    return `
      <header class="today-head">
        <div class="grow"><h1 class="hello">${esc(greeting())}, ${esc(S.settings.name)} 💕</h1>
          <div class="sub">${esc(fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</div></div>
        <button class="petring" data-act="go" data-tab="me" aria-label="${te('petRingAria', { pct: p.pct })}">
          ${ring(p.pct, 66, 6, 'pr')}${mascot(50, { mood: petMoodNow() })}<span class="pct">${p.pct}%</span></button>
      </header>
      ${updateCard()}
      ${fromCard()}
      ${specialCard()}
      ${surpriseRows()}
      ${summaryTeaser()}
      ${examGlance()}
      ${studyPlanCard()}
      ${classesCard()}
      <h2 class="sec plan-h">${t('myPlan')}${isToday ? '' : ` <button class="chip sm-chip" data-act="pickday" data-d="${today}">↩ ${t('today')}</button>`}</h2>
      <div class="weekbar">
        <button class="iconbtn flat" data-act="shiftday" data-n="-7" aria-label="${t('prevWeek')}">‹</button>
        <button class="mname" data-act="go" data-tab="me" data-sub="calendar">📅 ${esc(weekLabel)}</button>
        <button class="iconbtn flat" data-act="shiftday" data-n="7" aria-label="${t('nextWeek')}">›</button>
      </div>
      ${weekStrip(d)}
      ${isToday ? '' : `<div class="dayline">${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`}
      ${S.habits.length ? `<div class="routines mt">${routineCards(d)}</div>`
        : `<button class="card add-habit-row mt" data-act="newhabit"><span class="emoji" aria-hidden="true">🌱</span><span class="grow"><span class="block card-t">${t('firstHabitT')}</span><span class="small block">${t('firstHabitSub')}</span></span><span class="chev" aria-hidden="true">›</span></button>`}
      ${anyHabits.length ? `<h2 class="sec">${ROUTINE_EMOJI.any} ${t('any')}</h2>${anyHabits.map((h) => habitRow(h, d, true)).join('')}` : ''}
      ${tasksBlock(d)}
      ${isToday ? leftoversBlock() : ''}
      ${isToday ? journeyCard() : ''}
      ${isToday ? challengeRows() : ''}
      ${isToday ? tipCard() : ''}
      <button class="fab" data-act="quickadd" aria-label="${t('addTask')}">＋</button>`;
  }
