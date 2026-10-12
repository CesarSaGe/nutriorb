import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './styles/main.css';
import gsap from 'gsap';
import { MacroScene } from './scene/MacroScene.js';
import { mountApp } from './ui/app.js';

gsap.defaults({ ease: 'power3.out', duration: 0.6 });

const canvas = document.getElementById('scene');
const scene = new MacroScene(canvas);
// Clic en cualquier parte libre = pulso de energía en la escena.
canvas.addEventListener('pointerdown', () => scene.burst());

mountApp(document.getElementById('app'), scene.ok ? scene : null);
