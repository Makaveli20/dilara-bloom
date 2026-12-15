/* Dilara's Bloom: tasks, routines, habits, goals, study timer, journal.
   Plain JS, no build step. All data lives in localStorage on the device. */
(function () {
  'use strict';

  const STORE_KEY = 'bloom-v1';
  const ROUTINES = ['morning', 'afternoon', 'evening'];
  const ROUTINE_EMOJI = { morning: '🌅', afternoon: '☀️', evening: '🌙', any: '✨' };
  const EMOJIS = ['💧', '📚', '🧘‍♀️', '🏃‍♀️', '🥗', '😴', '🦷', '📝', '🌞', '🧴', '💊', '🎧', '🌸', '🍎', '☕', '🚶‍♀️',
    '🛏️', '🎨', '🎹', '💪', '🙏', '🌿', '🐾', '📖', '💻', '🧹', '🫶', '⭐', '🎯', '🏆', '✈️', '💰'];
  const MOODS = ['😢', '😕', '😐', '🙂', '🥰'];

  /* ---------- i18n ---------- */
  const I18N = {
    tr: {
      today: 'Bugün', habits: 'Alışkanlık', timer: 'Odak', goals: 'Hedefler', more: 'Daha',
      morning: 'Sabah', afternoon: 'Öğlen', evening: 'Akşam', any: 'Her an',
      gm: 'Günaydın', gd: 'İyi günler', ge: 'İyi akşamlar', gn: 'İyi geceler',
      routines: 'Rutinler', tasks: 'Görevler', addTask: 'Görev ekle', editTask: 'Görevi düzenle',
      noTasks: 'Bu gün için görev yok. Bir tane ekle! 🌷', leftover: 'Önceki günlerden kalanlar', moveToday: 'Bugüne taşı',
      title: 'Başlık', date: 'Tarih', time: 'Saat (isteğe bağlı)', priority: 'Öncelik', low: 'Düşük', med: 'Orta', high: 'Yüksek',
      remind: 'Hatırlat', save: 'Kaydet', cancel: 'Vazgeç', del: 'Sil', add: 'Ekle', back: 'Geri', close: 'Kapat',
      habitName: 'Alışkanlık adı', icon: 'Simge', routine: 'Rutin', days: 'Günler', addHabit: 'Alışkanlık ekle', editHabit: 'Alışkanlığı düzenle',
      noHabits: 'Henüz alışkanlık yok. İlkini ekle! 🌱', streak: 'gün seri', dayStreak: 'gün',
      routineSettings: 'Rutin saatleri ve hatırlatıcılar', start: 'Başla', startRoutine: 'Rutini başlat',
      doneStep: 'Yaptım ✓', skip: 'Atla', routineDone: 'Rutin tamamlandı! Harikasın 🎉', routineEmpty: 'Bu rutinde bugün yapılacak bir şey yok.',
      allDoneRoutine: 'Bu rutini bugün zaten bitirdin! 🌟',
      focus: 'Odak', short: 'Kısa mola', long: 'Uzun mola', pause: 'Duraklat', resume: 'Devam', reset: 'Sıfırla',
      subject: 'Ne çalışıyorsun?', subjectPh: 'örn. Matematik', todayStudy: 'Bugünkü çalışma', minutes: 'dk',
      focusDone: 'Odak seansı bitti! Mola zamanı ☕', breakDone: 'Mola bitti! Hadi tekrar odaklanalım 📚',
      sessions: 'seans',
      addGoal: 'Hedef ekle', editGoal: 'Hedefi düzenle', goalTitle: 'Hedef', deadline: 'Son tarih (isteğe bağlı)',
      noGoals: 'Büyük hayallerin için ilk hedefini ekle 🎯', milestones: 'Adımlar', addMilestone: 'Yeni adım…',
      daysLeft: 'gün kaldı', overdue: 'süresi geçti', goalDone: 'Hedef tamamlandı! 🏆', dueToday: 'bugün',
      journal: 'Günlük ve ruh hali', stats: 'İstatistikler', settings: 'Ayarlar', install: 'Telefona yükle',
      howFeel: 'Bugün nasıl hissediyorsun?', journalPh: 'Bugün neler oldu? Minnettar olduğun 3 şey neler?',
      saved: 'Kaydedildi 💾', pastEntries: 'Geçmiş yazılar', noEntries: 'Henüz yazı yok.',
      tasksWeek: 'Bu hafta biten görev', bestStreak: 'En uzun seri', studyWeek: 'Bu hafta çalışma', journalDays: 'Günlük yazılan gün',
      studyChart: 'Son 7 gün çalışma (dk)', habitChart: 'Son 7 gün alışkanlık (%)',
      yourName: 'Adın', language: 'Dil', timerLen: 'Zamanlayıcı süreleri (dk)', notifications: 'Bildirimler',
      enableNotif: 'Bildirimleri aç', testNotif: 'Deneme bildirimi', notifOn: 'Bildirimler açık ✅', notifOff: 'Bildirimler kapalı',
      notifDenied: 'Bildirimler engellendi. Telefon ayarlarından izin vermelisin.', notifUnsupported: 'Bu tarayıcı bildirimleri desteklemiyor. iPhone’da önce uygulamayı ana ekrana ekle.',
      notifHint: 'Hatırlatıcılar en güvenilir şekilde uygulama yakın zamanda açıldıysa gelir.',
      data: 'Verilerim', exportData: 'Yedekle (indir)', importData: 'Yedeği geri yükle', resetData: 'Her şeyi sıfırla',
      resetConfirm: 'Tüm görevler, alışkanlıklar ve notlar silinecek. Emin misin?', yesReset: 'Evet, sıfırla',
      imported: 'Yedek yüklendi 🌸', importFail: 'Bu dosya okunamadı.',
      installIos: 'iPhone: Safari’de bu sayfayı aç → Paylaş butonu (kare ve ok) → “Ana Ekrana Ekle”.',
      installAndroid: 'Android: Chrome’da aç → sağ üstteki ⋮ menü → “Uygulamayı yükle” veya “Ana ekrana ekle”.',
      installNow: 'Şimdi yükle', installed: 'Uygulama yüklü olarak açık 🎉',
      reminderTask: 'Görev zamanı ⏰', reminderRoutine: 'rutinin zamanı!', testBody: 'Bildirimler çalışıyor! 🌸',
      deleted: 'Silindi', taskDone: 'Harika! Bir görev daha bitti 🌟', allDone: 'Bugünün her şeyini bitirdin! 🎉',
      progress: 'Bugünkü ilerleme', of: '/', weekdays: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
      quoteBy: '— senin için 💕', about: 'Hakkında', version: 'Sürüm',
      dataNote: 'Verilerin sadece bu telefonda saklanır. Arada bir yedek almayı unutma.',
      journeys: 'Yolculuklar', journeyStart: 'Yolculuğa başla', journeyActive: 'Devam ediyor', journeyDoneLbl: 'Tamamlandı ✓',
      step: 'Adım', nextUnlock: 'Sonraki adım {n} gün sonra açılıyor', allUnlocked: 'Tüm adımlar açıldı, bitişe {n} gün!',
      journeyComplete: 'Yolculuk tamamlandı! 🏆', readLetter: 'Mektubu oku 💌', letterFrom: '{pet} sana yazdı 💌', thanksPet: 'Teşekkürler {pet} 💕',
      journeyLeave: 'Yolculuğu bırak', startAJourney: 'Bir yolculuğa başla', journeyHint: 'Her 3 günde bir yeni küçük alışkanlık açılır ve her adımda {pet} sana bir mektup yazar.',
      newHabitUnlocked: 'Yeni alışkanlık açıldı: ',
      breathe: 'Nefes egzersizi', breatheIn: 'Nefes al', hold: 'Tut', breatheOut: 'Nefes ver', box: 'Kutu nefesi', relax: '4-7-8 rahatlama', stop: 'Durdur', rounds: 'tur',
      breatheHint: 'Rahat otur, omuzlarını gevşet ve daireyi takip et.',
      sound: 'Ortam sesi', soundOff: 'Sessiz', rain: 'Yağmur', ocean: 'Okyanus', white: 'Beyaz gürültü',
      fullscreen: 'Tam ekran odak', exitFs: 'Çık',
      gratitude: 'Bugün minnettar olduğum 3 şey', affirmation: 'Günün olumlaması', moodChart: 'Son 14 gün ruh hali', subjectChart: 'Bu ay derslere göre çalışma',
      duration: 'Süre (dk)', none: 'Yok', startTimer: 'Zamanlayıcıyı başlat', timeUp: 'Süre doldu! 🎉',
      petTitle: '{pet} ve rozetler', level: 'Seviye', badges: 'Rozetler', newBadge: 'Yeni rozet: ', levelUp: '{pet} seviye atladı! Seviye ', petHint: 'Alışkanlıkların, serilerin, görevlerin ve odak seansların {pet} için XP demek. XP biriktikçe büyür ve yeni aksesuarlar kazanır!',
      challenges: 'Meydan okumalar', chStart: 'Katıl', chLeave: 'Bırak', chDoneLbl: 'Tamamlandı 🥇', chToday: 'Bugün yaptım', chComplete: 'Meydan okuma tamamlandı! 🥇', chHint: 'Kendini dene! Her gün yaptığında işaretle. Aynı anda birden fazlasına katılabilirsin.', dayN: 'gün',
      pairTitle: '{from} bağlantısı', pairHint: '{from}’ın panelindeki bağlantı kodunu yaz.', pairedOn: 'Bağlı ✅ {from} not gönderince burada görünecek.', pairCode: 'Bağlantı kodu', pairedOk: '{from} ile bağlandı!',
      fromTitle: '{from}’dan 💌', fromNew: '{from}’dan yeni bir not var 💌', fromTask: '{from} bir görev ekledi 📝', loveBack: 'Kalp gönder 💗', loved: 'Kalbin gitti 💗', olderNotes: 'Önceki notlar',
      tipTitle: 'Günün notu 💌', choosePet: 'Arkadaşını seç', bunny: 'Tavşan', llama: 'Lama', capy: 'Kapibara', stages: ['Bebek', 'Yavru', 'Genç', 'Süperstar'],
      target: 'Günlük hedef (kaç kez?)', unit: 'Birim (isteğe bağlı)', unitPh: 'örn. bardak',
      rewards: 'Hediyeler', petName: 'Tavşanın adı',

    },
    en: {
      today: 'Today', habits: 'Habits', timer: 'Focus', goals: 'Goals', more: 'More',
      morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Anytime',
      gm: 'Good morning', gd: 'Good afternoon', ge: 'Good evening', gn: 'Good night',
      routines: 'Routines', tasks: 'Tasks', addTask: 'Add task', editTask: 'Edit task',
      noTasks: 'No tasks for this day. Add one! 🌷', leftover: 'Left over from before', moveToday: 'Move to today',
      title: 'Title', date: 'Date', time: 'Time (optional)', priority: 'Priority', low: 'Low', med: 'Medium', high: 'High',
      remind: 'Remind me', save: 'Save', cancel: 'Cancel', del: 'Delete', add: 'Add', back: 'Back', close: 'Close',
      habitName: 'Habit name', icon: 'Icon', routine: 'Routine', days: 'Days', addHabit: 'Add habit', editHabit: 'Edit habit',
      noHabits: 'No habits yet. Add your first! 🌱', streak: 'day streak', dayStreak: 'days',
      routineSettings: 'Routine times and reminders', start: 'Start', startRoutine: 'Start routine',
      doneStep: 'Done ✓', skip: 'Skip', routineDone: 'Routine complete! You’re amazing 🎉', routineEmpty: 'Nothing in this routine today.',
      allDoneRoutine: 'You already finished this routine today! 🌟',
      focus: 'Focus', short: 'Short break', long: 'Long break', pause: 'Pause', resume: 'Resume', reset: 'Reset',
      subject: 'What are you studying?', subjectPh: 'e.g. Math', todayStudy: 'Studied today', minutes: 'min',
      focusDone: 'Focus session done! Break time ☕', breakDone: 'Break is over! Let’s focus again 📚',
      sessions: 'sessions',
      addGoal: 'Add goal', editGoal: 'Edit goal', goalTitle: 'Goal', deadline: 'Deadline (optional)',
      noGoals: 'Add your first goal for your big dreams 🎯', milestones: 'Steps', addMilestone: 'New step…',
      daysLeft: 'days left', overdue: 'overdue', goalDone: 'Goal complete! 🏆', dueToday: 'today',
      journal: 'Journal and mood', stats: 'Statistics', settings: 'Settings', install: 'Install on phone',
      howFeel: 'How are you feeling today?', journalPh: 'What happened today? Name 3 things you’re grateful for.',
      saved: 'Saved 💾', pastEntries: 'Past entries', noEntries: 'No entries yet.',
      tasksWeek: 'Tasks done this week', bestStreak: 'Longest streak', studyWeek: 'Study this week', journalDays: 'Journal days',
      studyChart: 'Study, last 7 days (min)', habitChart: 'Habits, last 7 days (%)',
      yourName: 'Your name', language: 'Language', timerLen: 'Timer lengths (min)', notifications: 'Notifications',
      enableNotif: 'Turn on notifications', testNotif: 'Test notification', notifOn: 'Notifications on ✅', notifOff: 'Notifications off',
      notifDenied: 'Notifications are blocked. Allow them in your phone settings.', notifUnsupported: 'This browser can’t show notifications. On iPhone, add the app to your Home Screen first.',
      notifHint: 'Reminders are most reliable when the app was opened recently.',
      data: 'My data', exportData: 'Back up (download)', importData: 'Restore backup', resetData: 'Reset everything',
      resetConfirm: 'All tasks, habits and notes will be deleted. Are you sure?', yesReset: 'Yes, reset',
      imported: 'Backup restored 🌸', importFail: 'Couldn’t read this file.',
      installIos: 'iPhone: open this page in Safari → Share button (square with arrow) → “Add to Home Screen”.',
      installAndroid: 'Android: open in Chrome → ⋮ menu at top right → “Install app” or “Add to Home screen”.',
      installNow: 'Install now', installed: 'Running as an installed app 🎉',
      reminderTask: 'Task time ⏰', reminderRoutine: 'routine time!', testBody: 'Notifications are working! 🌸',
      deleted: 'Deleted', taskDone: 'Nice! One more task done 🌟', allDone: 'You finished everything today! 🎉',
      progress: 'Today’s progress', of: '/', weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      quoteBy: '— for you 💕', about: 'About', version: 'Version',
      dataNote: 'Your data is stored only on this phone. Remember to make a backup now and then.',
      journeys: 'Journeys', journeyStart: 'Start journey', journeyActive: 'In progress', journeyDoneLbl: 'Completed ✓',
      step: 'Step', nextUnlock: 'Next step unlocks in {n} days', allUnlocked: 'All steps unlocked, {n} days to the finish!',
      journeyComplete: 'Journey complete! 🏆', readLetter: 'Read letter 💌', letterFrom: 'A letter from {pet} 💌', thanksPet: 'Thank you {pet} 💕',
      journeyLeave: 'Leave journey', startAJourney: 'Start a journey', journeyHint: 'A new small habit unlocks every 3 days, and {pet} writes you a letter at each step.',
      newHabitUnlocked: 'New habit unlocked: ',
      breathe: 'Breathing exercise', breatheIn: 'Breathe in', hold: 'Hold', breatheOut: 'Breathe out', box: 'Box breathing', relax: '4-7-8 relax', stop: 'Stop', rounds: 'rounds',
      breatheHint: 'Sit comfortably, relax your shoulders and follow the circle.',
      sound: 'Ambient sound', soundOff: 'Silent', rain: 'Rain', ocean: 'Ocean', white: 'White noise',
      fullscreen: 'Full-screen focus', exitFs: 'Exit',
      gratitude: '3 things I’m grateful for today', affirmation: 'Today’s affirmation', moodChart: 'Mood, last 14 days', subjectChart: 'Study by subject this month',
      duration: 'Duration (min)', none: 'None', startTimer: 'Start timer', timeUp: 'Time’s up! 🎉',
      petTitle: '{pet} & badges', level: 'Level', badges: 'Badges', newBadge: 'New badge: ', levelUp: '{pet} levelled up! Level ', petHint: 'Your habits, streaks, tasks and focus sessions are XP for {pet}. With more XP it grows and unlocks new accessories!',
      challenges: 'Challenges', chStart: 'Join', chLeave: 'Leave', chDoneLbl: 'Completed 🥇', chToday: 'Did it today', chComplete: 'Challenge complete! 🥇', chHint: 'Test yourself! Check in each day you do it. You can join several at once.', dayN: 'days',
      pairTitle: 'Link with {from}', pairHint: 'Enter the link code from {from}’s panel.', pairedOn: 'Linked ✅ Notes from {from} will show up here.', pairCode: 'Link code', pairedOk: 'Linked with {from}!',
      fromTitle: 'From {from} 💌', fromNew: 'New note from {from} 💌', fromTask: '{from} added a task 📝', loveBack: 'Send a heart 💗', loved: 'Heart sent 💗', olderNotes: 'Earlier notes',
      tipTitle: 'Note of the day 💌', choosePet: 'Choose your buddy', bunny: 'Bunny', llama: 'Llama', capy: 'Capybara', stages: ['Baby', 'Little one', 'Teen', 'Superstar'],
      target: 'Daily target (how many times?)', unit: 'Unit (optional)', unitPh: 'e.g. glasses',
      rewards: 'Rewards', petName: 'Bunny’s name',

    },
  };

  const QUOTES = [
    ['Her gün atılan küçük adımlar büyük değişimlere dönüşür.', 'Small steps every day add up to big changes.'],
    ['Mükemmel olmak zorunda değilsin, sadece istikrarlı ol.', 'You don’t have to be perfect, just consistent.'],
    ['Kendi hızında çiçek aç. 🌸', 'Bloom at your own pace. 🌸'],
    ['Bugün yeni bir sayfa. Güzel bir şey yaz.', 'Today is a fresh page. Write something lovely.'],
    ['Mükemmellik değil, ilerleme.', 'Progress, not perfection.'],
    ['Dinlenmek de planın bir parçası.', 'Rest is part of the plan too.'],
    ['Daha önce de zor şeyler başardın. Bunu da başarırsın.', 'You’ve done hard things before. You can do this one too.'],
    ['Sadece bir sonraki küçük adıma odaklan.', 'Just focus on the next small step.'],
    ['Ne kadar yol aldığınla gurur duy.', 'Be proud of how far you’ve come.'],
    ['Gelecekteki sen sana teşekkür edecek.', 'Your future self will thank you.'],
    ['Bir sayfa, bir görev, bir nefes. Sırayla.', 'One page, one task, one breath at a time.'],
    ['Kendine nazik olmak da verimliliktir.', 'Being kind to yourself counts as productivity.'],
    ['Disiplin, en çok istediğini şu an istediğine tercih etmektir.', 'Discipline is choosing what you want most over what you want now.'],
    ['{name}, bugün parlama günü! ✨', 'Today is your day to shine, {name}! ✨'],
    ['Başlamak için harika olmak gerekmez, harika olmak için başlamak gerekir.', 'You don’t have to be great to start, but you have to start to be great.'],
    ['Küçük kazanımları kutlamayı unutma. 🎀', 'Don’t forget to celebrate the small wins. 🎀'],
  ];

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hmToMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };

  /* ---------- state ---------- */
  function defaults() {
    const t = ymd();
    const all = [0, 1, 2, 3, 4, 5, 6];
    const h = (name, emoji, routine) => ({ id: uid(), name, emoji, routine, days: all.slice(), log: {}, created: t });
    return {
      v: 1,
      settings: { lang: 'tr', name: 'Dilara', pet: 'bunny', petName: 'Pamuk', focus: 25, short: 5, long: 15, sound: 'off' },
      routines: {
        morning: { time: '08:00', remind: true },
        afternoon: { time: '14:00', remind: false },
        evening: { time: '21:30', remind: true },
      },
      habits: [
        { ...h('Su iç', '💧', 'any'), target: 8, unit: 'bardak' },
        h('Yatağını topla', '🛏️', 'morning'),
        h('Esneme hareketleri', '🧘‍♀️', 'morning'),
        h('Kısa yürüyüş', '🚶‍♀️', 'afternoon'),
        h('10 sayfa kitap oku', '📚', 'evening'),
        h('Cilt bakımı', '🧴', 'evening'),
        h('Yarını planla', '📝', 'evening'),
      ],
      tasks: [{ id: uid(), title: 'Bloom’u keşfet 🌸', date: t, time: '', priority: 1, remind: false, done: false }],
      goals: [],
      study: [],
      journal: {},
      notified: {},
      timer: null,
      journey: null,
      journeysDone: [],
      inbox: [],
      inboxSeen: {},
      challenges: [],
      challengesDone: [],
      lettersRead: {},
      badgesSeen: null,
      levelSeen: null,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaults();
      const s = JSON.parse(raw);
      const d = defaults();
      return { ...d, ...s, settings: { ...d.settings, ...s.settings }, routines: { ...d.routines, ...s.routines } };
    } catch (e) {
      return defaults();
    }
  }

  let S = load();
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(S));
  const ui = { tab: 'today', date: ymd(), more: null, openGoal: null, timerSubject: '' };

  const L = () => I18N[S.settings.lang] || I18N.tr;
  const t = (k, vars) => {
    let s = L()[k] ?? k;
    s = s.replace(/\{pet\}/g, (S && S.settings && S.settings.petName) || 'Pamuk');
    if (vars) Object.keys(vars).forEach((v) => { s = s.replace(new RegExp('\\{' + v + '\\}', 'g'), vars[v]); });
    return s;
  };
  const li = () => (S.settings.lang === 'en' ? 1 : 0);
  const C = window.BLOOM_CONTENT || { journeys: [], affirmations: [['', '']] };
  const locale = () => (S.settings.lang === 'en' ? 'en-US' : 'tr-TR');

  /* ---------- domain logic ---------- */
  const dow = (dateStr) => parseYmd(dateStr).getDay();
  const isDue = (h, d) => h.days.includes(dow(d)) && (!h.created || d >= h.created || h.log[d]);
  const habitsDue = (d) => S.habits.filter((h) => isDue(h, d));
  const tasksOn = (d) => S.tasks.filter((x) => x.date === d).sort(taskSort);
  function taskSort(a, b) {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if ((a.time || '99') !== (b.time || '99')) return (a.time || '99') < (b.time || '99') ? -1 : 1;
    return b.priority - a.priority;
  }

  function dayProgress(d) {
    const ts = tasksOn(d);
    const hs = habitsDue(d);
    const total = ts.length + hs.length;
    const done = ts.filter((x) => x.done).length + hs.filter((h) => h.log[d]).length;
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function streakOf(h) {
    let d = ymd();
    if (!h.log[d]) d = addDays(d, -1);
    let n = 0;
    for (let i = 0; i < 730; i++) {
      if (h.created && d < h.created) break;
      if (h.days.includes(dow(d))) {
        if (h.log[d]) n++;
        else break;
      }
      d = addDays(d, -1);
    }
    return n;
  }

  function bestStreak(h) {
    const dates = Object.keys(h.log).filter((k) => h.log[k]).sort();
    if (!dates.length) return 0;
    let best = 0, cur = 0, d = dates[0];
    const end = ymd();
    while (d <= end) {
      if (h.days.includes(dow(d))) {
        if (h.log[d]) { cur++; best = Math.max(best, cur); } else if (d !== end) cur = 0;
      }
      d = addDays(d, 1);
    }
    return best;
  }

  const studyOn = (d) => S.study.filter((x) => x.date === d).reduce((a, x) => a + x.minutes, 0);
  const routineHabits = (r, d) => habitsDue(d).filter((h) => h.routine === r);

  function quoteOfDay() {
    const d = parseYmd(ymd());
    const idx = Math.floor(d.getTime() / 86400000) % QUOTES.length;
    return QUOTES[idx][S.settings.lang === 'en' ? 1 : 0].replace('{name}', S.settings.name || 'Dilara');
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 5) return t('gn');
    if (h < 12) return t('gm');
    if (h < 18) return t('gd');
    if (h < 23) return t('ge');
    return t('gn');
  }

  /* ---------- small UI pieces ---------- */
  const PET_DEFAULT_NAMES = { bunny: 'Pamuk', llama: 'Lami', capy: 'Kapi' };
  function mascot(size = 74, mood = 'happy', lvl, species) {
    if (lvl == null) lvl = petLevel().level;
    species = species || S.settings.pet || 'bunny';
    const sleep = mood === 'sleep';
    const eyes = (y, dx) => sleep
      ? `<path d="M${50 - dx - 5} ${y} q5 4 10 0 M${50 + dx - 5} ${y} q5 4 10 0" stroke="#4a3b52" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : `<circle cx="${50 - dx}" cy="${y}" r="5" fill="#4a3b52"/><circle cx="${50 + dx}" cy="${y}" r="5" fill="#4a3b52"/><circle cx="${52 - dx}" cy="${y - 2}" r="1.8" fill="#fff"/><circle cx="${52 + dx}" cy="${y - 2}" r="1.8" fill="#fff"/>`;
    const cheeks = (y, dx) => `<circle cx="${50 - dx}" cy="${y}" r="6" fill="#ffc2d4" opacity=".8"/><circle cx="${50 + dx}" cy="${y}" r="6" fill="#ffc2d4" opacity=".8"/>`;
    let body = '';
    if (species === 'llama') {
      body = `<ellipse cx="33" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(-18 33 26)"/>
        <ellipse cx="33" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(-18 33 27)"/>
        <ellipse cx="67" cy="26" rx="7" ry="15" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2" transform="rotate(18 67 26)"/>
        <ellipse cx="67" cy="27" rx="3.5" ry="9" fill="#ffc7d9" transform="rotate(18 67 27)"/>
        <ellipse cx="50" cy="62" rx="28" ry="31" fill="#fff6e8" stroke="#ecd3b4" stroke-width="2"/>
        <circle cx="40" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="60" cy="36" r="8" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/><circle cx="50" cy="32" r="9.5" fill="#fff" stroke="#ecd3b4" stroke-width="1.5"/>
        <ellipse cx="50" cy="77" rx="14" ry="10" fill="#f6e3cc"/>
        ${cheeks(68, 20)}${eyes(58, 11)}
        <path d="M44 77 q3 4 6 0 q3 4 6 0" stroke="#7a4b5f" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    } else if (species === 'capy') {
      body = `<circle cx="27" cy="39" r="7" fill="#a97650"/><circle cx="27" cy="39" r="3.5" fill="#86593b"/>
        <circle cx="73" cy="39" r="7" fill="#a97650"/><circle cx="73" cy="39" r="3.5" fill="#86593b"/>
        <rect x="16" y="35" width="68" height="56" rx="27" fill="#c8936a" stroke="#a97650" stroke-width="2"/>
        <ellipse cx="50" cy="75" rx="22" ry="13" fill="#b27e57"/>
        <ellipse cx="44" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/><ellipse cx="56" cy="71" rx="2.2" ry="1.6" fill="#5a3a28"/>
        ${cheeks(66, 26)}${eyes(57, 14)}
        <path d="M45 80 q5 4 10 0" stroke="#5a3a28" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        ${lvl < 4 ? '<circle cx="50" cy="30" r="8" fill="#ffb347" stroke="#f39a2a" stroke-width="1.5"/><path d="M50 22 q4 -5 9 -2 q-4 4 -9 2z" fill="#7cc26a"/>' : ''}`;
    } else {
      const mouth = sleep
        ? '<path d="M44 66 q6 4 12 0" stroke="#7a4b5f" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : '<path d="M42 64 q8 9 16 0" stroke="#7a4b5f" stroke-width="3" fill="#ff9fb8" stroke-linecap="round"/>';
      body = `<ellipse cx="34" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(-12 34 22)"/>
        <ellipse cx="34" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(-12 34 24)"/>
        <ellipse cx="66" cy="22" rx="9" ry="22" fill="#fff" stroke="#f3c6d6" stroke-width="2" transform="rotate(12 66 22)"/>
        <ellipse cx="66" cy="24" rx="4.5" ry="15" fill="#ffc7d9" transform="rotate(12 66 24)"/>
        <circle cx="50" cy="60" r="32" fill="#fff" stroke="#f3c6d6" stroke-width="2"/>
        ${cheeks(66, 21)}${eyes(54, 12)}${mouth}`;
    }
    return `<svg class="mascot" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${body}${accessory(lvl)}</svg>`;
  }

  function ring(pct, size = 64, stroke = 8, c1 = '#f7a8c4', c2 = '#9c84e0', id = 'rg') {
    const r = (size - stroke) / 2;
    const C = 2 * Math.PI * r;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="#f6e8ef" stroke-width="${stroke}" fill="none"/>
      <circle class="ringfg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="url(#${id})" stroke-width="${stroke}" fill="none"
        stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - clamp(pct, 0, 100) / 100)}" style="transition:stroke-dashoffset .5s"/>
    </svg>`;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function confetti(n = 70) {
    const root = $('#confetti');
    const colors = ['#f7a8c4', '#c9b6f2', '#a8e6cf', '#ffd3b6', '#b5dcff', '#ffe59a', '#e9779f'];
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
    if (navigator.vibrate) navigator.vibrate(30);
  }

  /* ---------- modal ---------- */
  function openModal(html, onMount) {
    const root = $('#modal-root');
    root.innerHTML = `<div class="overlay" data-act="overlay"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
    if (onMount) onMount(root.querySelector('.sheet'));
  }
  let playerIv = null;
  function closeModal() { clearInterval(playerIv); $('#modal-root').innerHTML = ''; }


  /* ---------- pet, XP, badges ---------- */
  function accessory(lvl) {
    let a = '<path d="M76 34 l3 -5 l3 5 l-3 5z" fill="#ffd36e"/>';
    if (lvl >= 3) a += '<path d="M22 74 c-3 -4 2 -7 4 -3 c2 -4 7 -1 4 3 l-4 4z" fill="#ff8fb1"/><path d="M70 74 c-3 -4 2 -7 4 -3 c2 -4 7 -1 4 3 l-4 4z" fill="#ff8fb1"/>';
    if (lvl >= 7) {
      a += '<path d="M34 34 l5 -14 l8 10 l3 -14 l3 14 l8 -10 l5 14z" fill="#ffd36e" stroke="#f0b93a" stroke-width="1.5"/><circle cx="50" cy="22" r="2.5" fill="#ff8fb1"/><circle cx="39" cy="22" r="2" fill="#9c84e0"/><circle cx="61" cy="22" r="2" fill="#9c84e0"/>';
    } else if (lvl >= 4) {
      const fl = (x, y, c) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((r) => `<ellipse rx="3.2" ry="5" cy="-4" fill="${c}" transform="rotate(${r})"/>`).join('')}<circle r="2.6" fill="#ffd36e"/></g>`;
      a += fl(32, 34, '#ffb3cf') + fl(43, 30, '#c9b6f2') + fl(57, 30, '#a8e6cf') + fl(68, 34, '#ffb3cf');
    } else if (lvl >= 2) {
      a += '<g transform="translate(70 36) rotate(15)"><path d="M0 0 l-11 -7 l0 14z" fill="#ff7fa8"/><path d="M0 0 l11 -7 l0 14z" fill="#ff7fa8"/><circle r="3.5" fill="#ff5c93"/></g>';
    }
    return a;
  }

  function journalDays() { return Object.keys(S.journal).filter((k) => { const j = S.journal[k]; return j.text || j.mood != null || (j.g && j.g.some(Boolean)); }); }
  const fullSessions = () => S.study.filter((x) => x.full).length;
  const studyTotal = () => S.study.reduce((a, x) => a + x.minutes, 0);
  const goalsDone = () => S.goals.filter((g) => g.milestones.length && g.milestones.every((m) => m.done)).length;

  function xpTotal() {
    const habitLogs = S.habits.reduce((a, h) => a + Object.values(h.log).filter(Boolean).length, 0);
    const tasks = S.tasks.filter((x) => x.done).length;
    const ms = S.goals.reduce((a, g) => a + g.milestones.filter((m) => m.done).length, 0);
    return habitLogs * 10 + tasks * 5 + fullSessions() * 15 + journalDays().length * 5 + ms * 10 + (S.journeysDone || []).length * 50 + (S.challengesDone || []).length * 40
      + (S.challenges || []).reduce((a, c) => a + Object.keys(c.log).length, 0) * 5 + (S.chCheckins || 0) * 5;
  }
  // level L needs 25*(L-1)*L XP in total: 0, 50, 150, 300, 500, 750...
  const xpFor = (l) => 25 * (l - 1) * l;
  function petLevel() {
    const xp = xpTotal();
    let level = 1;
    while (xp >= xpFor(level + 1)) level++;
    const cur = xpFor(level), next = xpFor(level + 1);
    return { xp, level, into: xp - cur, need: next - cur, pct: Math.round(((xp - cur) / (next - cur)) * 100) };
  }
  const REWARDS = [[2, '🎀', ['Kurdele', 'Bow']], [3, '💗', ['Kalpler', 'Hearts']], [4, '🌼', ['Çiçek tacı', 'Flower crown']], [7, '👑', ['Prenses tacı', 'Princess crown']]];

  function routineCompletedEver(r) {
    for (let i = 0; i < 120; i++) {
      const d = addDays(ymd(), -i);
      const hs = routineHabits(r, d);
      if (hs.length && hs.every((h) => h.log[d])) return true;
    }
    return false;
  }
  const maxStreak = () => S.habits.reduce((m, h) => Math.max(m, bestStreak(h)), 0);
  const BADGES = [
    ['first_habit', '🌱', ['İlk adım', 'First step'], ['İlk alışkanlığını tamamla', 'Complete your first habit'], () => S.habits.some((h) => Object.values(h.log).some(Boolean))],
    ['morning', '🌅', ['Sabah insanı', 'Morning person'], ['Sabah rutininin hepsini bitir', 'Finish your whole morning routine'], () => routineCompletedEver('morning')],
    ['evening', '🌙', ['Gece kuşu', 'Night owl'], ['Akşam rutininin hepsini bitir', 'Finish your whole evening routine'], () => routineCompletedEver('evening')],
    ['streak3', '🔥', ['3 gün seri', '3-day streak'], ['Bir alışkanlıkta 3 gün seri yap', 'Reach a 3-day streak'], () => maxStreak() >= 3],
    ['streak7', '💪', ['1 hafta seri', '1-week streak'], ['7 gün seri yap', 'Reach a 7-day streak'], () => maxStreak() >= 7],
    ['streak30', '👑', ['30 gün seri', '30-day streak'], ['30 gün seri yap', 'Reach a 30-day streak'], () => maxStreak() >= 30],
    ['focus1', '⏳', ['İlk odak', 'First focus'], ['Bir odak seansını bitir', 'Finish a focus session'], () => fullSessions() >= 1],
    ['focus10', '🧠', ['Odak ustası', 'Focus master'], ['10 odak seansı bitir', 'Finish 10 focus sessions'], () => fullSessions() >= 10],
    ['study10h', '📚', ['Çalışkan arı', 'Busy bee'], ['Toplam 10 saat çalış', 'Study 10 hours in total'], () => studyTotal() >= 600],
    ['tasks10', '✅', ['İş bitirici', 'Go-getter'], ['10 görev tamamla', 'Complete 10 tasks'], () => S.tasks.filter((x) => x.done).length >= 10],
    ['tasks50', '🏅', ['Süper üretken', 'Super productive'], ['50 görev tamamla', 'Complete 50 tasks'], () => S.tasks.filter((x) => x.done).length >= 50],
    ['goal1', '🏆', ['Hayal gerçek oldu', 'Dream come true'], ['Bir hedefi tamamla', 'Complete a goal'], () => goalsDone() >= 1],
    ['journal7', '📔', ['Sevgili günlük', 'Dear diary'], ['7 gün günlük yaz', 'Journal on 7 days'], () => journalDays().length >= 7],
    ['challenge1', '🥇', ['Meydan okuyan', 'Challenger'], ['Bir meydan okumayı tamamla', 'Complete a challenge'], () => (S.challengesDone || []).length >= 1],
    ['journey1', '🗺️', ['Gezgin', 'Explorer'], ['Bir yolculuğu tamamla', 'Complete a journey'], () => (S.journeysDone || []).length >= 1],
  ];
  const earnedBadges = () => BADGES.filter((b) => { try { return b[4](); } catch (e) { return false; } }).map((b) => b[0]);

  function checkRewards(silent) {
    const earned = earnedBadges();
    const lvl = petLevel().level;
    if (S.badgesSeen == null || silent) { S.badgesSeen = earned; S.levelSeen = lvl; return; }
    const fresh = earned.filter((id) => !S.badgesSeen.includes(id));
    if (fresh.length) {
      const b = BADGES.find((x) => x[0] === fresh[0]);
      setTimeout(() => { toast(`${t('newBadge')}${b[1]} ${b[2][li()]}`); confetti(80); }, 700);
      S.badgesSeen = S.badgesSeen.concat(fresh);
    }
    if (lvl > (S.levelSeen || 1)) {
      setTimeout(() => { toast(t('levelUp') + lvl + ' 🎉'); confetti(120); }, fresh.length ? 2600 : 700);
    }
    const changed = fresh.length || lvl > (S.levelSeen || 1);
    S.levelSeen = Math.max(lvl, S.levelSeen || 1);
    if (changed) save();
  }

  /* ---------- journeys ---------- */
  const journeyById = (id) => C.journeys.find((j) => j.id === id);
  const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
  function journeyInfo() {
    if (!S.journey) return null;
    const J = journeyById(S.journey.id);
    if (!J) return null;
    const days = daysBetween(S.journey.start, ymd());
    const unlocked = Math.min(J.steps.length, 1 + Math.floor(days / 3));
    const totalDays = J.steps.length * 3;
    return { J, days, unlocked, totalDays, pct: Math.min(100, Math.round((days / totalDays) * 100)) };
  }
  function syncJourney() {
    const info = journeyInfo();
    if (!info) return;
    const { J, unlocked, days, totalDays } = info;
    const added = S.journey.added || (S.journey.added = []);
    for (let i = 0; i < unlocked; i++) {
      if (added.includes(i)) continue;
      const st = J.steps[i];
      S.habits.push({ id: uid(), name: st.name[li()], emoji: st.emoji, routine: st.routine, days: [0, 1, 2, 3, 4, 5, 6], log: {}, created: ymd(), minutes: st.min, jkey: J.id + ':' + i });
      added.push(i);
      if (i > 0) setTimeout(() => toast(t('newHabitUnlocked') + st.emoji + ' ' + st.name[li()]), 900);
    }
    if (days >= totalDays) {
      if (!S.journeysDone.includes(J.id)) S.journeysDone.push(J.id);
      S.journey = null;
      setTimeout(() => { toast(t('journeyComplete')); confetti(150); }, 600);
    }
    save();
  }
  function startJourney(id) {
    S.journey = { id, start: ymd(), added: [] };
    syncJourney();
    ui.tab = 'today'; ui.more = null; render();
    openLetter(id, 0);
  }
  function openLetter(id, i) {
    const J = journeyById(id); if (!J) return;
    const st = J.steps[i];
    S.lettersRead[id + ':' + i] = true; save();
    openModal(`<div class="letter">
      <div class="center">${mascot(90)}</div>
      <div class="small center" style="font-weight:800">${J.emoji} ${esc(J.name[li()])} · ${t('step')} ${i + 1}/${J.steps.length}</div>
      <h3 class="center">${t('letterFrom')}</h3>
      <div class="paper"><p>${li() ? 'Dear' : 'Sevgili'} ${esc(S.settings.name)},</p><p>${esc(st.letter[li()])}</p>
      <p class="newhabit">${st.emoji} <b>${esc(st.name[li()])}</b>${st.min ? ` · ⏱ ${st.min} ${t('minutes')}` : ''}</p>
      <p style="text-align:right">— ${esc(S.settings.petName || 'Pamuk')} 🐰</p></div>
      <div class="actions"><button class="btn" data-act="close">${t('thanksPet')}</button></div></div>`);
    render();
  }

  function journeyCard() {
    const info = journeyInfo();
    if (!info) {
      return `<button class="card jcard row" data-act="more" data-k="journeys" data-go="1" style="width:100%;text-align:left">
        <div class="emoji">🗺️</div><div class="grow"><div style="font-weight:800">${t('startAJourney')}</div><div class="small">${t('journeyHint')}</div></div><span class="chev">›</span></button>`;
    }
    const { J, unlocked, days } = info;
    const unread = !S.lettersRead[J.id + ':' + (unlocked - 1)];
    const nextIn = unlocked < J.steps.length ? 3 - (days % 3) : 0;
    return `<div class="card jcard">
      <div class="row"><div class="emoji">${J.emoji}</div><div class="grow"><div style="font-weight:800">${esc(J.name[li()])}</div>
      <div class="small">${t('step')} ${unlocked}/${J.steps.length} · ${nextIn ? t('nextUnlock', { n: nextIn }) : t('allUnlocked', { n: Math.max(1, info.totalDays - days) })}</div></div></div>
      <div class="jsteps">${J.steps.map((st, i) => `<span class="${i < unlocked ? 'on' : ''}">${i < unlocked ? st.emoji : '🔒'}</span>`).join('')}</div>
      <button class="btn ${unread ? '' : 'alt'} block mt" data-act="letter" data-id="${J.id}" data-i="${unlocked - 1}">${t('readLetter')}${unread ? ' •' : ''}</button>
    </div>`;
  }

  function viewJourneys() {
    const info = journeyInfo();
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('journeys')} 🗺️</h1></div></div>
      <div class="small" style="margin:0 4px 12px">${t('journeyHint')}</div>
      ${C.journeys.map((J) => {
        const active = info && info.J.id === J.id;
        const done = S.journeysDone.includes(J.id);
        return `<div class="card jlist ${J.color}">
          <div class="row"><div class="emoji" style="background:rgba(255,255,255,.6)">${J.emoji}</div><div class="grow"><div style="font-weight:800;font-size:17px">${esc(J.name[li()])}</div>
          <div class="small" style="color:rgba(74,59,82,.75)">${esc(J.desc[li()])}</div></div></div>
          <div class="jsteps">${J.steps.map((st) => `<span class="on">${st.emoji}</span>`).join('')}</div>
          <div class="small mt" style="color:rgba(74,59,82,.75)">${J.steps.map((st) => esc(st.name[li()])).join(' · ')}</div>
          ${active ? `<div class="row mt"><span class="chip on">${t('journeyActive')}</span><span class="grow"></span><button class="btn ghost" data-act="leavejourney">${t('journeyLeave')}</button></div>`
            : `<div class="row mt">${done ? `<span class="chip">${t('journeyDoneLbl')}</span>` : ''}<span class="grow"></span><button class="btn" data-act="startjourney" data-id="${J.id}">${t('journeyStart')}</button></div>`}
        </div>`;
      }).join('')}`;
  }

  /* ---------- breathing ---------- */
  const BREATH = { box: [['breatheIn', 4], ['hold', 4], ['breatheOut', 4], ['hold', 4]], relax: [['breatheIn', 4], ['hold', 7], ['breatheOut', 8]] };
  let breathRun = null;
  function stopBreath() { if (breathRun) { breathRun.stop = true; clearTimeout(breathRun.to); clearInterval(breathRun.iv); breathRun = null; } }
  function startBreath() {
    stopBreath();
    const pat = BREATH[ui.breath || 'relax'];
    const run = { stop: false, rounds: 0 }; breathRun = run;
    let pi = 0;
    const phase = () => {
      if (run.stop) return;
      const [k, sec] = pat[pi];
      const circ = $('#bcirc'), lbl = $('#blabel'), cnt = $('#bcount'), rd = $('#brounds');
      if (!circ) { stopBreath(); return; }
      lbl.textContent = t(k);
      circ.style.transition = `transform ${sec}s ease-in-out`;
      if (k === 'breatheIn') circ.style.transform = 'scale(1.55)';
      if (k === 'breatheOut') circ.style.transform = 'scale(1)';
      let left = sec; cnt.textContent = left;
      clearInterval(run.iv);
      run.iv = setInterval(() => { left--; if (left > 0) cnt.textContent = left; }, 1000);
      if (navigator.vibrate) navigator.vibrate(15);
      run.to = setTimeout(() => {
        pi = (pi + 1) % pat.length;
        if (pi === 0) { run.rounds++; if (rd) rd.textContent = `${run.rounds} ${t('rounds')}`; }
        phase();
      }, sec * 1000);
    };
    const btn = $('#bbtn'); if (btn) { btn.textContent = t('stop'); btn.dataset.act = 'breathstop'; }
    phase();
  }
  function viewBreathe() {
    const m = ui.breath || 'relax';
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('breathe')} 🌬️</h1></div></div>
      <div class="seg"><button class="${m === 'relax' ? 'on' : ''}" data-act="breathmode" data-m="relax">${t('relax')}</button><button class="${m === 'box' ? 'on' : ''}" data-act="breathmode" data-m="box">${t('box')}</button></div>
      <div class="breath"><div class="bcirc" id="bcirc"></div><div class="binner"><div id="blabel">${t('breatheIn')}</div><div id="bcount" class="bcount">🌸</div></div></div>
      <div class="center small" id="brounds">${t('breatheHint')}</div>
      <div class="tcontrols"><button class="btn lav" id="bbtn" data-act="breathstart">${t('start')}</button></div>`;
  }

  /* ---------- ambient sound ---------- */
  let snd = null;
  function noiseBuffer(ctx, type) {
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'ocean') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (type === 'rain') { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.06) * 0.9; }
      else d[i] = w * 0.5;
    }
    return buf;
  }
  function soundStop() { if (snd) { try { snd.src.stop(); if (snd.lfo) snd.lfo.stop(); } catch (e) { /* stopped */ } snd = null; } }
  function soundSync() {
    const T = S.timer, want = S.settings.sound || 'off';
    const should = T && T.running && want !== 'off' && audioCtx;
    if (!should) { soundStop(); return; }
    if (snd && snd.type === want) return;
    soundStop();
    const ctx = audioCtx;
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, want); src.loop = true;
    const g = ctx.createGain(); g.gain.value = want === 'white' ? 0.08 : 0.25;
    let node = src, lfo = null;
    if (want === 'rain') { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2500; node.connect(f); node = f; }
    if (want === 'ocean') {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; node.connect(f); node = f;
      lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(g.gain); lfo.start();
    }
    node.connect(g).connect(ctx.destination);
    src.start();
    snd = { type: want, src, lfo };
  }

  /* ---------- notes & tasks sent remotely ---------- */
  // Items: { id, type: 'note' | 'task', text, date?, time?, from?, at }
  // The remote source is plugged in via window.BLOOM_REMOTE (see remote.js); without it this does nothing.
  const fromName = () => (window.BLOOM_REMOTE && window.BLOOM_REMOTE.fromName) || 'Yağız';
  function applyInbox(items, quiet) {
    let changed = false, newNote = null, newTask = null;
    (items || []).forEach((it) => {
      if (!it || !it.id || S.inboxSeen[it.id]) return;
      if (it.type !== 'task' && it.type !== 'note') return; // newer item types (e.g. surprises) need a newer app
      S.inboxSeen[it.id] = Date.now(); changed = true;
      if (it.type === 'task') {
        S.tasks.push({ id: 'r-' + it.id, title: String(it.text || '').slice(0, 120), date: it.date || ymd(), time: it.time || '', priority: 1, remind: !!it.time, done: false, from: it.from || fromName() });
        newTask = it;
      } else {
        S.inbox.unshift({ id: it.id, text: String(it.text || '').slice(0, 1000), from: it.from || fromName(), at: it.at || Date.now(), date: it.date || ymd() });
        newNote = it;
      }
    });
    if (!changed) return;
    S.inbox = S.inbox.slice(0, 60);
    save(); render();
    if (quiet) return;
    if (newNote) { const m = t('fromNew', { from: newNote.from || fromName() }); toast(m); notify(m, String(newNote.text || '').slice(0, 120), 'bloom-from'); confetti(60); }
    else if (newTask) { const m = t('fromTask', { from: newTask.from || fromName() }); toast(m); notify(m, String(newTask.text || ''), 'bloom-from'); }
  }
  function fromCard() {
    const n = S.inbox[0];
    if (!n || daysBetween(n.date, ymd()) > 2) return '';
    return `<div class="card fromcard">
      <div class="small" style="font-weight:800;color:var(--pink-d)">${t('fromTitle', { from: esc(n.from) })}</div>
      <div class="fromtxt">${esc(n.text)}</div>
      <div class="row mt"><span class="small grow">${new Date(n.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
      ${S.inbox.length > 1 ? `<button class="btn ghost" style="padding:6px 8px" data-act="oldnotes">${t('olderNotes')}</button>` : ''}
      <button class="btn ${n.loved ? 'alt' : ''}" style="padding:9px 14px" data-act="loveback" data-id="${esc(n.id)}">${n.loved ? t('loved') : t('loveBack')}</button></div>
    </div>`;
  }

  /* ---------- challenges & daily tip ---------- */
  const chById = (id) => (C.challenges || []).find((c) => c.id === id);
  function challengeRows() {
    const today = ymd();
    const list = (S.challenges || []).map((c) => {
      const def = chById(c.id); if (!def) return '';
      const n = Object.keys(c.log).length, on = !!c.log[today];
      return `<div class="item ${on ? 'done' : ''}"><div class="emoji">${def.emoji}</div>
        <div class="body" data-act="more" data-k="challenges" data-go="1"><div class="title">${esc(def.name[li()])}</div>
        <div class="meta"><span>🥇 ${n}/${def.days} ${t('dayN')}</span></div><div class="pbarw" style="margin:6px 0 0"><i style="width:${(n / def.days) * 100}%"></i></div></div>
        <button class="check ${on ? 'on' : ''}" data-act="chcheck" data-id="${c.id}">${on ? '✓' : ''}</button></div>`;
    }).join('');
    return list ? `<h2 class="sec">🥇 ${t('challenges')}</h2>${list}` : '';
  }
  function chCheck(id) {
    const c = (S.challenges || []).find((x) => x.id === id); const def = chById(id); if (!c || !def) return;
    const today = ymd();
    if (c.log[today]) { delete c.log[today]; save(); render(); return; }
    c.log[today] = true;
    if (Object.keys(c.log).length >= def.days) {
      S.chCheckins = (S.chCheckins || 0) + Object.keys(c.log).length;
      S.challenges = S.challenges.filter((x) => x.id !== id);
      if (!S.challengesDone.includes(id)) S.challengesDone.push(id);
      save(); render(); confetti(150); toast(t('chComplete'));
      return;
    }
    save(); render(); confetti(30);
  }
  function viewChallenges() {
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('challenges')} 🥇</h1></div></div>
      <div class="small" style="margin:0 4px 12px">${t('chHint')}</div>
      ${(C.challenges || []).map((def) => {
        const c = (S.challenges || []).find((x) => x.id === def.id);
        const done = S.challengesDone.includes(def.id);
        const n = c ? Object.keys(c.log).length : 0;
        return `<div class="card">
          <div class="row"><div class="emoji">${def.emoji}</div><div class="grow"><div style="font-weight:800">${esc(def.name[li()])}</div>
          <div class="small">${esc(def.desc[li()])} · ${def.days} ${t('dayN')}</div></div></div>
          ${c ? `<div class="chdays">${Array.from({ length: def.days }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
            <div class="row mt"><b class="grow">${n}/${def.days}</b><button class="btn ghost" data-act="chleave" data-id="${def.id}">${t('chLeave')}</button><button class="btn ${c.log[ymd()] ? 'alt' : 'mint'}" data-act="chcheck" data-id="${def.id}">${c.log[ymd()] ? '✓ ' : ''}${t('chToday')}</button></div>`
            : `<div class="row mt">${done ? `<span class="chip">${t('chDoneLbl')}</span>` : ''}<span class="grow"></span><button class="btn" data-act="chjoin" data-id="${def.id}">${t('chStart')}</button></div>`}
        </div>`;
      }).join('')}`;
  }
  function tipCard() {
    const tips = C.tips || []; if (!tips.length) return '';
    const tip = tips[Math.floor(parseYmd(ymd()).getTime() / 86400000) % tips.length][li()];
    return `<div class="card tip row">${mascot(52)}<div class="grow"><div class="small" style="font-weight:800;color:var(--pink-d)">${t('tipTitle')}</div><div style="font-weight:700;line-height:1.4;margin-top:4px">${esc(tip)}</div></div></div>`;
  }
  const petStage = (lvl) => L().stages[lvl >= 7 ? 3 : lvl >= 5 ? 2 : lvl >= 3 ? 1 : 0];

  /* ---------- tab bar ---------- */
  function renderTabs() {
    const tabs = [['today', '🌷'], ['habits', '🌱'], ['timer', '⏳'], ['goals', '🎯'], ['more', '🎀']];
    $('#tabbar').innerHTML = tabs.map(([k, i]) =>
      `<button class="tab ${ui.tab === k ? 'active' : ''}" data-act="tab" data-k="${k}"><span class="ti">${i}</span>${t(k)}</button>`).join('');
  }

  /* ---------- views ---------- */
  function render() {
    document.documentElement.lang = S.settings.lang;
    renderTabs();
    const v = $('#view');
    const map = { today: viewToday, habits: viewHabits, timer: viewTimer, goals: viewGoals, more: viewMore };
    if (!(ui.tab === 'more' && ui.more === 'breathe')) stopBreath();
    document.body.classList.toggle('fs', ui.tab === 'timer' && !!ui.fs);
    checkRewards();
    v.innerHTML = map[ui.tab]();
    v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
    if (ui.tab === 'timer') tickTimerUI();
    soundSync();
  }

  function weekStrip(sel) {
    const d = parseYmd(sel);
    const mondayOffset = (d.getDay() + 6) % 7;
    const start = addDays(sel, -mondayOffset);
    const today = ymd();
    let html = '<div class="week">';
    for (let i = 0; i < 7; i++) {
      const ds = addDays(start, i);
      const p = dayProgress(ds);
      html += `<button class="wd ${ds === sel ? 'sel' : ''} ${ds === today ? 'today' : ''}" data-act="pickday" data-d="${ds}">
        <div class="l">${L().weekdays[dow(ds)]}</div><div class="n">${parseYmd(ds).getDate()}</div>
        <div class="dot ${p.total && p.done === p.total ? 'on' : ''}"></div></button>`;
    }
    return html + '</div>';
  }

  function taskItem(x, showMove) {
    return `<div class="item ${x.done ? 'done' : ''}">
      <button class="check ${x.done ? 'on' : ''}" data-act="toggletask" data-id="${x.id}" aria-label="✓">${x.done ? '✓' : ''}</button>
      <div class="body" data-act="edittask" data-id="${x.id}">
        <div class="title">${esc(x.title)}</div>
        <div class="meta"><span><i class="prio p${x.priority}"></i> ${[t('low'), t('med'), t('high')][x.priority]}</span>
        ${x.time ? `<span>⏰ ${x.time}</span>` : ''}${x.remind && x.time ? '<span>🔔</span>' : ''}
        ${showMove ? `<span>📅 ${parseYmd(x.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}</span>` : ''}</div>
      </div>
      ${showMove ? `<button class="btn alt" style="padding:8px 10px;font-size:12px" data-act="movetoday" data-id="${x.id}">${t('moveToday')}</button>` : ''}
    </div>`;
  }

  function viewToday() {
    const d = ui.date;
    const today = ymd();
    const p = dayProgress(d);
    const dateLabel = parseYmd(d).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    const ts = tasksOn(d);
    const leftovers = d === today ? S.tasks.filter((x) => !x.done && x.date < today).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];

    const routinesHtml = ROUTINES.map((r) => {
      const hs = routineHabits(r, d);
      const done = hs.filter((h) => h.log[d]).length;
      const pct = hs.length ? (done / hs.length) * 100 : 0;
      return `<button class="rcard ${r} ${hs.length && done === hs.length ? 'done' : ''}" data-act="playroutine" data-r="${r}">
        <div class="re">${ROUTINE_EMOJI[r]}</div>
        <div><div class="rn">${t(r)}</div><div class="rs">${done}/${hs.length} · ${S.routines[r].time}</div>
        <div class="bar"><i style="width:${pct}%"></i></div></div></button>`;
    }).join('');

    const anyHabits = routineHabits('any', d);

    return `
      <div class="top">
        <div><h1 class="hello">${greeting()}, ${esc(S.settings.name)} 💕</h1><div class="sub">${dateLabel}</div></div>
        <div class="ringwrap">${ring(p.pct)}<div class="pct">${p.pct}%</div></div>
      </div>
      <div class="card hero">${mascot(74, p.total && p.done === p.total ? 'happy' : 'happy')}
        <div class="grow"><div class="quote">${esc(quoteOfDay())}</div><div class="qby">${t('quoteBy')}</div>
        <button class="lvl" data-act="more" data-k="pet" data-go="1">${{ bunny: '🐰', llama: '🦙', capy: '🦫' }[S.settings.pet] || '🐰'} ${esc(S.settings.petName)} · ${t('level')} ${petLevel().level}<i style="width:${petLevel().pct}%"></i></button></div></div>
      ${fromCard()}
      ${journeyCard()}
      <div class="row" style="justify-content:space-between;margin-top:4px">
        <button class="iconbtn" data-act="shiftday" data-n="-7">‹</button>
        ${d !== today ? `<button class="chip" data-act="pickday" data-d="${today}">${t('today')}</button>` : '<span></span>'}
        <button class="iconbtn" data-act="shiftday" data-n="7">›</button>
      </div>
      ${weekStrip(d)}
      <h2 class="sec">${t('routines')} <small>${p.done}${t('of')}${p.total}</small></h2>
      <div class="routines">${routinesHtml}</div>
      ${anyHabits.length ? `<h2 class="sec">${ROUTINE_EMOJI.any} ${t('any')}</h2>${anyHabits.map((h) => habitRow(h, d, true)).join('')}` : ''}
      <h2 class="sec">${t('tasks')} <small>${ts.filter((x) => x.done).length}${t('of')}${ts.length}</small></h2>
      ${ts.length ? ts.map((x) => taskItem(x)).join('') : `<div class="empty">${t('noTasks')}</div>`}
      ${leftovers.length ? `<h2 class="sec">${t('leftover')}</h2>${leftovers.map((x) => taskItem(x, true)).join('')}` : ''}
      ${d === today ? challengeRows() : ''}
      ${d === today ? tipCard() : ''}
      <button class="fab" data-act="newtask" aria-label="${t('addTask')}">＋</button>`;
  }

  function habitRow(h, d, compact) {
    const on = !!h.log[d];
    const st = streakOf(h);
    let grid = '';
    if (!compact) {
      grid = '<div class="grid7">';
      for (let i = 6; i >= 0; i--) {
        const ds = addDays(ymd(), -i);
        const due = h.days.includes(dow(ds));
        grid += `<span class="${h.log[ds] ? 'on' : due ? '' : 'off'}">${L().weekdays[dow(ds)][0]}</span>`;
      }
      grid += '</div>';
    }
    return `<div class="item ${on && compact ? 'done' : ''}">
      <div class="emoji">${h.emoji}</div>
      <div class="body" data-act="edithabit" data-id="${h.id}">
        <div class="title">${esc(h.name)}</div>
        <div class="meta">${st ? `<span class="streak">🔥 ${st} ${t('dayStreak')}</span>` : ''}<span>${ROUTINE_EMOJI[h.routine]} ${t(h.routine)}</span>${h.minutes ? `<span>⏱ ${h.minutes} ${t('minutes')}</span>` : ''}${(h.target || 1) > 1 ? `<span>🎯 ${h.target} ${esc(h.unit || '')}</span>` : ''}</div>
        ${grid}
      </div>
      ${isDue(h, d) ? ((h.target || 1) > 1 && !on
        ? `<button class="cnt" data-act="togglehabit" data-id="${h.id}" data-d="${d}"><b>${(h.cnt && h.cnt[d]) || 0}</b>/${h.target}<i style="height:${(((h.cnt && h.cnt[d]) || 0) / h.target) * 100}%"></i></button>`
        : `<button class="check ${on ? 'on' : ''}" data-act="togglehabit" data-id="${h.id}" data-d="${d}">${on ? '✓' : ''}</button>`) : ''}
    </div>`;
  }

  function viewHabits() {
    const d = ymd();
    const groups = [...ROUTINES, 'any'].map((r) => {
      const hs = S.habits.filter((h) => h.routine === r);
      if (!hs.length) return '';
      return `<h2 class="sec">${ROUTINE_EMOJI[r]} ${t(r)} ${r !== 'any' ? `<small>⏰ ${S.routines[r].time}${S.routines[r].remind ? ' 🔔' : ''}</small>` : ''}</h2>
        ${hs.map((h) => habitRow(h, d)).join('')}`;
    }).join('');
    return `
      <div class="top"><div><h1 class="hello">${t('habits')} 🌱</h1><div class="sub">${t('progress')}: ${dayProgress(d).pct}%</div></div>
      <button class="iconbtn" data-act="routinesettings" aria-label="${t('routineSettings')}">⏰</button></div>
      ${S.habits.length ? groups : `<div class="empty"><span class="big">🌱</span>${t('noHabits')}</div>`}
      <button class="fab" data-act="newhabit" aria-label="${t('addHabit')}">＋</button>`;
  }

  /* ----- timer ----- */
  function timerState() {
    if (!S.timer) S.timer = { mode: 'focus', running: false, endsAt: null, remaining: S.settings.focus * 60, round: 0, startedAt: null, subject: '' };
    return S.timer;
  }
  const modeLen = (m) => (m === 'focus' ? S.settings.focus : m === 'short' ? S.settings.short : S.settings.long) * 60;
  const remainingSec = (T) => (T.running ? Math.max(0, Math.round((T.endsAt - Date.now()) / 1000)) : T.remaining);

  function viewTimer() {
    const T = timerState();
    if (ui.fs) {
      return `<div class="fsview">
        <div class="tl" style="font-size:18px">${T.mode === 'focus' ? esc(T.subject || t('focus')) : t(T.mode)}</div>
        <div class="timer">${ring(0, 300, 14, T.mode === 'focus' ? '#f7a8c4' : '#a8e6cf', T.mode === 'focus' ? '#9c84e0' : '#5fc39c', 'tr')}
          <div class="tc"><div class="tt" id="tt" style="font-size:64px">--:--</div></div></div>
        ${mascot(80, T.mode === 'focus' ? 'happy' : 'sleep')}
        <div class="tcontrols"><button class="btn" data-act="tstart">${T.running ? t('pause') : t('resume')}</button><button class="btn alt" data-act="fs">${t('exitFs')}</button></div>
      </div>`;
    }
    const today = ymd();
    const mins = studyOn(today);
    const sessions = S.study.filter((x) => x.date === today && x.full).length;
    const subjects = [...new Set(S.study.slice().reverse().map((x) => x.subject).filter(Boolean))].slice(0, 6);
    const dots = Array.from({ length: 4 }, (_, i) => `<i class="${i < T.round % 4 ? 'on' : ''}"></i>`).join('');
    return `
      <div class="top"><div><h1 class="hello">${t('timer')} ⏳</h1><div class="sub">${t('todayStudy')}: ${mins} ${t('minutes')} · ${sessions} ${t('sessions')}</div></div></div>
      <div class="seg">${['focus', 'short', 'long'].map((m) => `<button class="${T.mode === m ? 'on' : ''}" data-act="tmode" data-m="${m}">${t(m)}</button>`).join('')}</div>
      <div class="timer">${ring(0, 270, 16, T.mode === 'focus' ? '#f7a8c4' : '#a8e6cf', T.mode === 'focus' ? '#9c84e0' : '#5fc39c', 'tr')}
        <div class="tc"><div><div class="tt" id="tt">--:--</div><div class="tl">${T.mode === 'focus' ? esc(T.subject || ui.timerSubject || t('focus')) : t(T.mode)}</div></div></div>
      </div>
      <div class="dots">${dots}</div>
      <div class="tcontrols">
        <button class="btn ${T.mode === 'focus' ? '' : 'mint'}" data-act="tstart" id="tstart">${T.running ? t('pause') : T.remaining < modeLen(T.mode) ? t('resume') : t('start')}</button>
        <button class="btn alt" data-act="treset">${t('reset')}</button>
      </div>
      ${T.mode === 'focus' ? `<label class="f">${t('subject')}</label>
      <input class="inp" id="tsubject" maxlength="40" placeholder="${t('subjectPh')}" value="${esc(T.subject || ui.timerSubject)}" ${T.running ? 'disabled' : ''}>
      ${subjects.length ? `<div class="chips mt">${subjects.map((s) => `<button class="chip ${s === (T.subject || ui.timerSubject) ? 'on' : ''}" data-act="tsubj" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}` : ''}
      <label class="f">🎧 ${t('sound')}</label>
      <div class="chips">${['off', 'rain', 'ocean', 'white'].map((k) => `<button class="chip ${(S.settings.sound || 'off') === k ? 'on' : ''}" data-act="tsound" data-s="${k}">${{ off: '🔇', rain: '🌧️', ocean: '🌊', white: '☁️' }[k]} ${t(k === 'off' ? 'soundOff' : k)}</button>`).join('')}</div>
      <button class="btn alt block mt" data-act="fs">🌙 ${t('fullscreen')}</button>
      <div class="card mt row">${mascot(56, T.mode === 'focus' ? 'happy' : 'sleep')}<div class="small">${esc(quoteOfDay())}</div></div>`;
  }

  function tickTimerUI() {
    if (ui.tab !== 'timer') return;
    const T = timerState();
    const rem = remainingSec(T);
    const el = $('#tt');
    if (el) el.textContent = `${pad(Math.floor(rem / 60))}:${pad(rem % 60)}`;
    const fg = document.querySelector('.timer .ringfg');
    if (fg) {
      const C = parseFloat(fg.getAttribute('stroke-dasharray'));
      fg.setAttribute('stroke-dashoffset', C * (1 - rem / modeLen(T.mode)));
    }
  }

  function updateTitle() {
    const T = S.timer;
    if (T && T.running) {
      const rem = remainingSec(T);
      document.title = `${pad(Math.floor(rem / 60))}:${pad(rem % 60)} · Bloom`;
    } else document.title = 'Dilara’s Bloom';
  }

  function logStudy(minutes, full) {
    if (minutes < 1) return;
    const T = timerState();
    S.study.push({ date: ymd(), minutes, subject: T.subject || '', full: !!full, at: Date.now() });
  }

  function timerComplete() {
    const T = timerState();
    const wasFocus = T.mode === 'focus';
    if (wasFocus) {
      logStudy(Math.round(modeLen('focus') / 60), true);
      T.round += 1;
      T.mode = T.round % 4 === 0 ? 'long' : 'short';
    } else {
      T.mode = 'focus';
    }
    T.running = false; T.endsAt = null; T.remaining = modeLen(T.mode); T.startedAt = null;
    save();
    soundSync();
    chime();
    confetti(wasFocus ? 60 : 25);
    notify(wasFocus ? t('focusDone') : t('breakDone'), wasFocus ? '🌸' : '📚', 'bloom-timer');
    toast(wasFocus ? t('focusDone') : t('breakDone'));
    if (ui.tab === 'timer') render();
  }

  let audioCtx = null;
  function chime() {
    try {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, now + i * 0.16);
        g.gain.linearRampToValueAtTime(0.18, now + i * 0.16 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.9);
        o.connect(g).connect(audioCtx.destination);
        o.start(now + i * 0.16); o.stop(now + i * 0.16 + 1);
      });
    } catch (e) { /* no sound is fine */ }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }

  /* ----- goals ----- */
  function goalPct(g) {
    if (!g.milestones.length) return g.done ? 100 : 0;
    return Math.round((g.milestones.filter((m) => m.done).length / g.milestones.length) * 100);
  }

  function viewGoals() {
    const today = ymd();
    const list = S.goals.slice().sort((a, b) => goalPct(a) - goalPct(b)).map((g) => {
      const pct = goalPct(g);
      let dl = '';
      if (g.deadline) {
        const diff = Math.round((parseYmd(g.deadline) - parseYmd(today)) / 86400000);
        dl = diff > 0 ? `📅 ${diff} ${t('daysLeft')}` : diff === 0 ? `📅 ${t('dueToday')}` : `⚠️ ${t('overdue')}`;
      }
      const open = ui.openGoal === g.id;
      return `<div class="card goal">
        <div class="row" data-act="togglegoal" data-id="${g.id}" style="cursor:pointer">
          <div class="emoji">${g.emoji}</div>
          <div class="grow"><div class="title" style="font-weight:800">${esc(g.title)}</div>
            <div class="meta small" style="font-weight:700">${pct}% ${dl ? '· ' + dl : ''} · ${g.milestones.filter((m) => m.done).length}/${g.milestones.length} ${t('milestones').toLowerCase()}</div></div>
          <span class="chev">${open ? '▾' : '▸'}</span>
        </div>
        <div class="pbar"><i style="width:${pct}%"></i></div>
        ${open ? `<div class="mt">
          ${g.milestones.map((m) => `<div class="ms ${m.done ? 'done' : ''}">
            <button class="check ${m.done ? 'on' : ''}" data-act="togglems" data-g="${g.id}" data-id="${m.id}">${m.done ? '✓' : ''}</button>
            <span class="grow">${esc(m.title)}</span>
            <button class="btn ghost" style="padding:4px 8px" data-act="delms" data-g="${g.id}" data-id="${m.id}" aria-label="${t('del')}">✕</button></div>`).join('')}
          <div class="row mt"><input class="inp grow" id="ms-${g.id}" maxlength="80" placeholder="${t('addMilestone')}">
          <button class="btn lav" data-act="addms" data-g="${g.id}">＋</button></div>
          <div class="row mt" style="justify-content:flex-end"><button class="btn alt" data-act="editgoal" data-id="${g.id}">✏️ ${t('editGoal')}</button></div>
        </div>` : ''}
      </div>`;
    }).join('');
    return `
      <div class="top"><div><h1 class="hello">${t('goals')} 🎯</h1></div></div>
      ${S.goals.length ? list : `<div class="empty"><span class="big">🎯</span>${t('noGoals')}</div>`}
      <button class="fab" data-act="newgoal" aria-label="${t('addGoal')}">＋</button>`;
  }

  /* ----- more ----- */
  function viewMore() {
    if (ui.more === 'journal') return viewJournal();
    if (ui.more === 'stats') return viewStats();
    if (ui.more === 'settings') return viewSettings();
    if (ui.more === 'install') return viewInstall();
    if (ui.more === 'journeys') return viewJourneys();
    if (ui.more === 'breathe') return viewBreathe();
    if (ui.more === 'pet') return viewPet();
    if (ui.more === 'challenges') return viewChallenges();
    const items = [['journeys', '🗺️'], ['challenges', '🥇'], ['pet', { bunny: '🐰', llama: '🦙', capy: '🦫' }[S.settings.pet] || '🐰'], ['journal', '📔'], ['breathe', '🌬️'], ['stats', '📊'], ['settings', '⚙️'], ['install', '📲']];
    return `
      <div class="top"><div><h1 class="hello">${t('more')} 🎀</h1></div></div>
      <div class="card hero">${mascot(70)}<div><div class="quote">${esc(S.settings.name)} 💕</div><div class="qby">${esc(quoteOfDay())}</div></div></div>
      <div class="menu">${items.map(([k, e]) => `<div class="item" data-act="more" data-k="${k}"><div class="emoji">${e}</div><div class="body"><div class="title">${k === 'pet' ? t('petTitle') : t(k)}</div></div><span class="chev">›</span></div>`).join('')}</div>`;
  }

  function viewPet() {
    const P = petLevel();
    const earned = earnedBadges();
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('petTitle')}</h1></div></div>
      <div class="card hero" style="flex-direction:column;text-align:center">${mascot(Math.min(100 + P.level * 10, 180))}
        <div style="font-weight:800;font-size:20px">${esc(S.settings.petName)} · ${t('level')} ${P.level}</div>
        <div class="chip on" style="font-size:12px;padding:4px 12px">${petStage(P.level)}</div>
        <div class="pbarw"><i style="width:${P.pct}%"></i></div><div class="small">${P.into} / ${P.need} XP</div></div>
      <div class="small" style="margin:4px 6px 0">${t('petHint')}</div>
      <h2 class="sec">${t('choosePet')}</h2>
      <div class="petpick">${['bunny', 'llama', 'capy'].map((k) => `<button class="${S.settings.pet === k ? 'on' : ''}" data-act="pickpet" data-p="${k}">${mascot(70, 'happy', P.level, k)}<div>${t(k)}</div></button>`).join('')}</div>
      <h2 class="sec">${t('rewards')}</h2>
      <div class="chips">${REWARDS.map(([l, e, n]) => `<span class="chip ${P.level >= l ? 'on' : ''}">${P.level >= l ? e : '🔒'} ${n[li()]} · ${t('level')} ${l}</span>`).join('')}</div>
      <h2 class="sec">${t('badges')} <small>${earned.length}/${BADGES.length}</small></h2>
      <div class="badges">${BADGES.map((b) => { const on = earned.includes(b[0]); return `<div class="badge ${on ? 'on' : ''}"><div class="be">${on ? b[1] : '🔒'}</div><div class="bn">${b[2][li()]}</div><div class="bd">${b[3][li()]}</div></div>`; }).join('')}</div>`;
  }

  const backBtn = () => `<button class="iconbtn" data-act="more" data-k="">‹</button>`;

  function viewJournal() {
    const d = ymd();
    const j = S.journal[d] || { mood: null, text: '' };
    const past = journalDays().filter((k) => k !== d).sort().reverse().slice(0, 30);
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('journal')}</h1></div></div>
      <div class="card soft"><div class="small" style="font-weight:800">💖 ${t('affirmation')}</div><div class="quote" style="font-size:18px;font-weight:800;margin-top:6px">${esc(C.affirmations[Math.floor(parseYmd(d).getTime() / 86400000) % C.affirmations.length][li()])}</div></div>
      <div class="card"><div style="font-weight:800;margin-bottom:6px">🙏 ${t('gratitude')}</div>
        ${[0, 1, 2].map((i) => `<input class="inp" style="margin-top:8px" id="g${i}" maxlength="120" placeholder="${i + 1}." value="${esc((j.g || [])[i] || '')}">`).join('')}</div>
      <div class="card">
        <div style="font-weight:800;margin-bottom:10px">${t('howFeel')}</div>
        <div class="moods">${MOODS.map((m, i) => `<button class="${j.mood === i ? 'on' : ''}" data-act="mood" data-i="${i}">${m}</button>`).join('')}</div>
        <textarea class="inp mt" id="jtext" placeholder="${t('journalPh')}">${esc(j.text)}</textarea>
        <div class="small mt" id="jsaved"></div>
      </div>
      <h2 class="sec">${t('pastEntries')}</h2>
      ${past.length ? past.map((k) => `<div class="card journal-entry"><div class="date">${S.journal[k].mood != null ? MOODS[S.journal[k].mood] + ' ' : ''}${parseYmd(k).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' })}</div>
        ${(S.journal[k].g || []).filter(Boolean).map((x) => `<div class="txt">🙏 ${esc(x)}</div>`).join('')}
        ${S.journal[k].text ? `<div class="txt">${esc(S.journal[k].text)}</div>` : ''}</div>`).join('') : `<div class="empty">${t('noEntries')}</div>`}`;
  }

  function viewStats() {
    const today = ymd();
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const mondayOffset = (parseYmd(today).getDay() + 6) % 7;
    const weekStart = addDays(today, -mondayOffset);
    const tasksWeek = S.tasks.filter((x) => x.done && x.date >= weekStart && x.date <= today).length;
    const studyWeek = S.study.filter((x) => x.date >= weekStart && x.date <= today).reduce((a, x) => a + x.minutes, 0);
    const best = S.habits.reduce((m, h) => Math.max(m, bestStreak(h)), 0);
    const jdays = Object.keys(S.journal).filter((k) => S.journal[k].text || S.journal[k].mood != null).length;
    const sv = last7.map((d) => studyOn(d));
    const smax = Math.max(30, ...sv);
    const hv = last7.map((d) => { const hs = habitsDue(d); return hs.length ? Math.round((hs.filter((h) => h.log[d]).length / hs.length) * 100) : 0; });
    const bars = (vals, max) => `<div class="bars">${vals.map((v, i) => `<div class="b"><em>${v || ''}</em><i style="height:${(v / max) * 100}%"></i><span>${L().weekdays[dow(last7[i])]}</span></div>`).join('')}</div>`;
    const hrs = studyWeek >= 60 ? `${Math.floor(studyWeek / 60)}s ${studyWeek % 60}${t('minutes')}`.replace('s ', S.settings.lang === 'en' ? 'h ' : 'sa ') : `${studyWeek} ${t('minutes')}`;
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('stats')} 📊</h1></div></div>
      <div class="statgrid">
        <div class="stat"><div class="v">✅ ${tasksWeek}</div><div class="k">${t('tasksWeek')}</div></div>
        <div class="stat"><div class="v">🔥 ${best}</div><div class="k">${t('bestStreak')}</div></div>
        <div class="stat"><div class="v">📚 ${hrs}</div><div class="k">${t('studyWeek')}</div></div>
        <div class="stat"><div class="v">📔 ${jdays}</div><div class="k">${t('journalDays')}</div></div>
      </div>
      <div class="card mt"><div style="font-weight:800">${t('studyChart')}</div>${bars(sv, smax)}</div>
      <div class="card"><div style="font-weight:800">${t('habitChart')}</div>${bars(hv, 100)}</div>
      <div class="card"><div style="font-weight:800">${t('moodChart')}</div>
        <div class="moodrow">${Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((d) => { const j = S.journal[d]; return `<div><span>${j && j.mood != null ? MOODS[j.mood] : '·'}</span><em>${parseYmd(d).getDate()}</em></div>`; }).join('')}</div></div>
      ${(() => {
        const month = today.slice(0, 7); const by = {};
        S.study.filter((x) => x.date.startsWith(month)).forEach((x) => { const k = x.subject || '—'; by[k] = (by[k] || 0) + x.minutes; });
        const rows = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6); if (!rows.length) return '';
        const mx = rows[0][1];
        return `<div class="card"><div style="font-weight:800">${t('subjectChart')}</div>${rows.map(([k, v]) => `<div class="subj"><span>${esc(k)}</span><div class="pbarw"><i style="width:${(v / mx) * 100}%"></i></div><b>${v} ${t('minutes')}</b></div>`).join('')}</div>`;
      })()}`;
  }

  function notifStatus() {
    if (!('Notification' in window)) return t('notifUnsupported');
    if (Notification.permission === 'granted') return t('notifOn');
    if (Notification.permission === 'denied') return t('notifDenied');
    return t('notifOff');
  }

  function viewSettings() {
    const st = S.settings;
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('settings')} ⚙️</h1></div></div>
      <div class="card">
        <label class="f" style="margin-top:0">${t('yourName')}</label>
        <input class="inp" id="sname" maxlength="30" value="${esc(st.name)}">
        <label class="f">🐰 ${t('petName')}</label>
        <input class="inp" id="spet" maxlength="20" value="${esc(st.petName)}">
        <label class="f">${t('language')}</label>
        <div class="seg"><button class="${st.lang === 'tr' ? 'on' : ''}" data-act="lang" data-l="tr">🇹🇷 Türkçe</button><button class="${st.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en">🇬🇧 English</button></div>
        <label class="f">${t('timerLen')}</label>
        <div class="row">
          <div class="grow"><div class="small">${t('focus')}</div><input class="inp" type="number" inputmode="numeric" min="1" max="180" id="sfocus" value="${st.focus}"></div>
          <div class="grow"><div class="small">${t('short')}</div><input class="inp" type="number" inputmode="numeric" min="1" max="60" id="sshort" value="${st.short}"></div>
          <div class="grow"><div class="small">${t('long')}</div><input class="inp" type="number" inputmode="numeric" min="1" max="90" id="slong" value="${st.long}"></div>
        </div>
      </div>
      <div class="card">
        <div style="font-weight:800">🔔 ${t('notifications')}</div>
        <div class="small mt" id="nstatus">${notifStatus()}</div>
        <div class="row wrap mt">
          <button class="btn" data-act="enablenotif">${t('enableNotif')}</button>
          <button class="btn alt" data-act="testnotif">${t('testNotif')}</button>
        </div>
        <div class="small mt">${t('notifHint')}</div>
        <button class="btn alt block mt" data-act="routinesettings">⏰ ${t('routineSettings')}</button>
      </div>
      <div class="card">
        <div style="font-weight:800">💾 ${t('data')}</div>
        <div class="small mt">${t('dataNote')}</div>
        <div class="row wrap mt">
          <button class="btn lav" data-act="export">${t('exportData')}</button>
          <label class="btn alt" style="display:inline-block">${t('importData')}<input type="file" accept="application/json,.json" id="importfile" hidden></label>
        </div>
        <button class="btn danger block mt" data-act="reset">${t('resetData')}</button>
      </div>
      ${window.BLOOM_FIREBASE_CONFIG && window.BLOOM_FIREBASE_CONFIG.apiKey ? `<div class="card">
        <div style="font-weight:800">💌 ${t('pairTitle', { from: fromName() })}</div>
        <div class="small mt">${localStorage.getItem('bloom-space') ? t('pairedOn', { from: fromName() }) : t('pairHint', { from: fromName() })}</div>
        <div class="row mt"><input class="inp grow" id="spair" maxlength="40" placeholder="${t('pairCode')}" value="${esc(localStorage.getItem('bloom-space') || '')}"><button class="btn lav" data-act="pair">${t('save')}</button></div>
      </div>` : ''}
      <div class="center small">Dilara’s Bloom · ${t('version')} 1.1 · 💕</div>`;
  }

  let deferredInstall = null;
  function viewInstall() {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return `
      <div class="top"><div class="row">${backBtn()}<h1 class="hello">${t('install')} 📲</h1></div></div>
      ${standalone ? `<div class="card soft center" style="font-weight:800">${t('installed')}</div>` : ''}
      ${deferredInstall ? `<button class="btn block" data-act="installnow">📲 ${t('installNow')}</button>` : ''}
      <div class="card mt"><div style="font-weight:800">🍎 iPhone</div><div class="small mt">${t('installIos')}</div></div>
      <div class="card"><div style="font-weight:800">🤖 Android</div><div class="small mt">${t('installAndroid')}</div></div>
      <div class="card center">${mascot(90)}</div>`;
  }

  /* ---------- forms ---------- */
  function taskForm(task) {
    const x = task || { title: '', date: ui.date, time: '', priority: 1, remind: true };
    openModal(`
      <h3>${task ? t('editTask') : t('addTask')} ✏️</h3>
      <label class="f">${t('title')}</label>
      <input class="inp" id="ftitle" maxlength="120" value="${esc(x.title)}" autocomplete="off">
      <div class="row">
        <div class="grow"><label class="f">${t('date')}</label><input class="inp" type="date" id="fdate" value="${x.date}"></div>
        <div class="grow"><label class="f">${t('time')}</label><input class="inp" type="time" id="ftime" value="${x.time || ''}"></div>
      </div>
      <label class="f">${t('priority')}</label>
      <div class="seg" id="fprio">${[t('low'), t('med'), t('high')].map((l, i) => `<button type="button" data-p="${i}" class="${x.priority === i ? 'on' : ''}"><i class="prio p${i}"></i> ${l}</button>`).join('')}</div>
      <div class="row mt" style="justify-content:space-between"><b>🔔 ${t('remind')}</b><button type="button" class="switch ${x.remind ? 'on' : ''}" id="fremind" aria-label="${t('remind')}"></button></div>
      <div class="actions">
        ${task ? `<button class="btn danger" id="fdel">${t('del')}</button>` : `<button class="btn alt" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="fsave">${t('save')}</button>
      </div>`, (el) => {
      let prio = x.priority, remind = !!x.remind;
      const title = $('#ftitle', el);
      if (!task) setTimeout(() => title.focus(), 250);
      $('#fprio', el).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        prio = Number(b.dataset.p);
        el.querySelectorAll('#fprio button').forEach((bb) => bb.classList.toggle('on', bb === b));
      });
      $('#fremind', el).addEventListener('click', (e) => { remind = !remind; e.currentTarget.classList.toggle('on', remind); if (remind) askNotif(); });
      const submit = () => {
        const v = title.value.trim();
        if (!v) { title.focus(); return; }
        const data = { title: v, date: $('#fdate', el).value || ui.date, time: $('#ftime', el).value, priority: prio, remind };
        if (task) {
          if (task.time !== data.time || task.date !== data.date) delete S.notified['t-' + task.id];
          Object.assign(task, data);
        } else S.tasks.push({ id: uid(), done: false, ...data });
        save(); closeModal(); render();
      };
      $('#fsave', el).addEventListener('click', submit);
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      if (task) $('#fdel', el).addEventListener('click', () => { S.tasks = S.tasks.filter((y) => y.id !== task.id); save(); closeModal(); render(); toast(t('deleted')); });
    });
  }

  function habitForm(habit) {
    const h = habit || { name: '', emoji: '🌸', routine: 'morning', days: [0, 1, 2, 3, 4, 5, 6], minutes: 0 };
    const MINS = [0, 1, 2, 5, 10, 15, 20, 30];
    const order = [1, 2, 3, 4, 5, 6, 0];
    openModal(`
      <h3>${habit && !habit._new ? t('editHabit') : t('addHabit')} 🌱</h3>
      <label class="f">${t('habitName')}</label>
      <input class="inp" id="hname" maxlength="60" value="${esc(h.name)}" autocomplete="off">
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="hemoji">${EMOJIS.map((e) => `<button type="button" class="${e === h.emoji ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div>
      <label class="f">${t('routine')}</label>
      <div class="seg" id="hroutine">${[...ROUTINES, 'any'].map((r) => `<button type="button" data-r="${r}" class="${h.routine === r ? 'on' : ''}">${ROUTINE_EMOJI[r]} ${t(r)}</button>`).join('')}</div>
      <label class="f">🎯 ${t('target')}</label>
      <div class="chips" id="htarget">${[1, 2, 3, 4, 5, 6, 8, 10].map((m) => `<button type="button" class="chip ${(h.target || 1) === m ? 'on' : ''}" data-m="${m}">${m}</button>`).join('')}</div>
      <input class="inp mt ${(h.target || 1) > 1 ? '' : 'hidden'}" id="hunit" maxlength="20" placeholder="${t('unit')}: ${t('unitPh')}" value="${esc(h.unit || '')}">
      <label class="f">⏱ ${t('duration')}</label>
      <div class="chips" id="hmin">${MINS.map((m) => `<button type="button" class="chip ${(h.minutes || 0) === m ? 'on' : ''}" data-m="${m}">${m ? m : t('none')}</button>`).join('')}</div>
      <label class="f">${t('days')}</label>
      <div class="days" id="hdays">${order.map((d) => `<button type="button" data-d="${d}" class="${h.days.includes(d) ? 'on' : ''}">${L().weekdays[d]}</button>`).join('')}</div>
      <div class="actions">
        ${habit && !habit._new ? `<button class="btn danger" id="hdel">${t('del')}</button>` : `<button class="btn alt" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="hsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = h.emoji, routine = h.routine, minutes = h.minutes || 0, target = h.target || 1; const days = new Set(h.days);
      $('#htarget', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; target = Number(b.dataset.m); el.querySelectorAll('#htarget button').forEach((x) => x.classList.toggle('on', x === b)); $('#hunit', el).classList.toggle('hidden', target < 2); });
      $('#hmin', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; minutes = Number(b.dataset.m); el.querySelectorAll('#hmin button').forEach((x) => x.classList.toggle('on', x === b)); });
      if (!habit) setTimeout(() => $('#hname', el).focus(), 250);
      $('#hemoji', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; emoji = b.dataset.e; el.querySelectorAll('#hemoji button').forEach((x) => x.classList.toggle('on', x === b)); });
      $('#hroutine', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; routine = b.dataset.r; el.querySelectorAll('#hroutine button').forEach((x) => x.classList.toggle('on', x === b)); });
      $('#hdays', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = Number(b.dataset.d); if (days.has(d)) { if (days.size > 1) days.delete(d); } else days.add(d); b.classList.toggle('on', days.has(d)); });
      $('#hsave', el).addEventListener('click', () => {
        const name = $('#hname', el).value.trim();
        if (!name) { $('#hname', el).focus(); return; }
        const data = { name, emoji, routine, minutes, target, unit: $('#hunit', el).value.trim(), days: [...days].sort() };
        if (habit && !habit._new) Object.assign(habit, data);
        else S.habits.push({ id: uid(), log: {}, created: ymd(), ...data });
        save(); closeModal(); render();
      });
      if (habit && !habit._new) $('#hdel', el).addEventListener('click', () => { S.habits = S.habits.filter((x) => x.id !== habit.id); save(); closeModal(); render(); toast(t('deleted')); });
    });
  }

  function goalForm(goal) {
    const g = goal || { title: '', emoji: '🎯', deadline: '' };
    openModal(`
      <h3>${goal ? t('editGoal') : t('addGoal')} 🎯</h3>
      <label class="f">${t('goalTitle')}</label>
      <input class="inp" id="gtitle" maxlength="80" value="${esc(g.title)}" autocomplete="off">
      <label class="f">${t('icon')}</label>
      <div class="emojipick" id="gemoji">${EMOJIS.map((e) => `<button type="button" class="${e === g.emoji ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div>
      <label class="f">${t('deadline')}</label>
      <input class="inp" type="date" id="gdeadline" value="${g.deadline || ''}">
      ${goal ? '' : `<label class="f">${t('milestones')}</label><textarea class="inp" id="gms" placeholder="${S.settings.lang === 'en' ? 'One step per line' : 'Her satıra bir adım'}"></textarea>`}
      <div class="actions">
        ${goal ? `<button class="btn danger" id="gdel">${t('del')}</button>` : `<button class="btn alt" data-act="close">${t('cancel')}</button>`}
        <button class="btn" id="gsave">${t('save')}</button>
      </div>`, (el) => {
      let emoji = g.emoji;
      $('#gemoji', el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; emoji = b.dataset.e; el.querySelectorAll('#gemoji button').forEach((x) => x.classList.toggle('on', x === b)); });
      $('#gsave', el).addEventListener('click', () => {
        const title = $('#gtitle', el).value.trim();
        if (!title) { $('#gtitle', el).focus(); return; }
        const data = { title, emoji, deadline: $('#gdeadline', el).value };
        if (goal) Object.assign(goal, data);
        else {
          const ms = ($('#gms', el).value || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => ({ id: uid(), title: s.slice(0, 80), done: false }));
          const ng = { id: uid(), milestones: ms, created: ymd(), ...data };
          S.goals.push(ng); ui.openGoal = ng.id;
        }
        save(); closeModal(); render();
      });
      if (goal) $('#gdel', el).addEventListener('click', () => { S.goals = S.goals.filter((x) => x.id !== goal.id); save(); closeModal(); render(); toast(t('deleted')); });
    });
  }

  function routineSettings() {
    openModal(`
      <h3>⏰ ${t('routineSettings')}</h3>
      ${ROUTINES.map((r) => `<div class="card row" style="margin-top:10px">
        <div class="emoji">${ROUTINE_EMOJI[r]}</div><div class="grow"><b>${t(r)}</b><input class="inp mt" type="time" data-r="${r}" value="${S.routines[r].time}"></div>
        <button type="button" class="switch ${S.routines[r].remind ? 'on' : ''}" data-sw="${r}" aria-label="${t('remind')}"></button></div>`).join('')}
      <div class="small">${t('notifHint')}</div>
      <div class="actions"><button class="btn" id="rsave">${t('save')}</button></div>`, (el) => {
      const rem = Object.fromEntries(ROUTINES.map((r) => [r, S.routines[r].remind]));
      el.querySelectorAll('[data-sw]').forEach((b) => b.addEventListener('click', () => { const r = b.dataset.sw; rem[r] = !rem[r]; b.classList.toggle('on', rem[r]); if (rem[r]) askNotif(); }));
      $('#rsave', el).addEventListener('click', () => {
        ROUTINES.forEach((r) => {
          const v = el.querySelector(`input[data-r="${r}"]`).value || S.routines[r].time;
          if (v !== S.routines[r].time) Object.keys(S.notified).filter((k) => k.startsWith('r-' + r)).forEach((k) => delete S.notified[k]);
          S.routines[r] = { time: v, remind: rem[r] };
        });
        save(); closeModal(); render();
      });
    });
  }

  function routinePlayer(r) {
    const d = ui.tab === 'today' ? ui.date : ymd();
    const all = routineHabits(r, d);
    const queue = all.filter((h) => !h.log[d]);
    if (!all.length || !queue.length) {
      openModal(`<div class="player">${mascot(110)}<div class="pn" style="font-size:20px;margin-top:10px">${all.length ? t('allDoneRoutine') : t('routineEmpty')}</div>
        <div class="actions"><button class="btn alt" data-act="close">${t('close')}</button><button class="btn lav" data-act="newhabitfor" data-r="${r}">＋ ${t('addHabit')}</button></div></div>`);
      return;
    }
    let i = 0;
    const step = () => {
      if (i >= queue.length) {
        const sheet = $('#modal-root .sheet');
        sheet.innerHTML = `<div class="grab"></div><div class="player">${mascot(120)}<div class="pn">${t('routineDone')}</div>
          <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div></div>`;
        if (all.every((h) => h.log[d])) confetti(90);
        return;
      }
      const h = queue[i];
      const sheet = $('#modal-root .sheet');
      sheet.innerHTML = `<div class="grab"></div><div class="player">
        <div class="pstep">${ROUTINE_EMOJI[r]} ${t(r)} · ${i + 1}/${queue.length}</div>
        <div class="pe">${h.emoji}</div><div class="pn">${esc(h.name)}</div>
        ${streakOf(h) ? `<div class="streak mt">🔥 ${streakOf(h)} ${t('dayStreak')}</div>` : ''}
        ${h.minutes ? `<div class="ptimer" id="ptime">${pad(h.minutes)}:00</div><button class="btn lav" id="ptstart">⏱ ${t('startTimer')}</button>` : ''}
        <div class="actions"><button class="btn alt" id="pskip">${t('skip')}</button><button class="btn mint" id="pdone">${t('doneStep')}</button></div></div>`;
      clearInterval(playerIv);
      if (h.minutes) $('#ptstart').onclick = (e) => {
        e.currentTarget.classList.add('hidden');
        if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { /* none */ } }
        const end = Date.now() + h.minutes * 60000;
        playerIv = setInterval(() => {
          const left = Math.max(0, Math.round((end - Date.now()) / 1000));
          const el = $('#ptime'); if (!el) { clearInterval(playerIv); return; }
          el.textContent = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
          if (!left) { clearInterval(playerIv); chime(); el.textContent = t('timeUp'); notify(t('timeUp'), `${h.emoji} ${h.name}`, 'bloom-habit'); }
        }, 250);
      };
      if ((h.target || 1) > 1) { const c = (h.cnt && h.cnt[d]) || 0; $('#pdone').textContent = `+1 (${c}/${h.target}${h.unit ? ' ' + h.unit : ''})`; }
      $('#pdone').onclick = () => {
        if ((h.target || 1) > 1) {
          h.cnt = h.cnt || {}; h.cnt[d] = (h.cnt[d] || 0) + 1;
          if (h.cnt[d] < h.target) { save(); $('#pdone').textContent = `+1 (${h.cnt[d]}/${h.target}${h.unit ? ' ' + h.unit : ''})`; if (navigator.vibrate) navigator.vibrate(10); render(); return; }
        }
        clearInterval(playerIv); h.log[d] = true; save(); i++; if (navigator.vibrate) navigator.vibrate(20); step(); render(); };
      $('#pskip').onclick = () => { clearInterval(playerIv); i++; step(); };
    };
    openModal('', () => step());
  }

  /* ---------- notifications ---------- */
  let swReg = null;
  async function askNotif() {
    if (!('Notification' in window)) { toast(t('notifUnsupported')); return false; }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') { toast(t('notifDenied')); return false; }
    const p = await Notification.requestPermission();
    const el = $('#nstatus'); if (el) el.textContent = notifStatus();
    return p === 'granted';
  }

  async function notify(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: [120, 60, 120], renotify: true };
    try {
      const reg = swReg || (navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()));
      if (reg) { await reg.showNotification(title, opts); return; }
    } catch (e) { /* fall through */ }
    try { new Notification(title, opts); } catch (e) { /* ignore */ }
  }

  // Checks due reminders. Runs every 20s while the app is open and whenever it comes back to the foreground.
  function checkReminders() {
    const now = new Date();
    const today = ymd(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let changed = false;
    const within = (hm) => { const m = hmToMin(hm); return nowMin >= m && nowMin - m <= 60; };

    S.tasks.forEach((x) => {
      if (x.done || !x.remind || !x.time || x.date !== today) return;
      const key = 't-' + x.id;
      if (S.notified[key] || !within(x.time)) return;
      S.notified[key] = today; changed = true;
      notify(t('reminderTask'), x.title, key);
    });

    ROUTINES.forEach((r) => {
      const R = S.routines[r];
      if (!R.remind) return;
      const key = `r-${r}-${today}`;
      if (S.notified[key] || !within(R.time)) return;
      const left = routineHabits(r, today).filter((h) => !h.log[today]);
      S.notified[key] = today; changed = true;
      if (!left.length) return;
      notify(`${ROUTINE_EMOJI[r]} ${t(r)} ${t('reminderRoutine')}`, left.map((h) => `${h.emoji} ${h.name}`).join(' · '), key);
    });

    // forget old keys
    Object.keys(S.notified).forEach((k) => { if (S.notified[k] < addDays(today, -3)) { delete S.notified[k]; changed = true; } });
    if (changed) save();
  }

  function loop() {
    const T = S.timer;
    if (T && T.running && Date.now() >= T.endsAt) timerComplete();
    tickTimerUI();
    updateTitle();
  }

  /* ---------- actions ---------- */
  const actions = {
    tab: ({ k }) => { ui.tab = k; if (k !== 'more') ui.more = null; if (k === 'today') ui.date = ui.date || ymd(); render(); window.scrollTo(0, 0); },
    overlay: (_, el, e) => { if (e.target === el) closeModal(); },
    close: () => closeModal(),
    pickday: ({ d }) => { ui.date = d; render(); },
    shiftday: ({ n }) => { ui.date = addDays(ui.date, Number(n)); render(); },
    newtask: () => taskForm(null),
    edittask: ({ id }) => taskForm(S.tasks.find((x) => x.id === id)),
    toggletask: ({ id }) => {
      const x = S.tasks.find((y) => y.id === id); if (!x) return;
      x.done = !x.done; x.doneAt = x.done ? Date.now() : null; save(); render();
      if (x.done) celebrateIfDone(x.date, t('taskDone'));
    },
    movetoday: ({ id }) => { const x = S.tasks.find((y) => y.id === id); if (x) { x.date = ymd(); delete S.notified['t-' + id]; save(); render(); } },
    togglehabit: ({ id, d }) => {
      const h = S.habits.find((x) => x.id === id); if (!h) return;
      if ((h.target || 1) > 1) {
        h.cnt = h.cnt || {};
        if (h.log[d]) { delete h.log[d]; h.cnt[d] = 0; }
        else { h.cnt[d] = (h.cnt[d] || 0) + 1; if (h.cnt[d] >= h.target) h.log[d] = true; else { if (navigator.vibrate) navigator.vibrate(10); save(); render(); return; } }
      } else if (h.log[d]) delete h.log[d]; else h.log[d] = true;
      save(); render();
      if (h.log[d]) { if (navigator.vibrate) navigator.vibrate(20); celebrateIfDone(d); }
    },
    newhabit: () => habitForm(null),
    newhabitfor: ({ r }) => { closeModal(); habitForm({ name: '', emoji: '🌸', routine: r, days: [0, 1, 2, 3, 4, 5, 6], _new: true }); },
    edithabit: ({ id }) => habitForm(S.habits.find((x) => x.id === id)),
    routinesettings: () => routineSettings(),
    playroutine: ({ r }) => routinePlayer(r),
    tmode: ({ m }) => {
      const T = timerState();
      if (T.running) return;
      T.mode = m; T.remaining = modeLen(m); save(); render();
    },
    tstart: () => {
      const T = timerState();
      if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* none */ } }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      if (T.running) {
        T.remaining = remainingSec(T); T.running = false; T.endsAt = null;
      } else {
        const inp = $('#tsubject'); if (inp) { T.subject = inp.value.trim(); ui.timerSubject = T.subject; }
        T.running = true; T.endsAt = Date.now() + T.remaining * 1000;
        if (!T.startedAt) T.startedAt = Date.now();
        askNotif();
      }
      save(); render();
    },
    treset: () => {
      const T = timerState();
      if (T.mode === 'focus') logStudy(Math.floor((modeLen('focus') - remainingSec(T)) / 60), false);
      T.running = false; T.endsAt = null; T.remaining = modeLen(T.mode); T.startedAt = null;
      save(); render();
    },
    tsubj: ({ s }) => { const T = timerState(); if (T.running) return; T.subject = s; ui.timerSubject = s; save(); render(); },
    newgoal: () => goalForm(null),
    editgoal: ({ id }) => goalForm(S.goals.find((g) => g.id === id)),
    togglegoal: ({ id }) => { ui.openGoal = ui.openGoal === id ? null : id; render(); },
    togglems: ({ g, id }) => {
      const goal = S.goals.find((x) => x.id === g); const m = goal && goal.milestones.find((x) => x.id === id); if (!m) return;
      m.done = !m.done; save(); render();
      if (m.done && goalPct(goal) === 100) { confetti(120); toast(t('goalDone')); }
    },
    addms: ({ g }) => {
      const goal = S.goals.find((x) => x.id === g); const inp = $('#ms-' + g);
      const v = inp && inp.value.trim(); if (!goal || !v) return;
      goal.milestones.push({ id: uid(), title: v.slice(0, 80), done: false }); save(); render();
      const ni = $('#ms-' + g); if (ni) ni.focus();
    },
    delms: ({ g, id }) => { const goal = S.goals.find((x) => x.id === g); if (!goal) return; goal.milestones = goal.milestones.filter((m) => m.id !== id); save(); render(); },
    more: ({ k, go }) => { if (go) ui.tab = 'more'; ui.more = k || null; render(); window.scrollTo(0, 0); },
    letter: ({ id, i }) => openLetter(id, Number(i)),
    chjoin: ({ id }) => { S.challenges = (S.challenges || []).filter((x) => x.id !== id); S.challenges.push({ id, start: ymd(), log: {} }); save(); render(); toast('🥇 ' + chById(id).name[li()]); },
    chleave: ({ id }) => { S.challenges = S.challenges.filter((x) => x.id !== id); save(); render(); },
    chcheck: ({ id }) => chCheck(id),
    pair: () => {
      const v = ($('#spair') || {}).value || '';
      if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.pair) window.BLOOM_REMOTE.pair(v.trim(), applyInbox);
      else if (v.trim()) localStorage.setItem('bloom-space', v.trim()); else localStorage.removeItem('bloom-space');
      render(); if (v.trim()) toast('💌 ' + t('pairedOk', { from: fromName() }));
    },
    loveback: ({ id }) => {
      const n = S.inbox.find((x) => x.id === id); if (!n || n.loved) return;
      n.loved = Date.now(); save(); render(); confetti(40);
      if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.sendHeart) window.BLOOM_REMOTE.sendHeart(id);
    },
    oldnotes: () => openModal(`<h3>💌 ${t('olderNotes')}</h3>${S.inbox.map((n) => `<div class="card"><div class="small" style="font-weight:800">${esc(n.from)} · ${new Date(n.at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })} ${n.loved ? '💗' : ''}</div><div class="fromtxt" style="font-size:15px">${esc(n.text)}</div></div>`).join('')}
      <div class="actions"><button class="btn" data-act="close">${t('close')}</button></div>`),
    pickpet: ({ p }) => {
      const old = S.settings.pet || 'bunny';
      if (!S.settings.petName || S.settings.petName === PET_DEFAULT_NAMES[old]) S.settings.petName = PET_DEFAULT_NAMES[p];
      S.settings.pet = p; save(); render();
    },
    startjourney: ({ id }) => startJourney(id),
    leavejourney: () => { S.journey = null; save(); render(); },
    breathmode: ({ m }) => { ui.breath = m; stopBreath(); render(); },
    breathstart: () => startBreath(),
    breathstop: () => { stopBreath(); render(); },
    tsound: ({ s: k }) => { S.settings.sound = k; save(); render(); },
    fs: () => { ui.fs = !ui.fs; render(); window.scrollTo(0, 0); },
    mood: ({ i }) => { const d = ymd(); S.journal[d] = { ...(S.journal[d] || { text: '' }), mood: Number(i) }; save(); render(); },
    lang: ({ l }) => { S.settings.lang = l; save(); render(); },
    enablenotif: async () => { await askNotif(); const el = $('#nstatus'); if (el) el.textContent = notifStatus(); },
    testnotif: async () => { if (await askNotif()) notify('Bloom 🌸', t('testBody'), 'bloom-test'); },
    export: () => {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `bloom-backup-${ymd()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    reset: () => openModal(`<h3>⚠️ ${t('resetData')}</h3><div class="small">${t('resetConfirm')}</div>
      <div class="actions"><button class="btn alt" data-act="close">${t('cancel')}</button><button class="btn danger" data-act="doreset">${t('yesReset')}</button></div>`),
    doreset: () => { const lang = S.settings.lang; S = defaults(); S.settings.lang = lang; save(); closeModal(); ui.tab = 'today'; ui.more = null; ui.date = ymd(); render(); },
    installnow: async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); },
  };

  function celebrateIfDone(d, fallbackMsg) {
    const p = dayProgress(d);
    if (p.total && p.done === p.total) { confetti(110); toast(t('allDone')); }
    else if (fallbackMsg) { confetti(30); toast(fallbackMsg); }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = actions[el.dataset.act];
    if (fn) fn(el.dataset, el, e);
  });

  // inputs that save as you type
  let jTimer = null;
  document.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'jtext') {
      const d = ymd();
      S.journal[d] = { ...(S.journal[d] || { mood: null }), text: e.target.value };
      clearTimeout(jTimer);
      jTimer = setTimeout(() => { save(); const s = $('#jsaved'); if (s) s.textContent = t('saved'); }, 500);
    } else if (/^g[012]$/.test(id)) {
      const d = ymd(); const j = S.journal[d] = { ...(S.journal[d] || { mood: null, text: '' }) };
      j.g = (j.g || ['', '', '']).slice(); j.g[Number(id[1])] = e.target.value;
      clearTimeout(jTimer); jTimer = setTimeout(save, 500);
    } else if (id === 'spet') {
      S.settings.petName = e.target.value.trim() || 'Pamuk'; save();
    } else if (id === 'sname') {
      S.settings.name = e.target.value.trim() || 'Dilara'; save();
    } else if (id === 'tsubject') {
      ui.timerSubject = e.target.value.trim();
    }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (['sfocus', 'sshort', 'slong'].includes(id)) {
      const key = { sfocus: 'focus', sshort: 'short', slong: 'long' }[id];
      const max = { focus: 180, short: 60, long: 90 }[key];
      const v = clamp(Math.round(Number(e.target.value) || S.settings[key]), 1, max);
      S.settings[key] = v; e.target.value = v;
      const T = S.timer;
      if (T && !T.running && T.mode === key) T.remaining = modeLen(key);
      save();
    } else if (id === 'importfile' && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!data || !Array.isArray(data.habits) || !Array.isArray(data.tasks)) throw new Error('bad');
          const d = defaults();
          S = { ...d, ...data, settings: { ...d.settings, ...data.settings }, routines: { ...d.routines, ...data.routines } };
          save(); render(); toast(t('imported'));
        } catch (err) { toast(t('importFail')); }
      };
      reader.readAsText(e.target.files[0]);
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (ui.tab === 'more' && ui.more === 'install') render(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      loop(); checkReminders(); syncJourney();
      // re-render if the day changed while the app was in the background
      if (ui.tab === 'today' && ui.date !== ymd() && render._day !== ymd()) { ui.date = ymd(); render(); }
      render._day = ymd();
    }
  });

  /* ---------- boot ---------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'open-tab' && e.data.tab) { ui.tab = e.data.tab; render(); }
    });
  }
  const params = new URLSearchParams(location.search);
  if (params.get('k')) { localStorage.setItem('bloom-space', params.get('k').trim()); setTimeout(() => toast('💌 ' + t('pairedOk', { from: fromName() })), 800); }
  if (params.get('tab') && ['today', 'habits', 'timer', 'goals', 'more'].includes(params.get('tab'))) ui.tab = params.get('tab');
  if (S.timer && S.timer.running && !params.get('tab')) ui.tab = 'timer';
  render._day = ymd();
  syncJourney();
  window.BLOOM_APPLY_INBOX = applyInbox;
  if (window.BLOOM_REMOTE && window.BLOOM_REMOTE.start) { try { window.BLOOM_REMOTE.start(applyInbox); } catch (e) { /* remote unavailable */ } }
  if (S.badgesSeen == null) checkRewards(true);
  save();
  render();
  if (params.get('action') === 'newtask') taskForm(null);
  if (params.has('tab') || params.has('action') || params.has('k')) history.replaceState(null, '', location.pathname);
  loop();
  checkReminders();
  setInterval(loop, 1000);
  setInterval(checkReminders, 20000);
})();
