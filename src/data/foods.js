/**
 * Base de datos de alimentos (valores aproximados por 100 g CRUDOS, tipo USDA).
 * Los alimentos con `unit` se calculan por pieza (huevo, tortilla, lata, rebanada…)
 * pero siempre se muestran también en gramos.
 *
 * min / max / def están en gramos, salvo los alimentos con `unit` (en piezas).
 */
export const CATS = {
  proteina: { label: 'Proteínas', icon: '🥩' },
  carbo: { label: 'Carbohidratos', icon: '🌾' },
  grasa: { label: 'Grasas', icon: '🥑' },
  veg: { label: 'Verduras, lácteos y fruta', icon: '🥬' },
};

const RAW = [
  // ---- Proteínas
  { id: 'pollo', name: 'Pechuga de pollo', icon: '🍗', cat: 'proteina', per100: { k: 120, p: 22.5, c: 0, f: 2.6 }, step: 10, min: 80, max: 300, def: 180, aliases: ['pollo', 'pechuga', 'pechuga de pollo'] },
  { id: 'res', name: 'Carne molida de res 90/10', icon: '🥩', cat: 'proteina', per100: { k: 176, p: 20, c: 0, f: 10 }, step: 10, min: 80, max: 280, def: 180, aliases: ['res', 'carne', 'carne molida', 'molida', 'carne de res', 'bistec'] },
  { id: 'pescado', name: 'Pescado (basa o tilapia)', icon: '🐟', cat: 'proteina', per100: { k: 96, p: 20, c: 0, f: 1.7 }, step: 10, min: 80, max: 300, def: 200, aliases: ['pescado', 'tilapia', 'basa', 'filete'] },
  { id: 'atun', name: 'Atún en agua', icon: '🥫', cat: 'proteina', per100: { k: 100, p: 22.7, c: 0, f: 0.9 }, unit: { g: 110, label: 'lata', plural: 'latas' }, min: 1, max: 3, def: 1, aliases: ['atun', 'atún', 'lata de atun', 'latas de atun'] },
  { id: 'huevo', name: 'Huevos', icon: '🥚', cat: 'proteina', per100: { k: 144, p: 12.6, c: 0.8, f: 9.6 }, unit: { g: 50, label: 'huevo', plural: 'huevos' }, min: 1, max: 6, def: 3, aliases: ['huevo', 'huevos', 'blanquillo', 'blanquillos'] },
  { id: 'panela', name: 'Queso panela', icon: '🧀', cat: 'proteina', per100: { k: 250, p: 19, c: 2, f: 18 }, step: 10, min: 20, max: 150, def: 60, aliases: ['panela', 'queso', 'queso panela'] },
  // ---- Carbohidratos
  { id: 'avena', name: 'Avena (cruda)', icon: '🥣', cat: 'carbo', per100: { k: 389, p: 16.9, c: 66, f: 6.9 }, step: 10, min: 30, max: 130, def: 80, aliases: ['avena', 'hojuelas'] },
  { id: 'arroz', name: 'Arroz (crudo)', icon: '🍚', cat: 'carbo', per100: { k: 365, p: 7.1, c: 80, f: 0.7 }, step: 10, min: 40, max: 160, def: 100, aliases: ['arroz'] },
  { id: 'frijol', name: 'Frijoles (secos)', icon: '🫘', cat: 'carbo', per100: { k: 347, p: 21.4, c: 62.6, f: 1.2 }, step: 10, min: 30, max: 120, def: 60, note: '≈ 1 taza cocida por cada 65 g secos', aliases: ['frijol', 'frijoles', 'frijolitos'] },
  { id: 'tortilla', name: 'Tortillas de maíz', icon: '🫓', cat: 'carbo', per100: { k: 213, p: 5, c: 45, f: 2.7 }, unit: { g: 30, label: 'tortilla', plural: 'tortillas' }, min: 1, max: 8, def: 3, aliases: ['tortilla', 'tortillas', 'tortillas de maiz'] },
  { id: 'papa', name: 'Papa (cruda)', icon: '🥔', cat: 'carbo', per100: { k: 77, p: 2, c: 17, f: 0.1 }, step: 50, min: 100, max: 600, def: 300, aliases: ['papa', 'papas', 'patata'] },
  { id: 'pasta', name: 'Pasta (cruda)', icon: '🍝', cat: 'carbo', per100: { k: 371, p: 13, c: 75, f: 1.5 }, step: 10, min: 40, max: 140, def: 80, aliases: ['pasta', 'espagueti', 'spaghetti', 'sopa de pasta'] },
  { id: 'pan', name: 'Pan integral', icon: '🍞', cat: 'carbo', per100: { k: 267, p: 13.3, c: 46.7, f: 3.3 }, unit: { g: 30, label: 'rebanada', plural: 'rebanadas' }, min: 1, max: 6, def: 3, aliases: ['pan', 'pan integral', 'rebanadas'] },
  // ---- Grasas
  { id: 'aguacate', name: 'Aguacate', icon: '🥑', cat: 'grasa', per100: { k: 160, p: 2, c: 9, f: 15 }, step: 10, min: 20, max: 120, def: 50, aliases: ['aguacate', 'palta'] },
  { id: 'cacahuate', name: 'Cacahuate natural', icon: '🥜', cat: 'grasa', per100: { k: 567, p: 25.8, c: 16, f: 49 }, step: 5, min: 10, max: 50, def: 20, aliases: ['cacahuate', 'cacahuates', 'mani', 'maní', 'crema de cacahuate'] },
  { id: 'aceite', name: 'Aceite de oliva', icon: '🫒', cat: 'grasa', per100: { k: 884, p: 0, c: 0, f: 100 }, step: 5, min: 5, max: 20, def: 10, extra: true, aliases: ['aceite', 'aceite de oliva'] },
  // ---- Verduras, lácteos y fruta
  { id: 'nopales', name: 'Nopales', icon: '🌵', cat: 'veg', per100: { k: 16, p: 1.3, c: 3.3, f: 0.1 }, step: 50, min: 50, max: 400, def: 150, aliases: ['nopal', 'nopales'] },
  { id: 'yogurt', name: 'Yogurt natural sin azúcar', icon: '🥛', cat: 'veg', per100: { k: 61, p: 3.5, c: 4.7, f: 3.3 }, step: 50, min: 100, max: 400, def: 200, aliases: ['yogurt', 'yogur', 'yoghurt', 'yogurt natural'] },
  { id: 'verdura', name: 'Verdura mixta', icon: '🥦', cat: 'veg', per100: { k: 25, p: 1.5, c: 5, f: 0.2 }, step: 50, min: 50, max: 300, def: 150, extra: true, aliases: ['verdura', 'verduras', 'calabacita', 'brocoli', 'brócoli', 'jitomate', 'ensalada', 'lechuga', 'zanahoria'] },
  { id: 'leche', name: 'Leche semidescremada', icon: '🥤', cat: 'veg', per100: { k: 46, p: 3.4, c: 4.8, f: 1.7 }, step: 50, min: 100, max: 400, def: 250, extra: true, aliases: ['leche'] },
  { id: 'platano', name: 'Plátano', icon: '🍌', cat: 'veg', per100: { k: 89, p: 1.1, c: 23, f: 0.3 }, unit: { g: 120, label: 'plátano', plural: 'plátanos' }, min: 1, max: 3, def: 1, extra: true, aliases: ['platano', 'plátano', 'banana', 'banano'] },
];

function normalize(f) {
  const stepG = f.unit ? f.unit.g : f.step;
  const toU = (g) => (f.unit ? g : Math.round(g / stepG));
  return {
    ...f,
    stepG,
    minU: toU(f.min),
    maxU: toU(f.max),
    defU: toU(f.def),
  };
}

export const FOODS = RAW.map(normalize);
export const FOODS_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f]));
