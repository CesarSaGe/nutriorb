import gsap from 'gsap';
import { h, $, $$, fmt } from './dom.js';
import { countTo, bindMicroInteractions, swapContent, toast, shake, introTimeline } from './fx.js';
import {
  PROFILE, DAY_TYPES, SLOTS, SLOT_ORDER, BASICS, WEEK_PLAN, WEEK_LABELS, weeklyAverage, dayTypeFor,
} from '../config.js';
import { FOODS, FOODS_BY_ID, CATS } from '../data/foods.js';
import { parseIngredients, suggestFoods } from '../data/search.js';
import { solve, portionLabel, addTotals } from '../engine/solver.js';
import { buildTargets, evaluate, suggest } from '../engine/feedback.js';
import { aiStatus, aiParse, aiRecipe, aiCoach, setCode } from '../ai/client.js';
import { state, setDayType, addMeal, removeMeal, resetDay, consumed, loggedCounts } from '../state/store.js';

const STEPS = [
  { id: 'dia', label: 'Día' },
  { id: 'comida', label: 'Comida' },
  { id: 'ingredientes', label: 'Ingredientes' },
  { id: 'plato', label: 'Plato' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function mountApp(root, scene) {
  const ui = { step: 1, slot: null, selected: new Set(), result: null, ai: { enabled: false } };

  /* ---------------------------------------------------------------------- IA */
  const aiUsable = () => ui.ai.enabled && (!ui.ai.needsCode || ui.ai.codeOk);

  function updateAiPill() {
    const pill = $('.ai-pill');
    if (!pill) return;
    const st = ui.ai;
    const locked = st.enabled && st.needsCode && !st.codeOk;
    pill.textContent = !st.enabled ? '✦ IA apagada' : locked ? '🔒 IA bloqueada' : '✦ IA activa';
    pill.classList.toggle('on', aiUsable());
    pill.classList.toggle('locked', locked);
    pill.title = !st.enabled ? 'Falta ANTHROPIC_API_KEY' : locked ? 'Toca para escribir tu código de acceso' : `Modelo: ${st.model}`;
  }

  /** Ventana para escribir el código de acceso. Resuelve true si quedó desbloqueada. */
  function askCode() {
    return new Promise((resolve) => {
      const input = h('input', { class: 'input', type: 'password', placeholder: 'Código de acceso', autocomplete: 'current-password', 'aria-label': 'Código de acceso' });
      const msg = h('p', { class: 'modal-msg' }, 'Es el APP_PASSCODE que configuraste. Se guarda en este dispositivo.');
      const card = h('div', { class: 'modal-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Código de acceso de la IA' },
        h('span', { class: 'ai-tag' }, '✦ IA protegida'),
        h('h3', {}, 'Escribe tu código de acceso'),
        msg, input,
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => close(false) }, 'Cancelar'),
          h('button', { class: 'btn primary', 'data-fx': 'btn', onClick: () => submit() }, 'Desbloquear')));
      const overlay = h('div', { class: 'modal', onClick: (e) => { if (e.target === overlay) close(false); } }, card);
      const onKey = (e) => { if (e.key === 'Escape') close(false); if (e.key === 'Enter') submit(); };
      document.body.append(overlay);
      document.addEventListener('keydown', onKey);
      gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3 });
      gsap.fromTo(card, { y: 30, scale: 0.94, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.7)', onComplete: () => input.focus() });

      async function submit() {
        if (!input.value.trim()) { shake(card); return; }
        setCode(input.value.trim());
        const st = await aiStatus({ fresh: true });
        ui.ai = st;
        updateAiPill();
        if (st.codeOk) { toast('IA desbloqueada en este dispositivo', 'good'); close(true); }
        else { msg.textContent = 'Código incorrecto. Intenta de nuevo.'; msg.classList.add('bad'); shake(card); input.select(); }
      }
      function close(result) {
        document.removeEventListener('keydown', onKey);
        gsap.to(card, { y: 20, scale: 0.96, opacity: 0, duration: 0.25, ease: 'power2.in' });
        gsap.to(overlay, { opacity: 0, duration: 0.3, delay: 0.05, onComplete: () => { overlay.remove(); resolve(result); } });
      }
    });
  }

  /** Verifica que la IA se pueda usar; si falta el código, lo pide. */
  async function ensureAi() {
    if (!ui.ai.enabled) {
      toast('La IA está apagada: falta ANTHROPIC_API_KEY (archivo .env en local o variables de entorno en Netlify).', 'warn');
      return false;
    }
    if (ui.ai.needsCode && !ui.ai.codeOk) return askCode();
    return true;
  }
  function handleAiError(e) {
    if (e.needsCode) { ui.ai.codeOk = false; updateAiPill(); toast('Tu código de acceso ya no es válido. Escríbelo de nuevo.', 'warn'); }
    else toast(e.message, 'bad');
  }
  function loadingBlock(text) {
    const el = h('div', { class: 'ai-loading' }, h('span', { class: 'ai-spark' }, '✦'), text, h('i', { class: 'shimmer' }));
    gsap.fromTo(el.querySelector('.ai-spark'), { rotate: 0 }, { rotate: 360, repeat: -1, duration: 1.4, ease: 'none' });
    gsap.fromTo(el.querySelector('.shimmer'), { xPercent: -100 }, { xPercent: 100, repeat: -1, duration: 1.2, ease: 'power1.inOut' });
    return el;
  }
  function revealIn(host, el) {
    gsap.killTweensOf(host.querySelectorAll('*'));
    host.replaceChildren(el);
    gsap.fromTo(el, { opacity: 0, y: 16, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out', clearProps: 'filter' });
    const parts = el.querySelectorAll('li, .ai-head');
    if (parts.length) gsap.from(parts, { opacity: 0, x: -12, duration: 0.4, stagger: 0.06, delay: 0.15 });
  }
  function pendingSlots() {
    const logged = loggedCounts();
    const out = [];
    for (const key of SLOT_ORDER) for (let i = (logged[key] || 0); i < SLOTS[key].count; i++) out.push(key);
    return out;
  }
  let stepHost; let stepper; let segThumb; let segButtons; let hud;

  /* ------------------------------------------------------------------ escena */
  const progressOf = (tot) => {
    const D = DAY_TYPES[state.dayType];
    return { k: tot.k / D.kcal, p: tot.p / D.pGoal, c: tot.c / D.c, f: tot.f / D.fGoal };
  };
  const overOf = (tot) => {
    const D = DAY_TYPES[state.dayType];
    return {
      k: clamp((tot.k - D.kcalMax) / (D.kcal * 0.08), 0, 1),
      c: clamp((tot.c - D.c * 1.1) / (D.c * 0.15), 0, 1),
      f: clamp((tot.f - D.fHi) / (D.fGoal * 0.15), 0, 1),
      p: 0,
    };
  };
  function syncScene(previewTotals = null) {
    const cons = consumed();
    const proj = previewTotals ? addTotals(cons, previewTotals) : cons;
    scene?.setState(progressOf(cons), progressOf(proj), overOf(proj));
  }

  /* --------------------------------------------------------------------- HUD */
  function buildMeter(id, label) {
    return h('div', { class: 'meter', dataset: { metric: id } },
      h('div', { class: 'meter-top' },
        h('span', { class: 'meter-label' }, h('i', { class: `dot dot-${id}` }), label),
        h('span', { class: 'meter-val' }, h('b', { class: 'num' }, '0'), h('span', { class: 'of' }, ' / —'))),
      h('div', { class: 'bar' }, h('div', { class: `fill fill-${id}` }), h('div', { class: 'tick' })));
  }

  function updateHud(animate = true) {
    if (!hud) return;
    const D = DAY_TYPES[state.dayType];
    const cons = consumed();
    const rows = {
      k: { val: cons.k, target: D.kcal, unit: ' kcal', over: cons.k > D.kcalMax, tick: D.kcalMin / D.kcal },
      p: { val: cons.p, target: D.pGoal, unit: ' g', over: false, tick: D.pMin / D.pGoal },
      c: { val: cons.c, target: D.c, unit: ' g', over: cons.c > D.c * 1.1, tick: null },
      f: { val: cons.f, target: D.fGoal, unit: ' g', over: cons.f > D.fHi, tick: D.fHi / D.fGoal },
    };
    for (const [id, r] of Object.entries(rows)) {
      const m = $(`.meter[data-metric="${id}"]`, hud);
      const pct = clamp(r.val / r.target, 0, 1) * 100;
      const fill = $('.fill', m);
      gsap.to(fill, { width: `${pct}%`, duration: animate ? 1.1 : 0, ease: 'power3.out' });
      fill.classList.toggle('over', r.over);
      m.classList.toggle('is-over', r.over);
      countTo($('.num', m), r.val, { dur: animate ? 0.9 : 0 });
      $('.of', m).textContent = ` / ${fmt(r.target)}${r.unit}`;
      const tick = $('.tick', m);
      if (r.tick && r.tick <= 1) { tick.style.display = ''; tick.style.left = `${r.tick * 100}%`; }
      else tick.style.display = 'none';
    }

    $('.hud-day', hud).textContent = `${D.icon} Día de ${D.label.toLowerCase()}`;
    const remK = Math.max(D.kcal - cons.k, 0);
    const remP = Math.max(D.pMin - cons.p, 0);
    $('.hud-remaining', hud).textContent =
      cons.k === 0 && state.meals.length === 0
        ? 'Aún no registras nada hoy.'
        : `Te faltan ${fmt(remK)} kcal y ${fmt(remP)} g para el mínimo de proteína.`;

    renderMeals();
    renderWeek();
  }

  function renderMeals() {
    const list = $('.meals', hud);
    const prevIds = new Set($$('li[data-id]', list).map((li) => li.dataset.id));
    list.replaceChildren();
    if (!state.meals.length) {
      list.append(h('li', { class: 'empty' }, 'Cuando registres una comida aparecerá aquí.'));
      return;
    }
    for (const m of state.meals) {
      const S = SLOTS[m.slot];
      const li = h('li', { dataset: { id: m.id }, class: 'meal' },
        h('div', { class: 'meal-head' },
          h('b', {}, `${S.icon} ${S.label}`),
          h('span', { class: 'meal-m' }, `${fmt(m.totals.k)} kcal · ${fmt(m.totals.p)} g prot.`),
          h('button', {
            class: 'x', 'aria-label': `Quitar ${S.label}`, 'data-fx': 'btn',
            onClick: () => {
              gsap.to(li, { opacity: 0, x: 30, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0, duration: 0.35, ease: 'power2.in', onComplete: () => { removeMeal(m.id); } });
            },
          }, '✕')),
        h('div', { class: 'meal-items' }, m.items.map((i) => `${FOODS_BY_ID[i.id].name.split(' (')[0]} ${i.grams} g`).join(' · ')));
      list.append(li);
      if (!prevIds.has(m.id)) gsap.from(li, { opacity: 0, y: 18, scale: 0.96, duration: 0.55, ease: 'back.out(1.6)' });
    }
  }

  function renderWeek() {
    const wrap = $('.week', hud);
    wrap.replaceChildren();
    const today = new Date().getDay();
    // Lunes primero
    [1, 2, 3, 4, 5, 6, 0].forEach((d) => {
      const t = WEEK_PLAN[d];
      wrap.append(h('div', { class: `wday ${t}${d === today ? ' today' : ''}`, title: `${DAY_TYPES[t].label}: ${fmt(DAY_TYPES[t].kcal)} kcal` },
        h('span', { class: 'wl' }, WEEK_LABELS[d]),
        h('i', { class: 'wd' }),
        h('span', { class: 'wk' }, fmt(DAY_TYPES[t].kcal))));
    });
    $('.week-avg', hud).textContent = `Promedio semanal del plan: ${fmt(weeklyAverage())} kcal (meta ${fmt(PROFILE.promedioSemanalKcal)}).`;
  }

  /* ---------------------------------------------------------------- stepper */
  function updateStepper() {
    $$('.step', stepper).forEach((el, i) => {
      const n = i + 1;
      el.classList.toggle('active', n === ui.step);
      el.classList.toggle('done', n < ui.step);
      const enabled = n === 1 || n === 2 || (n === 3 && ui.slot) || (n === 4 && ui.result);
      el.disabled = !enabled;
    });
    const pct = ((ui.step - 1) / (STEPS.length - 1)) * 100;
    gsap.to($('.stepper-line i', stepper), { width: `${pct}%`, duration: 0.6, ease: 'power3.inOut' });
  }

  function goStep(n) {
    const dir = n >= ui.step ? 1 : -1;
    const leaving = ui.step;
    ui.step = n;
    if (leaving === 4 && n !== 4) syncScene();
    swapContent(stepHost, () => builders[n - 1](), { dir });
    updateStepper();
  }

  /* ------------------------------------------------------------ paso 1: día */
  function stepDay() {
    const suggested = dayTypeFor();
    const cards = Object.entries(DAY_TYPES).map(([key, D]) =>
      h('button', {
        class: `card day-card${state.dayType === key ? ' selected' : ''}`, 'data-fx': 'card', 'data-in': '',
        onClick: () => { chooseDay(key); setTimeout(() => goStep(2), 260); },
      },
        key === suggested ? h('span', { class: 'badge' }, 'Sugerido hoy') : null,
        h('span', { class: 'big-ico' }, D.icon),
        h('b', {}, `Día de ${D.label.toLowerCase()}`),
        h('span', { class: 'sub' }, `≈ ${fmt(D.kcal)} kcal`),
        h('span', { class: 'chips-mini' },
          h('em', {}, `P ≥ ${D.pMin} g`), h('em', {}, `C ~${D.c} g`), h('em', {}, `G ${D.fLo}-${D.fHi} g`))));
    return h('div', { class: 'step-body' },
      h('h2', { 'data-in': '' }, '¿Hoy es día de entreno o de descanso?'),
      h('p', { class: 'lead', 'data-in': '' },
        `Según tu calendario hoy toca ${DAY_TYPES[suggested].label.toLowerCase()}. Confírmalo o cámbialo: de eso dependen tus metas.`),
      h('div', { class: 'cards two' }, cards));
  }

  function chooseDay(key) {
    if (state.dayType === key) return;
    setDayType(key);
    moveThumb(true);
    updateHud();
    syncScene();
    if (ui.step === 4 && ui.result) { compute(); swapContent(stepHost, () => stepPlate(), { dir: 1 }); }
    else if (ui.step === 2) swapContent(stepHost, () => stepSlot(), { dir: 1 });
    else ui.result = null;
  }

  /* --------------------------------------------------------- paso 2: comida */
  function stepSlot() {
    const cons = consumed();
    const logged = loggedCounts();
    const cards = SLOT_ORDER.map((key) => {
      const S = SLOTS[key];
      const { T } = buildTargets(state.dayType, cons, key, logged);
      const n = logged[key] || 0;
      return h('button', {
        class: `card slot-card${ui.slot === key ? ' selected' : ''}`, 'data-fx': 'card', 'data-in': '',
        onClick: () => { ui.slot = key; ui.selected = new Set(); ui.result = null; goStep(3); },
      },
        n ? h('span', { class: 'badge ok' }, `${n} registrada${n > 1 ? 's' : ''}`) : null,
        h('span', { class: 'big-ico' }, S.icon),
        h('b', {}, S.label),
        h('span', { class: 'sub' }, `≈ ${fmt(T.k.t)} kcal · ${fmt(T.p.t)} g prot.`));
    });
    return h('div', { class: 'step-body' },
      h('h2', { 'data-in': '' }, '¿Qué vas a preparar?'),
      h('p', { class: 'lead', 'data-in': '' },
        'La meta de cada comida se calcula con lo que todavía te falta del día, repartido entre las comidas que no has hecho.'),
      h('div', { class: 'cards four' }, cards),
      h('div', { class: 'row-actions', 'data-in': '' },
        h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => goStep(1) }, '← Cambiar tipo de día')));
  }

  /* ---------------------------------------------------- paso 3: ingredientes */
  function stepIngredients() {
    const S = SLOTS[ui.slot];
    const input = h('input', { class: 'input', type: 'text', placeholder: 'Escribe: pollo, arroz, aguacate… y presiona Enter', autocomplete: 'off', 'aria-label': 'Ingredientes disponibles' });
    const sugg = h('div', { class: 'sugg' });
    const cta = h('button', { class: 'btn primary', 'data-fx': 'btn', onClick: () => { compute(); goStep(4); } }, 'Calcular plato');
    const count = h('span', { class: 'count' });
    const chipEls = new Map();

    const refresh = (popId = null) => {
      for (const [id, el] of chipEls) {
        const on = ui.selected.has(id);
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', on);
        if (id === popId && on) gsap.fromTo(el, { scale: 1.2 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1.1,0.5)' });
      }
      const n = ui.selected.size;
      count.textContent = n ? `${n} ingrediente${n > 1 ? 's' : ''} seleccionado${n > 1 ? 's' : ''}` : 'Selecciona al menos uno';
      cta.disabled = n === 0;
      cta.textContent = n ? `Calcular plato (${n})` : 'Calcular plato';
      gsap.to(cta, { opacity: n ? 1 : 0.45, duration: 0.25 });
    };
    const toggle = (id) => { ui.selected.has(id) ? ui.selected.delete(id) : ui.selected.add(id); refresh(id); };

    const addIds = (ids) => {
      const fresh = ids.filter((id) => !ui.selected.has(id));
      ids.forEach((id) => ui.selected.add(id));
      refresh(fresh[0]);
      if (fresh.length) toast(`Añadido: ${fresh.map((id) => FOODS_BY_ID[id].name.split(' (')[0]).join(', ')}`, 'good');
    };
    const interpretWithAi = async (text) => {
      if (!text.trim()) { toast('Escribe primero qué tienes en tu cocina.', 'info'); return; }
      if (!(await ensureAi())) return;
      aiBtn.disabled = true;
      aiBtn.textContent = '✦ Pensando…';
      gsap.to(aiBtn, { scale: 0.97, yoyo: true, repeat: -1, duration: 0.5, ease: 'sine.inOut' });
      try {
        const res = await aiParse(text);
        addIds(res.ids);
        if (!res.ids.length) toast('La IA no encontró ingredientes de tu lista en ese texto.', 'warn');
        if (res.desconocidos.length) toast(`Sin datos para: ${res.desconocidos.join(', ')}`, 'info');
        input.value = '';
        renderSugg();
      } catch (e) {
        handleAiError(e);
      } finally {
        gsap.killTweensOf(aiBtn);
        gsap.to(aiBtn, { scale: 1, duration: 0.3 });
        aiBtn.disabled = false;
        aiBtn.textContent = '✦ Interpretar con IA';
      }
    };
    const addFromText = (text) => {
      const { found, unknown } = parseIngredients(text);
      addIds(found.map((f) => f.id));
      if (unknown.length && aiUsable()) { interpretWithAi(text); return; }
      if (unknown.length) { toast(`No reconozco «${unknown.join(', ')}». Usa la lista o activa la IA.`, 'warn'); shake(input); }
      input.value = '';
      renderSugg();
    };
    const aiBtn = h('button', { class: 'btn ai small', 'data-fx': 'btn', onClick: () => interpretWithAi(input.value) }, '✦ Interpretar con IA');
    const renderSugg = () => {
      sugg.replaceChildren();
      for (const f of suggestFoods(input.value, 4)) {
        const b = h('button', { class: 'chip mini', 'data-fx': 'btn', onClick: () => { ui.selected.add(f.id); refresh(f.id); input.value = ''; renderSugg(); } }, `${f.icon} ${f.name.split(' (')[0]}`);
        sugg.append(b);
      }
      if (sugg.children.length) gsap.from(sugg.children, { opacity: 0, y: 8, duration: 0.25, stagger: 0.04 });
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim()) addFromText(input.value); } });
    input.addEventListener('input', renderSugg);

    const groups = Object.entries(CATS).map(([cat, meta]) =>
      h('div', { class: 'group', 'data-in': '' },
        h('div', { class: 'group-title' }, `${meta.icon} ${meta.label}`),
        h('div', { class: 'chips' },
          FOODS.filter((f) => f.cat === cat).map((f) => {
            const el = h('button', { class: 'chip', 'data-fx': 'btn', 'aria-pressed': 'false', title: f.note || '', onClick: () => toggle(f.id) },
              h('span', { class: 'ci' }, f.icon), f.name.split(' (')[0], f.extra ? h('small', {}, 'extra') : null);
            chipEls.set(f.id, el);
            return el;
          }))));

    const body = h('div', { class: 'step-body' },
      h('h2', { 'data-in': '' }, `¿Qué tienes para tu ${S.label.toLowerCase()}?`),
      h('p', { class: 'lead', 'data-in': '' }, 'Escríbelo como lo dirías («media pechuga, arroz de ayer y tortillas») o tócalo. El cálculo usa gramos en crudo.'),
      h('div', { class: 'input-wrap', 'data-in': '' }, input, sugg),
      h('div', { class: 'row-actions tight', 'data-in': '' },
        h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => { BASICS[ui.slot].forEach((id) => ui.selected.add(id)); refresh(); toast('Básicos de tu plan añadidos', 'info'); } }, '✨ Usar mis básicos'),
        h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => { ui.selected.clear(); refresh(); } }, 'Limpiar'),
        aiBtn),
      groups,
      h('div', { class: 'cta-bar', 'data-in': '' },
        h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => goStep(2) }, '←'), count, cta));
    body._mount = () => refresh();
    return body;
  }

  /* ----------------------------------------------------------- paso 4: plato */
  function compute() {
    const foods = [...ui.selected].map((id) => FOODS_BY_ID[id]);
    const cons = consumed();
    const { T, meta } = buildTargets(state.dayType, cons, ui.slot, loggedCounts());
    const result = solve(foods, T);
    const fb = evaluate(result, T, meta, cons);
    fb.suggestions = fb.status === 'ok' ? [] : suggest(foods, T, result, fb.state.p === 'low' ? 'p' : null);
    ui.result = { result, fb, T, meta };
    updateStepper();
  }

  function stepPlate() {
    if (!ui.result) compute();
    const { result, fb, T } = ui.result;
    const S = SLOTS[ui.slot];
    const ICON = { ok: '✓', close: '≈', issue: '!' };

    const verdict = h('div', { class: `verdict v-${fb.status}`, 'data-in': '' },
      h('span', { class: 'v-ico' }, ICON[fb.status]),
      h('div', {}, h('b', {}, fb.headline), h('p', {}, fb.sub)));

    const plate = h('ul', { class: 'plate', 'data-in': '' },
      result.items.map((it) => {
        const g = h('b', { class: 'grams', dataset: { val: '0' } }, '0');
        const row = h('li', { class: 'dish' },
          h('span', { class: 'di' }, it.food.icon),
          h('div', { class: 'dn' }, h('b', {}, it.food.name),
            h('small', {}, (it.food.unit ? portionLabel(it) + ' · ' : '') + `P ${fmt(it.macros.p)} · C ${fmt(it.macros.c)} · G ${fmt(it.macros.f)}` + (it.food.note ? ` · ${it.food.note}` : ''))),
          h('div', { class: 'dg' }, g, h('small', {}, 'g crudos')));
        row._g = g; row._v = it.grams;
        return row;
      }));

    const scaleFor = (k) => Math.max(T[k].hi * 1.15, fb.tot[k] * 1.05, 1);
    const metrics = [['k', 'Calorías', 'kcal'], ['p', 'Proteína', 'g'], ['c', 'Carbohidratos', 'g'], ['f', 'Grasas', 'g']];
    const bars = h('div', { class: 'compare', 'data-in': '' },
      metrics.map(([k, label, unit]) => {
        const sc = scaleFor(k);
        const st = fb.state[k];
        const bad = (k === 'f' && st === 'high') || (k === 'p' && st === 'low') || (k !== 'p' && k !== 'f' && st !== 'ok') || (k === 'f' && st === 'low');
        const fill = h('div', { class: `cfill c-${k}${bad ? ' bad' : ''}` });
        fill._w = (fb.tot[k] / sc) * 100;
        return h('div', { class: 'crow' },
          h('div', { class: 'ctop' }, h('span', {}, label), h('span', {}, h('b', {}, fmt(fb.tot[k])), ` / ${fmt(T[k].t)} ${unit}`)),
          h('div', { class: 'cbar' },
            h('div', { class: 'band', style: { left: `${(T[k].lo / sc) * 100}%`, width: `${((T[k].hi - T[k].lo) / sc) * 100}%` } }),
            fill));
      }));

    const msgs = h('ul', { class: 'msgs', 'data-in': '' },
      fb.messages.map((m) => h('li', { class: `msg m-${m.kind}` }, h('i', {}), m.text)));

    const sugs = fb.suggestions.length
      ? h('div', { class: 'sugs', 'data-in': '' },
        h('div', { class: 'group-title' }, '💡 Cómo afinarlo'),
        fb.suggestions.map((s) => h('div', { class: 'sug' },
          h('div', {}, h('b', {}, s.text), h('small', {}, s.detail)),
          h('button', {
            class: 'btn small', 'data-fx': 'btn',
            onClick: () => {
              if (s.type === 'add') ui.selected.add(s.food.id); else ui.selected.delete(s.food.id);
              compute();
              swapContent(stepHost, () => stepPlate(), { dir: 1 });
            },
          }, 'Aplicar'))))
      : null;

    const recipeHost = h('div', { class: 'ai-host' });
    const recipeBtn = h('button', {
      class: 'btn ai', 'data-fx': 'btn',
      onClick: async () => {
        if (!(await ensureAi())) return;
        recipeBtn.disabled = true;
        recipeHost.replaceChildren(loadingBlock('Escribiendo tu receta con estas porciones…'));
        try {
          const rec = ui.result.recipe || await aiRecipe({
            slot: ui.slot, dayType: state.dayType, totals: result.totals,
            items: result.items.map((i) => ({ id: i.food.id, grams: i.grams, units: i.units })),
          });
          ui.result.recipe = rec;
          revealIn(recipeHost, h('div', { class: 'ai-card' },
            h('div', { class: 'ai-head' }, h('span', { class: 'ai-tag' }, '✦ Receta IA'), h('b', {}, rec.titulo), rec.tiempo ? h('small', {}, `⏱ ${rec.tiempo}`) : null),
            h('ol', {}, rec.pasos.map((p) => h('li', {}, p))),
            rec.tips.length ? h('ul', { class: 'ai-tips' }, rec.tips.map((t) => h('li', {}, `💡 ${t}`))) : null,
            h('p', { class: 'ai-note' }, 'Las cantidades las calculó el motor; la IA solo propone cómo cocinarlas.')));
          recipeBtn.textContent = '👨‍🍳 Receta lista';
        } catch (e) {
          recipeHost.replaceChildren(h('p', { class: 'ai-error' }, e.message));
          if (e.needsCode) handleAiError(e);
          recipeBtn.disabled = false;
        }
      },
    }, '👨‍🍳 Receta con IA');
    const recipeBlock = h('div', { class: 'ai-block', 'data-in': '' }, recipeBtn, recipeHost);

    const actions = h('div', { class: 'cta-bar plate-actions', 'data-in': '' },
      h('button', { class: 'btn ghost', 'data-fx': 'btn', onClick: () => goStep(3) }, '← Ingredientes'),
      h('button', { class: 'btn primary glow', 'data-fx': 'btn', onClick: () => register() }, `Registrar ${S.label.toLowerCase()} en mi día`));

    const body = h('div', { class: 'step-body' },
      h('h2', { 'data-in': '' }, `Tu ${S.label.toLowerCase()} ideal`),
      verdict, plate, bars, msgs, sugs, recipeBlock, actions);

    body._mount = () => {
      syncScene(result.totals);
      const tl = gsap.timeline({ delay: 0.25 });
      $$('.dish', body).forEach((row, i) => {
        const o = { v: 0 };
        tl.to(o, { v: row._v, duration: 0.9, ease: 'power3.out', onUpdate: () => { row._g.textContent = fmt(o.v); } }, i * 0.08);
      });
      $$('.cfill', body).forEach((f, i) => tl.fromTo(f, { width: '0%' }, { width: `${clamp(f._w, 0, 100)}%`, duration: 1.0, ease: 'power3.out' }, 0.2 + i * 0.08));
      tl.fromTo($('.verdict', body), { scale: 0.92 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1,0.5)' }, 0)
        .from($$('.msg', body), { opacity: 0, x: -16, duration: 0.4, stagger: 0.07 }, 0.5);
    };
    return body;
  }

  function register() {
    const { result } = ui.result;
    addMeal({
      slot: ui.slot,
      dayType: state.dayType,
      items: result.items.map((i) => ({ id: i.food.id, grams: i.grams, units: i.units })),
      totals: result.totals,
    });
    scene?.burst();
    toast(`${SLOTS[ui.slot].label} registrada: ${fmt(result.totals.k)} kcal · ${fmt(result.totals.p)} g de proteína`, 'good');
    ui.selected = new Set();
    ui.result = null;
    ui.slot = null;
    updateHud();
    syncScene();
    goStep(2);
  }

  const builders = [stepDay, stepSlot, stepIngredients, stepPlate];

  /* ------------------------------------------------------------- estructura */
  function moveThumb(animate) {
    const active = segButtons.find((b) => b.dataset.type === state.dayType);
    if (!active || !segThumb) return;
    segButtons.forEach((b) => b.classList.toggle('on', b === active));
    gsap.to(segThumb, { x: active.offsetLeft, width: active.offsetWidth, duration: animate ? 0.55 : 0, ease: 'power3.inOut' });
  }

  function buildTopbar() {
    segButtons = Object.entries(DAY_TYPES).map(([key, D]) =>
      h('button', { class: 'seg-btn', dataset: { type: key }, onClick: () => { chooseDay(key); if (ui.step === 1) $$('.day-card', stepHost).forEach((c, i) => c.classList.toggle('selected', Object.keys(DAY_TYPES)[i] === key)); } }, `${D.icon} ${D.label}`));
    segThumb = h('i', { class: 'seg-thumb' });
    const dateText = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
    return h('header', { class: 'topbar' },
      h('div', { class: 'brand' },
        h('span', { class: 'logo' }), h('div', {}, h('b', {}, 'NutriOrb'), h('small', {}, dateText))),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de día' }, segThumb, segButtons),
      h('div', { class: 'pills' },
        h('span', { class: 'pill' }, `${PROFILE.edad} años · ${PROFILE.estaturaM.toFixed(2)} m · ${PROFILE.pesoKg} kg`),
        h('span', { class: 'pill accent' }, PROFILE.objetivo),
        h('button', { class: 'pill ai-pill', title: 'Estado de la IA', onClick: () => { if (ui.ai.enabled && ui.ai.needsCode && !ui.ai.codeOk) askCode(); else if (!ui.ai.enabled) ensureAi(); } }, '✦ IA …')));
  }

  async function runCoach() {
    if (!(await ensureAi())) return;
    const host = $('.coach-host', hud);
    const btn = $('.coach-btn', hud);
    btn.disabled = true;
    host.replaceChildren(loadingBlock('Analizando tu día…'));
    try {
      const res = await aiCoach({
        dayType: state.dayType,
        consumed: consumed(),
        meals: state.meals.map((m) => ({ slot: m.slot, totals: m.totals })),
        pending: pendingSlots(),
      });
      revealIn(host, h('div', { class: `ai-card coach-${res.estado}` },
        h('div', { class: 'ai-head' }, h('span', { class: 'ai-tag' }, '✦ Coach'), h('b', {}, res.resumen)),
        h('ul', {}, res.consejos.map((c) => h('li', {}, c)))));
    } catch (e) {
      host.replaceChildren(h('p', { class: 'ai-error' }, e.message));
      if (e.needsCode) handleAiError(e);
    } finally {
      btn.disabled = false;
    }
  }

  function buildHud() {
    return h('aside', { class: 'panel hud' },
      h('div', { class: 'hud-head' }, h('h3', {}, 'Tu día'), h('span', { class: 'hud-day tag' })),
      h('p', { class: 'hud-remaining' }),
      h('div', { class: 'meters' },
        buildMeter('k', 'Calorías'), buildMeter('p', 'Proteína'), buildMeter('c', 'Carbohidratos'), buildMeter('f', 'Grasas')),
      h('div', { class: 'coach' },
        h('button', { class: 'btn ai small coach-btn', 'data-fx': 'btn', onClick: () => runCoach() }, '🧠 Coach IA de mi día'),
        h('div', { class: 'ai-host coach-host' })),
      h('h4', {}, 'Comidas registradas'),
      h('ul', { class: 'meals' }),
      h('h4', {}, 'Semana'),
      h('div', { class: 'week' }),
      h('p', { class: 'week-avg' }),
      h('button', { class: 'btn ghost small', 'data-fx': 'btn', onClick: () => { if (!state.meals.length) return; resetDay(); syncScene(); updateHud(); toast('Día reiniciado', 'info'); } }, 'Reiniciar día'));
  }

  // --- montaje
  stepper = h('nav', { class: 'stepper', 'aria-label': 'Pasos' },
    h('div', { class: 'stepper-line' }, h('i')),
    STEPS.map((s, i) => h('button', { class: 'step', onClick: () => goStep(i + 1) }, h('span', { class: 'sn' }, i + 1), h('span', { class: 'sl' }, s.label))));
  stepHost = h('div', { class: 'step-host' });
  hud = buildHud();

  root.replaceChildren(
    buildTopbar(),
    h('main', { class: 'layout' },
      h('section', { class: 'panel wizard' }, stepper, stepHost),
      h('div', { class: 'orb-gap' }),
      hud),
    h('footer', { class: 'foot' }, 'Valores nutricionales aproximados (por 100 g crudos). Orientación general; no sustituye a un profesional de la salud.'));

  bindMicroInteractions(document);
  stepHost.append(builders[0]());
  updateStepper();
  updateHud(false);
  syncScene();
  requestAnimationFrame(() => { moveThumb(false); introTimeline(); });
  aiStatus().then((st) => {
    ui.ai = st;
    updateAiPill();
    const pill = $('.ai-pill');
    if (pill) gsap.fromTo(pill, { scale: 0.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(2)' });
  });
  window.addEventListener('resize', () => moveThumb(false));

  return { goStep, ui };
}
