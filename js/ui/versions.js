// Top-bar Undo / Redo buttons, keyboard shortcuts, and the Versions menu.

import { subscribe } from '../store.js';
import { h, button, toast } from './dom.js';
import {
  undo, redo, canUndo, canRedo, listVersions, saveVersion, restoreVersion, overwriteVersion,
  renameVersion, deleteVersion, isCurrentVersion,
} from '../history.js';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

let undoBtn;
let redoBtn;
let menu;
let menuBtn;
let listBox;

export function initHistoryUi(container) {
  undoBtn = button('Undo', () => undo(), { title: `Undo (${MOD}Z)`, class: 'icon-btn' });
  redoBtn = button('Redo', () => redo(), { title: `Redo (${isMac ? '⌘⇧Z' : 'Ctrl+Y'})`, class: 'icon-btn' });
  menuBtn = button('Versions ▾', () => toggleMenu(), { title: 'Save named versions of your setup to compare them', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  const nameInput = h('input', { type: 'text', placeholder: 'Name, e.g. "Big pips"', 'aria-label': 'Version name' });
  const save = () => {
    const v = saveVersion(nameInput.value);
    nameInput.value = '';
    toast(`Saved "${v.name}"`);
  };
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  listBox = h('div', { class: 'versions-list' });
  menu = h('div', { class: 'versions-menu', hidden: true, role: 'dialog', 'aria-label': 'Versions' },
    h('p', { class: 'muted small-text' }, 'Save the current setup (layout, fonts, cards, settings) under a name, then click a version to switch and compare. Switching can be undone. Images stay as they are. Versions are included when you export the project.'),
    h('div', { class: 'slot-row' }, nameInput, button('Save current', save, { class: 'primary small' })),
    listBox);
  const wrap = h('div', { class: 'versions-wrap' }, menuBtn, menu);
  container.append(undoBtn, redoBtn, wrap);

  document.addEventListener('mousedown', (e) => {
    if (!menu.hidden && !wrap.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', onKey);
  subscribe((reason) => {
    if (reason === 'history' || reason === 'replace') refresh();
  });
  refresh();
}

function onKey(e) {
  if (e.key === 'Escape' && !menu.hidden) {
    closeMenu();
    return;
  }
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (!mod || e.altKey) return;
  const k = e.key.toLowerCase();
  const isUndo = k === 'z' && !e.shiftKey;
  const isRedo = (k === 'z' && e.shiftKey) || (!isMac && k === 'y');
  if (!isUndo && !isRedo) return;
  // Inside a text field, keep the browser's own text undo.
  const t = e.target;
  const texty = t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|url|email|)$/i.test(t.type));
  if (texty) return;
  e.preventDefault();
  if (isUndo) undo();
  else redo();
}

function toggleMenu() {
  if (menu.hidden) {
    menu.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    refresh();
    menu.querySelector('input')?.focus();
  } else closeMenu();
}

function closeMenu() {
  menu.hidden = true;
  menuBtn.setAttribute('aria-expanded', 'false');
}

function refresh() {
  undoBtn.disabled = !canUndo();
  redoBtn.disabled = !canRedo();
  const versions = listVersions();
  menuBtn.textContent = versions.length ? `Versions (${versions.length}) ▾` : 'Versions ▾';
  if (menu.hidden) return;
  listBox.replaceChildren(...(versions.length ? versions.map(versionRow) : [h('p', { class: 'muted small-text' }, 'No versions yet.')]));
}

function versionRow(v) {
  const active = isCurrentVersion(v.id);
  const time = new Date(v.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const name = h('button', {
    type: 'button', class: `version-name ${active ? 'active' : ''}`, title: active ? 'This is the current setup' : 'Switch to this version',
    onClick: () => { restoreVersion(v.id); toast(`Switched to "${v.name}" (Undo to go back)`); },
  }, active ? '● ' : '', v.name, h('span', { class: 'muted small-text' }, ` ${time}`));
  return h('div', { class: 'version-row' },
    name,
    button('Update', () => { overwriteVersion(v.id); toast(`"${v.name}" now holds the current setup`); }, { class: 'small', title: 'Replace this version with the current setup' }),
    button('Rename', () => {
      const input = h('input', { type: 'text', value: v.name, 'aria-label': 'New name' });
      const done = () => renameVersion(v.id, input.value);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') refresh(); });
      input.addEventListener('blur', done);
      name.replaceWith(input);
      input.focus();
      input.select();
    }, { class: 'small' }),
    button('Delete', () => deleteVersion(v.id), { class: 'small danger' }));
}
