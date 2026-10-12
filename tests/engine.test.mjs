import test from 'node:test';
import assert from 'node:assert/strict';
import { FOODS_BY_ID } from '../src/data/foods.js';
import { solve, emptyTotals } from '../src/engine/solver.js';
import { buildTargets, evaluate, suggest } from '../src/engine/feedback.js';
import { weeklyAverage } from '../src/config.js';
import { parseIngredients } from '../src/data/search.js';

const pick = (...ids) => ids.map((id) => FOODS_BY_ID[id]);
const fresh = emptyTotals();

test('el promedio semanal ronda 2,860 kcal', () => {
  assert.ok(Math.abs(weeklyAverage() - 2860) < 10);
});

test('comida completa en día de entreno: encaja y llega a la proteína', () => {
  const { T, meta } = buildTargets('entreno', fresh, 'comida', {});
  const r = solve(pick('pollo', 'arroz', 'frijol', 'nopales', 'aguacate'), T);
  const fb = evaluate(r, T, meta, fresh);
  assert.ok(r.totals.p >= T.p.lo, `proteína ${r.totals.p} < ${T.p.lo}`);
  assert.ok(['ok', 'close'].includes(fb.status), `status ${fb.status}`);
});

test('solo carbohidratos y grasa: avisa que falta proteína', () => {
  const { T, meta } = buildTargets('entreno', fresh, 'comida', {});
  const r = solve(pick('arroz', 'aguacate', 'tortilla'), T);
  const fb = evaluate(r, T, meta, fresh);
  assert.equal(fb.state.p, 'low');
  assert.match(fb.headline, /proteína/i);
});

test('mucha grasa disponible: avisa de exceso de grasas', () => {
  const { T, meta } = buildTargets('descanso', fresh, 'cena', {});
  const r = solve(pick('cacahuate', 'aguacate', 'panela', 'res'), T);
  const fb = evaluate(r, T, meta, fresh);
  assert.ok(fb.state.f === 'high' || fb.status !== 'ok');
});

test('las porciones respetan los pasos y las piezas enteras', () => {
  const { T } = buildTargets('entreno', fresh, 'desayuno', {});
  const r = solve(pick('avena', 'huevo', 'yogurt', 'cacahuate'), T);
  for (const it of r.items) {
    assert.ok(Number.isInteger(it.units));
    assert.equal(it.grams % it.food.stepG, 0);
    assert.ok(it.units >= it.food.minU && it.units <= it.food.maxU);
  }
});

test('lo ya registrado se descuenta de la meta de la comida', () => {
  const a = buildTargets('entreno', fresh, 'cena', {});
  const b = buildTargets('entreno', { k: 1500, p: 90, c: 180, f: 40 }, 'cena', { desayuno: 1, comida: 1 });
  assert.ok(b.T.k.t < a.T.k.t * 2);
  assert.ok(b.meta.rem.k < a.meta.rem.k);
});

test('sugerencias: si falta proteína propone agregar una fuente', () => {
  const { T } = buildTargets('entreno', fresh, 'comida', {});
  const sel = pick('arroz', 'aguacate');
  const base = solve(sel, T);
  const s = suggest(sel, T, base);
  assert.ok(s.length > 0);
  assert.ok(s.some((x) => x.type === 'add'));
});

test('búsqueda de texto libre reconoce sinónimos y acentos', () => {
  const { found, unknown } = parseIngredients('Pollo, atún y TORTILLAS, xyz');
  assert.deepEqual(found.map((f) => f.id), ['pollo', 'atun', 'tortilla']);
  assert.deepEqual(unknown, ['xyz']);
});
