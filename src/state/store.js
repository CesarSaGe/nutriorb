import { dayTypeFor } from '../config.js';
import { addTotals, emptyTotals } from '../engine/solver.js';

const KEY = 'nutriorb:v1';
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.date === todayKey()) return raw;
  } catch { /* almacenamiento no disponible */ }
  return { date: todayKey(), dayType: dayTypeFor(), meals: [] };
}

export const state = load();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignorar */ }
  listeners.forEach((fn) => fn(state));
}

export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function setDayType(type) { state.dayType = type; persist(); }

export function addMeal(meal) {
  state.meals.push({ id: Date.now().toString(36), ts: Date.now(), ...meal });
  persist();
}

export function removeMeal(id) {
  state.meals = state.meals.filter((m) => m.id !== id);
  persist();
}

export function resetDay() { state.meals = []; persist(); }

export function consumed() {
  return state.meals.reduce((acc, m) => addTotals(acc, m.totals), emptyTotals());
}

export function loggedCounts() {
  const c = {};
  for (const m of state.meals) c[m.slot] = (c[m.slot] || 0) + 1;
  return c;
}
