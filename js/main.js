// App entry point: boot, top bar, drag-and-drop, status bar.

import { store, setProject, subscribe, update } from './store.js';
import { initFonts } from './fonts.js';
import { newProject, exportProject } from './project.js';
import { importFiles, openProject, applyPreset, loadProjectFonts } from './actions.js';
import { initSidebar } from './ui/sidebar.js';
import { initGrid, warningsByCard } from './ui/grid.js';
import { initEditor } from './ui/editor.js';
import { initHelp, openHelp } from './ui/help.js';
import { initLayoutPreview } from './ui/layoutpreview.js';
import { initHistoryUi } from './ui/versions.js';
import { resetHistory } from './history.js';
import { exportPdf, exportSvgZip } from './export.js';
import { cardSize } from './layout.js';
import { toast } from './ui/dom.js';

async function boot() {
  if (!window.jspdf || !window.svg2pdf || !window.opentype || !window.JSZip) {
    throw new Error('A library in ./vendor failed to load.');
  }
  await initFonts();

  initLayoutPreview(document.getElementById('layout-preview'));
  initSidebar(document.getElementById('sidebar'));
  initGrid(document.getElementById('grid'));
  initEditor(document.getElementById('editor'));
  initTopbar();
  initHelp();
  document.getElementById('btn-help')?.addEventListener('click', () => openHelp());
  initDragDrop();
  initStatus();
  initZoom();

  setProject(newProject('tichu'));
  initHistoryUi(document.getElementById('history-group'));
  resetHistory();
  document.body.classList.remove('loading');
}

function initTopbar() {
  document.getElementById('btn-new').addEventListener('click', () => {
    const type = document.getElementById('new-type').value;
    if (window.confirm('Start a new project? Unsaved changes are lost.')) {
      setProject(newProject(type));
      loadProjectFonts();
    }
  });
  const openInput = document.getElementById('open-input');
  document.getElementById('btn-open').addEventListener('click', () => openInput.click());
  openInput.addEventListener('change', async () => {
    const f = openInput.files[0];
    openInput.value = '';
    if (f) await openProject(f);
  });
  const saveBtn = document.getElementById('btn-save');
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      await exportProject(store.state);
      toast('Project exported: share the .cardproject.zip file; anyone can open it with Import project…');
    } catch (e) {
      toast(`Export failed: ${e.message}`, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  });
  const runExport = (fn, label, btn) => async () => {
    btn.disabled = true;
    const original = btn.textContent;
    try {
      await fn(store.state, (i, n) => { btn.textContent = `${label} ${i}/${n}`; });
      toast(`${label} exported`);
    } catch (e) {
      console.error(e);
      toast(`${label} export failed: ${e.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  };
  const pdfBtn = document.getElementById('btn-pdf');
  const svgBtn = document.getElementById('btn-svg');
  pdfBtn.addEventListener('click', runExport(exportPdf, 'PDF', pdfBtn));
  svgBtn.addEventListener('click', runExport(exportSvgZip, 'SVG', svgBtn));
}

function initDragDrop() {
  const overlay = document.getElementById('drop-overlay');
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    depth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) overlay.hidden = true;
  });
  window.addEventListener('dragover', (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    const files = [...e.dataTransfer.files];
    if (files.length) await importFiles(files);
  });
}

function initStatus() {
  const el = document.getElementById('status');
  subscribe((reason) => {
    if (reason !== 'warnings' && reason !== 'replace') return;
    const p = store.state;
    const { w, h } = cardSize(p);
    const n = [...warningsByCard.values()].reduce((s, list) => s + list.length, 0);
    el.textContent = `${p.cards.length} cards + back · ${w} × ${h} mm + ${p.export.bleed} mm bleed · ${p.deckType === 'tichu' ? 'Tichu' : 'Regular'} deck · ${n ? `${n} warning${n === 1 ? '' : 's'} (Export tab)` : 'no warnings'}`;
    el.classList.toggle('has-warnings', n > 0);
  });
}

function initZoom() {
  const input = document.getElementById('zoom');
  const apply = () => document.documentElement.style.setProperty('--tile-w', `${input.value}px`);
  input.addEventListener('input', apply);
  apply();
}

boot().catch((e) => {
  console.error(e);
  document.body.classList.remove('loading');
  document.getElementById('grid').innerHTML = `<p class="fatal">Could not start: ${e.message}<br>Serve this folder over http (see README), not as a file:// page.</p>`;
});

// Exposed for debugging in the console.
window.cardCreator = { store, update, applyPreset };
