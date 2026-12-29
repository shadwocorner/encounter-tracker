// How the list is spread over the screen. Only numbers here; page.js does the drawing.
(() => {
  const GROUP_GAP = 8, COLUMN_GAP = 10, PAGE_EDGE = 12;     // the same as in style.css
  const TALLEST = 30, LOWEST = 21, SCROLLING = 27, FINGER = 45;     // row heights
  // The narrowest column that shows every name in full. Habitat has longer names; finger-sized boxes take 16 more.
  const NARROWEST = { game: 246, az: 246, habitat: 282 }, FINGER_EXTRA = 16;

  Tracker.mode = ({ width, coarse, shortSide }) =>
    width <= 640 || (coarse && shortSide <= 500) ? 'phone' : coarse ? 'touch' : 'desktop';

  // Fills columns from left to right. A group moves to the next column rather than being split,
  // unless it is taller than a whole column, or `cut` allows it and at least 4 rows still fit.
  Tracker.pack = (groups, height, rowHeight, cut) => {
    const columns = [[]];
    let y = 0;     // how far the last column is filled
    const nextColumn = () => { columns.push([]); y = 0; };
    for (const group of groups) {
      const tall = rowHeight * (1 + group.items.reduce((sum, item) => sum + item.lines.length, 0));
      let top = y ? y + GROUP_GAP : 0;
      const room = Math.floor((height - top) / rowHeight) - 1;
      if (y && top + tall > height && !(cut && room >= 4)) { nextColumn(); top = 0; }
      let part = null;
      group.items.forEach((item, i) => {
        const itemHeight = item.lines.length * rowHeight;
        if (part && top + itemHeight > height) { nextColumn(); top = 0; part = null; }
        if (!part) {
          part = { group, items: [], continued: i > 0 };
          columns.at(-1).push(part);
          top += rowHeight;
        }
        part.items.push(item);
        y = top += itemHeight;
      });
    }
    return columns;
  };

  Tracker.fit = (groups, { mode, view, width, height }) => {
    if (mode === 'phone') return { rowHeight: FINGER, columns: Tracker.pack(groups, Infinity, FINGER, false) };
    const narrowest = NARROWEST[view] + (mode === 'touch' ? FINGER_EXTRA : 0);
    const most = Math.max(1, Math.floor((width - 2 * PAGE_EDGE + COLUMN_GAP) / (narrowest + COLUMN_GAP)));
    if (mode === 'desktop') {
      // Whole groups matter more than tall rows.
      for (const cut of [false, true]) for (let rowHeight = TALLEST; rowHeight >= LOWEST; rowHeight--) {
        const columns = Tracker.pack(groups, height, rowHeight, cut);
        if (columns.length <= most) return { rowHeight, columns };
      }
    }
    // It cannot all be on the screen: share it out evenly and let the page scroll.
    const rowHeight = mode === 'touch' ? FINGER : SCROLLING;
    for (let tall = Math.max(height, 0); ; tall += 20) {
      const columns = Tracker.pack(groups, tall, rowHeight, false);
      if (columns.length <= most) return { rowHeight, columns };
    }
  };

  // Where the popup with levels stands: right of the mouse (x) and just below its row, or just above it if there is no
  // room below. Only in a very low window it stands beside the row. As long as its row is in the window it is too, and it
  // covers that row only if the window is so small that it fits on no side of it.
  Tracker.place = ({ x, row, width, height, windowWidth, windowHeight }) => {
    const EDGE = 6, GAP = 4, FROM_MOUSE = 12;
    const inside = (at, size, room) => Math.max(EDGE, Math.min(at, room - EDGE - size));
    const left = inside(x + FROM_MOUSE, width, windowWidth);
    if (row.bottom + GAP + height <= windowHeight - EDGE) return { left, top: row.bottom + GAP };
    if (row.top - GAP - height >= EDGE) return { left, top: row.top - GAP - height };
    const right = row.right + EDGE;
    return { left: inside(right + width <= windowWidth - EDGE ? right : row.left - EDGE - width, width, windowWidth), top: inside(row.top, height, windowHeight) };
  };

  // The heading of one part of a group. The A-Z list has no title of its own, so its parts get their first and last letter.
  Tracker.partTitle = ({ group, items }) => {
    if (group.title !== null) return group.title;
    if (items.length === group.items.length) return 'All areas';
    return [...new Set([items[0].name[0], items.at(-1).name[0]])].join('–');
  };
})();
