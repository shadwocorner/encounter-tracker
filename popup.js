// When the popup with levels opens and closes. What it says comes from page.js, where it stands from layout.js.
(() => {
  const PAUSE = 150;     // before it opens, so that crossing the list with the mouse opens nothing

  // `fill` gives the popup for a line of the list, or null if there are no levels for it.
  Tracker.createPopup = (list, fill) => {
    let line = null, by = '', popup = null;     // the line it is about, what chose that line (mouse, finger or keys), and the popup if it is open
    let timer = 0, mouse = {}, last = 'mouse';     // `last` is what the page was last used with
    const lineOfName = e => e.closest('.name')?.parentElement ?? null;

    function remove() { clearTimeout(timer); popup?.remove(); popup = null; }
    function close() { remove(); line = null; }

    function open() {
      popup = fill(line);
      if (!popup) return;
      popup.classList.toggle('sheet', by === 'finger');
      document.body.append(popup);
      place();
    }

    function place() {
      if (!popup || by === 'finger') return;     // for a finger it is at the bottom of the screen, see style.css
      const row = line.getBoundingClientRect();
      const { left, top } = Tracker.place({ x: by === 'mouse' ? mouse.x : row.left, row, width: popup.offsetWidth, height: popup.offsetHeight,
        windowWidth: document.documentElement.clientWidth, windowHeight: innerHeight });
      popup.style.left = left + 'px';
      popup.style.top = top + 'px';
    }

    // Mouse: on the name only. A tap also sends mouse events, but its pointer events say that it was a finger.
    list.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || (e.clientX === mouse.x && e.clientY === mouse.y)) return;     // only the list moved
      mouse = { x: e.clientX, y: e.clientY };
      const over = lineOfName(e.target);
      if (over === line) { if (by === 'mouse') place(); return; }
      close();
      line = over;
      by = 'mouse';
      if (line) timer = setTimeout(open, PAUSE);
    });
    list.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !(popup && by === 'keys')) close(); });

    // Finger: a tap on a name opens it; a second tap there, or a tap or click anywhere else, closes it.
    addEventListener('pointerdown', e => { last = e.pointerType === 'mouse' ? 'mouse' : 'finger'; }, true);
    document.addEventListener('click', e => {
      if (last !== 'finger') { if (popup && by === 'finger') close(); return; }
      const tapped = lineOfName(e.target), again = popup && tapped === line;
      close();
      if (!tapped || again) return;
      line = tapped;
      by = 'finger';
      open();
    });

    // Keyboard: while a box is selected that was reached with the Tab key. Other keys do not count: after Alt+Tab or
    // Ctrl+Tab the box that was last clicked gets the focus again, and then nobody asked for its levels.
    addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.ctrlKey) last = 'keys';
      if (e.key !== 'Escape') return;
      last = '';     // it stays away until the next Tab,
      if (by === 'mouse') remove(); else close();     // or until the mouse has left the name
    }, true);
    list.addEventListener('focusin', e => {
      if (last !== 'keys' || !e.target.matches('.tick')) return;
      close();
      line = e.target.closest('.line');
      by = 'keys';
      open();
    });
    list.addEventListener('focusout', () => { if (popup && by === 'keys') close(); });

    // Going to a box with the keyboard can make the page scroll, so then it goes along.
    addEventListener('scroll', () => { if (popup && by !== 'mouse') place(); else close(); });
    addEventListener('resize', place);

    return { close };
  };
})();
