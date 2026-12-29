// Draws the list and the popup with levels, and handles clicks. What to show comes from rules.js, how it fits from layout.js,
// saving from store.js, and when the popup opens from popup.js.
(() => {
  const root = document.documentElement, $ = id => document.getElementById(id);
  const store = Tracker.createStore(() => window.localStorage);
  const settings = store.settings();
  let game = Tracker.games.find(g => g.id === settings.game) ?? Tracker.games[0];
  message('problem', Tracker.problems.join(' '));
  if (!game) return;     // index.html already says that the list could not be loaded

  let ticks = store.ticks(game.id);
  let query = '';
  const kept = new Set();     // rows ticked since the bar was last used: they stay, so the list does not jump under the mouse

  $('game').replaceChildren(...Tracker.games.map(g => new Option(g.name, g.id)));
  $('game').hidden = Tracker.games.length < 2;
  $('bar').classList.toggle('games', Tracker.games.length > 1);

  // ---- Drawing. Names always go in as text, never as markup. ----

  function message(id, text) {
    $(id).textContent = text;
    $(id).hidden = !text;
  }

  function element(tag, className, ...children) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    e.append(...children);
    return e;
  }

  function hued(e, hue) {
    if (hue !== null) { e.classList.add('hued'); e.style.setProperty('--hue', hue); }
    return e;
  }

  function box(row, name, on) {
    const b = element('button', 'tick', $('box').content.cloneNode(true));
    b.setAttribute('role', 'checkbox');
    b.setAttribute('aria-checked', on);
    b.setAttribute('aria-label', `${row.label}: ${name === 'met' ? 'encountered' : 'caught'}`);
    b.dataset.row = row.id;
    b.dataset.box = name;
    if (row.levels && name === 'met') b.setAttribute('aria-description', levelsAloud(row));
    return b;
  }

  function line({ row, text, indent }) {
    const name = element('span', 'name', text), mark = row ? ticks[row.id] : undefined;
    const e = element('div', 'line', name);
    if (row) { rowOf.set(e, row); e.append(box(row, 'met', !!mark), box(row, 'caught', mark === 'caught')); }
    if (row && !row.levels) name.title = row.label;     // the popup says the full name too
    e.classList.toggle('plain', !row);
    e.classList.toggle('indent', indent);
    e.classList.toggle('used', !!mark);
    e.classList.toggle('missed', mark === 'met');
    return e;
  }

  const rowOf = new WeakMap();     // which row a line on the screen is about

  // The popup for a line of the list, if its row has levels.
  function levels(line) {
    const row = rowOf.get(line);
    if (!row?.levels) return null;
    const say = ({ low, high }) => low === high ? `${low}` : `${low}–${high}`;
    const part = (className, of) => element('div', className, element('span', '', of.text), element('b', '', say(of)));
    const popup = element('div', 'pop', element('div', 'pophead', element('span', '', row.label), element('span', '', 'Level')),
      ...row.levels.lines.map(l => part('poprow', l)), ...row.levels.parts.map(l => part('part', l)));
    popup.setAttribute('aria-hidden', true);     // a screen reader gets it with the first box
    return hued(popup, getComputedStyle(line).getPropertyValue('--hue') || null);
  }
  const levelsAloud = ({ levels: { lines, parts } }) => 'Levels. ' +
    [...lines, ...parts].map(({ text, low, high }) => `${text}: ${low === high ? low : `${low} to ${high}`}`).join('; ');

  function section(part) {
    const title = element('h2', '', Tracker.partTitle(part)), enc = element('span', '', 'Enc.');
    if (part.continued && part.group.title !== null) title.append(' ', element('small', '', '(cont.)'));
    enc.title = 'Encountered';
    return hued(element('section', 'group', element('div', 'head', title, enc, element('span', '', 'Caught')),
      ...part.items.map(item => hued(element('div', 'item', ...item.lines.map(line)), item.hue))), part.group.hue);
  }

  function drawBar() {
    for (const b of document.querySelectorAll('#view button')) b.setAttribute('aria-pressed', b.dataset.view === settings.view);
    for (const b of document.querySelectorAll('#show button')) b.setAttribute('aria-pressed', b.dataset.show === settings.show);
    message('warning', store.works() ? '' : "This browser won't save your ticks. They will be gone when you close this page.");
    $('game').value = game.id;
    $('gifts').checked = settings.gifts;
    $('statics').checked = settings.statics;
    const { areas, used, caught } = Tracker.count(game, ticks);
    $('count').replaceChildren(element('b', '', used), ` of ${areas} areas used, `, element('b', '', caught), ' caught');
  }

  const fingers = matchMedia('(pointer: coarse)');
  let drawnFor = '';     // the mode and width of the last drawing
  function shape() {
    const width = fingers.matches ? root.clientWidth : innerWidth;     // innerWidth changes when you zoom in with two fingers
    const mode = Tracker.mode({ width, coarse: fingers.matches, shortSide: Math.min(screen.width, screen.height) });
    return { mode, name: `${mode} ${width}` };
  }

  function drawList() {
    const { mode } = shape();
    root.dataset.mode = mode;
    const groups = Tracker.groups(game, { ticks, settings, query, kept });
    if (!groups.length) { $('list').replaceChildren(element('p', 'empty', 'No areas match. Clear the search or choose All.')); return; }
    const lay = () => {
      const width = root.clientWidth;
      const { rowHeight, columns } = Tracker.fit(groups, { mode, view: settings.view, width, height: innerHeight - $('bar').offsetHeight - 10 });
      root.style.setProperty('--row', rowHeight + 'px');
      $('list').replaceChildren(...columns.map(parts => element('div', 'col', ...parts.map(section))));
      return width;
    };
    // First as if there were no scrollbar, then once more if there turns out to be one.
    root.style.overflowY = 'hidden';
    const width = lay();
    root.style.overflowY = '';
    if (root.clientWidth !== width) lay();
  }

  // Only an extra: right after an update a browser may still have an index.html that does not load popup.js.
  const popup = Tracker.createPopup?.($('list'), levels) ?? { close() {} };
  function draw() {
    popup.close();     // the line it is about is drawn again
    const y = scrollY, { row, box: name } = document.activeElement?.dataset ?? {};
    drawBar();
    drawList();
    drawnFor = shape().name;     // now that a scrollbar has taken its width
    if (row) boxOf(row, name)?.focus({ preventScroll: true });
    if (scrollY !== y) scrollTo(0, y);
  }
  const boxOf = (row, name) => document.querySelector(`.tick[data-row="${CSS.escape(row)}"][data-box="${name}"]`);

  // ---- Clicks ----

  // Anything changed in the bar: rows that only stayed because they were just ticked may go now.
  function change(settle) {
    settle();
    store.saveSettings(settings);
    kept.clear();
    draw();
    // It is a different list now: go back to its start, right below what stays at the top.
    const bottom = e => e.getBoundingClientRect().bottom;
    const hidden = Math.max(bottom($('bar')), bottom($('find').parentElement)) - $('list').getBoundingClientRect().top;
    if (hidden > 0) scrollBy(0, -hidden);
  }

  $('list').addEventListener('click', e => {
    const b = e.target.closest('.tick');
    if (!b) return;
    const { row, box: name } = b.dataset;
    // From what is on the screen, so a box that looks empty is always ticked, even if another window got there first.
    let mark = Tracker.nextMark(ticks[row] ?? '', name);
    // Ticking "encountered" must not take back a "caught" that another window has saved in the meantime.
    if (name === 'met' && mark === 'met' && store.ticks(game.id)[row] === 'caught') mark = 'caught';
    ticks = store.setMark(game.id, row, mark);
    kept.add(row);
    b.focus({ preventScroll: true });
    draw();
  });
  $('view').addEventListener('click', e => { const b = e.target.closest('button'); if (b) change(() => { settings.view = b.dataset.view; }); });
  $('show').addEventListener('click', e => { const b = e.target.closest('button'); if (b) change(() => { settings.show = b.dataset.show; }); });
  for (const id of ['gifts', 'statics']) $(id).addEventListener('change', e => change(() => { settings[id] = e.target.checked; }));
  $('game').addEventListener('change', e => change(() => {
    settings.game = e.target.value;
    game = Tracker.games.find(g => g.id === settings.game);
    ticks = store.ticks(game.id);
    $('find').value = query = '';
  }));
  $('find').addEventListener('input', e => change(() => { query = e.target.value; }));
  $('new').addEventListener('click', () => {
    if (!confirm(`Start a new run? This clears every tick for ${game.name}.`)) return;
    store.clearTicks(game.id);
    ticks = {};
    kept.clear();
    draw();
  });
  // Phones report a new height all the time while scrolling. Only a desktop needs the height.
  addEventListener('resize', () => { if (root.dataset.mode === 'desktop' || shape().name !== drawnFor) draw(); });


  // ---- Another window may have changed the ticks ----

  // Not while a mouse button or finger is down, and a moment later when the window gets the focus: the click that
  // brings a window to the front is meant for what it shows, so it has to be handled before the boxes change.
  let pressed = false, waiting = false;
  function refresh() {
    waiting = pressed;
    if (pressed) return;
    const now = store.ticks(game.id);
    if (JSON.stringify(now) === JSON.stringify(ticks)) return;
    ticks = now;
    draw();
  }
  const refreshSoon = () => setTimeout(refresh, 250);
  addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { pressed = false; if (waiting) refreshSoon(); }, true);
  addEventListener('focus', refreshSoon);
  addEventListener('storage', refresh);
  addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSoon(); });

  draw();
})();
