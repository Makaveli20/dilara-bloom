/* Bloom v2: tasks, routines, habits, school (classes + exams), focus garden, pet, journal.
   Plain JS, no build step for the browser (src/*.js are concatenated into app.js by build.sh).
   All personal data lives in localStorage on the device; optional encrypted cloud backup. */
(function () {
  'use strict';

  /* ---------- environment ---------- */
  const IS_BETA = /\/beta\//.test(location.pathname);
  const STORE_KEY = IS_BETA ? 'bloom-beta' : 'bloom-v1';
  // Android app (APK): native.js sets window.BloomNative before this file runs. The web version never has it.
  const NATIVE = window.BloomNative && window.BloomNative.native ? window.BloomNative : null;
  const IS_NATIVE = !!NATIVE;
  const VERSION = IS_NATIVE ? NATIVE.version : '2.0-beta';
  const NQ = { plan: 0, widget: 0 }; // pending native syncs (timers), declared here so save() can use them from the start
  const ROUTINES = ['morning', 'afternoon', 'evening'];
  const ROUTINE_EMOJI = { morning: '🌅', afternoon: '☀️', evening: '🌙', any: '✨' };
  const EMOJIS = ['💧', '📚', '🧘‍♀️', '🏃‍♀️', '🥗', '😴', '🦷', '📝', '🌞', '🧴', '💊', '🎧', '🌸', '🍎', '☕', '🚶‍♀️',
    '🛏️', '🎨', '🎹', '💪', '🙏', '🌿', '🐾', '📖', '💻', '🧹', '🫶', '⭐', '🎯', '🏆', '📵', '🌬️'];
  const MOODS = ['😢', '😕', '😐', '🙂', '🥰'];
  const COURSE_COLORS = ['#f4a7c3', '#c8b6f0', '#a8e2c9', '#ffd3a8', '#a9d4ff', '#ffe08a', '#f7b2a6', '#b9e3a4'];
  const STICKERS = ['🌸', '⭐', '🍓', '🌈', '🦋', '🍀', '🧁', '🌻', '🎀', '💖', '🐣', '🍒', '🌷', '🍑', '🫧', '🌼'];
  const CONTENT = window.BLOOM_CONTENT || { journeys: [], affirmations: [['', '']], tips: [['', '']], challenges: [] };
  const I18N = window.BLOOM_I18N || { tr: {}, en: {} };

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
  const dow = (s) => parseYmd(s).getDay();
  const mondayOf = (s) => addDays(s, -((dow(s) + 6) % 7));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hmToMin = (hm) => { if (!hm) return 0; const [h, m] = String(hm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const minToHm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const isHm = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
  const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const trLower = (s) => String(s || '').toLocaleLowerCase('tr-TR');
  const sameText = (a, b) => trLower(a).trim() === trLower(b).trim() && String(a || '').trim() !== '';
