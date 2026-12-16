  /* ---------- first-run welcome (7 short steps) ---------- */
  const FOCUS_AREAS = [
    ['study', '📚', [{ emoji: '📚', name: ['Ders tekrarı', 'Review lessons'], routine: 'afternoon', minutes: 25 }]],
    ['water', '💧', [{ emoji: '💧', name: ['Su iç', 'Drink water'], routine: 'any', target: 8, unit: ['bardak', 'glasses'] }]],
    ['sleep', '😴', [{ emoji: '📵', name: ['Yatmadan önce ekranı bırak', 'Put the phone away before bed'], routine: 'evening' }]],
    ['calm', '🧘‍♀️', [{ emoji: '🌬️', name: ['5 dakika nefes', '5 minutes of breathing'], routine: 'morning', minutes: 5 }]],
    ['move', '🏃‍♀️', [{ emoji: '🚶‍♀️', name: ['Kısa bir yürüyüş', 'A short walk'], routine: 'afternoon', minutes: 15 }]],
    ['read', '📖', [{ emoji: '📖', name: ['10 sayfa kitap oku', 'Read 10 pages'], routine: 'evening' }]],
    ['care', '🧴', [{ emoji: '🧴', name: ['Cilt bakımı', 'Skincare'], routine: 'evening' }]],
  ];
  const ONB_STEPS = 7;
  function onbState() {
    if (!ui.onb) ui.onb = { step: 0, name: S.settings.name || 'Dilara', pet: S.settings.pet || 'bunny', petName: S.settings.petName || 'Pamuk', wake: S.settings.wake, sleep: S.settings.sleep, focus: [] };
    return ui.onb;
  }
  function viewOnboarding() {
    const o = onbState();
    const dots = `<div class="dotsbar" aria-label="${esc(t('stepN', { n: o.step + 1, t: ONB_STEPS }))}">${Array.from({ length: ONB_STEPS }, (_, i) => `<i class="${i === o.step ? 'on' : ''}"></i>`).join('')}</div>`;
    const back = o.step > 0 ? `<button class="btn ghost" data-act="onbback">‹ ${t('back')}</button>` : '';
    let stage = '', next = `<button class="btn block" data-act="onbnext">${t('continue')}</button>`;
    switch (o.step) {
      case 0:
        stage = `<div class="trio">${['bunny', 'llama', 'capy'].map((k) => mascot(84, { species: k, cls: 'bob', equip: {} })).join('')}</div>
          <h1 class="center">${t('onbHi')}</h1><p class="center">${t('onbIntro')}</p>
          <div class="seg"><button class="${S.settings.lang === 'tr' ? 'on' : ''}" data-act="lang" data-l="tr">🇹🇷 Türkçe</button><button class="${S.settings.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en">🇬🇧 English</button></div>`;
        next = `<button class="btn block" data-act="onbnext">${t('onbStart')}</button>`;
        break;
      case 1:
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">👋</div><h1>${t('onbNameQ')}</h1><p>${t('onbNameSub')}</p>
          <label class="sr-only" for="oname">${t('yourName')}</label><input class="inp big" id="oname" maxlength="30" value="${esc(o.name)}" autocomplete="given-name" enterkeyhint="next">`;
        break;
      case 2:
        stage = `<h1>${t('onbPetQ')}</h1><p>${t('onbPetSub')}</p>
          <div class="petpick">${['bunny', 'llama', 'capy'].map((k) => `<button class="${o.pet === k ? 'on' : ''}" data-act="onbpet" data-p="${k}" aria-pressed="${o.pet === k}">${mascot(70, { species: k, equip: {} })}<span>${t(k)}</span></button>`).join('')}</div>
          <label class="f" for="opetname">${t('petNameLbl')}</label><input class="inp" id="opetname" maxlength="20" value="${esc(o.petName)}" autocomplete="off">`;
        break;
      case 3:
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">🌅🌙</div><h1>${t('onbTimesQ')}</h1><p>${t('onbTimesSub')}</p>
          <div class="row"><div class="grow"><label class="f" for="owake">🌅 ${t('wakeTime')}</label><input class="inp" type="time" id="owake" value="${o.wake}"></div>
          <div class="grow"><label class="f" for="osleep">🌙 ${t('sleepTime')}</label><input class="inp" type="time" id="osleep" value="${o.sleep}"></div></div>`;
        break;
      case 4:
        stage = `<h1>${t('onbFocusQ')}</h1><p>${t('onbFocusSub')}</p>
          <div class="chips">${FOCUS_AREAS.map(([k, e]) => `<button class="chip ${o.focus.includes(k) ? 'on' : ''}" data-act="onbfocus" data-k="${k}" aria-pressed="${o.focus.includes(k)}">${e} ${t('fa_' + k)}</button>`).join('')}</div>
          <p class="tiny mt">${t('onbFocusNote', { n: o.focus.length })}</p>`;
        next = `<button class="btn block" data-act="onbnext">${o.focus.length ? t('continue') : t('skipForNow')}</button>`;
        break;
      case 5: {
        const granted = 'Notification' in window && Notification.permission === 'granted';
        stage = `<div class="center" aria-hidden="true" style="font-size:54px">🔔</div><h1>${t('onbNotifQ')}</h1><p>${t('onbNotifSub')}</p>
          ${granted ? `<p class="pill ok">${t('notifOn')}</p>` : `<button class="btn lav block" data-act="onbnotif">${t('enableNotif')}</button>`}`;
        next = `<button class="btn ${granted ? '' : 'soft'} block" data-act="onbnext">${granted ? t('continue') : t('later')}</button>`;
        break;
      }
      default:
        stage = `<div class="center">${mascot(120, { species: o.pet, cls: 'bob', equip: {} })}</div>
          <h1 class="center">${te('onbDoneT', { n: o.name })}</h1><p class="center">${te('onbDoneSub', { p: o.petName })}</p>
          ${o.focus.includes('study') ? `<section class="card flat"><div class="card-t">🎓 ${t('onbSchoolQ')}</div><p class="small mt-s">${t('onbSchoolSub')}</p>
            <button class="btn block mt-s" data-act="onbfinish" data-to="school">${t('onbSchoolBtn')}</button></section>` : ''}`;
        next = `<button class="btn ${o.focus.includes('study') ? 'soft' : ''} block" data-act="onbfinish" data-to="today">${t('onbGo')}</button>`;
    }
    return `<div class="onb">${dots}<div class="stage">${stage}</div><div class="foot">${next}${back}</div></div>`;
  }
  // Saves what the current step's fields hold before moving on.
  function onbCollect() {
    const o = onbState();
    const v = (id) => { const el = $('#' + id); return el ? el.value.trim() : null; };
    if (o.step === 1 && v('oname') != null) o.name = v('oname') || 'Dilara';
    if (o.step === 2 && v('opetname') != null) o.petName = v('opetname') || PET_DEFAULT_NAMES[o.pet];
    if (o.step === 3) { if (isHm(v('owake'))) o.wake = v('owake'); if (isHm(v('osleep'))) o.sleep = v('osleep'); }
  }
  function onbFinish(to) {
    const o = onbState();
    onbCollect();
    Object.assign(S.settings, { name: o.name, pet: o.pet, petName: o.petName, wake: o.wake, sleep: o.sleep });
    S.routines.morning.time = minToHm(hmToMin(o.wake) + 30);
    S.routines.evening.time = minToHm(hmToMin(o.sleep) - 60);
    o.focus.forEach((k) => {
      const area = FOCUS_AREAS.find((a) => a[0] === k);
      (area ? area[2] : []).forEach((hb) => {
        const name = hb.name[li()];
        if (S.habits.some((h) => sameText(h.name, name))) return;
        S.habits.push({ id: uid(), name, emoji: hb.emoji, routine: hb.routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: ymd(), minutes: hb.minutes || 0, target: hb.target || 1, unit: hb.unit ? hb.unit[li()] : '' });
      });
    });
    S.onboarded = true;
    ui.onb = null;
    save();
    document.body.classList.remove('no-tabs');
    celebrate('mid');
    if (to === 'school') { ui.schoolSeg = 'courses'; go('school'); afterNav(() => courseForm(null)); }
    else go('today');
  }
