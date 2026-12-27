import assets from "@/lib/monkey-assets.json";

export type Pose = keyof typeof assets;

export interface BodyMotion {
  time: number;
  gait: number;
  moving: number;
  kind: "vertical" | "ascending" | "descending" | "horizontal" | "hanging" | "air";
  wind: number;
}

type Point = { x: number; y: number };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Deform photographic sprites on a small mesh. Contact points stay near the
// branch while the torso breathes and the extremities follow with a delay.
export class MonkeyRenderer {
  private ctx: CanvasRenderingContext2D | null;
  private images = new Map<Pose, HTMLImageElement>();
  private current: Pose | null = null;
  private previous: Pose | null = null;
  private changedAt = 0;
  private frameSize = 200;
  private extent = 440;
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
  }

  load(poses: Pose[], small: boolean) {
    for (const pose of poses) {
      const src = small ? assets[pose].small : assets[pose].src;
      const existing = this.images.get(pose);
      if (existing?.getAttribute("src") === src) continue;
      const img = new Image();
      img.decoding = "async";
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
    const horizontal = ["walk-a", "walk-b", "walk-c", "hang", "wave-a", "wave-b", "leap", "crouch", "kick", "tuck"].includes(pose);
    let scale = horizontal ? 0.82 : 1;
    if (pose === "wave-a" || pose === "wave-b" || pose === "hang") scale = 0.68;
    const w = this.frameSize * a.size * scale;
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

    const blend = reduced ? 1 : Math.min(1, (now - this.changedAt) / 120);
    if (this.previous && blend < 1) {
      ctx.globalAlpha = 1 - blend;
      this.sprite(this.previous, motion, reduced);
    }
    ctx.globalAlpha = this.previous && blend < 1 ? blend : 1;
    this.sprite(pose, motion, reduced);
    ctx.globalAlpha = 1;
    if (blend >= 1) this.previous = null;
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

    const cols = 5;
    const rows = 6;
    const grid: Point[][] = [];
    const f = this.frameSize;
    for (let j = 0; j <= rows; j++) {
      const row: Point[] = [];
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const v = j / rows;
        let x = left + u * w;
        let y = top + v * h;
        const distance = Math.hypot(x, y) / f;
        const free = smooth(0.04, 0.32, distance);
        const breath = Math.sin(m.time * 2.1);
        const tail = Math.sin(m.time * 3.0 - v * 3.5 - u * 1.8);

        if (m.kind === "horizontal") {
          // Feet remain planted; shoulders, spine and tail carry the stride.
          const height = 1 - v;
          const stride = Math.sin(m.gait * Math.PI * 2);
          y -= height * f * (0.004 * breath + m.moving * 0.008 * Math.abs(stride));
          const tailWeight = 1 - smooth(0.08, 0.38, u);
          y += tailWeight * f * (0.012 * tail + m.moving * 0.014 * Math.sin(m.gait * Math.PI * 2 - 1));
          const limb = smooth(0.55, 0.95, v);
          x += limb * (1 - smooth(0.92, 1, v)) * f * m.moving * 0.018 * Math.sin(m.gait * Math.PI * 2 + u * Math.PI * 2);
          x += height * f * m.wind * 0.004;
        } else if (m.kind === "hanging") {
          const swing = Math.sin(m.time * 3.2 - v * 1.4);
          x += v * v * f * 0.025 * swing;
          y += v * f * 0.004 * breath;
        } else if (m.kind === "air") {
          x += (u - 0.5) * f * 0.012 * Math.sin(m.time * 8);
          y += (1 - u) * f * 0.018 * Math.sin(m.time * 7 - u * 4);
        } else {
          const phase = m.gait * Math.PI * 2;
          if (m.kind === "ascending") {
            // Hind legs push upward while the opposite forelimb reaches.
            // The spine extends and contracts through each climbing cycle.
            const push = Math.sin(phase);
            const reach = Math.sin(phase + Math.PI * .5);
            const upper = 1 - smooth(.25, .55, v);
            const lower = smooth(.5, .85, v);
            const torso = Math.sin(v * Math.PI);
            y += free * f * m.moving * (-.022 * upper * Math.max(0, reach) + .018 * lower * push);
            x += free * f * m.moving * (.012 * torso * push + .014 * (upper - lower) * reach);
            x += free * f * .006 * tail;
            y += free * f * .004 * breath;
          } else if (m.kind === "descending") {
            // Headfirst descent: the lower hands probe for support while
            // the upper hind feet brake and the tail balances the body.
            const brake = Math.sin(phase);
            const probe = Math.sin(phase + 1.2);
            const lower = smooth(.45, 1, v);
            const upper = 1 - smooth(.2, .5, v);
            y += free * f * m.moving * (.014 * lower * probe - .010 * upper * brake);
            x += free * f * m.moving * (.010 * lower * Math.cos(phase) - .012 * upper * probe);
            x += free * f * (.006 + upper * .006) * tail;
            y += free * f * .004 * breath;
          } else {
            x += free * f * .006 * tail;
            y += free * f * .004 * breath;
          }
          // The tail and outer fur respond slightly to the wind.
          x += free * f * m.wind * 0.006 * (0.5 + 0.5 * Math.sin(m.time * 1.7 + v * 4));
          if (pose === "scratch") {
            const head = smooth(0.55, 0.9, u) * (1 - smooth(0.65, 0.9, v));
            y += head * f * 0.009 * Math.sin(m.time * 22);
          }
          if (pose === "present") {
            const arm = smooth(0.65, 1, u);
            y += arm * f * 0.012 * Math.sin(m.time * 3.4);
          } else if (pose === "bored") {
            // Relaxed shoulders and a slow downward nod.
            const head = smooth(.5, .9, u) * (1 - smooth(.7, 1, v));
            y += head * f * (.006 + .005 * Math.sin(m.time * 1.2));
          } else if (pose === "grin") {
            const head = smooth(.5, .9, u) * (1 - smooth(.7, 1, v));
            x += head * f * .005 * Math.sin(m.time * 9);
            y += head * f * .004 * Math.sin(m.time * 12);
          }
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
