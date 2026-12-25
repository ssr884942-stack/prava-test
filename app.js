// Prava testi: B toifa nazariy imtihoniga tayyorlov. Savollar questions.js da (window.QUESTIONS).
'use strict';

const EXAM = { count: 20, minutes: 25, maxWrong: 2 }; // imtihon formati
const DAILY_GOAL = 60; // 1235 savol / ~3 hafta
const PRACTICE_SIZE = 20;

const qid = q => q.b + '-' + q.n;
const blank = () => ({ q: {}, days: {}, exams: [], bilet: {}, session: null });

// ---- Sof mantiq (test.js tekshiradi) ----

// Javobni hisobga oladi. Xato qilingan savol ketma-ket 2 marta to'g'ri yechilguncha "xatolar"da turadi.
function record(store, id, ok, day) {
  const s = store.q[id] || (store.q[id] = { r: 0, w: 0, need: 0 });
  if (ok) { s.r++; if (s.need) s.need--; } else { s.w++; s.need = 2; }
  store.days[day] = (store.days[day] || 0) + 1;
}

function summary(store, all) {
  let seen = 0, mastered = 0, mistakes = 0, right = 0, wrong = 0;
  for (const q of all) {
    const s = store.q[qid(q)];
    if (!s) continue;
    seen++; right += s.r; wrong += s.w;
    if (s.need) mistakes++; else if (s.r) mastered++;
  }
  return { seen, mastered, mistakes, accuracy: right + wrong ? Math.round(100 * right / (right + wrong)) : null };
}

// Imtihonda javobsiz savol xato sanaladi; mashqda faqat javob berilganlar hisoblanadi.
function grade(session, byId) {
  const exam = session.mode === 'exam';
  let right = 0, answered = 0;
  const wrong = [];
  session.ids.forEach((id, i) => {
    const a = session.ans[i];
    if (a != null) answered++;
    if (a === byId[id].c) right++;
    else if (a != null || exam) wrong.push(i);
  });
  const total = exam ? session.ids.length : answered;
  return { right, total, answered, wrong, passed: exam ? total - right <= EXAM.maxWrong : null };
}

function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const pickExam = all => shuffle(all).slice(0, EXAM.count).map(qid);
const pickNew = (all, store) => shuffle(all.filter(q => !store.q[qid(q)])).slice(0, PRACTICE_SIZE).map(qid);
const pickMistakes = (all, store) => shuffle(all.filter(q => (store.q[qid(q)] || {}).need)).slice(0, PRACTICE_SIZE).map(qid);

// Nazorat: biletlar GATE talik bosqichlarga bo'linadi. Bosqichdagi hamma bilet yechilib, nazorat imtihonidan
// o'tilmaguncha keyingi bosqich yopiq. O'tilmasa shu bosqich biletlari qayta yechiladi (redo).
const GATE = 60;
function gateInfo(store, order) {
  const g = store.gate || {}, passed = g.passed || 0, redo = g.redo || {};
  const block = order.slice(passed * GATE, (passed + 1) * GATE);
  const last = (passed + 1) * GATE >= order.length; // oxirgi bosqichdan keyin qulflanadigan bilet yo'q
  const left = block.filter(b => store.bilet[b] == null || redo[b]).length;
  return { passed, block, redo, left, ready: !last && block.length > 0 && left === 0 };
}
function gateResult(store, order, ok) {
  const info = gateInfo(store, order);
  if (!info.ready) return;
  store.gate = { passed: info.passed + (ok ? 1 : 0), redo: {} };
  if (!ok) info.block.forEach(b => { store.gate.redo[b] = 1; });
}
const pickGate = (all, block) => shuffle(all.filter(q => block.includes(q.b))).slice(0, EXAM.count).map(qid);

// Baza qayta tuzilganda (takrorlar olib tashlangan, biletlar qayta raqamlangan) eski natijalarni yangi id larga ko'chiradi.
// moved: { bazaVersiyasi: { eskiId: yangiId } }; store.v yo'q bo'lsa 1-versiya.
function migrate(store, maps, byId) {
  if (store.v === 3) return false;
  const moved = maps[store.v || 1] || {};
  const q = {};
  for (const pass of [0, 1]) for (const id in store.q) {
    const to = moved[id];
    if (!!to !== !!pass) continue; // avval joyida qolganlar, keyin ko'chganlar: band id ustiga yozilmaydi
    if (byId[to || id] && !q[to || id]) q[to || id] = store.q[id];
  }
  store.q = q;
  for (const b in store.bilet) if (+b > 200) delete store.bilet[b]; // 20 talik biletlar tarkibi o'zgardi
  if (store.session && !store.session.ids.every(id => byId[id])) store.session = null;
  store.v = 3;
  return true;
}

if (typeof module !== 'undefined') module.exports = { migrate, EXAM, GATE, qid, blank, record, summary, grade, shuffle, pickExam, pickNew, pickMistakes, gateInfo, gateResult, pickGate };

// ---- Interfeys ----
if (typeof document !== 'undefined') (function () {
  const ALL = window.QUESTIONS || [];
  const EXP = window.EXPLANATIONS || {}; // explanations.js bo'lmasa izohsiz ishlaydi
  const expl = id => EXP[id] && h('p', { class: 'expl' }, icon('bulb'), h('span', null, h('b', null, 'Izoh. '), EXP[id]));
  const BY_ID = {};
  ALL.forEach(q => { BY_ID[qid(q)] = q; });
  const cur = () => ALL;
  const OLD = new Set(ALL.filter(q => q.b <= 200).map(q => q.b)).size; // yangi biletlar (b > 200) shu sondan keyin davom etib raqamlanadi
  const num = b => b > 200 ? b - 200 + OLD : b;
  const ORDER = [...new Set(ALL.map(q => q.b))]; // biletlarning ekrandagi tartibi, bosqichlar shu bo'yicha

  const KEY = 'prava.v1';
  const app = document.getElementById('app');

  let store = blank();
  try { store = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* saqlangan holat yo'q yoki buzilgan */ }
  if (migrate(store, window.MOVED || {}, BY_ID)) try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* xotira yopiq */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* xotira yopiq: sessiya ichida ishlayveradi */ } };
  const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, mahalliy vaqt

  let result = null; // oxirgi yakunlangan test
  let tick = null;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
    return e;
  }

  // Natijani boshqa manzil yoki qurilmaga ko'chirish: brauzer xotirasi har manzil uchun alohida.
  function exportStore() {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(store)], { type: 'application/json' })), download: 'prava-natija.json' });
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function importStore() {
    const inp = h('input', { type: 'file', accept: '.json,application/json' });
    inp.addEventListener('change', async () => {
      try {
        const d = JSON.parse(await inp.files[0].text());
        if (!d || typeof d.q !== 'object' || typeof d.bilet !== 'object') throw 0;
        if (!confirm('Shu qurilmadagi hozirgi natija fayldagi bilan almashtiriladi. Davom etasizmi?')) return;
        store = Object.assign(blank(), d, { session: null });
        save();
        location.reload();
      } catch (e) { alert('Bu fayl natija fayli emas.'); }
    });
    inp.click();
  }

  function start(mode, ids, title, bilet) {
    if (!ids.length) return;
    store.session = { mode, title, ids, ans: ids.map(() => null), i: 0, bilet: bilet || null,
      deadline: mode === 'exam' ? Date.now() + EXAM.minutes * 60000 : null };
    result = null; save(); render(); scrollTo(0, 0);
  }

  let fx = null; // keyingi renderda bir marta o'ynaladigan effekt: 'ok' | 'bad' | 'slide'
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Faqat shu fayldagi tayyor SVG matnlari uchun (foydalanuvchi ma'lumoti bu yerga tushmaydi)
  function raw(cls, html) { const e = h('span', { class: cls, 'aria-hidden': 'true' }); e.innerHTML = html; return e; }
  const ICONS = {
    wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7M10 11 4 9M14 11l6-2"/>',
    spark: '<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M19 3v4M17 5h4"/>',
    redo: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    cup: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 13v4M8 20h8"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z"/>'
  };
  const icon = name => raw('ic', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`);
  const CAR = '<svg viewBox="0 0 64 30"><path fill="#f6c453" d="M3 21v-4c0-2 1-3 3-4l8-1 7-7c1-1 3-2 5-2h13c2 0 4 1 5 2l6 7 8 2c2 0 3 2 3 3v4c0 1-1 2-2 2H5c-1 0-2-1-2-2z"/><path fill="#0a0c10" opacity=".6" d="M23 11l4-4c1-1 1-1 2-1h3v5zM35 6h4c1 0 1 0 2 1l4 4H35z"/><g class="wh"><circle cx="16" cy="23" r="5" fill="#0a0c10"/><path d="M16 19v8M12 23h8" stroke="#939dab" stroke-width="1.5"/></g><g class="wh"><circle cx="47" cy="23" r="5" fill="#0a0c10"/><path d="M47 19v8M43 23h8" stroke="#939dab" stroke-width="1.5"/></g></svg>';

  function burst(n) {
    if (calm) return;
    const c = h('canvas', { class: 'fx', 'aria-hidden': 'true' });
    document.body.append(c);
    const W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d');
    const col = ['#f6c453', '#3fd797', '#62adff', '#ff7a70', '#ffffff'];
    const P = Array.from({ length: n }, (_, i) => ({ x: W / 2, y: H * .45, vx: (Math.random() - .5) * 18, vy: -Math.random() * 15 - 4,
      r: 5 + Math.random() * 6, a: Math.random() * 6, c: col[i % col.length] }));
    let t = 0;
    (function step() {
      g.clearRect(0, 0, W, H);
      for (const p of P) {
        p.vy += .45; p.x += p.vx; p.y += p.vy; p.a += .2;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = Math.max(0, 1 - t / 90); g.fillStyle = p.c;
        g.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.6); g.restore();
      }
      if (++t < 90) requestAnimationFrame(step); else c.remove();
    })();
  }

  // Necha kun ketma-ket mashq qilingan
  function dayStreak() {
    let n = 0; const d = new Date();
    if (!store.days[today()]) d.setDate(d.getDate() - 1); // bugun hali boshlanmagan bo'lsa kechagidan sanaladi
    while (store.days[d.toLocaleDateString('sv')]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function finish() {
    const s = store.session;
    if (!s) return;
    const res = grade(s, BY_ID);
    if (s.mode === 'exam') {
      s.ids.forEach((id, i) => { if (s.ans[i] != null) record(store, id, s.ans[i] === BY_ID[id].c, today()); });
      store.exams.push({ d: Date.now(), right: res.right, ok: res.passed });
      if (s.gate != null && s.gate === gateInfo(store, ORDER).passed) gateResult(store, ORDER, res.passed);
    }
    if (s.mode === 'bilet' && res.answered === s.ids.length) {
      store.bilet[s.bilet] = Math.max(store.bilet[s.bilet] || 0, res.right);
      if (store.gate && store.gate.redo) delete store.gate.redo[s.bilet];
    }
    result = { s, res };
    store.session = null; save(); render(); scrollTo(0, 0);
    if (s.mode === 'exam' ? res.passed : res.total && !res.wrong.length) burst(140);
  }

  function answer(choice) {
    const s = store.session, q = BY_ID[s.ids[s.i]];
    if (s.ans[s.i] != null || choice >= q.o.length) return;
    s.ans[s.i] = choice;
    if (s.mode !== 'exam') record(store, s.ids[s.i], choice === q.c, today());
    fx = choice === q.c ? 'ok' : 'bad';
    save(); render();
    if (choice === q.c) burst(26);
  }

  // Joriy savoldan keyingi javobsiz savol (aylanib); hammasi yechilgan bo'lsa -1
  function nextOpen(s) {
    for (let k = 1; k <= s.ids.length; k++) { const i = (s.i + k) % s.ids.length; if (s.ans[i] == null) return i; }
    return -1;
  }
  function go(i) { const s = store.session; if (i < 0 || i >= s.ids.length) return; s.i = i; fx = 'slide'; save(); render(); }
  function next() { const s = store.session, n = nextOpen(s); if (n < 0) finish(); else go(n); }

  function render() {
    clearInterval(tick);
    const f = fx; fx = null;
    app.replaceChildren(...(store.session ? quizView(f) : result ? resultView() : homeView()));
  }

  function homeView() {
    const SET = cur(), sm = summary(store, SET), gi = gateInfo(store, ORDER);
    const done = store.days[today()] || 0;
    const passed = store.exams.filter(e => e.ok).length;
    const fresh = SET.length - sm.seen;
    const pct = sm.mastered ? Math.max(1, Math.round(100 * sm.mastered / SET.length)) : 0;
    const hr = new Date().getHours(), streak = dayStreak();
    const hello = hr < 5 ? 'Xayrli tun' : hr < 11 ? 'Xayrli tong' : hr < 17 ? 'Xayrli kun' : 'Xayrli kech';
    const mood = done >= DAILY_GOAL ? 'Bugungi maqsad bajarildi. Zo\u2018r!' : done ? `Maqsadgacha yana ${DAILY_GOAL - done} ta savol` : 'Bugun hali boshlamadingiz. Ketdik!';
    return [
      h('header', { class: 'head' },
        h('span', { class: 'logo', 'aria-hidden': 'true' }, 'B'),
        h('div', { class: 'grow' },
          h('h1', null, 'Prava testi'),
          h('p', { class: 'muted' }, `${hello}! ${mood}`)),
        streak > 0 && h('span', { class: 'chip hot', title: 'Ketma-ket mashq qilingan kunlar' }, icon('flame'), `${streak} kun`)),
      h('section', { class: 'card hero' },
        h('div', { class: 'hero-top' },
          h('div', { class: 'ring', style: `--p:${pct}`, role: 'progressbar', 'aria-label': 'O\u2018zlashtirilgan savollar', 'aria-valuemin': 0, 'aria-valuemax': SET.length, 'aria-valuenow': sm.mastered },
            h('b', null, pct + '%')),
          h('div', null,
            h('p', { class: 'kicker' }, 'O\u2018zlashtirildi'),
            h('p', { class: 'bignum' }, sm.mastered, h('span', null, ` / ${SET.length}`)),
            h('p', { class: 'muted' }, sm.mistakes ? `${sm.mistakes} ta savol xatolar ro\u2018yxatida` : 'Xatolar ro\u2018yxati bo\u2018sh'))),
        h('div', { class: 'road', style: `--p:${pct}`, 'aria-hidden': 'true' }, raw('car', CAR), h('span', { class: 'flag' }, '\uD83C\uDFC1')),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, icon('flame'), h('b', null, `${done} / ${DAILY_GOAL}`), h('span', null, 'bugungi savollar'),
            h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, 100 * done / DAILY_GOAL)}%` }))),
          h('div', { class: 'stat' }, icon('target'), h('b', null, sm.accuracy == null ? '\u2014' : sm.accuracy + '%'), h('span', null, 'to\u2018g\u2018ri javoblar')),
          h('div', { class: 'stat' }, icon('cup'), h('b', null, `${passed} / ${store.exams.length}`), h('span', null, 'imtihondan o\u2018tildi')))),
      h('section', { class: 'actions' },
        h('button', { class: 'act main', onclick: () => start('exam', pickExam(SET), 'Imtihon') },
          icon('wheel'),
          h('b', null, 'Imtihon topshirish'),
          h('span', null, `${EXAM.count} savol · ${EXAM.minutes} daqiqa · ${EXAM.maxWrong} tagacha xato`)),
        h('button', { class: 'act', disabled: !fresh, onclick: () => start('new', pickNew(SET, store), 'Ko\u2018rilmagan savollar') },
          icon('spark'),
          h('b', null, 'Ko\u2018rilmagan savollar'),
          h('span', null, fresh ? `${fresh} ta savol hali ko\u2018rilmagan` : 'Hammasi ko\u2018rib chiqildi')),
        h('button', { class: 'act', disabled: !sm.mistakes, onclick: () => start('mistakes', pickMistakes(SET, store), 'Xatolar ustida ishlash') },
          icon('redo'),
          h('b', null, 'Xatolar ustida ishlash'),
          h('span', null, sm.mistakes ? `${sm.mistakes} ta savol kutmoqda` : 'Hozircha xato yo\u2018q'))),
      h('section', { class: 'sect' },
        Array.from({ length: Math.ceil(ORDER.length / GATE) }, (_, k) => {
          const list = ORDER.slice(k * GATE, (k + 1) * GATE), locked = k > gi.passed, lastStage = (k + 1) * GATE >= ORDER.length;
          const range = `${num(list[0])}\u2013${num(list[list.length - 1])}`;
          return [
            h('h3', { class: 'stage' }, locked && icon('lock'), `${k + 1}-bosqich \u00b7 ${range}-biletlar` + (locked ? ' \u00b7 yopiq' : k < gi.passed ? ' \u00b7 o\u2018tildi' : '')),
            h('div', { class: 'bilets' }, list.map((b, i) => {
              const size = ALL.filter(q => q.b === b).length, best = store.bilet[b], n = num(b), again = !locked && gi.redo[b];
              return h('button', { class: 'bilet' + (locked ? ' lock' : best == null ? '' : size - best === 0 ? ' full' : size - best <= 2 ? ' part' : size - best <= 5 ? ' warn' : ' bad') + (again ? ' redo' : ''),
                style: `--i:${Math.min(i, 60)}`, disabled: locked,
                title: locked ? `${n}-bilet: yopiq, avval nazorat imtihonidan o\u2018ting` : (best == null ? `${n}-bilet` : `${n}-bilet: ${best} / ${size}, ${size - best} ta xato`) + (again ? ' \u00b7 qayta yechish kerak' : ''),
                onclick: () => start('bilet', ALL.filter(q => q.b === b).map(qid), `${n}-bilet`, b) }, n);
            })),
            !lastStage && k < gi.passed && h('p', { class: 'gate done' }, `\u2713 ${range}-biletlar bo\u2018yicha nazorat imtihoni topshirildi`),
            !lastStage && k === gi.passed && (gi.ready
              ? h('button', { class: 'act main gatebtn', onclick: () => { start('exam', pickGate(ALL, gi.block), 'Nazorat imtihoni'); store.session.gate = gi.passed; save(); } },
                icon('wheel'),
                h('b', null, 'Nazorat imtihoni'),
                h('span', null, `${range}-biletlardan ${EXAM.count} savol \u00b7 ${EXAM.maxWrong} tagacha xato \u00b7 o\u2018tsangiz keyingi bosqich ochiladi`))
              : h('div', { class: 'gate' },
                h('p', null, h('b', null, 'Nazorat imtihoni: '), `yana ${gi.left} ta bilet qoldi`, Object.keys(gi.redo).length ? ' (o\u2018tilmadi, biletlar qayta yechiladi)' : ''),
                h('div', { class: 'bar' }, h('i', { style: `width:${100 * (list.length - gi.left) / list.length}%` }))))
          ];
        }).flat(),
        h('div', { class: 'legend' },
          h('span', null, h('i', { class: 'full' }), 'xatosiz'),
          h('span', null, h('i', { class: 'part' }), '1\u20132 ta xato'),
          h('span', null, h('i', { class: 'warn' }), '3\u20135 ta xato'),
          h('span', null, h('i', { class: 'bad' }), '6 va undan ko\u2018p'),
          h('span', null, h('i'), 'yechilmagan'),
          h('span', null, h('i', { class: 'redo' }), 'qayta yechish kerak'))),
      h('p', { class: 'foot' }, 'Savollar va rasmlar manbasi: yhq-test.uz (10 savollik biletlar) va avtomaktab-svetofor.uz (20 savollik biletlar, izohlari bilan). 10 savollik biletlar izohi amaldagi YHQ matni (lex.uz) asosida sun\u2019iy intellekt yordamida yozilgan. Natijalar faqat shu qurilmada saqlanadi.'),
      h('div', { class: 'row', style: 'margin-top:14px' },
        h('button', { class: 'btn', onclick: exportStore }, 'Natijani faylga saqlash'),
        h('button', { class: 'btn', onclick: importStore }, 'Natijani fayldan tiklash'))
    ];
  }

  const CHEER = ['Zo\u2018r!', 'Barakalla!', 'Aynan shunday!', 'Ofarin!', 'Qoyil!'];

  function quizView(f) {
    const s = store.session, exam = s.mode === 'exam';
    const q = BY_ID[s.ids[s.i]], a = s.ans[s.i];
    const timer = exam && h('div', { class: 'timer', 'aria-label': 'Qolgan vaqt' }, h('i'), h('span'));
    if (exam) {
      const upd = () => {
        const left = Math.max(0, Math.round((s.deadline - Date.now()) / 1000));
        timer.lastChild.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
        timer.classList.toggle('mid', left < 300 && left >= 120);
        timer.classList.toggle('low', left < 120);
        if (!left) finish();
      };
      upd();
      if (!store.session) return resultView(); // vaqt allaqachon tugagan (sahifa qayta ochilgan)
      tick = setInterval(upd, 1000);
    }
    let run = 0; // joriy savolgacha ketma-ket to'g'ri javoblar
    for (let i = s.i; i >= 0 && s.ans[i] != null && s.ans[i] === BY_ID[s.ids[i]].c; i--) run++;
    const good = a != null && a === q.c, hit = f === 'ok' || f === 'bad';
    return [
      h('div', { class: 'top' },
        h('button', { class: 'btn', onclick: () => { if (s.gate == null || !s.ans.includes(null) || confirm('Javobsiz savollar xato sanaladi. Nazorat imtihonidan o\u2018tmasangiz, shu bosqich biletlarini qayta yechasiz. Yakunlaysizmi?')) finish(); } }, 'Yakunlash'),
        h('span', { class: 'ttl' }, `${s.title} · ${s.i + 1} / ${s.ids.length}`),
        timer || (run >= 2 ? h('span', { class: 'chip hot' + (f === 'ok' ? ' pop' : '') }, icon('flame'), `${run} ketma-ket`) : h('span'))),
      h('div', { class: 'bar' }, h('i', { style: `width:${100 * s.ans.filter(v => v != null).length / s.ids.length}%` })),
      h('div', { class: 'pills' }, s.ids.map((id, i) => {
        const v = s.ans[i];
        const st = v == null ? '' : v === BY_ID[id].c ? ' ok' : ' bad';
        return h('button', { class: 'pill' + st + (i === s.i ? ' cur' : ''), 'aria-label': `${i + 1}-savol`, onclick: () => go(i) }, i + 1);
      })),
      h('section', { class: 'q' + (f === 'slide' ? ' in' : '') },
        q.img && h('img', { class: 'qimg', src: 'img/' + q.img, alt: 'Savolga oid rasm' }),
        h('h2', null, q.t),
        h('div', { class: 'opts' }, q.o.map((text, k) => {
          let st = '';
          if (a != null) st = k === q.c ? ' ok' : k === a ? ' bad' : '';
          if (hit && k === q.c) st += ' pop';
          if (f === 'bad' && k === a) st += ' shake';
          return h('button', { class: 'opt' + st, disabled: a != null, onclick: () => answer(k) },
            h('span', { class: 'k' }, k + 1), h('span', null, text));
        })),
        a != null && h('div', { class: 'after' + (hit ? ' rise' : ''), role: 'status' },
          h('span', { class: 'tag ' + (good ? 'ok' : 'bad') }, good ? CHEER[s.i % CHEER.length] : 'Xato. To\u2018g\u2018ri javob yashil bilan belgilangan'),
          expl(s.ids[s.i]))),
      h('div', { class: 'nav' },
        h('button', { class: 'btn', disabled: s.i === 0, onclick: () => go(s.i - 1) }, 'Oldingi'),
        h('button', { class: 'btn pri', onclick: next }, nextOpen(s) < 0 && a != null ? 'Natijani ko\u2018rish' : 'Keyingi'))
    ];
  }

  function resultView() {
    const SET = cur(), { s, res } = result, sm = summary(store, SET), exam = s.mode === 'exam';
    const share = res.total ? res.right / res.total : 0;
    const win = exam ? res.passed : res.total > 0 && !res.wrong.length;
    const face = win ? '\uD83C\uDFC6' : share >= .7 ? '\uD83D\uDC4D' : '\uD83D\uDCAA';
    const word = !res.total ? 'Hech bir savolga javob berilmadi.'
      : !res.wrong.length ? 'Xatosiz! Mana shunday davom eting.'
      : share >= .9 ? 'Juda yaxshi! Ozgina qoldi.'
      : share >= .7 ? 'Yaxshi natija. Xatolarni bir ko\u2018rib chiqing.'
      : 'Hechqisi yo\u2018q, mashq bilan tuzaladi. Xatolar pastda.';
    return [
      h('header', { class: 'head' }, h('div', null, h('p', { class: 'kicker' }, 'Natija'), h('h1', null, s.title))),
      h('section', { class: 'card score' },
        h('div', { class: 'face', 'aria-hidden': 'true' }, face),
        h('div', { class: 'ring big ' + (win ? 'ok' : res.wrong.length ? 'bad' : ''), style: `--p:${100 * share}` },
          h('b', null, res.right), h('span', null, `/ ${res.total}`)),
        exam && h('span', { class: 'tag ' + (res.passed ? 'ok' : 'bad') }, s.gate != null ? (res.passed ? 'Nazoratdan o\u2018tdingiz, keyingi bosqich ochildi' : 'O\u2018tmadingiz: shu bosqich biletlarini qayta yeching') : res.passed ? 'Imtihondan o\u2018tdingiz' : 'Imtihondan o\u2018tmadingiz'),
        h('p', { class: 'muted' }, res.wrong.length ? `${res.wrong.length} ta xato. ${word}` : word)),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', onclick: () => { result = null; render(); } }, 'Bosh sahifa'),
        sm.mistakes > 0 && h('button', { class: 'btn', onclick: () => start('mistakes', pickMistakes(SET, store), 'Xatolar ustida ishlash') }, 'Xatolar ustida ishlash'),
        exam && s.gate == null && h('button', { class: 'btn', onclick: () => start('exam', pickExam(SET), 'Imtihon') }, 'Yana imtihon')),
      res.wrong.length > 0 && h('section', { class: 'sect' },
        h('h3', null, 'Xato javoblar'),
        res.wrong.map(i => {
          const q = BY_ID[s.ids[i]], a = s.ans[i];
          return h('article', { class: 'card miss' },
            h('p', { class: 'muted' }, `${i + 1}-savol`),
            q.img && h('img', { class: 'qimg', src: 'img/' + q.img, alt: 'Savolga oid rasm', loading: 'lazy' }),
            h('h2', null, q.t),
            h('p', { class: 'line bad' }, a == null ? 'Javob berilmagan' : 'Siz: ' + q.o[a]),
            h('p', { class: 'line ok' }, 'To\u2018g\u2018ri: ' + q.o[q.c]),
            expl(s.ids[i]));
        }))
    ];
  }

  document.addEventListener('keydown', e => {
    if (!store.session || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key >= '1' && e.key <= '5') answer(+e.key - 1);
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') go(store.session.i - 1);
  });

  if (!ALL.length) app.append(h('p', null, 'Savollar yuklanmadi: questions.js fayli index.html yonida turishi kerak.'));
  else render();
})();
