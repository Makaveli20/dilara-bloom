
  /* ---------- theme ---------- */
  const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function resolvedTheme() {
    const th = S.settings.theme || 'auto';
    if (th === 'auto') return darkMq && darkMq.matches ? 'dark' : 'light';
    return th;
  }
  function applyTheme() {
    const th = resolvedTheme();
    document.documentElement.dataset.theme = th;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', th === 'dark' ? '#17131d' : '#fbe3ee');
    if (IS_NATIVE) NATIVE.setBars(th === 'dark');
  }
  if (darkMq && darkMq.addEventListener) darkMq.addEventListener('change', () => { if ((S.settings.theme || 'auto') === 'auto') applyTheme(); });

  /* ---------- sound & haptics ---------- */
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; } }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  function tone(freqs, { dur = 0.12, gap = 0.09, gain = 0.07, type = 'sine', slide = 0 } = {}) {
    const ctx = audioCtx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      const t0 = now + i * gap;
      o.type = type; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    });
  }
  const sfx = {
    pop() { if (S.settings.sfx) tone([620], { dur: 0.09, gain: 0.06, slide: 1.5 }); },
    tick() { if (S.settings.sfx) tone([880], { dur: 0.05, gain: 0.035 }); },
    success() { if (S.settings.sfx) tone([523.25, 659.25, 783.99, 1046.5], { dur: 0.32, gap: 0.09, gain: 0.06 }); },
    chime() { if (S.settings.sfx) tone([783.99, 659.25, 523.25, 659.25, 783.99], { dur: 0.6, gap: 0.16, gain: 0.08 }); },
    coin() { if (S.settings.sfx) tone([987.77, 1318.5], { dur: 0.14, gap: 0.07, gain: 0.05, type: 'triangle' }); },
  };
  function haptic(p) { if (S.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* unsupported */ } } }

  /* ---------- small UI pieces ---------- */
  function ring(pct, size, stroke, id, colors) {
    const r = (size - stroke) / 2, Cn = 2 * Math.PI * r;
    const [c1, c2] = colors || ['#f4a7c3', '#9a7fe0'];
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" style="stroke:var(--line)" stroke-width="${stroke}" fill="none"/>
      <circle class="ringfg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="url(#${id})" stroke-width="${stroke}" fill="none" stroke-linecap="round"
        stroke-dasharray="${Cn}" stroke-dashoffset="${Cn * (1 - clamp(pct, 0, 100) / 100)}" style="transition:stroke-dashoffset .5s"/></svg>`;
  }

  let toastTimer = null, toastAction = null;
  function toast(msg, action) {
    const el = $('#toast');
    if (!el) return;
    toastAction = action || null;
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" data-act="toastaction">${esc(action.label)}</button>` : ''}`;
    el.classList.toggle('noaction', !action);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); toastAction = null; }, action ? 4500 : 2400);
  }

  function confetti(n = 70) {
    if (reduceMotion()) return;
    const root = $('#confetti');
    if (!root) return;
    const colors = ['#f4a7c3', '#c8b6f0', '#a8e2c9', '#ffd3b6', '#b8dcff', '#ffe39a', '#e9779f'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = 1.6 + Math.random() * 1.6 + 's';
      p.style.animationDelay = Math.random() * 0.4 + 's';
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      if (Math.random() > 0.6) p.style.borderRadius = '50%';
      root.appendChild(p);
      setTimeout(() => p.remove(), 3800);
    }
  }
  function celebrate(level) {
    petCheer();
    if (level === 'big') { confetti(120); sfx.success(); haptic([30, 40, 30]); }
    else if (level === 'mid') { confetti(45); sfx.pop(); haptic(25); }
    else { sfx.pop(); haptic(15); }
  }

  /* ---------- sheets (with Android back button support) ---------- */
  let modalOpen = false, ignorePop = 0, modalCleanup = null;
  function openModal(html, onMount, opts) {
    const root = $('#modal-root');
    if (modalCleanup) { try { modalCleanup(); } catch (e) { /* ignore */ } modalCleanup = null; }
    root.innerHTML = `<div class="overlay" data-act="overlay"><div class="sheet" role="dialog" aria-modal="true"${opts && opts.label ? ` aria-label="${esc(opts.label)}"` : ''}><div class="grab"></div>${html}</div></div>`;
    if (!modalOpen) { history.pushState({ bloom: 'modal' }, ''); modalOpen = true; }
    document.body.classList.add('modal-open');
    const sheet = root.querySelector('.sheet');
    if (onMount) modalCleanup = onMount(sheet) || null;
    const focusEl = sheet.querySelector('[autofocus]');
    if (focusEl) setTimeout(() => focusEl.focus(), 260);
    return sheet;
  }
  let renderAfterModal = false; // something changed behind the sheet (e.g. a backup finished): redraw once it closes
  function closeModal(fromPop) {
    if (modalCleanup) { try { modalCleanup(); } catch (e) { /* ignore */ } modalCleanup = null; }
    $('#modal-root').innerHTML = '';
    if (modalOpen && !fromPop) histGo(-1);
    modalOpen = false;
    document.body.classList.remove('modal-open');
    if (renderAfterModal) { renderAfterModal = false; afterNav(render); }
  }
