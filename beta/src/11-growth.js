  /* ---------- Growth: habits and goals ---------- */
  function goalPct(g) {
    if (!g.milestones.length) return g.done ? 100 : 0;
    return Math.round((g.milestones.filter((m) => m.done).length / g.milestones.length) * 100);
  }
  function viewGrowth() {
    const seg = ui.growthSeg;
    const d = ymd();
    const body = seg === 'goals' ? goalsView() : habitsView(d);
    return `
      <div class="top"><div><h1 class="hello">${t('growth')} 🌱</h1><div class="sub">${seg === 'goals' ? t('goalsSub', { n: S.goals.length, d: goalsDone() }) : t('habitsSub', { p: dayProgress(d).pct, s: currentBestStreak() })}</div></div>
        ${seg === 'habits' ? `<button class="iconbtn" data-act="routinesettings" aria-label="${t('routineSettings')}">⏰</button>` : ''}</div>
      <div class="seg" role="tablist">${['habits', 'goals'].map((k) => `<button role="tab" aria-selected="${seg === k}" class="${seg === k ? 'on' : ''}" data-act="growthseg" data-k="${k}">${t('seg_' + k)}</button>`).join('')}</div>
      <div class="segbody">${body}</div>
      <button class="fab" data-act="${seg === 'goals' ? 'newgoal' : 'newhabit'}" aria-label="${seg === 'goals' ? t('addGoal') : t('addHabit')}">＋</button>`;
  }
  function habitsView(d) {
    if (!S.habits.length) return emptyState('🌱', t('noHabits'), 'newhabit', t('addHabit'));
    return [...ROUTINES, 'any'].map((r) => {
      const hs = S.habits.filter((h) => h.routine === r);
      if (!hs.length) return '';
      return `<h2 class="sec"><span>${ROUTINE_EMOJI[r]} ${t(r)}</span>${r !== 'any' ? `<small>⏰ ${S.routines[r].time}${S.routines[r].remind ? ' 🔔' : ''}</small>` : ''}</h2>
        ${hs.map((h) => habitRow(h, d)).join('')}`;
    }).join('');
  }
  function goalsView() {
    if (!S.goals.length) return emptyState('🎯', t('noGoals'), 'newgoal', t('addGoal'));
    const today = ymd();
    return S.goals.slice().sort((a, b) => goalPct(a) - goalPct(b)).map((g) => {
      const pct = goalPct(g);
      let dl = '';
      if (g.deadline) {
        const diff = daysBetween(today, g.deadline);
        dl = diff > 0 ? `📅 ${t('daysLeftN', { n: diff })}` : diff === 0 ? `📅 ${t('dueToday')}` : `⚠️ ${t('overdue')}`;
      }
      const open = ui.openGoal === g.id;
      const msDone = g.milestones.filter((m) => m.done).length;
      return `<section class="card goal">
        <button class="row goal-head" data-act="togglegoal" data-id="${g.id}" aria-expanded="${open}">
          <span class="emoji" aria-hidden="true">${g.emoji}</span>
          <span class="grow"><span class="card-t block">${esc(g.title)}</span>
            <span class="small block">${pct}%${dl ? ' · ' + dl : ''} · ${t('stepsN', { n: msDone, t: g.milestones.length })}</span></span>
          <span class="chev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>
        <div class="pbarw mt"><i style="width:${pct}%"></i></div>
        ${open ? `<div class="mt">
          ${g.milestones.map((m) => `<div class="subtask ${m.done ? 'done' : ''}">
            <button class="check ${m.done ? 'on' : ''}" data-act="togglems" data-g="${g.id}" data-id="${m.id}" aria-label="${esc(m.title)}" aria-pressed="${!!m.done}">${m.done ? '✓' : ''}</button>
            <span>${esc(m.title)}</span>
            <button class="iconbtn flat sm-x" data-act="delms" data-g="${g.id}" data-id="${m.id}" aria-label="${t('del')}: ${esc(m.title)}">✕</button></div>`).join('')}
          <div class="row mt"><input class="inp grow" id="ms-${g.id}" maxlength="80" placeholder="${t('addMilestone')}" aria-label="${t('addMilestone')}" data-enter="addms" data-g="${g.id}">
          <button class="iconbtn" data-act="addms" data-g="${g.id}" aria-label="${t('add')}">＋</button></div>
          <div class="row mt"><span class="grow"></span><button class="btn soft sm" data-act="editgoal" data-id="${g.id}">✏️ ${t('editGoal')}</button></div>
        </div>` : ''}
      </section>`;
    }).join('');
  }
