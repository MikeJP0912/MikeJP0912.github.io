// Place-name tags over a 3D view, shared by the project stories.
// Each item: { el, x, y, vis } with x, y the anchor on screen in px. A tag sits on its anchor; where it would cover
// another one it moves up until it is clear and a thin line leads back down to the place it names. Tags near the edge
// are pushed back inside the view, and a tag whose place is out of view is hidden.
const GAP = 4, EDGE = 6;
export function placeTags(items, w) {
  const on = [];
  for (const t of items) { // all reads before any write
    if (t.vis > 0.02 && t.x > 0 && t.x < w) { t.bw = t.el.offsetWidth; t.bh = t.el.offsetHeight; on.push(t); }
    else t.vis = 0;
  }
  on.sort((a, b) => b.y - a.y); // the nearest places keep their spot, the ones behind move up
  const placed = [];
  on.forEach((t, i) => {
    const half = t.bw / 2;
    t.cx = Math.max(half + EDGE, Math.min(w - half - EDGE, t.x));
    let y = t.y, hit = true;
    while (hit) {
      hit = false;
      for (const p of placed) {
        if (Math.abs(p.cx - t.cx) < (p.bw + t.bw) / 2 + GAP && y > p.top - GAP && y - t.bh < p.bottom + GAP) { y = p.top - GAP - 0.5; hit = true; }
      }
    }
    t.top = y - t.bh; t.bottom = y; placed.push(t);
    const lift = Math.round(t.y - y), s = t.el.style;
    s.setProperty('--lift', lift + 'px');
    s.setProperty('--dx', (t.x - t.cx).toFixed(1) + 'px');
    s.translate = `0 ${-lift}px`;
    s.zIndex = on.length - i; // lines pass behind the tags in front
    t.el.classList.toggle('lifted', lift > 2);
  });
  for (const t of items) {
    t.el.style.opacity = t.vis.toFixed(3);
    t.el.style.transform = `translate(${(t.cx ?? t.x).toFixed(1)}px, ${t.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

// Phones: names would cover the site, so a tag shows its number there and the names are listed in a card at the bottom
// (style.css picks one or the other). tags: [{ el, k (i18n key), wide (no number: hidden on phones) }] in number order; a
// name used twice keeps its number. Returns the card, a .cap the page fades like its captions.
const names = [];
const named = k => { const e = document.createElement('span'); e.textContent = window.t ? window.t(k) : k; names.push([e, k]); return e; };
document.addEventListener('langchange', () => { for (const [e, k] of names) e.textContent = window.t(k); });
export function numberTags(tags) {
  const card = document.createElement('div'), list = document.createElement('ol'), num = {};
  card.className = 'cap tag-key';
  for (const t of tags) {
    const n = document.createElement('b');
    if (t.wide) t.el.classList.add('tag-wide');
    else if (!num[t.k]) { const li = document.createElement('li'); li.append(named(t.k)); list.append(li); num[t.k] = list.children.length; }
    n.textContent = num[t.k] ?? '';
    t.el.classList.add('tag-num');
    t.el.replaceChildren(n, named(t.k));
  }
  card.append(list);
  return card;
}
