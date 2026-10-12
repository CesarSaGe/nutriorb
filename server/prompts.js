import { FOODS, FOODS_BY_ID } from '../src/data/foods.js';
import { DAY_TYPES, SLOTS } from '../src/config.js';

/**
 * Las instrucciones para la IA se arman aquí, en el servidor local.
 * El navegador solo manda datos; así el proxy no sirve para otra cosa.
 * La IA NUNCA cambia porciones ni metas: esas las calcula el motor.
 */

const FOOD_LIST = FOODS.map((f) => `${f.id}: ${f.name}`).join('\n');
const r = (n) => Math.round(Number(n) || 0);
const str = (v, max = 400) => String(v ?? '').slice(0, max);

export const TASKS = {
  parse: {
    maxTokens: 300,
    build({ text }) {
      return {
        system:
          'Eres un asistente que traduce lo que una persona dice tener en su cocina a una lista de ingredientes conocidos. ' +
          'Responde SOLO con JSON, sin texto adicional ni bloques de código.',
        user:
          `Ingredientes válidos (id: nombre):\n${FOOD_LIST}\n\n` +
          `Texto de la persona: """${str(text, 500)}"""\n\n` +
          'Devuelve {"ids": [ids válidos mencionados o claramente equivalentes], "desconocidos": [cosas mencionadas que no están en la lista]}. ' +
          'Ejemplos de equivalencias: "bistec" → res, "frijolitos de la olla" → frijol, "calabacitas" → verdura. No inventes ids.',
      };
    },
    clean(json) {
      const ids = [...new Set((json.ids || []).filter((id) => FOODS_BY_ID[id]))];
      const desconocidos = (json.desconocidos || []).map((s) => str(s, 60)).slice(0, 10);
      return { ids, desconocidos };
    },
  },

  recipe: {
    maxTokens: 900,
    build({ slot, dayType, items, totals }) {
      const lines = (items || [])
        .filter((i) => FOODS_BY_ID[i.id])
        .slice(0, 12)
        .map((i) => {
          const f = FOODS_BY_ID[i.id];
          const pieces = f.unit ? ` (${r(i.units)} ${r(i.units) === 1 ? f.unit.label : f.unit.plural})` : '';
          return `- ${f.name}: ${r(i.grams)} g en crudo${pieces}`;
        })
        .join('\n');
      return {
        system:
          'Eres un cocinero mexicano práctico que escribe recetas sencillas para alguien que cuida sus macros. ' +
          'Responde SOLO con JSON válido, en español de México, sin bloques de código.',
        user:
          `Arma una receta de ${SLOTS[slot]?.label.toLowerCase() || 'comida'} (día de ${DAY_TYPES[dayType]?.label.toLowerCase() || 'entreno'}) con EXACTAMENTE estas cantidades:\n${lines}\n\n` +
          `Macros del plato: ${r(totals?.k)} kcal, ${r(totals?.p)} g proteína, ${r(totals?.c)} g carbohidratos, ${r(totals?.f)} g grasa.\n\n` +
          'Reglas: no cambies cantidades ni agregues ingredientes con calorías relevantes (aceite extra, crema, queso, azúcar). ' +
          'Puedes usar libremente sal, pimienta, especias, ajo, cebolla, chile, jitomate para salsa, limón y cilantro. ' +
          'Indica cómo pesar en crudo y cocinar. Máximo 7 pasos breves.\n' +
          'Formato: {"titulo": string, "tiempo": string, "pasos": [string], "tips": [string (máx. 2)]}',
      };
    },
    clean(json) {
      return {
        titulo: str(json.titulo, 90),
        tiempo: str(json.tiempo, 40),
        pasos: (json.pasos || []).map((s) => str(s, 300)).slice(0, 8),
        tips: (json.tips || []).map((s) => str(s, 220)).slice(0, 3),
      };
    },
  },

  coach: {
    maxTokens: 600,
    build({ dayType, consumed, meals, pending }) {
      const D = DAY_TYPES[dayType] || DAY_TYPES.entreno;
      const log = (meals || []).slice(0, 8)
        .map((m) => `- ${SLOTS[m.slot]?.label || 'Comida'}: ${r(m.totals?.k)} kcal, P ${r(m.totals?.p)} g, C ${r(m.totals?.c)} g, G ${r(m.totals?.f)} g`)
        .join('\n') || '- (nada registrado aún)';
      return {
        system:
          'Eres un coach de nutrición directo y motivador. Usas solo los números que te dan; no inventas metas ni das consejos médicos. ' +
          'Responde SOLO con JSON válido en español de México, sin bloques de código.',
        user:
          `Día de ${D.label.toLowerCase()}. Metas: ${D.kcal} kcal (${D.kcalMin}-${D.kcalMax}), proteína mínima ${D.pMin} g (meta ${D.pGoal}), ` +
          `carbohidratos ~${D.c} g, grasas ${D.fLo}-${D.fHi} g.\n` +
          `Comidas registradas:\n${log}\n` +
          `Total actual: ${r(consumed?.k)} kcal, P ${r(consumed?.p)} g, C ${r(consumed?.c)} g, G ${r(consumed?.f)} g.\n` +
          `Comidas pendientes: ${(pending || []).map((s) => SLOTS[s]?.label).filter(Boolean).join(', ') || 'ninguna'}.\n\n` +
          'Da un diagnóstico de una frase y 3 consejos accionables para lo que resta del día, usando alimentos como pollo, res 90/10, pescado, atún, huevo, panela, yogurt, avena, arroz, frijol, tortilla, papa, pasta, pan integral, nopales, aguacate o cacahuate. ' +
          'Formato: {"resumen": string, "estado": "bien" | "atencion" | "alerta", "consejos": [string, string, string]}',
      };
    },
    clean(json) {
      const estado = ['bien', 'atencion', 'alerta'].includes(json.estado) ? json.estado : 'atencion';
      return { resumen: str(json.resumen, 260), estado, consejos: (json.consejos || []).map((s) => str(s, 260)).slice(0, 4) };
    },
  },
};
