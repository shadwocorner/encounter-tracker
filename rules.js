// What is in a game's list. No page code in here, so it can be checked on its own.
(() => {
  const Tracker = window.Tracker = { games: [], problems: [] };
  const AREA_KINDS = ['route', 'town', 'place'];

  // Turns `true` into one row, and a list of words into one row per word. The levels are then given per word.
  function extraRows(area, order, type, value, levels) {
    const word = type === 'static' ? 'Static' : 'Gift';
    const labels = value === true ? [''] : value || [];
    if (labels.length && value !== true && levels !== undefined && typeof levels !== 'object') throw new Error(`it has one level for all its ${type}s together; give one per word.`);
    const extra = value === true ? [] : Object.keys(levels ?? {}).filter(k => !labels.includes(k));
    if (levels !== undefined && !labels.length || extra.length) throw new Error(`it has levels for a ${type} that is not there.`);
    return labels.map(label => {
      const short = word + (label && ` (${label})`);
      return {
        id: `${area}/${type}` + (label && `/${label}`),
        type, kind: type, area, order, short,
        label: `${area} ${type}` + (label && ` (${label})`),
        levels: levelsOf(short, label ? levels?.[label] : levels),
      };
    });
  }

  // A level is a number or 'low-high'. One level becomes one line called `word`; an object has a line per name.
  function levelsOf(word, value, parts) {
    if (value === undefined && parts === undefined) return null;
    const read = lines => Object.entries(lines).map(([text, level]) => {
      const [, low, high = low] = /^(\d+)(?:-(\d+))?$/.exec(level) ?? [];
      if (!(low >= 1 && +low <= +high && high <= 100)) throw new Error(`it has a level that cannot be read, "${level}".`);
      return { text, low: +low, high: +high };
    });
    if (value === undefined) throw new Error('it has parts with levels, but no levels of its own.');
    return { lines: read(value !== null && typeof value === 'object' ? value : { [word]: value }), parts: read(parts ?? {}) };
  }

  // The rows of one area: its wild Pokémon, if there are any, and its statics and gifts.
  function rowsOf({ name, kind, wild = true, static: statics, gift, levels = {} }, order) {
    const { wild: own, parts, static: ofStatic, gift: ofGift, ...unknown } = levels;
    if (Object.keys(unknown).length) throw new Error(`it has levels of an unknown sort, "${Object.keys(unknown)[0]}".`);
    if (!wild && (own ?? parts) !== undefined) throw new Error('it has levels for wild Pokémon that are not there.');
    return {
      wild: wild ? { id: name, type: 'wild', kind, area: name, order, short: name, label: name, levels: levelsOf(name, own, parts) } : null,
      extras: [...extraRows(name, order, 'static', statics, ofStatic), ...extraRows(name, order, 'gift', gift, ofGift)],
    };
  }

  Tracker.buildGame = list => {
    if (!list || !list.id || !list.name) throw new Error('A game list has no id or no name.');
    const fail = text => { throw new Error(`The list of ${list.name} was left out: ${text}`); };
    if (Tracker.games.some(g => g.id === list.id)) fail(`the id "${list.id}" is already taken.`);
    const groups = (list.groups || []).map(([name, hue]) => ({ name, hue }));
    const seen = new Set();
    const areas = (list.areas || []).map((area, order) => {
      const { name, group, kind } = area;
      if (!name) fail(`area number ${order + 1} has no name.`);
      if (seen.has(name)) fail(`"${name}" is in it twice.`);
      seen.add(name);
      if (!groups.some(g => g.name === group)) fail(`"${name}" is in an unknown group, "${group}".`);
      if (!AREA_KINDS.includes(kind)) fail(`"${name}" has an unknown kind, "${kind}".`);
      let rows;
      try { rows = rowsOf(area, order); } catch (e) { fail(`"${name}": ${e.message}`); }
      if (!rows.wild && !rows.extras.length) fail(`"${name}" has nothing to tick.`);
      return { name, group, kind, order, ...rows };
    });
    if (!areas.length) fail('it has no areas.');
    return { id: list.id, name: list.name, groups, areas };
  };

  // A tick is 'met' or 'caught'; a row without one has not been encountered.
  Tracker.defaults = { game: '', view: 'game', show: 'all', gifts: true, statics: true };

  // Caught always means encountered too, so clearing "encountered" clears both.
  Tracker.nextMark = (mark, box) => box === 'met' ? (mark ? '' : 'met') : (mark === 'caught' ? 'met' : 'caught');

  Tracker.count = (game, ticks) => {
    const wild = game.areas.filter(a => a.wild).map(a => ticks[a.wild.id]);
    return { areas: wild.length, used: wild.filter(Boolean).length, caught: wild.filter(m => m === 'caught').length };
  };

  const HABITATS = [['route', 'Routes', 145], ['place', 'Caves, forests, other', 265], ['static', 'Statics', 25],
    ['town', 'Towns and cities', 85], ['gift', 'Gifts', 325]];
  const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true });

  // A name typed in full gives only that area; otherwise part of a name will do, and r7 stands for Route 7.
  function found(areas, query) {
    const plain = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
    const brief = s => plain(s).replace(/ /g, '').replace(/^route(?=\d)/, 'r');
    const text = plain(query), short = brief(query);
    if (!text) return areas;
    const exact = areas.filter(a => plain(a.name) === text || brief(a.name) === short);
    return exact.length ? exact : areas.filter(a => plain(a.name).includes(text) || brief(a.name).startsWith(short));
  }

  // Everything that has to be shown, in order. `kept` holds rows that stay although they no longer match.
  Tracker.groups = (game, { ticks, settings, query, kept }) => {
    const { view, show } = settings;
    const matches = { all: () => true, open: m => !m, notCaught: m => m === 'met', caught: m => m === 'caught' }[show];
    const visible = row => (row.type !== 'gift' || settings.gifts) && (row.type !== 'static' || settings.statics)
      && (matches(ticks[row.id]) || kept.has(row.id));
    const areas = found(game.areas, query);

    if (view === 'habitat') {
      const rows = areas.flatMap(a => [a.wild, ...a.extras]).filter(r => r && visible(r));
      return HABITATS.map(([kind, title, hue]) => {
        const own = rows.filter(r => r.kind === kind);
        if (kind === 'route') own.sort((a, b) => byName(a.label, b.label));
        return { title, hue, items: own.map(r => ({ name: r.label, hue, lines: [{ row: r, text: r.label, indent: false }] })) };
      }).filter(g => g.items.length);
    }

    const hueOf = name => game.groups.find(g => g.name === name).hue;
    const items = list => list.flatMap(a => {
      const extras = a.extras.filter(visible);
      if (!extras.length && !(a.wild && visible(a.wild))) return [];
      return [{ name: a.name, hue: hueOf(a.group), lines: [{ row: a.wild, text: a.name, indent: false },
        ...extras.map(r => ({ row: r, text: r.short, indent: true }))] }];
    });
    const groups = view === 'az'
      ? [{ title: null, hue: null, items: items([...areas].sort((a, b) => byName(a.name, b.name))) }]
      : game.groups.map(g => ({ title: g.name, hue: g.hue, items: items(areas.filter(a => a.group === g.name)) }));
    return groups.filter(g => g.items.length);
  };

  // Every file in games/ calls this once. A mistake in one list must not stop the others.
  window.addGame = list => {
    try { Tracker.games.push(Tracker.buildGame(list)); } catch (e) {
      const name = list?.name ?? '';
      Tracker.problems.push(e.message.includes(name) ? e.message : `The list of ${name} was left out: ${e.message}`);
    }
  };
})();
