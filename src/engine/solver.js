/**
 * Motor de porciones.
 *
 * Dado un conjunto de ingredientes disponibles y las metas de una comida,
 * busca las cantidades (en gramos crudos / piezas enteras) que mejor encajan.
 * Es una búsqueda local discreta: cada ingrediente se mueve en pasos realistas
 * (10 g, 50 g, 1 huevo, 1 tortilla…) y se penaliza solo lo que sale de la banda
 * aceptada para cada macro (más fuerte si falta proteína o sobran grasas).
 */

export const macrosFor = (food, units) => {
  const m = (units * food.stepG) / 100;
  return { k: food.per100.k * m, p: food.per100.p * m, c: food.per100.c * m, f: food.per100.f * m };
};

export const emptyTotals = () => ({ k: 0, p: 0, c: 0, f: 0 });

export const addTotals = (a, b) => ({ k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f });

const KEYS = ['k', 'p', 'c', 'f'];

// Penalización cuando el valor queda por debajo / por encima de su banda.
const W_LOW = { k: 1.0, p: 3.0, c: 1.0, f: 0.6 };
const W_HIGH = { k: 1.0, p: 0.7, c: 1.0, f: 1.8 };

function costOf(tot, T) {
  let s = 0;
  for (const key of KEYS) {
    const b = T[key];
    const scale = Math.max(b.t, 1);
    let d = 0;
    if (tot[key] < b.lo) d = tot[key] - b.lo;
    else if (tot[key] > b.hi) d = tot[key] - b.hi;
    if (d !== 0) s += (d < 0 ? W_LOW[key] : W_HIGH[key]) * (d / scale) ** 2;
    // Desempate suave: preferir lo más cercano al objetivo dentro de la banda.
    s += 0.02 * ((tot[key] - b.t) / scale) ** 2;
  }
  return s;
}

/**
 * @param {Array} foods  alimentos seleccionados (objetos de foods.js)
 * @param {Object} T     metas { k,p,c,f : { t, lo, hi } }
 */
export function solve(foods, T) {
  if (!foods.length) return null;
  const per = foods.map((f) => macrosFor(f, 1));
  const n = foods.length;

  const totalsOf = (u) => {
    const t = emptyTotals();
    for (let i = 0; i < n; i++) {
      t.k += per[i].k * u[i]; t.p += per[i].p * u[i]; t.c += per[i].c * u[i]; t.f += per[i].f * u[i];
    }
    return t;
  };
  const clamp = (i, v) => Math.max(foods[i].minU, Math.min(foods[i].maxU, v));
  const evaluate = (u) => costOf(totalsOf(u), T);

  const baseU = foods.map((f) => f.defU);
  const baseK = totalsOf(baseU).k || 1;
  const s0 = T.k.t / baseK;

  let best = null;
  let bestCost = Infinity;

  for (const scale of [s0, s0 * 0.7, s0 * 1.3, 1]) {
    let u = foods.map((f, i) => clamp(i, Math.round(f.defU * scale)));
    let cur = evaluate(u);
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 300) {
      improved = false;
      // Movimientos individuales
      for (let i = 0; i < n; i++) {
        for (const step of [8, 4, 2, 1]) {
          for (const dir of [1, -1]) {
            const nv = clamp(i, u[i] + dir * step);
            if (nv === u[i]) continue;
            const old = u[i];
            u[i] = nv;
            const c2 = evaluate(u);
            if (c2 < cur - 1e-9) { cur = c2; improved = true; } else u[i] = old;
          }
        }
      }
      // Movimientos por pares (subir uno y bajar otro)
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          for (const step of [2, 1]) {
            const ni = clamp(i, u[i] + step);
            const nj = clamp(j, u[j] - step);
            if (ni === u[i] || nj === u[j]) continue;
            const oi = u[i]; const oj = u[j];
            u[i] = ni; u[j] = nj;
            const c2 = evaluate(u);
            if (c2 < cur - 1e-9) { cur = c2; improved = true; } else { u[i] = oi; u[j] = oj; }
          }
        }
      }
    }
    if (cur < bestCost) { bestCost = cur; best = u.slice(); }
  }

  const items = foods.map((food, i) => ({
    food,
    units: best[i],
    grams: best[i] * food.stepG,
    macros: macrosFor(food, best[i]),
  }));
  return { items, totals: totalsOf(best), cost: bestCost };
}

/** Texto de porción: "3 huevos (150 g)" o "180 g". */
export function portionLabel(item) {
  const { food, units, grams } = item;
  if (food.unit) {
    const word = units === 1 ? food.unit.label : food.unit.plural;
    return `${units} ${word} · ${grams} g`;
  }
  return `${grams} g`;
}
