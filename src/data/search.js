import { FOODS } from './foods.js';

/** Minúsculas y sin acentos, para comparar texto escrito por el usuario. */
export const norm = (s) =>
  String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const INDEX = FOODS.map((f) => ({
  food: f,
  keys: [f.id, f.name, ...(f.aliases || [])].map(norm),
}));

/** Busca un alimento por texto libre ("pollo", "tortillas", "atún"…). */
export function matchFood(text) {
  const q = norm(text);
  if (!q) return null;
  const exact = INDEX.find((e) => e.keys.includes(q));
  if (exact) return exact.food;
  const starts = INDEX.find((e) => e.keys.some((k) => k.startsWith(q) || q.startsWith(k)));
  if (starts) return starts.food;
  const incl = INDEX.find((e) => e.keys.some((k) => k.includes(q) || (k.length > 3 && q.includes(k))));
  return incl ? incl.food : null;
}

/** Convierte "pollo, arroz y aguacate" en { found: [foods], unknown: [textos] }. */
export function parseIngredients(input) {
  const parts = String(input)
    .split(/,|;|\n|\sy\s|\se\s/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const found = [];
  const unknown = [];
  for (const p of parts) {
    const f = matchFood(p);
    if (f) { if (!found.includes(f)) found.push(f); } else unknown.push(p);
  }
  return { found, unknown };
}

/** Sugerencias de autocompletado para el campo de texto. */
export function suggestFoods(text, limit = 5) {
  const q = norm(text);
  if (!q) return [];
  return INDEX.filter((e) => e.keys.some((k) => k.includes(q))).slice(0, limit).map((e) => e.food);
}
