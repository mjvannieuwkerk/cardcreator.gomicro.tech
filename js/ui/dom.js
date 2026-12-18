// Small DOM helpers shared by the UI panels.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function field(label, control, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

export function numberInput(value, { min, max, step = 0.1 } = {}, onInput) {
  return h('input', {
    type: 'number', value, min, max, step,
    onInput: (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) onInput(v);
    },
  });
}

export function textInput(value, onInput, props = {}) {
  return h('input', { type: 'text', value: value ?? '', ...props, onInput: (e) => onInput(e.target.value) });
}

export function selectInput(options, value, onChange, props = {}) {
  return h('select', { ...props, onChange: (e) => onChange(e.target.value) },
    options.map(([v, label]) => h('option', { value: v ?? '', selected: (v ?? '') === (value ?? '') }, label)));
}

export function checkbox(label, checked, onChange) {
  return h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onChange: (e) => onChange(e.target.checked) }),
    h('span', {}, label));
}

export function range(value, { min, max, step }, onInput, format = (v) => v) {
  const out = h('output', {}, format(value));
  const input = h('input', {
    type: 'range', min, max, step, value,
    onInput: (e) => {
      const v = parseFloat(e.target.value);
      out.textContent = format(v);
      onInput(v);
    },
  });
  return h('div', { class: 'range' }, input, out);
}

export function button(label, onClick, props = {}) {
  return h('button', { type: 'button', ...props, onClick }, label);
}

export function filePicker(label, { accept, multiple = false }, onFiles, props = {}) {
  const input = h('input', { type: 'file', accept, multiple, hidden: true, onChange: (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) onFiles(files);
  } });
  return h('span', {}, input, button(label, () => input.click(), props));
}

export function section(title, ...children) {
  return h('section', { class: 'panel-section' }, h('h3', {}, title), ...children);
}

let toastTimer;
export function toast(message, kind = 'info', ms = 5000) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
