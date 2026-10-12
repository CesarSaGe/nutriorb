import gsap from 'gsap';
import { h, fmt } from './dom.js';

/** Anima un número dentro de un elemento (cuenta hasta el valor). */
export function countTo(el, to, { dur = 0.9, dec = 0, suffix = '' } = {}) {
  const from = parseFloat(el.dataset.val ?? '0') || 0;
  el.dataset.val = String(to);
  const obj = { v: from };
  gsap.to(obj, {
    v: to,
    duration: dur,
    ease: 'power3.out',
    overwrite: 'auto',
    onUpdate: () => { el.textContent = fmt(obj.v, dec) + suffix; },
  });
}

/**
 * Micro-interacciones globales por delegación:
 *  data-fx="btn"  → botones (escala al pasar y al presionar)
 *  data-fx="card" → tarjetas (se elevan al pasar)
 */
export function bindMicroInteractions(root = document) {
  const find = (e) => e.target.closest?.('[data-fx]');
  const hoverTo = (el) => (el.dataset.fx === 'card' ? { scale: 1.015, y: -4 } : { scale: 1.04, y: -1 });

  root.addEventListener('pointerover', (e) => {
    const el = find(e);
    if (!el || el.contains(e.relatedTarget) || el.disabled) return;
    gsap.to(el, { ...hoverTo(el), duration: 0.28, ease: 'power2.out', overwrite: 'auto' });
  });
  root.addEventListener('pointerout', (e) => {
    const el = find(e);
    if (!el || el.contains(e.relatedTarget)) return;
    gsap.to(el, { scale: 1, y: 0, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
  });
  root.addEventListener('pointerdown', (e) => {
    const el = find(e);
    if (!el || el.disabled) return;
    gsap.to(el, { scale: 0.95, duration: 0.1, ease: 'power2.out', overwrite: 'auto' });
  });
  root.addEventListener('pointerup', (e) => {
    const el = find(e);
    if (!el) return;
    gsap.to(el, { ...hoverTo(el), duration: 0.45, ease: 'elastic.out(1,0.5)', overwrite: 'auto' });
  });
}

/** Cambia el contenido de un contenedor con salida y entrada animadas. */
export function swapContent(container, build, { dir = 1 } = {}) {
  const old = container.firstElementChild;
  const enter = () => {
    container.replaceChildren();
    const next = build();
    container.append(next);
    next._mount?.();
    const items = next.querySelectorAll('[data-in]');
    gsap.fromTo(next, { opacity: 0, x: 36 * dir }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' });
    if (items.length) {
      gsap.from(items, { opacity: 0, y: 22, duration: 0.55, ease: 'power3.out', stagger: 0.055, delay: 0.08, clearProps: 'transform,opacity' });
    }
    return next;
  };
  if (!old) return enter();
  gsap.to(old, { opacity: 0, x: -30 * dir, duration: 0.22, ease: 'power2.in', onComplete: enter });
  return null;
}

let toastHost;
/** Aviso flotante. kind: 'good' | 'warn' | 'bad' | 'info' */
export function toast(text, kind = 'info') {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const el = h('div', { class: `toast toast-${kind}` }, text);
  toastHost.append(el);
  gsap.fromTo(el, { y: 30, opacity: 0, scale: 0.92 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.8)' });
  gsap.to(el, { opacity: 0, y: -14, duration: 0.4, delay: 2.6, ease: 'power2.in', onComplete: () => el.remove() });
}

/** Sacudida corta (por ejemplo para un texto no reconocido). */
export function shake(el) {
  gsap.fromTo(el, { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1.2,0.3)', clearProps: 'transform' });
}

/** Animación de entrada de la página completa. */
export function introTimeline() {
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  tl.from('#stage', { opacity: 0, duration: 1.6, ease: 'power2.out' })
    .from('.topbar > *', { y: -28, opacity: 0, duration: 0.8, stagger: 0.09 }, 0.15)
    .from('.panel', { y: 60, opacity: 0, duration: 1.0, stagger: 0.16, clearProps: 'transform,opacity' }, 0.3)
    .from('.stepper .step', { scale: 0.6, opacity: 0, duration: 0.6, stagger: 0.07, ease: 'back.out(2)' }, 0.8);
  return tl;
}
