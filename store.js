// Saving ticks and settings in the browser. The page may be open in two windows, so every
// change reads what is saved now and alters one row, never the whole set.
Tracker.createStore = getStorage => {
  const SETTINGS = 'encounter-tracker/settings', ticksKey = gameId => 'encounter-tracker/ticks/' + gameId;
  const VALID = {
    game: v => typeof v === 'string',
    view: v => ['game', 'habitat', 'az'].includes(v),
    show: v => ['all', 'open', 'notCaught', 'caught'].includes(v),
    gifts: v => typeof v === 'boolean',
    statics: v => typeof v === 'boolean',
  };
  const copy = {};       // what was last read or written, used once the browser refuses
  let working = true;

  function use(action) {
    if (!working) return;
    try { action(getStorage()); } catch { working = false; }
  }
  // Text that is missing or damaged counts as nothing saved.
  function read(key) {
    use(storage => { copy[key] = storage.getItem(key); });
    try {
      const value = JSON.parse(copy[key] ?? '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function write(key, value) {
    copy[key] = JSON.stringify(value);
    use(storage => storage.setItem(key, copy[key]));
  }

  const store = {
    works: () => working,
    ticks: gameId => Object.fromEntries(Object.entries(read(ticksKey(gameId))).filter(([, mark]) => mark === 'met' || mark === 'caught')),
    setMark(gameId, rowId, mark) {
      const ticks = store.ticks(gameId);
      if (mark) ticks[rowId] = mark; else delete ticks[rowId];
      write(ticksKey(gameId), ticks);
      return ticks;
    },
    clearTicks: gameId => write(ticksKey(gameId), {}),
    settings() {
      const saved = read(SETTINGS), settings = { ...Tracker.defaults };
      for (const name in VALID) if (VALID[name](saved[name])) settings[name] = saved[name];
      return settings;
    },
    saveSettings: settings => write(SETTINGS, settings),
  };
  return store;
};
