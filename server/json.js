/** Extrae el primer objeto JSON de una respuesta de texto (tolera ```json …```). */
export function extractJson(text) {
  if (typeof text !== 'string') throw new Error('Respuesta vacía');
  const clean = text.replace(/```json|```/gi, '').trim();
  try { return JSON.parse(clean); } catch { /* sigue */ }
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
  throw new Error('La IA no devolvió JSON válido');
}
