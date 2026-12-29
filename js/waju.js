// 05 New Wajū: before/after sliders, component and phase tabs, numbered pins, lightbox.
(function () {
  document.querySelectorAll('.wj-cmp').forEach(f => {
    const r = f.querySelector('input');
    const set = () => f.style.setProperty('--p', r.value + '%');
    r.addEventListener('input', set);
    set();
  });

  document.querySelectorAll('.wj-page [role="tablist"]').forEach(list => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const show = tab => tabs.forEach(b => {
      const on = b === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      document.getElementById(b.getAttribute('aria-controls')).classList.toggle('active', on);
    });
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => show(b));
      b.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const n = tabs[(i + d + tabs.length) % tabs.length];
        show(n); n.focus();
      });
    });
    show(tabs.find(b => b.classList.contains('active')) || tabs[0]);
  });

  document.querySelectorAll('.wj-part').forEach(part => {
    const items = part.querySelectorAll('[data-pin]');
    const mark = n => items.forEach(x => x.classList.toggle('on', x.dataset.pin === n));
    items.forEach(x => {
      x.addEventListener('pointerenter', () => mark(x.dataset.pin));
      x.addEventListener('focus', () => mark(x.dataset.pin));
      x.addEventListener('click', () => mark(x.dataset.pin));
    });
  });

  // hidden tab images: fetch once the page is idle so switching is instant
  window.addEventListener('load', () => document.querySelectorAll('.sh-panel img').forEach(i => { i.loading = 'eager'; }));

  const lb = document.getElementById('shLightbox');
  const big = document.getElementById('shLbImg');
  let from = null;
  const close = () => { lb.hidden = true; document.body.style.overflow = ''; from?.focus(); };
  document.querySelectorAll('[data-zoom]').forEach(im => {
    im.tabIndex = 0;
    im.setAttribute('role', 'button');
    const open = () => {
      from = im; big.src = im.src; big.alt = im.alt; lb.hidden = false;
      document.body.style.overflow = 'hidden';
      document.getElementById('shLbClose').focus();
    };
    im.addEventListener('click', open);
    im.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
  lb.addEventListener('click', e => { if (e.target !== big) close(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) close(); });
})();
