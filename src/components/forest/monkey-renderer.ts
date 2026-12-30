import assets from "@/lib/monkey-assets.json";

export type Pose = keyof typeof assets;

export interface BodyMotion {
  time: number;
  gait: number;
  moving: number;
  kind: "vertical" | "ascending" | "descending";
  wind: number;
  wave: number;
}

type Point = { x: number; y: number };
type Part = "reach" | "support" | "push" | "step" | "tail" | "wave" | "head";
type Bone = { part: Part; chain: [number, number][]; radius: number };
type Weight = { bone: Bone; weight: number; along: number };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const bone = (part: Part, radius: number, ...chain: [number, number][]): Bone => ({ part, chain, radius });

// Joint chains use the original square artwork coordinates. Each chain starts
// at the joint attached to the torso, which remains stable during movement.
const RIGS: Partial<Record<Pose, Bone[]>> = {
  "climb-a": [
    bone("reach", .065, [.46, .35], [.37, .29], [.32, .21], [.29, .145]),
    bone("support", .060, [.44, .39], [.36, .36], [.30, .29], [.28, .24]),
    bone("step", .060, [.48, .55], [.42, .55], [.40, .65], [.35, .655]),
    bone("push", .060, [.53, .59], [.48, .65], [.47, .77], [.42, .81]),
    bone("tail", .055, [.60, .59], [.70, .64], [.76, .73], [.75, .81], [.68, .84]),
    bone("head", .075, [.49, .36], [.49, .27]),
  ],
  "climb-b": [
    bone("reach", .065, [.46, .34], [.37, .28], [.31, .20], [.275, .13]),
    bone("support", .055, [.54, .39], [.54, .46], [.46, .47], [.395, .46]),
    bone("step", .060, [.48, .55], [.42, .55], [.415, .65], [.36, .66]),
    bone("push", .060, [.54, .60], [.49, .66], [.50, .79], [.445, .835]),
    bone("tail", .055, [.61, .59], [.71, .65], [.765, .75], [.74, .83], [.675, .845]),
    bone("head", .075, [.51, .37], [.52, .29]),
  ],
  "climb-c": [
    bone("reach", .060, [.44, .37], [.365, .385], [.32, .32], [.295, .26]),
    bone("support", .055, [.47, .42], [.47, .475], [.38, .475], [.32, .47]),
    bone("step", .060, [.48, .55], [.43, .56], [.42, .68], [.365, .685]),
    bone("push", .060, [.54, .61], [.50, .67], [.535, .80], [.475, .845]),
    bone("tail", .055, [.62, .59], [.73, .65], [.80, .74], [.79, .82], [.71, .85]),
    bone("head", .075, [.50, .36], [.49, .27]),
  ],
  "down-a": [
    bone("push", .060, [.57, .41], [.46, .40], [.41, .42], [.365, .425]),
    bone("step", .060, [.55, .51], [.43, .51], [.375, .54]),
    bone("support", .060, [.54, .62], [.44, .65], [.355, .705]),
    bone("reach", .060, [.56, .70], [.46, .72], [.375, .75]),
    bone("tail", .060, [.61, .37], [.60, .25], [.55, .14], [.47, .105], [.425, .16]),
    bone("head", .075, [.59, .59], [.65, .685]),
  ],
  "down-b": [
    bone("push", .060, [.55, .39], [.43, .43], [.38, .485]),
    bone("step", .055, [.55, .48], [.44, .50], [.40, .55]),
    bone("support", .060, [.52, .61], [.43, .65], [.365, .725]),
    bone("reach", .060, [.65, .66], [.65, .78], [.665, .91]),
    bone("tail", .060, [.57, .35], [.565, .22], [.51, .115], [.42, .095], [.37, .15]),
    bone("head", .075, [.59, .52], [.64, .60]),
  ],
  "down-c": [
    bone("push", .060, [.54, .37], [.46, .34], [.455, .24], [.43, .17]),
    bone("step", .055, [.53, .45], [.44, .41], [.36, .41]),
    bone("support", .060, [.50, .63], [.40, .65], [.325, .71]),
    bone("reach", .060, [.53, .69], [.46, .77], [.395, .865]),
    bone("tail", .060, [.59, .37], [.59, .23], [.585, .12], [.52, .075], [.49, .13]),
    bone("head", .075, [.57, .57], [.61, .66]),
  ],
  "wave-a": [
    bone("wave", .075, [.61, .36], [.66, .39], [.685, .31], [.695, .20]),
    bone("tail", .055, [.60, .59], [.66, .67], [.695, .79], [.665, .88], [.59, .88]),
    bone("head", .085, [.49, .34], [.49, .23]),
  ],
};

function project(x: number, y: number, chain: [number, number][]) {
  let total = 0;
  const lengths: number[] = [];
  for (let i = 1; i < chain.length; i++) {
    const l = Math.hypot(chain[i][0] - chain[i - 1][0], chain[i][1] - chain[i - 1][1]);
    lengths.push(l);
    total += l;
  }
  let best = Infinity, along = 0, traveled = 0;
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1], b = chain[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    if (d < best) {
      best = d;
      along = (traveled + lengths[i - 1] * t) / total;
    }
    traveled += lengths[i - 1];
  }
  return { distance: best, along };
}

// Skin the photographic sprites to separate arms, legs, head and tail.
export class MonkeyRenderer {
  private ctx: CanvasRenderingContext2D | null;
  private images = new Map<Pose, HTMLImageElement>();
  private current: Pose | null = null;
  private previous: Pose | null = null;
  private changedAt = 0;
  private frameSize = 200;
  private extent = 440;
  private dpr = 1;
  private weights = new Map<string, Weight[][]>();
  private buffers: HTMLCanvasElement[] = [];

  constructor(private canvas: HTMLCanvasElement, private onLoad?: () => void) {
    this.ctx = canvas.getContext("2d");
  }

  load(poses: Pose[], small: boolean) {
    for (const pose of poses) {
      const src = small ? assets[pose].small : assets[pose].src;
      const existing = this.images.get(pose);
      if (existing?.getAttribute("src") === src) continue;
      const img = new Image();
      img.decoding = "async";
      img.onload = () => this.onLoad?.();
      img.src = src;
      this.images.set(pose, img);
    }
  }

  ready(pose: Pose) {
    const img = this.images.get(pose);
    return !!img && img.complete && img.naturalWidth > 0;
  }

  resize(frameSize: number, dpr: number) {
    this.frameSize = frameSize;
    this.extent = Math.ceil(frameSize * 2.2);
    this.dpr = dpr;
    this.canvas.width = Math.ceil(this.extent * dpr);
    this.canvas.height = Math.ceil(this.extent * dpr);
    this.canvas.style.width = `${this.extent}px`;
    this.canvas.style.height = `${this.extent}px`;
    this.canvas.style.left = `${-this.extent / 2}px`;
    this.canvas.style.top = `${-this.extent / 2}px`;
  }

  dimensions(pose: Pose) {
    const a = assets[pose];
    const w = this.frameSize * a.size;
    const h = w * a.height / a.width;
    return { w, h, left: -w * a.anchorX, top: -h * a.anchorY };
  }

  draw(pose: Pose, motion: BodyMotion, reduced: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.ready(pose)) {
      if (!this.current || !this.ready(this.current)) return;
      pose = this.current;
    }
    const now = performance.now();
    if (pose !== this.current) {
      this.previous = this.current;
      this.current = pose;
      this.changedAt = now;
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.extent, this.extent);
    ctx.translate(this.extent / 2, this.extent / 2);

    const turning = this.previous && (
      (this.previous.startsWith("down-") !== pose.startsWith("down-"))
    );
    const duration = turning ? 120 : 75;
    const blend = reduced ? 1 : smooth(0, 1, (now - this.changedAt) / duration);
    if (this.previous && blend < 1) {
      // Composite both poses additively so overlapping fur stays opaque.
      const layers = [this.previous, pose];
      layers.forEach((layer, index) => {
        let buffer = this.buffers[index];
        if (!buffer) {
          buffer = document.createElement("canvas");
          this.buffers[index] = buffer;
        }
        if (buffer.width !== this.canvas.width || buffer.height !== this.canvas.height) {
          buffer.width = this.canvas.width;
          buffer.height = this.canvas.height;
        }
        const b = buffer.getContext("2d")!;
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.clearRect(0, 0, buffer.width, buffer.height);
        b.setTransform(this.dpr, 0, 0, this.dpr, this.extent / 2 * this.dpr, this.extent / 2 * this.dpr);
        this.ctx = b;
        this.sprite(layer, motion, reduced);
        this.ctx = ctx;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = index === 0 ? "source-over" : "lighter";
        ctx.globalAlpha = index === 0 ? 1 - blend : blend;
        ctx.drawImage(buffer, 0, 0);
        ctx.restore();
      });
    } else {
      this.sprite(pose, motion, reduced);
      this.previous = null;
    }
  }

  private skin(pose: Pose, cols: number, rows: number) {
    const key = `${pose}-${cols}-${rows}`;
    const cached = this.weights.get(key);
    if (cached) return cached;
    const a = assets[pose];
    const result: Weight[][] = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = (a.sourceX + i / cols * a.width) / a.sourceSize;
        const y = (a.sourceY + j / rows * a.height) / a.sourceSize;
        const list: Weight[] = [];
        for (const b of RIGS[pose] ?? []) {
          const p = project(x, y, b.chain);
          const influence = 1 - smooth(b.radius * .45, b.radius * 1.35, p.distance);
          const weight = influence * smooth(0, .65, p.along);
          if (weight > .001) list.push({ bone: b, weight, along: p.along });
        }
        const sum = list.reduce((s, item) => s + item.weight, 0);
        if (sum > 1) for (const item of list) item.weight /= sum;
        result.push(list);
      }
    }
    this.weights.set(key, result);
    return result;
  }

  private sprite(pose: Pose, m: BodyMotion, reduced: boolean) {
    const ctx = this.ctx!;
    const img = this.images.get(pose);
    if (!img || !img.complete || !img.naturalWidth) return;
    const { w, h, left, top } = this.dimensions(pose);
    if (reduced) {
      ctx.drawImage(img, left, top, w, h);
      return;
    }

    const a = assets[pose];
    const cols = this.frameSize < 120 ? 14 : 22;
    const rows = this.frameSize < 120 ? 18 : 28;
    const skin = this.skin(pose, cols, rows);
    const grid: Point[][] = [];
    const f = this.frameSize;
    const unit = f;
    const phase = m.gait * Math.PI * 2;
    const descending = pose.startsWith("down-");
    const climbing = descending || pose.startsWith("climb-");

    for (let j = 0; j <= rows; j++) {
      const row: Point[] = [];
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const v = j / rows;
        let x = left + u * w;
        let y = top + v * h;
        const sx = (a.sourceX + u * a.width) / a.sourceSize;
        const sy = (a.sourceY + v * a.height) / a.sourceSize;
        const breath = Math.sin(m.time * 2.1);

        for (const { bone: b, weight, along } of skin[j * (cols + 1) + i]) {
          let angle = 0;
          const side = Math.floor(m.gait * 2) % 2 === 0 ? 1 : -1;
          switch (b.part) {
            case "reach":
              // The leading hand reaches ahead, then closes and pulls.
              angle = m.moving * (descending ? -.36 : .46) * Math.sin(phase) * side;
              break;
            case "support":
              // Supporting limbs move less because they bear the body weight.
              angle = m.moving * (descending ? .16 : -.22) * Math.sin(phase + .6);
              break;
            case "push":
              angle = m.moving * (descending ? .24 : -.34) * Math.sin(phase + Math.PI * .5);
              break;
            case "step":
              angle = m.moving * (descending ? -.34 : .40) * Math.sin(phase - Math.PI * .5);
              break;
            case "tail":
              angle = (.08 + m.moving * .14) * Math.sin(m.time * 2.4 - along * 2.6)
                + m.moving * .24 * Math.sin(phase - 1.1 - along * 1.8)
                + m.wind * .1;
              break;
            case "wave":
              angle = m.wave * (.46 * Math.sin(m.time * 9.4) + .08);
              break;
            case "head":
              // Look along the climb, then glance aside between reaches.
              angle = m.moving * (descending ? .18 : .16) * Math.sin(phase - .8)
                + m.moving * .07 * Math.sin(m.time * 1.7)
                + (pose === "wave-a" ? .12 * Math.sin(m.time * 3.2) : 0)
                + (pose === "think" ? .1 * Math.sin(m.time * 1.4) : 0)
                + (pose === "grin" ? .06 * Math.sin(m.time * 5.2) : 0)
                + (pose === "bored" ? .05 * Math.sin(m.time * 0.8) : 0)
                + (!climbing ? .055 * Math.sin(m.time * 0.9) : 0);
              break;
          }
          const pivotX = left + (b.chain[0][0] * a.sourceSize - a.sourceX) / a.width * w;
          const pivotY = top + (b.chain[0][1] * a.sourceSize - a.sourceY) / a.height * h;
          const theta = angle * weight;
          const dx = x - pivotX, dy = y - pivotY;
          x = pivotX + dx * Math.cos(theta) - dy * Math.sin(theta);
          y = pivotY + dx * Math.sin(theta) + dy * Math.cos(theta);
        }

        const distance = Math.hypot(left + u * w, top + v * h) / f;
        const free = smooth(.04, .30, distance);
        if (climbing) {
          // The spine lengthens during an upward reach and compresses when
          // the hind feet absorb weight during a headfirst descent.
          const extension = Math.sin(phase - .4);
          const spine = sy - .52;
          y += free * spine * unit * m.moving * extension * (descending ? .08 : .13);
          x += free * f * m.moving * .024 * Math.sin(phase) * Math.sin(v * Math.PI);
          // Shoulders rise into the reach and the hips settle as the feet catch.
          y += free * f * m.moving * .028 * Math.sin(phase - .6) * (1 - v);
          // A small chest turn keeps the face alive while the limbs work.
          x += free * f * m.moving * .012 * Math.sin(phase * .5 + .4) * (1 - Math.abs(v - .38) * 2.2);
        } else {
          x += free * f * .0035 * breath * (sx - .5);
          y += free * f * .0035 * breath;
        }

        if (pose === "scratch") {
          const head = smooth(.55, .9, u) * (1 - smooth(.65, .9, v));
          y += head * f * .009 * Math.sin(m.time * 22);
        } else if (pose === "present") {
          y += smooth(.65, 1, u) * f * .012 * Math.sin(m.time * 3.4);
        } else if (pose === "bored") {
          const head = smooth(.5, .9, u) * (1 - smooth(.7, 1, v));
          y += head * f * (.012 + .01 * Math.sin(m.time * 1.1));
          x += head * f * .01 * Math.sin(m.time * 0.7);
        } else if (pose === "grin") {
          const head = smooth(.5, .9, u) * (1 - smooth(.7, 1, v));
          x += head * f * .012 * Math.sin(m.time * 8);
          y += head * f * .01 * Math.sin(m.time * 11);
        } else if (pose === "think") {
          const head = smooth(.48, .88, u) * (1 - smooth(.72, 1, v));
          x += head * f * .014 * Math.sin(m.time * 1.3);
          y += head * f * .009 * Math.sin(m.time * 1.7);
        } else if (!RIGS[pose]) {
          x += free * f * (.004 * Math.sin(m.time * 2.4 - v * 3) + m.wind * .003);
        }
        row.push({ x, y });
      }
      grid.push(row);
    }

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const s00 = { x: i / cols * img.naturalWidth, y: j / rows * img.naturalHeight };
        const s10 = { x: (i + 1) / cols * img.naturalWidth, y: j / rows * img.naturalHeight };
        const s01 = { x: i / cols * img.naturalWidth, y: (j + 1) / rows * img.naturalHeight };
        const s11 = { x: (i + 1) / cols * img.naturalWidth, y: (j + 1) / rows * img.naturalHeight };
        this.triangle(img, s00, s10, s11, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1]);
        this.triangle(img, s00, s11, s01, grid[j][i], grid[j + 1][i + 1], grid[j + 1][i]);
      }
    }
  }

  private triangle(img: HTMLImageElement, s0: Point, s1: Point, s2: Point, d0: Point, d1: Point, d2: Point) {
    const ctx = this.ctx!;
    const x1 = s1.x - s0.x, x2 = s2.x - s0.x;
    const y1 = s1.y - s0.y, y2 = s2.y - s0.y;
    const det = x1 * y2 - x2 * y1;
    if (Math.abs(det) < 0.0001) return;
    const u1 = d1.x - d0.x, u2 = d2.x - d0.x;
    const v1 = d1.y - d0.y, v2 = d2.y - d0.y;
    const a = (u1 * y2 - u2 * y1) / det;
    const c = (x1 * u2 - x2 * u1) / det;
    const b = (v1 * y2 - v2 * y1) / det;
    const d = (x1 * v2 - x2 * v1) / det;
    const e = d0.x - a * s0.x - c * s0.y;
    const f = d0.y - b * s0.x - d * s0.y;

    const cx = (d0.x + d1.x + d2.x) / 3;
    const cy = (d0.y + d1.y + d2.y) / 3;
    const expand = (p: Point) => {
      const dx = p.x - cx, dy = p.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return { x: p.x + dx / len * 0.65, y: p.y + dy / len * 0.65 };
    };
    const p0 = expand(d0), p1 = expand(d1), p2 = expand(d2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, d, e, f);
    // Draw only the source region needed by this triangle.
    const sx = Math.max(0, Math.min(s0.x, s1.x, s2.x) - 2);
    const sy = Math.max(0, Math.min(s0.y, s1.y, s2.y) - 2);
    const ex = Math.min(img.naturalWidth, Math.max(s0.x, s1.x, s2.x) + 2);
    const ey = Math.min(img.naturalHeight, Math.max(s0.y, s1.y, s2.y) + 2);
    ctx.drawImage(img, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
    ctx.restore();
  }
}
