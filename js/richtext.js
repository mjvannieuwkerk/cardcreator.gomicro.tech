// Minimal rich text for rule cards.
//   **bold**   *italic*   ***both***
//   "- item" or "* item" → bullet list      "1. item" → numbered list
//   blank line → paragraph break
// Layout wraps words into a box and auto-shrinks the font size to fit.

import { advance } from './fonts.js';

export function parseRich(src = '') {
  const blocks = [];
  let gapBefore = false;
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      gapBefore = blocks.length > 0;
      continue;
    }
    let m;
    let block;
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) block = { kind: 'li', marker: '•', text: m[1] };
    else if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)$/))) block = { kind: 'li', marker: `${m[1]}.`, text: m[2] };
    else block = { kind: 'p', marker: null, text: line.trim() };
    block.gapBefore = gapBefore;
    block.runs = parseInline(block.text);
    blocks.push(block);
    gapBefore = false;
  }
  return blocks;
}

function parseInline(text) {
  const runs = [];
  let bold = false;
  let italic = false;
  let buf = '';
  const flush = () => {
    if (buf) runs.push({ text: buf, bold, italic });
    buf = '';
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && i + 1 < text.length) {
      buf += text[++i];
    } else if (text.startsWith('**', i)) {
      flush();
      bold = !bold;
      i++;
    } else if (text[i] === '*') {
      flush();
      italic = !italic;
    } else {
      buf += text[i];
    }
  }
  flush();
  return runs;
}

// Split runs into words, keeping style and whether a space precedes each word.
function words(runs) {
  const out = [];
  let space = false;
  for (const r of runs) {
    for (const part of r.text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        space = true;
        continue;
      }
      // Attach to the previous word when styles change mid-word (e.g. **Tichu**'s).
      out.push({ text: part, bold: r.bold, italic: r.italic, joined: !space && out.length > 0 });
      space = false;
    }
  }
  return out;
}

// fontFor({bold, italic}) → opentype font
export function layoutRich(blocks, fontFor, box, size, lineHeight) {
  const lh = size * lineHeight;
  const lines = [];
  let y = 0;
  let overflowX = false;

  for (const b of blocks) {
    if (b.gapBefore) y += lh * 0.5;
    const regular = fontFor({});
    const markerW = b.marker ? advance(regular, `${b.marker} `, size) : 0;
    const indent = b.marker ? Math.max(markerW, size * 1.1) : 0;
    const maxW = box.w - indent;
    const ws = words(b.runs);
    let line = { pieces: [], width: 0, marker: b.marker, indent };
    const push = () => {
      lines.push({ ...line, y });
      y += lh;
      line = { pieces: [], width: 0, marker: null, indent };
    };
    for (const w of ws) {
      const font = fontFor(w);
      const ww = advance(font, w.text, size);
      let gap = line.pieces.length && !w.joined ? advance(regular, ' ', size) : 0;
      if (gap && line.width + gap + ww > maxW) {
        push();
        gap = 0;
      }
      line.pieces.push({ text: w.text, font, x: line.width + gap });
      line.width += gap + ww;
      if (line.width > maxW + 1e-6) overflowX = true;
    }
    if (line.pieces.length || b.marker) push();
  }
  const height = lines.length ? y - lh + size : 0; // last line: only its glyph height
  return { lines, height, size, lineHeight: lh, fits: !overflowX && height <= box.h + 1e-6 };
}

export function fitRich(src, fontFor, box, maxSize, minSize, lineHeight) {
  const blocks = parseRich(src);
  let size = maxSize;
  let result = layoutRich(blocks, fontFor, box, size, lineHeight);
  while (!result.fits && size > minSize) {
    size = Math.max(minSize, size * 0.95);
    result = layoutRich(blocks, fontFor, box, size, lineHeight);
  }
  return { ...result, overflow: !result.fits };
}
