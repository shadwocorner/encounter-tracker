// What is in a game's list. No page code in here, so it can be checked on its own.
(() => {
  const Tracker = window.Tracker = { games: [], problems: [] };
  const AREA_KINDS = ['route', 'town', 'place'];

  // Turns `true` into one row, and a list of words into one row per word.
  function extraRows(area, order, type, value) {
    const word = type === 'static' ? 'Static' : 'Gift';
    const labels = value === true ? [''] : value || [];
    return labels.map(label => ({
      id: `${area}/${type}` + (label && `/${label}`),
      type, kind: type, area, order,
      short: word + (label && ` (${label})`),
      label: `${area} ${type}` + (label && ` (${label})`),
    }));
  }

  Tracker.buildGame = list => {
    if (!list || !list.id || !list.name) throw new Error('A game list has no id or no name.');
    const fail = text => { throw new Error(`The list of ${list.name} was left out: ${text}`); };
    if (Tracker.games.some(g => g.id === list.id)) fail(`the id "${list.id}" is already taken.`);
    const groups = (list.groups || []).map(([name, hue]) => ({ name, hue }));
    const seen = new Set();
    const areas = (list.areas || []).map(({ name, group, kind, wild = true, static: statics, gift }, order) => {
      if (!name) fail(`area number ${order + 1} has no name.`);
      if (seen.has(name)) fail(`"${name}" is in it twice.`);
      seen.add(name);
      if (!groups.some(g => g.name === group)) fail(`"${name}" is in an unknown group, "${group}".`);
      if (!AREA_KINDS.includes(kind)) fail(`"${name}" has an unknown kind, "${kind}".`);
      const extras = [...extraRows(name, order, 'static', statics), ...extraRows(name, order, 'gift', gift)];
      if (!wild && !extras.length) fail(`"${name}" has nothing to tick.`);
      return { name, group, kind, order, extras, wild: wild ? { id: name, type: 'wild', kind, area: name, order, short: name, label: name } : null };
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
