// Classic playing-card pip layouts, fixed per value.
// Coordinates are normalised to the pip area: x 0 = left column, 0.5 = centre,
// 1 = right column; y 0 = top row, 1 = bottom row. Pips below the middle are rotated 180°.

const L = 0, C = 0.5, R = 1;
const T3 = 1 / 3, T6 = 1 / 6;

export const PIP_LAYOUTS = {
  2: [[C, 0], [C, 1]],
  3: [[C, 0], [C, 0.5], [C, 1]],
  4: [[L, 0], [R, 0], [L, 1], [R, 1]],
  5: [[L, 0], [R, 0], [C, 0.5], [L, 1], [R, 1]],
  6: [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  7: [[L, 0], [R, 0], [C, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  8: [[L, 0], [R, 0], [C, 0.25], [L, 0.5], [R, 0.5], [C, 0.75], [L, 1], [R, 1]],
  9: [[L, 0], [R, 0], [L, T3], [R, T3], [C, 0.5], [L, 2 * T3], [R, 2 * T3], [L, 1], [R, 1]],
  10: [[L, 0], [R, 0], [C, T6], [L, T3], [R, T3], [L, 2 * T3], [R, 2 * T3], [C, 5 * T6], [L, 1], [R, 1]],
};

// Returns pip centres in mm: [{x, y, rotate}], plus the pip size actually used.
export function pipPositions(value, area, pipSize) {
  const layout = PIP_LAYOUTS[value];
  if (!layout) return { pips: [], size: pipSize };
  // Keep pips inside the area even when it is small.
  const size = Math.max(0.5, Math.min(pipSize, area.w / 2, area.h / 2.2));
  const x0 = area.x + size / 2;
  const y0 = area.y + size / 2;
  const sw = Math.max(0, area.w - size);
  const sh = Math.max(0, area.h - size);
  const pips = layout.map(([nx, ny]) => ({ x: x0 + nx * sw, y: y0 + ny * sh, rotate: ny > 0.5 + 1e-9 }));
  return { pips, size };
}
