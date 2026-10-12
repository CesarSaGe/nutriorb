import * as THREE from 'three';
import gsap from 'gsap';

/* ---------------------------------------------------------------------------
 * Escena 3D que reacciona a tus macros del día.
 *  - Núcleo líquido: se infla y cambia de color con las calorías.
 *  - Tres anillos de partículas: proteína (turquesa), carbohidratos (ámbar)
 *    y grasas (magenta). Cada anillo se «enciende» según su progreso y se
 *    pone rojo/inestable si te pasas del límite.
 *  - Polvo estelar y parallax con el puntero. Clic = pulso de energía.
 * ------------------------------------------------------------------------- */

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;

const CORE_VERT = /* glsl */ `
${NOISE}
uniform float uTime;
uniform float uEnergy;
uniform float uOver;
uniform float uPulse;
varying vec3 vNormal;
varying vec3 vView;
varying float vNoise;
void main(){
  vec3 p = position;
  float n  = snoise(p * 1.5 + vec3(0.0, uTime * 0.25, 0.0));
  float n2 = snoise(p * 3.4 - vec3(uTime * 0.4));
  float disp = (0.10 + 0.16 * uEnergy + 0.22 * uOver) * n + 0.035 * n2 + uPulse * 0.14;
  p += normal * disp;
  vNoise = n;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const CORE_FRAG = /* glsl */ `
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uRim;
uniform float uPulse;
varying vec3 vNormal;
varying vec3 vView;
varying float vNoise;
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  vec3 col = mix(uColA, uColB, vNoise * 0.5 + 0.5);
  col += uRim * fres * (1.2 + uPulse * 1.5);
  col += uColB * 0.25 * uPulse;
  gl_FragColor = vec4(col, 0.88 + fres * 0.12);
}
`;

const RING_VERT = /* glsl */ `
uniform float uTime;
uniform float uRadius;
uniform float uProgress;
uniform float uPreview;
uniform float uOver;
uniform float uSize;
uniform float uPixel;
uniform float uPulse;
attribute float aAngle;
attribute vec3 aRand;
varying float vLit;
varying float vEdge;
void main(){
  float th = aAngle * 6.2831853;
  float jitter = 1.0 + uOver * 3.2;
  float r = uRadius + (aRand.x - 0.5) * 0.36
          + sin(uTime * 0.9 + aAngle * 42.0 + aRand.z * 6.0) * 0.03 * jitter
          + uPulse * 0.25 * aRand.x;
  float y = (aRand.y - 0.5) * 0.24
          + cos(uTime * 0.7 + aAngle * 31.0 + aRand.x * 5.0) * 0.025 * jitter;
  vec3 p = vec3(cos(th) * r, y, sin(th) * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float lit  = 1.0 - step(uProgress, aAngle);
  float prev = (1.0 - step(uPreview, aAngle)) * (1.0 - lit);
  float pulse = 0.5 + 0.5 * sin(uTime * 3.0 + aAngle * 24.0);
  float edge = smoothstep(0.035, 0.0, abs(aAngle - uProgress)) * step(0.001, uProgress);
  vLit = lit + prev * (0.38 + 0.3 * pulse) + (1.0 - lit - prev) * 0.075 + edge * 1.2;
  vEdge = edge;
  gl_PointSize = uSize * uPixel * (0.55 + aRand.z * 0.9) * (0.55 + vLit * 0.6) * (1.0 + uPulse * 0.6) / max(-mv.z, 0.1);
}
`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uOverColor;
uniform float uOver;
varying float vLit;
varying float vEdge;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  vec3 col = mix(uColor, uOverColor, uOver);
  col += vEdge * 0.5;
  gl_FragColor = vec4(col * (0.55 + vLit * 0.9), a * clamp(vLit, 0.0, 1.0));
}
`;

const DUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uPixel;
attribute float aSeed;
varying float vA;
void main(){
  vec3 p = position;
  p.x += sin(uTime * 0.12 + aSeed * 12.0) * 0.35;
  p.y += cos(uTime * 0.10 + aSeed * 9.0) * 0.35;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vA = 0.25 + 0.5 * fract(aSeed * 7.0);
  gl_PointSize = (1.2 + aSeed * 2.0) * uPixel * (6.0 / max(-mv.z, 0.1));
}
`;
const DUST_FRAG = /* glsl */ `
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vec3(0.6, 0.75, 1.0), smoothstep(0.5, 0.0, d) * vA * 0.55);
}
`;

const COLORS = {
  p: new THREE.Color('#2ee6c8'),
  c: new THREE.Color('#ffb547'),
  f: new THREE.Color('#ff5d8f'),
  over: new THREE.Color('#ff3b4e'),
};

function coreColors(k, over) {
  // Devuelve [A, B, rim] en hex según el avance de calorías.
  if (over > 0.4) return ['#6b0f1d', '#ff4b3a', '#ffb199'];
  if (k < 0.35) return ['#141f6b', '#5b4bff', '#7aa2ff'];
  if (k < 0.8) return ['#0d5f78', '#2ee6c8', '#9ffff0'];
  return ['#8a5a00', '#ffd36b', '#fff2c7'];
}

export class MacroScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.pointer = { x: 0, y: 0 };
    this.time = 0;
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      console.warn('WebGL no disponible, se usa fondo estático.', err);
      document.body.classList.add('no-webgl');
      return;
    }
    this.ok = true;
    this.renderer.setClearColor(0x000000, 0);
    this.pixel = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixel);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(0, 0.4, 9.2);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.#buildCore();
    this.#buildRings();
    this.#buildDust();

    this.rotY = gsap.quickTo(this.group.rotation, 'y', { duration: 1.2, ease: 'power3.out' });
    this.rotX = gsap.quickTo(this.group.rotation, 'x', { duration: 1.2, ease: 'power3.out' });

    this.#bind();
    this.resize();
    this.tick = (_, delta) => this.#frame(delta / 1000);
    gsap.ticker.add(this.tick);
  }

  #buildCore() {
    this.coreUniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uOver: { value: 0 },
      uPulse: { value: 0 },
      uColA: { value: new THREE.Color('#141f6b') },
      uColB: { value: new THREE.Color('#5b4bff') },
      uRim: { value: new THREE.Color('#7aa2ff') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.coreUniforms,
      vertexShader: CORE_VERT,
      fragmentShader: CORE_FRAG,
      transparent: true,
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 30), mat);
    this.core.scale.setScalar(0.8);
    this.group.add(this.core);
  }

  #buildRings() {
    const specs = [
      { key: 'p', radius: 2.05, tilt: [1.2, 0.2, 0.15], count: 2400, speed: 0.12 },
      { key: 'c', radius: 2.7, tilt: [1.38, -0.25, -0.3], count: 3000, speed: -0.09 },
      { key: 'f', radius: 3.35, tilt: [1.05, 0.15, 0.5], count: 3400, speed: 0.07 },
    ];
    this.rings = {};
    for (const s of specs) {
      const geo = new THREE.BufferGeometry();
      const angle = new Float32Array(s.count);
      const rand = new Float32Array(s.count * 3);
      const pos = new Float32Array(s.count * 3); // requerido por three, no se usa
      for (let i = 0; i < s.count; i++) {
        angle[i] = i / s.count;
        rand[i * 3] = Math.random();
        rand[i * 3 + 1] = Math.random();
        rand[i * 3 + 2] = Math.random();
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aAngle', new THREE.BufferAttribute(angle, 1));
      geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 3));
      const uniforms = {
        uTime: { value: 0 },
        uRadius: { value: s.radius },
        uProgress: { value: 0 },
        uPreview: { value: 0 },
        uOver: { value: 0 },
        uSize: { value: 26 },
        uPixel: { value: this.pixel },
        uPulse: { value: 0 },
        uColor: { value: COLORS[s.key].clone() },
        uOverColor: { value: COLORS.over.clone() },
      };
      const mat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.rotation.set(...s.tilt);
      this.group.add(pts);
      this.rings[s.key] = { pts, uniforms, speed: s.speed };
    }
  }

  #buildDust() {
    const n = 1400;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = 5 + Math.random() * 9;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
      pos[i * 3 + 2] = r * Math.cos(ph) - 3;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.dustUniforms = { uTime: { value: 0 }, uPixel: { value: this.pixel } };
    this.dust = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.dustUniforms,
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  #bind() {
    this.onMove = (e) => {
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      this.rotY(this.pointer.x * 0.45);
      this.rotX(this.pointer.y * 0.25);
    };
    this.onResize = () => this.resize();
    this.onVisibility = () => { this.paused = document.hidden; };
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  resize() {
    if (!this.ok) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const mobile = w < 1100;
    // En pantallas chicas la esfera sube y se hace más pequeña para dejar espacio a los paneles.
    this.camera.position.z = mobile ? 11.5 : 9.2;
    this.group.position.y = mobile ? 2.1 : 0.1;
    this.group.position.x = 0;
    this.camera.updateProjectionMatrix();
  }

  #frame(dt) {
    if (this.paused) return;
    const speed = this.reduced ? 0.25 : 1;
    this.time += dt * speed;
    this.coreUniforms.uTime.value = this.time;
    this.dustUniforms.uTime.value = this.time;
    for (const r of Object.values(this.rings)) {
      r.uniforms.uTime.value = this.time;
      r.pts.rotation.z += dt * r.speed * speed;
    }
    this.core.rotation.y += dt * 0.12 * speed;
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Actualiza la escena.
   * @param {{k,p,c,f}} progress  avance 0..1+ de cada macro (consumido)
   * @param {{k,p,c,f}} preview   avance proyectado si registras la comida en curso
   * @param {{k,c,f}} over        0..1 qué tanto te pasaste del límite
   */
  setState(progress, preview = progress, over = { k: 0, c: 0, f: 0 }) {
    if (!this.ok) return;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    for (const key of ['p', 'c', 'f']) {
      const u = this.rings[key].uniforms;
      gsap.to(u.uProgress, { value: clamp01(progress[key]), duration: 1.4, ease: 'power3.out', overwrite: true });
      gsap.to(u.uPreview, { value: clamp01(preview[key]), duration: 1.0, ease: 'power2.out', overwrite: true });
      gsap.to(u.uOver, { value: over[key] ?? 0, duration: 0.9, ease: 'power2.out', overwrite: true });
    }
    const k = Math.max(0, progress.k);
    const overK = Math.max(over.k, over.f * 0.8, over.c * 0.6);
    gsap.to(this.core.scale, { x: 0.78 + 0.45 * Math.min(k, 1.15), y: 0.78 + 0.45 * Math.min(k, 1.15), z: 0.78 + 0.45 * Math.min(k, 1.15), duration: 1.4, ease: 'elastic.out(1,0.7)', overwrite: true });
    gsap.to(this.coreUniforms.uEnergy, { value: Math.min(k, 1.2), duration: 1.2, overwrite: true });
    gsap.to(this.coreUniforms.uOver, { value: overK, duration: 1.0, overwrite: true });
    const [a, b, rim] = coreColors(k, overK);
    for (const [uni, hex] of [[this.coreUniforms.uColA.value, a], [this.coreUniforms.uColB.value, b], [this.coreUniforms.uRim.value, rim]]) {
      const target = new THREE.Color(hex);
      gsap.to(uni, { r: target.r, g: target.g, b: target.b, duration: 1.4, ease: 'power2.inOut', overwrite: true });
    }
  }

  /** Pulso de energía (al registrar una comida o hacer clic). */
  burst() {
    if (!this.ok || this.reduced) return;
    const targets = [this.coreUniforms.uPulse, ...Object.values(this.rings).map((r) => r.uniforms.uPulse)];
    gsap.fromTo(targets, { value: 1 }, { value: 0, duration: 1.6, ease: 'expo.out', stagger: 0.08, overwrite: true });
    gsap.fromTo(this.group.scale, { x: 1.08, y: 1.08, z: 1.08 }, { x: 1, y: 1, z: 1, duration: 1.2, ease: 'elastic.out(1,0.6)' });
  }

  destroy() {
    if (!this.ok) return;
    gsap.ticker.remove(this.tick);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.dispose();
  }
}
