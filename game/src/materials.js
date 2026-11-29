// Tumbleworks materials and tools: every thing the player can place, and what it costs
// the build in weight and strength. Colours are the material's identity on screen.
export const MATERIALS = {
  beam:   { label: 'Beam',   glyph: '╱', key: '1', width: 7,  strength: 0.10,  color: '#e8a33d', dark: '#8a5c14', price: 1 },
  plank:  { label: 'Plank',  glyph: '▬', key: '2', width: 12, strength: 0.06,  color: '#c98f4e', dark: '#7a4f1e', price: 2 },
  rope:   { label: 'Rope',   glyph: '〰', key: '3', width: 2,  strength: 0.16,  color: '#d8cdb2', dark: '#8f8468', price: 1 },
  box:    { label: 'Box',    glyph: '▣', key: '4', width: 6,  strength: 0.08,  color: '#7fb069', dark: '#3f6b2f', price: 3 },
  wheel:  { label: 'Wheel',  glyph: '◉', key: '5', width: 5,  strength: 0.9,   color: '#4e9fd8', dark: '#1f5a8a', price: 3 },
  ball:   { label: 'Ball',   glyph: '●', key: '6', width: 0,  strength: 0,     color: '#e86a6a', dark: '#8a2f2f', price: 2 },
  anchor: { label: 'Anchor', glyph: '⚓', key: '7', width: 6,  strength: 0.02,  color: '#b8bec9', dark: '#5d6675', price: 1 },
  grab:   { label: 'Grab',   glyph: '✋', key: '8', width: 0,  strength: 0,     color: '#e8e8e8', dark: '#888888', price: 0 },
  bomb:   { label: 'Bomb',   glyph: '💥', key: '9', width: 0,  strength: 0,     color: '#ff5d5d', dark: '#8a1f1f', price: 0 },
  erase:  { label: 'Erase',  glyph: '⌫', key: '0', width: 0,  strength: 0,     color: '#9aa3b2', dark: '#5d6675', price: 0 },
};

export const TOOL_ORDER = ['beam', 'plank', 'rope', 'box', 'wheel', 'ball', 'anchor', 'grab', 'bomb', 'erase'];

// A seeded generator so the staged screenshot scenes build the same way every load.
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How hot a beam looks: 0 = relaxed material colour, 1 = about to snap, bright red.
export function strainColor(material, strain, strength) {
  if (strength <= 0) return material.color;
  const hot = Math.min(1, strain / strength);
  if (hot < 0.45) return material.color;
  if (hot < 0.75) return '#f07f2e';
  return '#ff3b30';
}
