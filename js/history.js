// Undo / redo and named versions.
//
// A snapshot is the project serialised without its image library (images are large
// and never change once imported), plus a shallow copy of the library map, so
// snapshots are small and cheap. Rapid edits within GROUP_MS (dragging a slider,
// typing a value, panning artwork) are grouped into one undo step.
//
// Versions are named snapshots (without images) for comparing setups. They are kept
// for the session and included when the project is exported.

import { store, onChange, restoreProject, setProject, emit, uid } from './store.js';

const GROUP_MS = 700;
const MAX_STEPS = 150;

let undoStack = [];
let redoStack = [];
let current = null;
let grouping = false;
let groupTimer = null;
let versions = [];

function capture(project) {
  const { assets, ...rest } = project;
  return { json: JSON.stringify(rest), assets: { ...assets } };
}

function sameAssets(a, b) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

function rebuild(snap, assets = snap.assets) {
  return { ...JSON.parse(snap.json), assets: { ...assets } };
}

function endGroup() {
  grouping = false;
  clearTimeout(groupTimer);
}

onChange((kind) => {
  if (!current) return;
  const next = capture(store.state);
  if (next.json === current.json && sameAssets(next.assets, current.assets)) return;
  if (kind === 'replace') endGroup();
  if (!grouping) {
    undoStack.push(current);
    if (undoStack.length > MAX_STEPS) undoStack.shift();
  }
  redoStack = [];
  current = next;
  if (kind === 'replace') {
    endGroup();
  } else {
    grouping = true;
    clearTimeout(groupTimer);
    groupTimer = setTimeout(() => { grouping = false; }, GROUP_MS);
  }
  emit('history');
});

// Start a fresh history (app start). Versions are kept unless told otherwise.
export function resetHistory({ clearVersions = false } = {}) {
  undoStack = [];
  redoStack = [];
  endGroup();
  current = capture(store.state);
  if (clearVersions) versions = [];
  emit('history');
}

export function canUndo() {
  return undoStack.length > 0;
}

export function canRedo() {
  return redoStack.length > 0;
}

export function undo() {
  if (!undoStack.length) return;
  endGroup();
  redoStack.push(current);
  current = undoStack.pop();
  restoreProject(rebuild(current));
  emit('history');
}

export function redo() {
  if (!redoStack.length) return;
  endGroup();
  undoStack.push(current);
  current = redoStack.pop();
  restoreProject(rebuild(current));
  emit('history');
}

// --- Versions -----------------------------------------------------------------

export function listVersions() {
  return versions;
}

export function saveVersion(name) {
  const { json } = capture(store.state);
  const v = { id: uid('v'), name: name?.trim() || `Version ${versions.length + 1}`, savedAt: new Date().toISOString(), json };
  versions.push(v);
  emit('history');
  return v;
}

export function overwriteVersion(id) {
  const v = versions.find((x) => x.id === id);
  if (!v) return;
  v.json = capture(store.state).json;
  v.savedAt = new Date().toISOString();
  emit('history');
}

// Switch to a version. Keeps the current image library; undoable.
export function restoreVersion(id) {
  const v = versions.find((x) => x.id === id);
  if (!v) return;
  setProject(rebuild({ json: v.json }, store.state.assets));
}

export function renameVersion(id, name) {
  const v = versions.find((x) => x.id === id);
  if (v && name.trim()) {
    v.name = name.trim();
    emit('history');
  }
}

export function deleteVersion(id) {
  versions = versions.filter((x) => x.id !== id);
  emit('history');
}

export function isCurrentVersion(id) {
  const v = versions.find((x) => x.id === id);
  return !!v && v.json === capture(store.state).json;
}

// For project export / import.
export function exportVersions() {
  return versions.map(({ id, name, savedAt, json }) => ({ id, name, savedAt, json }));
}

export function importVersions(list) {
  versions = Array.isArray(list) ? list.filter((v) => v && typeof v.json === 'string').map((v) => ({ ...v, id: v.id || uid('v') })) : [];
  emit('history');
}
