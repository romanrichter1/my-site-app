// Společné animační prvky webových videí. Vše běží v jedné pozastavené GSAP timeline (window.TL), takže render snímek po snímku je vždy stejný.
(() => {
  let seed = 7;
  const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
  const tl = gsap.timeline({ paused: true });
  const SFX = [];
  const $ = s => typeof s === 'string' ? document.querySelector(s) : s;
  const $$ = s => typeof s === 'string' ? [...document.querySelectorAll(s)] : s;
  const sfx = (t, n, v = 1) => SFX.push({ t: +t.toFixed(3), n, v });

  const split = el => {
    el = $(el);
    if (el._ch) return el._ch;
    const out = [];
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const f = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(w => {
          if (!w) return;
          if (/^\s+$/.test(w)) { f.append(' '); return; }
          const wd = document.createElement('span'); wd.className = 'wd';
          [...w].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; wd.append(s); out.push(s); });
          f.append(wd);
        });
        n.replaceWith(f);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
    });
    walk(el); el._ch = out; return out;
  };

  // Písmena přiletí z celé obrazovky a zacvaknou na místo.
  const fly = (el, t, { dur = .62, st = .018, spread = 1, snd = 1 } = {}) => {
    const ch = split(el);
    ch.forEach((c, i) => tl.fromTo(c,
      { x: rnd(-1100, 1100) * spread, y: rnd(-700, 700) * spread, rotation: rnd(-200, 200), scale: rnd(.2, 3.4), opacity: 0 },
      { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: dur, ease: 'expo.out' }, t + i * st));
    if (snd) sfx(t, 'whoosh', .7);
  };
  // Písmena vyskočí zdola s přeskočením.
  const rise = (el, t, { dur = .5, st = .02 } = {}) => {
    tl.fromTo(split(el), { yPercent: 130, rotation: 18, opacity: 0 }, { yPercent: 0, rotation: 0, opacity: 1, duration: dur, stagger: st, ease: 'back.out(2)' }, t);
  };
  // Celé slovo dopadne z velké výšky.
  const slam = (el, t, { from = 4, rot = 0, snd = 1 } = {}) => {
    tl.fromTo(el, { scale: from, opacity: 0, rotation: rot - 10 }, { scale: 1, opacity: 1, rotation: rot, duration: .28, ease: 'power4.in' }, t);
    if (snd) sfx(t + .27, 'thud', snd);
  };
  const pop = (el, t, { from = 0, rot = 0, snd = 'pop', st = .07 } = {}) => {
    tl.fromTo(el, { scale: from, opacity: 0, rotation: rot - 25 }, { scale: 1, opacity: 1, rotation: rot, duration: .5, stagger: st, ease: 'back.out(2.2)' }, t);
    if (snd) sfx(t, snd, .8);
  };
  const shake = (el, t, a = 18, n = 7) => {
    for (let i = 0; i < n; i++) tl.to(el, { x: (i % 2 ? 1 : -1) * a * (1 - i / n), y: rnd(-a, a) * .5 * (1 - i / n), duration: .045 }, t + i * .045);
    tl.to(el, { x: 0, y: 0, duration: .05 }, t + n * .045);
  };
  const rings = (host, x, y, t, { n = 3, r = 700, col = 'var(--lime)', w = 8, gap = .13 } = {}) => {
    for (let i = 0; i < n; i++) {
      const e = document.createElement('div'); e.className = 'ring';
      e.style.cssText = `left:${x - r / 2}px;top:${y - r / 2}px;width:${r}px;height:${r}px;border:${w}px solid ${col}`;
      $(host).append(e);
      tl.fromTo(e, { scale: 0, opacity: 0 }, { scale: 1.1, duration: .95, ease: 'power2.out' }, t + i * gap);
      tl.fromTo(e, { opacity: 1 }, { opacity: 0, duration: .95, ease: 'power1.in' }, t + i * gap);
    }
  };
  const burst = (host, x, y, t, { n = 46, r = 900, cols = ['#C5E832', '#F7F5EF', '#A1A1A6'] } = {}) => {
    for (let i = 0; i < n; i++) {
      const e = document.createElement('div'), s = rnd(14, 46), a = rnd(Math.PI * 2), k = rnd(.35, 1);
      e.className = 'p';
      e.style.cssText = `left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${i % 3 ? s : s * .35}px;background:${cols[i % cols.length]};border-radius:${i % 2 ? '50%' : '6px'};visibility:hidden`;
      $(host).append(e);
      tl.set(e, { visibility: 'visible' }, t);
      tl.fromTo(e, { x: 0, y: 0, rotation: 0, scale: 1 }, { x: Math.cos(a) * r * k, y: Math.sin(a) * r * k * .75 + 90, rotation: rnd(-500, 500), scale: 0, duration: rnd(.8, 1.3), ease: 'expo.out' }, t);
    }
  };
  const marquee = (host, text, top, t0, t1, dir = 1, size) => {
    const e = document.createElement('div'); e.className = 'mq'; e.textContent = (text + ' ').repeat(10); e.style.top = top + 'px';
    if (size) e.style.fontSize = size + 'px';
    $(host).prepend(e);
    tl.fromTo(e, { x: dir > 0 ? -200 : -1700 }, { x: dir > 0 ? -1700 : -200, duration: t1 - t0, ease: 'none' }, t0);
  };
  const ICON = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6.5L20.5 7"/>',
    phone: '<path d="M5 4h4l1.5 5-2.5 1.5a11 11 0 005.5 5.5L15 13.5l5 1.5v4a1.5 1.5 0 01-1.5 1.5C10.5 20 4 13.5 3.5 5.5A1.5 1.5 0 015 4z"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    chat: '<path d="M4 5.5h16v11H10l-4.5 4v-4H4z"/>',
    check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 004 0"/>',
    down: '<path d="M12 4v16M5 13l7 7 7-7"/>',
  };
  const icon = (n, s, w = 2) => `<svg class="ln" viewBox="0 0 24 24" width="${s}" height="${s}" style="stroke-width:${w}">${ICON[n]}</svg>`;
  // Ikony, které po celou scénu plují různou rychlostí (hloubka).
  const floaters = (host, names, t0, t1, { n = 9, color = 'currentColor', op = .22 } = {}) => {
    for (let i = 0; i < n; i++) {
      const e = document.createElement('div'), s = rnd(60, 190);
      e.className = 'fl'; e.innerHTML = icon(names[i % names.length], s, 1.3);
      e.style.cssText += `;left:${(i + .5) / n * 1920 + rnd(-90, 90)}px;top:${rnd(0, 950)}px;color:${color};opacity:${op}`;
      $(host).prepend(e);
      tl.fromTo(e, { y: 260 * s / 120, x: rnd(-80, 80), rotation: rnd(-50, 50), scale: 0 }, { scale: 1, duration: .5, ease: 'back.out(2)' }, t0 + i * .03);
      tl.to(e, { y: -300 * s / 120, rotation: rnd(-80, 80), duration: t1 - t0, ease: 'none' }, t0);
    }
  };
  // Střih: barevné pruhy nebo kruh přejedou obraz a pod nimi se vymění scéna.
  const wipe = (t, kind, col) => {
    const W = $('#wipe');
    sfx(t - .2, 'swish', 1);
    if (kind === 'circle') {
      const e = document.createElement('div');
      e.style.cssText = `left:-240px;top:-660px;width:2400px;height:2400px;border-radius:50%;background:${col}`;
      W.append(e);
      tl.fromTo(e, { scale: 0 }, { scale: 1, duration: .24, ease: 'power3.in' }, t - .24).to(e, { opacity: 0, duration: .12 }, t + .02);
      return;
    }
    const n = 5, v = kind === 'v';
    for (let i = 0; i < n; i++) {
      const e = document.createElement('div'), c = i % 2 && kind !== 'v' ? '#0A0A0A' : col;
      e.style.cssText = v ? `top:0;height:100%;left:${i * 20}%;width:20.2%;background:${c}` : `left:-10%;width:120%;top:${i * 20}%;height:20.2%;background:${c}`;
      W.append(e);
      const ax = v ? 'yPercent' : 'xPercent', d = i % 2 ? -1 : 1;
      tl.fromTo(e, { [ax]: -102 * d }, { [ax]: 0, duration: .2, ease: 'power3.in' }, t - .26 + i * .012)
        .to(e, { [ax]: 102 * d, duration: .28, ease: 'power3.out' }, t + .03 + i * .012);
    }
  };
  // Scéna je vidět od t0 do t1 a celou dobu se k ní kamera pomalu blíží.
  const scene = (id, t0, t1, { push = 1.07 } = {}) => {
    tl.set(id, { visibility: 'visible' }, t0).set(id, { visibility: 'hidden' }, t1);
    tl.fromTo(id + ' .cam', { scale: 1 }, { scale: push, duration: t1 - t0, ease: 'none' }, t0);
  };
  const type = (el, t, dur) => {
    const ch = split(el); tl.fromTo(ch, { opacity: 0 }, { opacity: 1, duration: .01, stagger: dur / ch.length }, t); sfx(t, 'type', dur);
  };
  const count = (el, a, b, t, dur, fmt = v => v) => {
    const o = { v: a }; tl.fromTo(o, { v: a }, { v: b, duration: dur, ease: 'power2.out', onUpdate: () => { $(el).textContent = fmt(Math.round(o.v)); } }, t);
  };
  window.K = { tl, SFX, $, $$, sfx, split, fly, rise, slam, pop, shake, rings, burst, marquee, icon, floaters, wipe, scene, type, count, rnd };
  window.TL = tl; window.SFX = SFX;
  window.READY = document.fonts.ready;
  document.querySelectorAll('[data-i]').forEach(e => { e.innerHTML = icon(e.dataset.i, e.dataset.s || 60, e.dataset.w || 2); });
})();
