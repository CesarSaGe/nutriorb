/**
 * Configuración central del plan nutricional.
 * Todo lo que quieras ajustar (metas, días de entreno, reparto por comida)
 * se cambia aquí y el resto de la app se recalcula solo.
 */

export const PROFILE = {
  edad: 21,
  estaturaM: 1.88,
  pesoKg: 79,
  objetivo: 'Recomposición corporal',
  promedioSemanalKcal: 2860,
};

/**
 * Metas por tipo de día.
 *  kcal / kcalMin / kcalMax : calorías objetivo y rango aceptado
 *  pMin  : proteína mínima (g)            pGoal : proteína meta (g)
 *  c     : carbohidratos objetivo (g)
 *  fLo / fHi : rango de grasas (g)        fGoal : grasa objetivo (g)
 */
export const DAY_TYPES = {
  entreno: {
    label: 'Entreno',
    icon: '🏋️',
    kcal: 2960, kcalMin: 2900, kcalMax: 3000,
    pMin: 170, pGoal: 180,
    c: 360,
    fLo: 80, fHi: 95, fGoal: 88,
  },
  descanso: {
    label: 'Descanso',
    icon: '🛌',
    kcal: 2600, kcalMin: 2550, kcalMax: 2650,
    pMin: 170, pGoal: 180,
    c: 275,
    fLo: 85, fHi: 90, fGoal: 88,
  },
};

/** Tipo de día por día de la semana (0 = domingo … 6 = sábado). */
export const WEEK_PLAN = ['descanso', 'entreno', 'entreno', 'entreno', 'entreno', 'entreno', 'descanso'];
export const WEEK_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/**
 * Reparto del día entre comidas (la suma de share × count debe ser 1).
 * Las colaciones se pueden registrar hasta `count` veces al día.
 */
export const SLOTS = {
  desayuno: { label: 'Desayuno', icon: '🌅', share: 0.24, count: 1 },
  comida:   { label: 'Comida',   icon: '🍽️', share: 0.32, count: 1 },
  cena:     { label: 'Cena',     icon: '🌙', share: 0.24, count: 1 },
  snack:    { label: 'Colación', icon: '🥜', share: 0.10, count: 2 },
};
export const SLOT_ORDER = ['desayuno', 'comida', 'cena', 'snack'];

/** Ingredientes sugeridos por comida (botón «Usar mis básicos»). */
export const BASICS = {
  desayuno: ['avena', 'huevo', 'yogurt', 'cacahuate'],
  comida: ['pollo', 'arroz', 'frijol', 'nopales', 'aguacate'],
  cena: ['res', 'tortilla', 'nopales', 'aguacate'],
  snack: ['yogurt', 'cacahuate', 'atun', 'tortilla'],
};

export const weeklyAverage = () =>
  WEEK_PLAN.reduce((sum, t) => sum + DAY_TYPES[t].kcal, 0) / WEEK_PLAN.length;

export const dayTypeFor = (date = new Date()) => WEEK_PLAN[date.getDay()];
