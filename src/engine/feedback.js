import { DAY_TYPES, SLOTS, SLOT_ORDER } from '../config.js';
import { FOODS } from '../data/foods.js';
import { solve, addTotals, portionLabel } from './solver.js';

const r0 = (n) => Math.round(n);

/**
 * Calcula las metas de UNA comida a partir de lo que falta del día.
 * Lo que ya registraste hoy se descuenta y el resto se reparte entre las
 * comidas que todavía no has hecho, según el peso de cada una (config.js).
 */
export function buildTargets(dayType, consumed, slot, logged = {}) {
  const D = DAY_TYPES[dayType];
  const rem = {
    k: Math.max(D.kcal - consumed.k, 0),
    p: Math.max(D.pGoal - consumed.p, 0),
    c: Math.max(D.c - consumed.c, 0),
    fGoal: Math.max(D.fGoal - consumed.f, 0),
    fHi: Math.max(D.fHi - consumed.f, 0),
  };

  let denom = 0;
  let pendingAfter = 0;
  for (const key of SLOT_ORDER) {
    const s = SLOTS[key];
    let count = Math.max(s.count - (logged[key] || 0), 0);
    if (key === slot) { count = Math.max(count, 1); pendingAfter += count - 1; } else pendingAfter += count;
    denom += s.share * count;
  }
  const ratio = SLOTS[slot].share / denom;

  const tk = rem.k * ratio;
  const tp = rem.p * ratio;
  const tc = rem.c * ratio;
  const tf = rem.fGoal * ratio;
  const fHi = Math.max(rem.fHi * ratio * 1.1 + 2, tf * 1.05);

  const T = {
    k: { t: tk, lo: tk * 0.95, hi: tk * 1.05 },
    p: { t: tp, lo: tp * 0.97, hi: tp * 1.3 },
    c: { t: tc, lo: tc * 0.9, hi: tc * 1.1 },
    f: { t: tf, lo: tf * 0.7, hi: fHi },
  };
  return { T, meta: { ratio, rem, D, slot, dayType, pendingAfter, exhausted: tk < 120 } };
}

const NAMES = { k: 'calorías', p: 'proteína', c: 'carbohidratos', f: 'grasas' };
const UNIT = { k: 'kcal', p: 'g', c: 'g', f: 'g' };

/** Evalúa el plato resultante y genera el feedback visual y los mensajes. */
export function evaluate(result, T, meta, consumed) {
  const tot = result.totals;
  const keys = ['k', 'p', 'c', 'f'];
  const state = {};
  const dev = {};
  for (const k of keys) {
    state[k] = tot[k] < T[k].lo ? 'low' : tot[k] > T[k].hi ? 'high' : 'ok';
    dev[k] = state[k] === 'low' ? tot[k] - T[k].lo : state[k] === 'high' ? tot[k] - T[k].hi : 0;
  }

  const rel = Math.max(
    ...keys.map((k) => (k === 'p' && state.p === 'high' ? 0 : Math.abs(dev[k]) / Math.max(T[k].t, 1))),
  );
  const status = rel === 0 ? 'ok' : rel < 0.08 ? 'close' : 'issue';

  const messages = [];
  const D = meta.D;

  if (meta.exhausted) {
    messages.push({ kind: 'warn', text: 'Ya cubriste casi toda la energía de hoy; esta comida se calcula con lo poco que te queda.' });
  }

  // Proteína
  if (state.p === 'low') {
    const gap = r0(T.p.t - tot.p);
    messages.push({
      kind: rel >= 0.08 ? 'bad' : 'warn',
      text: `Falta proteína: te faltan ~${gap} g para la meta de esta comida (${r0(tot.p)} de ${r0(T.p.t)} g).`,
    });
  } else {
    messages.push({ kind: 'good', text: `Proteína en meta: ${r0(tot.p)} g (objetivo ${r0(T.p.t)} g).` });
  }

  // Grasas
  const culprits = [...result.items]
    .filter((i) => i.macros.f >= 3)
    .sort((a, b) => b.macros.f - a.macros.f)
    .slice(0, 2);
  if (state.f === 'high') {
    const names = culprits.map((c) => `${c.food.name.toLowerCase()} (${r0(c.macros.f)} g)`).join(' y ');
    messages.push({
      kind: rel >= 0.08 ? 'bad' : 'warn',
      text: `Te estás pasando de grasas: +${r0(dev.f)} g sobre el límite de esta comida.${names ? ' Lo que más aporta: ' + names + '.' : ''}`,
    });
  } else if (state.f === 'low' && T.f.t > 8) {
    messages.push({ kind: 'warn', text: `Grasas algo bajas (${r0(tot.f)} g de ~${r0(T.f.t)} g). Un poco de aguacate o cacahuate ayuda.` });
  } else {
    messages.push({ kind: 'good', text: `Grasas bajo control: ${r0(tot.f)} g.` });
  }

  // Calorías
  if (state.k === 'high') messages.push({ kind: 'warn', text: `Te pasas ~${r0(dev.k)} kcal de lo que le toca a esta comida.` });
  else if (state.k === 'low') messages.push({ kind: 'warn', text: `Te faltan ~${r0(-dev.k)} kcal para cubrir esta comida.` });
  else messages.push({ kind: 'good', text: `Calorías en rango: ${r0(tot.k)} kcal.` });

  // Carbohidratos
  if (state.c === 'high') messages.push({ kind: 'warn', text: `Carbohidratos altos: +${r0(dev.c)} g.` });
  else if (state.c === 'low') messages.push({ kind: 'warn', text: `Carbohidratos bajos: te faltan ~${r0(-dev.c)} g${meta.dayType === 'entreno' ? ' (te servirán para entrenar).' : '.'}` });
  else messages.push({ kind: 'good', text: `Carbohidratos en rango: ${r0(tot.c)} g.` });

  // Proyección del día
  const projected = addTotals(consumed, tot);
  const lastMeal = meta.pendingAfter === 0;
  if (lastMeal) {
    if (projected.p < D.pMin) {
      messages.push({ kind: 'bad', text: `Con esta comida cierras el día en ${r0(projected.p)} g de proteína: no llegas al mínimo de ${D.pMin} g (faltan ${r0(D.pMin - projected.p)} g).` });
    }
    if (projected.f > D.fHi) {
      messages.push({ kind: 'bad', text: `Superas el máximo diario de grasas: ${r0(projected.f)} de ${D.fHi} g.` });
    }
    if (projected.k > D.kcalMax) {
      messages.push({ kind: 'warn', text: `El día cerraría en ${r0(projected.k)} kcal, por encima del rango (${D.kcalMin}-${D.kcalMax}).` });
    }
  } else {
    messages.push({ kind: 'info', text: `Con esta comida llevarías ${r0(projected.p)} de ${D.pGoal} g de proteína y ${r0(projected.k)} de ${D.kcal} kcal del día.` });
  }

  // Titular
  let headline;
  let sub;
  if (status === 'ok') {
    headline = 'Está bien: encaja en tus macros';
    sub = 'Las porciones cubren la meta de esta comida sin pasarte.';
  } else if (status === 'close') {
    headline = 'Casi perfecto';
    const worst = keys
      .filter((k) => state[k] !== 'ok' && !(k === 'p' && state.p === 'high'))
      .sort((a, b) => Math.abs(dev[b]) / T[b].t - Math.abs(dev[a]) / T[a].t)[0];
    const word = { k: 'calorías', p: 'proteína', c: 'carbohidratos', f: 'grasas' }[worst];
    sub = `Solo se desvía un poco en ${word}; puedes registrarlo así o afinarlo con las sugerencias.`;
  } else if (state.p === 'low') {
    headline = 'Falta proteína';
    sub = 'Con estos ingredientes no alcanzas la proteína de esta comida.';
  } else if (state.f === 'high') {
    headline = 'Demasiada grasa';
    sub = 'El plato se pasa de grasas aun ajustando las porciones.';
  } else if (state.k === 'high') {
    headline = 'Te pasas de calorías';
    sub = 'Incluso con las porciones mínimas, el plato rebasa lo que le toca.';
  } else if (state.k === 'low') {
    headline = 'Plato corto de energía';
    sub = 'Con lo que tienes no alcanzas las calorías de esta comida.';
  } else if (state.c !== 'ok') {
    headline = state.c === 'high' ? 'Carbohidratos altos' : 'Faltan carbohidratos';
    sub = 'Casi encaja; revisa las sugerencias para afinarlo.';
  } else {
    headline = 'Casi perfecto';
    sub = 'Hay pequeñas desviaciones que puedes afinar.';
  }

  return { status, headline, sub, state, dev, messages, projected, tot, T };
}

/** Sugiere ingredientes a agregar o quitar que mejoran el ajuste. */
export function suggest(selectedFoods, T, base, focus = null) {
  if (base.cost < 0.004) return [];
  const out = [];
  const selectedIds = new Set(selectedFoods.map((f) => f.id));

  for (const food of FOODS) {
    if (selectedIds.has(food.id)) continue;
    const r = solve([...selectedFoods, food], T);
    const item = r.items.find((i) => i.food.id === food.id);
    const bonus = focus === 'p' && food.cat === 'proteina' ? 1.6 : 1;
    out.push({ type: 'add', food, gain: (base.cost - r.cost) * bonus, label: portionLabel(item), totals: r.totals });
  }
  if (selectedFoods.length > 1) {
    for (const food of selectedFoods) {
      const r = solve(selectedFoods.filter((f) => f !== food), T);
      out.push({ type: 'remove', food, gain: base.cost - r.cost, totals: r.totals });
    }
  }
  const minGain = Math.max(0.004, base.cost * 0.25);
  return out
    .filter((s) => s.gain > minGain)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 3)
    .map((s) => ({
      ...s,
      text:
        s.type === 'add'
          ? `Agrega ${s.label} de ${s.food.name.toLowerCase()}`
          : `Quita ${s.food.name.toLowerCase()} de la mezcla`,
      detail: `Quedarías en ${r0(s.totals.p)} g proteína · ${r0(s.totals.f)} g grasa · ${r0(s.totals.k)} kcal`,
    }));
}

export { NAMES, UNIT };
