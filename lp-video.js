(function () {
  const box = document.querySelector('.lp-video');
  if (!box) return;
  const sample = !box.dataset.video;

  const v = document.createElement('video');
  v.src = box.dataset.video || '/assets/video/ukazka.mp4';
  if (box.dataset.poster) v.poster = box.dataset.poster;
  // Prohlížeče samy spustí jen ztlumené video, na iPhonu navíc jen s playsinline.
  v.muted = true; v.defaultMuted = true;
  v.playsInline = true; v.setAttribute('playsinline', '');
  v.preload = 'auto';

  if (sample) {
    v.loop = true; v.autoplay = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    v.style.cursor = 'default';
    box.replaceChildren(v);
    return;
  }

  const sound = document.createElement('button');
  sound.type = 'button';
  sound.className = 'lp-video__sound';
  sound.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/></svg><span>Zapnout zvuk</span>';
  const withSound = () => {
    v.muted = false; v.controls = true; v.currentTime = 0;
    sound.remove();
    v.removeEventListener('click', withSound);
    v.play().catch(() => {});
    v.focus();
  };
  sound.addEventListener('click', withSound);
  v.addEventListener('click', withSound);
  box.replaceChildren(v, sound);

  const label = text => { sound.querySelector('span').textContent = text; };
  v.addEventListener('ended', () => label('Přehrát znovu se zvukem'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { label('Přehrát video'); return; }
  new IntersectionObserver((entries, io) => {
    if (!entries.some(e => e.isIntersecting)) return;
    io.disconnect();
    if (v.muted) v.play().catch(() => label('Přehrát video'));
  }, { threshold: 0.25 }).observe(box);
})();
