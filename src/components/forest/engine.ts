import * as THREE from "three";
import { PARTICLE_BUDGET, isMobileDevice, pixelRatio } from "./budget";

export type SceneKind = "hero" | "security" | "arches";

export interface SceneOptions {
  host: HTMLElement;
  kind: SceneKind;
  theme?: "night" | "day";
  image?: string;
  original?: boolean;
  reduced: boolean;
  onReady: () => void;
  onError: () => void;
}

const noise = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise2(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
`;

const backgroundVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.99, 1.0);
}`;

const backgroundFragment = `
uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uImageAspect;
uniform float uTime;
uniform float uScroll;
uniform float uArches;
uniform float uOriginal;
uniform float uDay;
uniform vec3 uRipples[3];
varying vec2 vUv;
${noise}

float ellipse(vec2 p, vec2 c, vec2 r) {
  return 1.0 - smoothstep(0.55, 1.0, length((p - c) / r));
}

void main() {
  float screenAspect = uResolution.x / uResolution.y;
  vec2 scale = vec2(1.0);
  if (screenAspect > uImageAspect) scale.y = uImageAspect / screenAspect;
  else scale.x = screenAspect / uImageAspect;

  vec2 uv = (vUv - 0.5) * scale / 1.075 + 0.5;
  // Preserve the upper stone arches when a wide viewport crops the image.
  if (uArches > 0.5 && scale.y < 1.0) {
    uv.y += (1.0 - scale.y / 1.075) * 0.32;
  }
  vec2 coverUv = uv;
  float archFade = 1.0;
  // On portrait screens, show the full landscape below the heading.
  if (uArches > 0.5 && screenAspect < 1.0) {
    float visibleWidth = 0.90;
    float bandHeight = screenAspect / uImageAspect / visibleWidth;
    if (bandHeight < 0.85) {
      float centerY = 0.025 + bandHeight * 0.5;
      // Day theme lifts the landscape so the arches sit behind the heading.
      if (uDay > 0.5) centerY = 0.34 + bandHeight * 0.18;
      uv = vec2((vUv.x - 0.5) * visibleWidth + 0.5, (vUv.y - centerY) / bandHeight + 0.5);
      archFade = smoothstep(0.0, 0.10, uv.y) * (1.0 - smoothstep(0.86, 1.0, uv.y));
    }
  }
  vec2 top = vec2(uv.x, 1.0 - uv.y);

  // Foreground edges move farther than the distant canopy.
  float depth = 0.25 + 0.55 * smoothstep(0.18, 0.5, abs(uv.x - 0.5));
  depth = max(depth, 0.2 + 0.75 * smoothstep(0.68, 1.0, top.y));
  uv += uPointer * vec2(0.018, 0.012) * depth;
  uv.y += uScroll * 0.018 * depth;

  vec3 base = texture2D(uTexture, uv).rgb;
  float green = smoothstep(0.015, 0.16, base.g - max(base.r, base.b) * 0.85);
  float wind = sin(uTime * 0.85 + top.y * 9.0 + top.x * 5.0)
             + 0.45 * sin(uTime * 1.63 + top.x * 17.0 - top.y * 8.0);
  uv.x += wind * 0.00125 * green * (0.35 + depth);
  uv.y += cos(uTime * 0.7 + top.x * 11.0) * 0.00065 * green;

  float water = 0.0;
  if (uOriginal > 0.5 && uArches < 0.5) {
    float falls = max(
      ellipse(top, vec2(0.535, 0.675), vec2(0.035, 0.085)),
      ellipse(top, vec2(0.657, 0.68), vec2(0.052, 0.095))
    );
    falls = max(falls, ellipse(top, vec2(0.515, 0.875), vec2(0.09, 0.055)));
    float bright = smoothstep(0.35, 0.72, dot(base, vec3(0.333)));
    float river = smoothstep(0.91, 0.97, top.y);
    water = max(falls * bright, river * 0.55);
    uv.x += sin(top.y * 150.0 + uTime * 5.0 + top.x * 30.0) * 0.0018 * water;
    uv.y += sin(top.x * 90.0 + uTime * 2.0) * 0.0012 * river;
  }

  for (int i = 0; i < 3; i++) {
    float age = uTime - uRipples[i].z;
    if (age >= 0.0 && age < 2.4) {
      vec2 d = vUv - uRipples[i].xy;
      d.x *= screenAspect;
      float dist = length(d);
      float wave = sin((dist - age * 0.38) * 48.0)
        * exp(-abs(dist - age * 0.38) * 18.0) * (1.0 - age / 2.4);
      uv += normalize(d + vec2(0.00001)) * wave * 0.004;
    }
  }

  if (uDay > 0.5) {
    // Small expanding rain ripples across the wet landscape.
    vec2 cellUv = vec2(top.x * screenAspect, top.y) * 13.0;
    vec2 cell = floor(cellUv);
    float seed = hash(cell);
    vec2 center = vec2(0.25 + 0.5 * hash(cell + 1.7), 0.25 + 0.5 * hash(cell + 4.3));
    float phase = fract(uTime * (0.65 + seed * 0.5) + seed * 7.0);
    vec2 delta = fract(cellUv) - center;
    float radius = length(delta * vec2(1.0, 1.6));
    float ring = sin((radius - phase * 0.45) * 65.0)
      * (1.0 - smoothstep(0.0, 0.09, abs(radius - phase * 0.45)))
      * (1.0 - phase) * smoothstep(0.55, 0.95, top.y);
    uv += delta * ring * 0.0025;
  }

  vec3 c = texture2D(uTexture, clamp(uv, 0.001, 0.999)).rgb;
  if (uDay > 0.5) {
    vec2 px = vec2(1.2) / max(uResolution, vec2(1.0));
    vec3 blur = (
      texture2D(uTexture, clamp(uv + vec2(px.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(uTexture, clamp(uv - vec2(px.x, 0.0), 0.001, 0.999)).rgb +
      texture2D(uTexture, clamp(uv + vec2(0.0, px.y), 0.001, 0.999)).rgb +
      texture2D(uTexture, clamp(uv - vec2(0.0, px.y), 0.001, 0.999)).rgb
    ) * 0.25;
    c = clamp(c + (c - blur) * mix(0.34, 0.62, uArches), 0.0, 1.0);
  }
  vec3 natural = c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 emerald = vec3(l * 0.30, l * 1.02, l * 0.53);
  if (uArches > 0.5) {
    c = mix(emerald, vec3(l * 0.48, l * 1.12, l * 0.72), smoothstep(0.55, 1.0, l));
    c = pow(max(c, vec3(0.0)), vec3(1.28)) * 0.78;
  } else {
    c = mix(c, emerald, 0.72);
    c = pow(max(c, vec3(0.0)), vec3(1.12)) * 0.86;
  }

  float flow = noise2(vec2(top.x * 180.0, top.y * 35.0 + uTime * 3.8));
  c += vec3(0.10, 0.24, 0.16) * water * smoothstep(0.45, 0.9, flow);

  float mist = fbm(vec2(vUv.x * 3.0 - uTime * 0.035, vUv.y * 4.0 + uTime * 0.012));
  float mistBand = 0.35 + 0.65 * (1.0 - abs(vUv.y - 0.38));
  c += vec3(0.025, 0.105, 0.065) * smoothstep(0.35, 0.8, mist) * mistBand;

  vec2 lightOrigin = mix(vec2(0.66, 1.05), vec2(0.78, 1.0), uArches);
  vec2 ld = vUv - lightOrigin;
  float angle = atan(ld.x, -ld.y);
  float rays = pow(0.5 + 0.5 * sin(angle * 31.0 + sin(uTime * 0.22 + angle * 7.0) * 1.8), 5.0);
  float rayFall = exp(-length(ld) * 1.65);
  c += vec3(0.055, 0.14, 0.075) * rays * rayFall * (0.65 + 0.35 * sin(uTime * 0.45));

  if (uDay > 0.5) {
    // Wet daylight: richer greens, cooler shadows, and sun that drifts as the page scrolls.
    float dayL = dot(natural, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(dayL), natural, 1.22);
    c = (c - 0.5) * 1.14 + 0.48;
    c *= vec3(0.98, 1.03, 0.99);
    c = mix(c, vec3(0.78, 0.88, 0.84), smoothstep(0.42, 0.9, mist) * 0.045 * mistBand);
    vec2 dayOrigin = lightOrigin + vec2(uScroll * 0.16 + sin(uTime * 0.11) * 0.025, -uScroll * 0.04);
    vec2 dayLd = vUv - dayOrigin;
    float dayAngle = atan(dayLd.x, -dayLd.y);
    float dayRays = pow(0.5 + 0.5 * sin(dayAngle * 27.0 + sin(uTime * 0.18 + dayAngle * 5.0) * 1.6 + uScroll * 4.0), 4.2);
    float dayFall = exp(-length(dayLd) * 1.28);
    c += vec3(0.20, 0.17, 0.08) * dayRays * dayFall * (0.62 + 0.38 * sin(uTime * 0.32 + uScroll * 2.0));
    float wet = smoothstep(0.18, 0.62, dayL) * (0.35 + 0.65 * green);
    c += vec3(0.10, 0.12, 0.09) * wet * (0.35 + 0.65 * dayRays);
    float streak = pow(0.5 + 0.5 * sin(top.x * 220.0 + top.y * 18.0 + uTime * 9.0), 18.0);
    c += vec3(0.16, 0.20, 0.19) * streak * smoothstep(0.2, 0.85, top.y) * 0.22;
    float fine = pow(0.5 + 0.5 * sin(top.x * 410.0 - top.y * 26.0 + uTime * 13.0), 28.0);
    c += vec3(0.12, 0.16, 0.15) * fine * smoothstep(0.15, 0.9, top.y) * 0.10;
  } else {
    vec2 nightOrigin = lightOrigin + vec2(uScroll * 0.14, uScroll * -0.035);
    vec2 nightLd = vUv - nightOrigin;
    float nightAngle = atan(nightLd.x, -nightLd.y);
    float moon = pow(0.5 + 0.5 * sin(nightAngle * 19.0 + uTime * 0.15 + uScroll * 3.0), 6.0);
    c += vec3(0.035, 0.095, 0.052) * moon * exp(-length(nightLd) * 1.42) * (0.62 + 0.38 * sin(uTime * 0.28));
  }
  vec3 shadeColor = mix(vec3(0.0196, 0.0392, 0.0275), vec3(0.78, 0.87, 0.82), uDay);

  if (uArches < 0.5) {
    vec2 dayEllipse = mix(vec2(0.40, 0.38), vec2(0.62, 0.34), step(screenAspect, 1.0));
    vec2 nightEllipse = mix(vec2(0.43, 0.43), vec2(0.95, 0.48), step(screenAspect, 1.0));
    vec2 q = (vUv - vec2(0.5, 0.51)) / mix(nightEllipse, dayEllipse, uDay);
    float shade = 1.0 - smoothstep(0.28, 1.05, length(q));
    float shadeStrength = mix(0.88, 0.80, step(screenAspect, 1.0));
    // Daytime lifts the name without bleaching the rainforest around it.
    if (uDay > 0.5) shadeStrength = mix(0.30, 0.26, step(screenAspect, 1.0));
    c = mix(c, shadeColor, shade * shadeStrength);
    float bottom = 1.0 - smoothstep(0.0, 0.28, vUv.y);
    c = mix(c, shadeColor, bottom * mix(1.0, 0.38, uDay));
    float upper = smoothstep(0.82, 1.0, vUv.y);
    c = mix(c, shadeColor, upper * mix(0.72, 0.22, uDay));
  } else {
    vec2 reading = (vUv - vec2(0.27, 0.50)) / vec2(0.43, 0.34);
    float localShade = 1.0 - smoothstep(0.35, 1.15, length(reading));
    float mobileShade = step(screenAspect, 1.4);
    float shade = mix(0.12 + localShade * 0.80, mix(0.20, 0.90, smoothstep(0.25, 0.70, vUv.y)), mobileShade);
    if (uDay > 0.5) shade = mix(0.03 + localShade * 0.26, mix(0.08, 0.40, smoothstep(0.25, 0.70, vUv.y)), mobileShade);
    if (screenAspect < 1.0 && screenAspect / uImageAspect / 0.90 < 0.85) shade = 0.08;
    c = mix(c, shadeColor, shade);
    if (screenAspect < 1.0 && screenAspect / uImageAspect / 0.90 < 0.85) {
      if (uDay > 0.5) {
        vec3 fill = texture2D(uTexture, clamp(coverUv, 0.001, 0.999)).rgb;
        float fillL = dot(fill, vec3(0.2126, 0.7152, 0.0722));
        fill = mix(vec3(fillL), fill, 1.16);
        fill = (fill - 0.5) * 1.08 + 0.5;
        fill = mix(fill, shadeColor, 0.16);
        c = mix(fill, c, archFade);
      } else {
        c = mix(shadeColor, c, archFade);
      }
    }
    float bottomEdge = screenAspect < 1.0 ? 0.10 : 0.25;
    float edges = max(1.0 - smoothstep(0.0, bottomEdge, vUv.y), smoothstep(0.85, 1.0, vUv.y));
    c = mix(c, shadeColor, edges);
  }

  gl_FragColor = vec4(c, 1.0);
}`;

const particleVertex = `
attribute vec3 aStart;
attribute float aSeed;
attribute float aSize;
uniform float uTime;
uniform float uIntro;
uniform float uDpr;
uniform float uAspect;
uniform vec3 uPointer;
uniform vec3 uRipples[3];
uniform float uMode;
uniform float uHeroScroll;
uniform float uHeroHeight;
varying float vAlpha;
varying float vSeed;

void main() {
  float t = clamp(uIntro, 0.0, 1.0);
  t = 1.0 - pow(1.0 - t, 3.0);
  vec3 p = mix(aStart, position, t);
  vec4 clip;
  if (uMode < 0.5) {
    p.x += sin(uTime * 0.45 + aSeed * 40.0) * 0.008;
    p.y += cos(uTime * 0.38 + aSeed * 31.0) * 0.010;
    p.xy += uPointer.xy * (0.012 + aSeed * 0.025);
    float heroProgress = clamp(uHeroScroll / 0.8, 0.0, 1.0);
    p.y += heroProgress * 180.0 / max(uHeroHeight, 1.0);
    p.x += sign(p.x) * heroProgress * 0.12;
    clip = vec4(p.xy, 0.0, 1.0);
  } else {
    p += vec3(sin(uTime + aSeed * 50.0), cos(uTime * 0.8 + aSeed * 37.0), sin(uTime * 0.6 + aSeed * 19.0)) * 0.018;
    clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }

  vec2 ndc = clip.xy / clip.w;
  vec2 d = ndc - uPointer.xy;
  d.x *= uAspect;
  float dist = length(d);
  float force = (1.0 - smoothstep(0.0, 0.32, dist)) * uPointer.z;
  vec2 dir = d / max(dist, 0.025);
  vec2 offset = dir * force * force * 0.20;

  for (int i = 0; i < 3; i++) {
    float age = uTime - uRipples[i].z;
    if (age >= 0.0 && age < 2.4) {
      vec2 rd = ndc - (uRipples[i].xy * 2.0 - 1.0);
      rd.x *= uAspect;
      float r = length(rd);
      float wave = exp(-abs(r - age * 0.65) * 12.0) * (1.0 - age / 2.4);
      offset += rd / max(r, 0.02) * wave * 0.13;
    }
  }
  offset.x /= uAspect;
  clip.xy += offset * clip.w;
  gl_Position = clip;
  gl_PointSize = aSize * uDpr * (uMode > 0.5 ? clamp(7.0 / clip.w, 0.65, 1.5) : 1.0);
  vAlpha = (0.7 + 0.3 * (0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 80.0))) * (0.35 + 0.65 * t);
  vAlpha *= 1.0 - smoothstep(0.12, 0.72, uHeroScroll);
  vSeed = aSeed;
}`;

const particleFragment = `
uniform float uDay;
varying float vAlpha;
varying float vSeed;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.0, 0.45, d);
  float glow = pow(1.0 - d, 2.0);
  vec3 color = mix(vec3(0.06, 0.72, 0.40), vec3(0.65, 1.0, 0.76), vSeed * vSeed);
  color = mix(color, mix(vec3(0.02, 0.36, 0.32), vec3(0.10, 0.48, 0.55), vSeed), uDay);
  gl_FragColor = vec4(color, (core * 0.65 + glow * 0.55) * vAlpha);
}`;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createForestScene(options: SceneOptions) {
  const { host, kind, reduced } = options;
  const mobile = isMobileDevice();
  const count = PARTICLE_BUDGET[mobile ? "mobile" : "desktop"][kind];
  const random = seeded(kind === "hero" ? 11 : kind === "security" ? 29 : 47);

  const canvas = document.createElement("canvas");
  canvas.className = "forest-webgl";
  canvas.setAttribute("aria-hidden", "true");

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
    premultipliedAlpha: true,
  });
  renderer.setClearColor(0x000000, 0);
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.z = 8;

  let disposed = false;
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = 0;
  let intro = reduced ? 1 : 0;
  let introStarted = reduced;
  let texture: THREE.Texture | null = null;
  let ready = kind === "security";
  let width = 1;
  let height = 1;
  let dpr = pixelRatio();
  let slowFrames = 0;
  let sampledFrames = 0;

  const ripples = [0, 1, 2].map(() => new THREE.Vector3(0, 0, -10));
  let rippleIndex = 0;
  const pointer = new THREE.Vector3(10, 10, 0);
  const target = new THREE.Vector3(10, 10, 0);
  const smoothPointer = new THREE.Vector2();
  let lastTouch = 0;

  let theme = options.theme ?? "night";
  let textureRequest = 0;
  const uniforms = {
    uDay: { value: theme === "day" ? 1 : 0 },
    uTime: { value: 0 },
    uIntro: { value: intro },
    uDpr: { value: dpr },
    uAspect: { value: 1 },
    uPointer: { value: pointer },
    uRipples: { value: ripples },
    uMode: { value: kind === "security" ? 1 : 0 },
    uHeroScroll: { value: 0 },
    uHeroHeight: { value: 1 },
  };

  let bgMaterial: THREE.ShaderMaterial | null = null;

  if (kind !== "security" && options.image) {
    bgMaterial = new THREE.ShaderMaterial({
      vertexShader: backgroundVertex,
      fragmentShader: backgroundFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexture: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uPointer: { value: smoothPointer },
        uImageAspect: { value: 1 },
        uTime: uniforms.uTime,
        uScroll: { value: 0 },
        uArches: { value: kind === "arches" ? 1 : 0 },
        uOriginal: { value: options.original ? 1 : 0 },
        uDay: uniforms.uDay,
        uRipples: uniforms.uRipples,
      },
    });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMaterial);
    bg.frustumCulled = false;
    bg.renderOrder = 0;
    scene.add(bg);
  }

  const positions = new Float32Array(count * 3);
  const starts = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const group = new THREE.Group();
  scene.add(group);

  type Segment = { a: THREE.Vector3; b: THREE.Vector3; depth: number };
  const segments: Segment[] = [];
  const tips: THREE.Vector3[] = [];

  if (kind === "security") {
    const grow = (a: THREE.Vector3, direction: THREE.Vector3, length: number, depth: number) => {
      const b = a.clone().addScaledVector(direction, length);
      segments.push({ a, b, depth });
      if (depth >= 5) {
        tips.push(b);
        return;
      }
      const branches = depth < 2 ? 3 : 2;
      for (let i = 0; i < branches; i++) {
        const angle = i * (Math.PI * 2 / branches) + depth * 1.7 + random() * 0.8;
        const spread = depth === 0 ? 0.65 : 0.48 + random() * 0.2;
        const next = direction.clone().multiplyScalar(0.85).add(
          new THREE.Vector3(Math.cos(angle) * spread, 0.18, Math.sin(angle) * spread)
        ).normalize();
        grow(b, next, length * (0.69 + random() * 0.08), depth + 1);
      }
    };
    grow(new THREE.Vector3(0, -1.65, 0), new THREE.Vector3(0, 1, 0), 1.05, 0);
    // Roots mirror the trunk and anchor the particle tree.
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const a = new THREE.Vector3(0, -1.6, 0);
      const b = new THREE.Vector3(Math.cos(angle) * 0.65, -1.95, Math.sin(angle) * 0.65);
      const c = new THREE.Vector3(Math.cos(angle) * 1.25, -2.05, Math.sin(angle) * 1.05);
      segments.push({ a, b, depth: 1 }, { a: b, b: c, depth: 2 });
    }
  }

  const ringData = Array.from({ length: count }, () => ({
    angle: random() * Math.PI * 2,
    spread: (random() + random() + random() - 1.5) * 0.075,
    layer: random(),
  }));

  function setHeroPositions() {
    const heading = host.closest("section")?.querySelector("h1");
    const hr = host.getBoundingClientRect();
    const h = heading?.getBoundingClientRect();
    const cx = h ? ((h.left + h.width / 2 - hr.left) / width) * 2 - 1 : 0;
    const cy = h ? 1 - ((h.top + h.height / 2 - hr.top) / height) * 2 : 0.12;

    // Use the actual heading bounds so the particle wreath frames the text.
    let textWidth = width * 0.65;
    if (heading) {
      const range = document.createRange();
      range.selectNodeContents(heading);
      textWidth = range.getBoundingClientRect().width || textWidth;
    }
    const rx = Math.min(0.94, Math.max(mobile ? 0.88 : 0.58, (textWidth / width) * 1.22));
    const ry = mobile ? 0.30 : 0.34;

    for (let i = 0; i < count; i++) {
      const r = ringData[i];
      let x: number, y: number;
      if (r.layer < 0.78) {
        const a = r.angle;
        const leaf = 1 + Math.sin(a * 6.0) * 0.035;
        x = cx + Math.cos(a) * (rx + r.spread) * leaf;
        y = cy + Math.sin(a) * (ry + r.spread * 1.5) + Math.cos(a) * 0.055;
      } else {
        x = (r.angle / Math.PI) - 1;
        y = (r.layer - 0.78) / 0.22 * 2 - 1;
      }
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = 0;
    }
  }

  for (let i = 0; i < count; i++) {
    seeds[i] = random();
    sizes[i] = (mobile ? 3.5 : 4.5) + random() * (mobile ? 4.0 : 6.0);
    let p = new THREE.Vector3();

    if (kind === "security") {
      const choice = random();
      if (choice < 0.43) {
        const s = segments[Math.floor(random() * segments.length)];
        p.lerpVectors(s.a, s.b, random());
        const thickness = 0.018 + (5 - s.depth) * 0.012;
        p.add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(thickness * 2));
      } else if (choice < 0.78) {
        const tip = tips[Math.floor(random() * tips.length)];
        p.copy(tip).add(new THREE.Vector3(
          (random() + random() - 1) * 0.32,
          (random() + random() - 1) * 0.28,
          (random() + random() - 1) * 0.32
        ));
      } else {
        const ring = i % 2;
        const a = random() * Math.PI * 2;
        const radius = 2.45 + (random() - 0.5) * 0.06;
        p.set(Math.cos(a) * radius, Math.sin(a) * radius * 0.32, Math.sin(a) * radius * 0.85);
        if (ring === 1) {
          p.set(Math.cos(a) * 2.65, Math.sin(a) * 2.65, Math.sin(a * 2) * 0.25);
        } else {
          p.y -= 0.25;
        }
      }
      sizes[i] *= 1.0;
      starts[i * 3] = p.x * 1.8 + (random() - 0.5);
      starts[i * 3 + 1] = p.y * 1.8 + (random() - 0.5);
      starts[i * 3 + 2] = p.z * 1.8;
    } else {
      p.set(random() * 2 - 1, random() * 2 - 1, 0);
      starts[i * 3] = random() * 2.6 - 1.3;
      starts[i * 3 + 1] = random() * 2.6 - 1.3;
    }
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aStart", new THREE.BufferAttribute(starts, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  const particleMaterial = new THREE.ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, particleMaterial);
  points.frustumCulled = false;
  points.renderOrder = 2;
  group.add(points);

  if (kind === "security") {
    const linePositions: number[] = [];
    for (const s of segments) linePositions.push(...s.a.toArray(), ...s.b.toArray());
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.38,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    lines.renderOrder = 1;
    group.add(lines);
  }

  canvas.dataset.particles = String(count);
  canvas.dataset.scene = kind;

  function render() {
    if (disposed || !ready) return;
    uniforms.uTime.value = time;
    uniforms.uIntro.value = intro;
    const scrollRect = host.getBoundingClientRect();
    if (kind === "hero") {
      uniforms.uHeroScroll.value = reduced ? 0 : Math.max(0, Math.min(1, -scrollRect.top / Math.max(height, 1)));
      uniforms.uHeroHeight.value = height;
    }
    if (kind === "security") {
      const progress = reduced ? 0 : Math.max(-1, Math.min(1,
        (window.innerHeight / 2 - (scrollRect.top + scrollRect.height / 2)) / window.innerHeight));
      group.rotation.y = Math.sin(time * 0.22) * 0.65 + smoothPointer.x * 0.45 + progress * 0.65;
      group.rotation.x = smoothPointer.y * -0.18;
      group.position.y = Math.sin(time * 0.6) * 0.06;
    }
    if (bgMaterial) {
      const rect = host.getBoundingClientRect();
      bgMaterial.uniforms.uScroll.value = reduced ? 0 : Math.max(-1, Math.min(1, -rect.top / Math.max(height, 1)));
    }
    renderer.render(scene, camera);
  }

  function resize() {
    if (disposed) return;
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(pixelRatio(), dpr, Math.sqrt((3840 * 2160) / (width * height)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    uniforms.uDpr.value = dpr;
    uniforms.uAspect.value = width / height;
    if (bgMaterial) bgMaterial.uniforms.uResolution.value.set(width, height);
    if (kind === "hero") {
      setHeroPositions();
      geometry.attributes.position.needsUpdate = true;
    }
    if (kind === "security") {
      // Keep the entire tree visible in narrow containers.
      camera.position.z = width / height < 1 ? 8 / Math.max(0.55, width / height) : 8;
    }
    render();
  }

  function tick(now: number) {
    frame = 0;
    if (disposed || !visible || document.hidden || reduced) return;
    const elapsed = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(elapsed, 0.05);
    time += dt;
    if (!introStarted) {
      const rect = host.getBoundingClientRect();
      const overlap = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
      const fraction = overlap / Math.max(1, Math.min(rect.height, window.innerHeight));
      if (kind === "hero" || fraction >= 0.25) introStarted = true;
    }
    if (introStarted) {
      intro = Math.min(1, intro + Math.max(0, elapsed) / 0.95);
    }
    canvas.dataset.intro = intro.toFixed(2);

    if (target.z > 0 && lastTouch && now - lastTouch > 1100) target.z = 0;
    if (pointer.x > 5 && target.x < 5) {
      pointer.x = target.x;
      pointer.y = target.y;
    }
    const ease = 1 - Math.exp(-dt * 9);
    pointer.x += (target.x - pointer.x) * ease;
    pointer.y += (target.y - pointer.y) * ease;
    pointer.z += (target.z - pointer.z) * ease;
    const active = target.z > 0;
    smoothPointer.x += ((active ? target.x : 0) - smoothPointer.x) * (1 - Math.exp(-dt * 3));
    smoothPointer.y += ((active ? target.y : 0) - smoothPointer.y) * (1 - Math.exp(-dt * 3));

    // Lower resolution if rendering remains slow.
    if (elapsed < 0.25) {
      sampledFrames++;
      if (elapsed > 0.04) slowFrames++;
      if (sampledFrames >= 120) {
        if (slowFrames > 75 && dpr > 0.8) {
          dpr = Math.max(0.75, dpr - 0.25);
          resize();
        }
        sampledFrames = 0;
        slowFrames = 0;
      }
    }
    render();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    const run = visible && !document.hidden && !disposed && !reduced && ready;
    canvas.dataset.running = String(run);
    if (run && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  const interactionRoot = (host.closest("section") as HTMLElement | null) ?? host;

  function onMove(e: PointerEvent) {
    if (reduced || !visible) return;
    const r = host.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) {
      target.z = 0;
      return;
    }
    target.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 1);
    lastTouch = e.pointerType === "touch" ? performance.now() : 0;
  }

  function onDown(e: PointerEvent) {
    if (reduced) return;
    onMove(e);
    const r = host.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    ripples[rippleIndex].set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, time);
    rippleIndex = (rippleIndex + 1) % ripples.length;
  }

  function onLeave() {
    target.z = 0;
  }

  function onLost(e: Event) {
    e.preventDefault();
    visible = false;
    sync();
    canvas.style.opacity = "0";
    options.onError();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  interactionRoot.addEventListener("pointermove", onMove, { passive: true });
  interactionRoot.addEventListener("pointerdown", onDown, { passive: true });
  interactionRoot.addEventListener("pointerleave", onLeave, { passive: true });
  document.addEventListener("visibilitychange", sync);
  canvas.addEventListener("webglcontextlost", onLost);

  function loaded() {
    if (disposed) return;
    ready = true;
    resize();
    render();
    canvas.classList.add("is-ready");
    options.onReady();
    sync();
  }

  function applyThemeColors(next: "night" | "day") {
    theme = next;
    const day = next === "day";
    uniforms.uDay.value = day ? 1 : 0;
    particleMaterial.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending;
    particleMaterial.needsUpdate = true;
    group.traverse((object) => {
      if (object instanceof THREE.LineSegments) {
        const material = object.material as THREE.LineBasicMaterial;
        material.color.setHex(day ? 0x126b60 : 0x10b981);
        material.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending;
        material.needsUpdate = true;
      }
    });
    canvas.dataset.theme = next;
  }

  function loadTexture(src: string, next: "night" | "day", original: boolean) {
    const request = ++textureRequest;
    new THREE.TextureLoader().load(
      src,
      (loadedTexture) => {
        if (disposed || request !== textureRequest) {
          loadedTexture.dispose();
          return;
        }
        const previous = texture;
        texture = loadedTexture;
        texture.colorSpace = THREE.NoColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        const img = loadedTexture.image as HTMLImageElement;
        bgMaterial!.uniforms.uTexture.value = texture;
        bgMaterial!.uniforms.uImageAspect.value = img.naturalWidth / img.naturalHeight;
        bgMaterial!.uniforms.uOriginal.value = original ? 1 : 0;
        applyThemeColors(next);
        previous?.dispose();
        loaded();
      },
      undefined,
      () => {
        if (!disposed && request === textureRequest) options.onError();
      }
    );
  }

  applyThemeColors(theme);
  if (options.image && bgMaterial) {
    loadTexture(options.image, theme, !!options.original);
  } else {
    loaded();
  }

  if (document.fonts) {
    document.fonts.ready.then(() => {
      if (!disposed && kind === "hero") resize();
    });
  }

  return {
    setTheme(next: "night" | "day", image?: string, original = false) {
      if (disposed) return;
      if (bgMaterial && image) {
        loadTexture(image, next, original);
      } else {
        applyThemeColors(next);
        render();
      }
    },
    setVisible(value: boolean) {
      visible = value;
      if (!value && !reduced) {
        const rect = host.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
          intro = 0;
          introStarted = false;
          uniforms.uIntro.value = 0;
        }
      }
      sync();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      interactionRoot.removeEventListener("pointermove", onMove);
      interactionRoot.removeEventListener("pointerdown", onDown);
      interactionRoot.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
      texture?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
