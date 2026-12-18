// Tiny central store. `state` is the project (everything that gets saved);
// `ui` holds view-only state (selection, zoom) that is never saved.
//
// Event reasons used across the app:
//   'replace' – a whole new project was loaded / created (rebuild every panel)
//   'cards'   – card list structure changed (add / remove / reorder / type change)
//   'assets'  – image library or image assignments changed
//   'fonts'   – a font finished loading or was changed
//   'select'  – selection changed (ui only)
//   'change'  – any other value edit (only the preview re-renders)
//   'history' – undo/redo availability or the saved versions changed

const listeners = new Set();

export const store = {
  state: null,
  ui: { selectedId: null, zoom: 1, showBacks: false, busy: null },
};

// Change hooks (used by the undo history). `kind` is 'update' or 'replace'.
const changeHooks = new Set();
export function onChange(fn) {
  changeHooks.add(fn);
}
function changed(kind) {
  for (const fn of changeHooks) fn(kind);
}

function keepSelection(project) {
  const id = store.ui.selectedId;
  if (id !== 'back' && !project.cards.some((c) => c.id === id)) {
    store.ui.selectedId = project.cards[0]?.id ?? null;
  }
}

// Replace the whole project (new, import, preset switch, version restore). Undoable.
export function setProject(project) {
  store.state = project;
  keepSelection(project);
  changed('replace');
  emit('replace');
}

// Replace the project without touching the history (used by undo/redo itself).
export function restoreProject(project) {
  store.state = project;
  keepSelection(project);
  emit('replace');
}

export function update(mutator, reason = 'change') {
  mutator(store.state);
  changed('update');
  emit(reason);
}

export function select(id) {
  store.ui.selectedId = id;
  emit('select');
}

export function selectedCard() {
  return store.state?.cards.find((c) => c.id === store.ui.selectedId) ?? null;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit(reason) {
  for (const fn of listeners) fn(reason);
}

let idCounter = 0;
export function uid(prefix = 'id') {
  idCounter += 1;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
