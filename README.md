# NutriOrb · tu dieta en 3D

Aplicación web de uso personal para gestionar tu dieta diaria y tus macros.
Le dices qué ingredientes tienes, si hoy es día de **entreno o descanso** y qué comida vas a
preparar, y calcula las **porciones exactas en gramos crudos** para que el plato encaje en tus macros.
Una escena 3D (Three.js) reacciona en vivo a lo que llevas del día; toda la interfaz se anima con GSAP.

## Ejecutar

Necesitas [Node.js](https://nodejs.org) 18 o superior.

```bash
npm install        # instala dependencias (solo la primera vez)
npm run dev        # abre http://localhost:5173
```

Otros comandos:

```bash
npm run build      # versión de producción en /dist
npm run preview    # sirve /dist localmente
npm test           # pruebas del motor y de la IA (sin gastar API)
```

> Se necesita un servidor (Vite) porque usa módulos ES; no funciona abriendo `index.html` con doble clic.

## Activar la IA (Claude)

1. Crea una clave en [console.anthropic.com](https://console.anthropic.com) (la API se paga por uso, aparte de la suscripción de claude.ai).
2. Copia `.env.example` como `.env` y pega tu clave en `ANTHROPIC_API_KEY=`.
3. Reinicia `npm run dev`. Arriba verás **«✦ IA activa»**.

La clave solo la usa el servidor local de Vite (`server/aiProxy.js`); el navegador nunca la ve.
Si ya tienes `ANTHROPIC_API_KEY` como variable de entorno del sistema, también se usa.
La IA funciona con `npm run dev` y `npm run preview`, no si subes `/dist` a un hosting estático.

Qué hace la IA:

- **Interpretar lo que escribes**: «me sobró media pechuga y unas calabacitas» → ingredientes de tu lista.
  Si el buscador local no entiende algo, se le pasa a la IA automáticamente; también hay botón «✦ Interpretar con IA».
- **Receta con IA**: convierte las porciones calculadas en una receta mexicana paso a paso, sin cambiar cantidades.
- **Coach IA de mi día**: revisa lo que llevas registrado contra tus metas y te da 3 consejos para el resto del día.

Las porciones, metas y veredictos los calcula siempre el motor local; la IA no los modifica.
Modelo por defecto `claude-haiku-5-5` (rápido y barato); cámbialo con `AI_MODEL` en `.env`.

## Cómo se usa

1. **Día**: confirma si hoy es de entreno o de descanso (también lo cambias arriba).
2. **Comida**: desayuno, comida, cena o colación. La meta de cada una se calcula con lo que **aún te falta del día**.
3. **Ingredientes**: escribe (`pollo, arroz, aguacate` + Enter) o toca los botones. «Usar mis básicos» carga los de tu plan.
4. **Plato**: porciones en gramos crudos, veredicto («está bien», «falta proteína», «demasiada grasa»…), mensajes y sugerencias con botón *Aplicar*.
5. **Registrar**: suma la comida a tu día; el panel «Tu día» y la escena 3D se actualizan.

### Qué hace la escena 3D

- **Núcleo líquido**: crece y cambia de color con tus calorías (azul → turquesa → dorado; rojo si te pasas).
- **Anillos de partículas**: proteína (turquesa), carbohidratos (ámbar) y grasas (magenta). Se encienden según tu avance y se vuelven inestables y rojos si superas el límite.
- **Vista previa**: cuando calculas un plato, el arco tenue muestra hasta dónde llegarías si lo registras.
- Mueve el ratón para el parallax; haz clic en el fondo para un pulso de energía.

## Subir a Netlify (con IA)

Así la usas desde el celular. Netlify Drop (arrastrar la carpeta) **no** sirve para la IA, porque no sube funciones; usa estos comandos:

```bash
npm run netlify:login       # abre el navegador para entrar a tu cuenta de Netlify
npm run netlify:deploy      # la 1.ª vez te pregunta: «Create & configure a new project» y un nombre
npm run netlify:env ANTHROPIC_API_KEY tu_clave
npm run netlify:env APP_PASSCODE un_codigo_que_solo_tu_sepas
npm run netlify:deploy      # vuelve a publicar para que tome las variables
```

También puedes poner las variables en Netlify → *Project configuration → Environment variables*.

- **APP_PASSCODE es importante:** sin él, cualquiera con tu URL podría usar la IA con tu clave. La app te pide el código una vez por dispositivo (toca «🔒 IA bloqueada»).
- Pon un **límite de gasto** en console.anthropic.com por si acaso.
- **Instálala en el celular:** en iPhone, abre la URL en Safari → Compartir → «Agregar a pantalla de inicio». En Android, Chrome → menú → «Instalar app».
- Tus registros se guardan **en cada dispositivo** por separado (el celular y la Mac no se sincronizan).

## Metas incluidas

| Tipo de día | Calorías | Proteína | Carbohidratos | Grasas |
|---|---|---|---|---|
| Entreno | ~2,960 (2,900–3,000) | mín. 170 g (meta 180) | ~360 g | 80–95 g |
| Descanso | ~2,600 (2,550–2,650) | mín. 170 g (meta 180) | ~275 g | 85–90 g |

Promedio semanal con 5 días de entreno y 2 de descanso: **≈ 2,857 kcal** (meta 2,860).

Por defecto: **lunes a viernes = entreno, sábado y domingo = descanso**. Si tu plan real usa otra
distribución (por ejemplo jueves de descanso y sábado de entreno), cambia `WEEK_PLAN` en `src/config.js`.

## Personalizar

Todo está en `src/config.js` (metas, días, reparto por comida, básicos) y `src/data/foods.js`
(alimentos, macros por 100 g crudos, tamaño de porción y límites mínimos/máximos).

## Estructura

```
src/
  config.js            metas, calendario y reparto por comida
  data/foods.js        base de alimentos
  data/search.js       texto libre → ingredientes
  engine/solver.js     calcula las porciones (búsqueda local discreta)
  engine/feedback.js   metas por comida, veredicto, mensajes y sugerencias
  state/store.js       estado del día (se guarda en localStorage)
  scene/MacroScene.js  escena Three.js (shaders GLSL)
  ui/                  interfaz (app.js), efectos GSAP (fx.js) y helpers
  styles/main.css      estilos
  ai/client.js         cliente de la IA (habla con el proxy local)
server/
  aiProxy.js           proxy /api/ai dentro de Vite (usa tu clave de .env)
  prompts.js           instrucciones para la IA por tarea
  json.js              lectura segura del JSON que devuelve la IA
  core.js              lógica de la IA compartida por Vite y Netlify
netlify/functions/ai.mjs  la IA en Netlify (mismo núcleo)
netlify.toml           configuración de build para Netlify
tests/                 pruebas del motor, la IA y la función de Netlify
```

## Cómo piensa el motor

Para cada comida toma lo que falta del día (calorías, proteína, carbohidratos, grasas), lo reparte
entre las comidas pendientes y busca las porciones realistas (pasos de 5–50 g o piezas enteras)
que caigan dentro de una banda aceptable de cada macro. Penaliza más que falte proteína o que
sobren grasas. Si no encaja, prueba agregar o quitar cada ingrediente y te sugiere lo que más mejora.

## Notas

- Valores nutricionales aproximados (por 100 g crudos), tipo USDA; las marcas y cortes varían.
- Frijoles: se calculan **secos** (≈ 1 taza cocida por cada 65 g).
- Orientación general; no sustituye la valoración de un profesional de la salud.
