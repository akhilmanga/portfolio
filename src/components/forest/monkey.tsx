"use client";

import { useEffect, useRef } from "react";
import { pixelRatio } from "./budget";
import { MonkeyRenderer, type BodyMotion, type Pose } from "./monkey-renderer";
import { forestTime, forestWind } from "./wind";
import assets from "@/lib/monkey-assets.json";

type Stop = { kind: "rest" | "expression"; section: string; y: number; start: number; end: number };
type Point = { scroll: number; y: number };
type Limb = { y: number; index: number; bend: number; velocity: number };
type Phase =
  | "prepare" | "jump" | "land" | "lower" | "hang" | "raise"
  | "walk-right" | "kick-prepare" | "kick" | "backflip" | "flip-land"
  | "wave" | "turn" | "walk-left" | "return-prepare" | "return" | "cancel";

type Excursion = {
  limb: Limb;
  phase: Phase;
  elapsed: number;
  duration: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  pose: Pose;
  flip: boolean;
  rotation: number;
  gait: number;
};

type Debris = { x: number; y: number; vx: number; vy: number; age: number; life: number; rotation: number; drop: boolean };

const SECTION_IDS = ["top", "about", "experience", "security", "ai-safety", "projects", "contact"];
const EXPRESSIONS: Pose[] = ["present", "bored", "grin", "scratch", "think"];
const POSES = Object.keys(assets) as Pose[];
const VERTICAL: Pose[] = [
  "neutral", "bored", "grin", "scratch", "think", "present",
  "climb-a", "climb-b", "climb-c", "down-a", "down-b", "down-c",
];
const UP_CYCLE: Pose[] = ["climb-a", "climb-c", "climb-b", "climb-c"];
const DOWN_CYCLE: Pose[] = ["down-a", "down-c", "down-b", "down-c"];
const WALK_CYCLE: Pose[] = ["walk-a", "walk-c", "walk-b", "walk-c"];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
};

// Capuchins climb with diagonal hand-over-hand reaches, descend headfirst
// using their limbs as brakes, and crouch before leaping between branches.
export function ForestMonkey() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monkeyRef = useRef<HTMLDivElement>(null);
  const spriteRef = useRef<HTMLCanvasElement>(null);
  const greetingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const monkey = monkeyRef.current;
    const sprite = spriteRef.current;
    const greeting = greetingRef.current;
    if (!root || !canvas || !monkey || !sprite || !greeting) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const renderer = new MonkeyRenderer(sprite);
    const branch = new Image();
    const horizontal = new Image();
    branch.decoding = horizontal.decoding = "async";
    branch.src = "/images/monkey/branch.webp";
    horizontal.src = "/images/monkey/horizontal-branch.webp";

    let width = 0, height = 0;
    let mobile = false;
    let frameSize = 200;
    let branchWidth = 64;
    let horizontalHeight = 90;
    let baseX = 60, amplitude = 12;
    let branchEnd = 0;
    let stops: Stop[] = [];
    let points: Point[] = [];
    let limbs: Limb[] = [];
    let currentY = 0, targetY = 0;
    let lastScroll = window.scrollY;
    let lastScrollTime = performance.now();
    let direction: "down" | "up" = "down";
    let turnedAt = 0;
    let moving = false;
    let lastMovement = 0;
    let idleSince = performance.now();
    let gait = 0;
    let frame = 0, lastTime = 0, idleTimer = 0;
    let disposed = false, initialized = false;
    let activeStop = "";
    let expressionOffset = 0;
    let dirty = true;
    let lastBranchDraw = 0;
    let excursion: Excursion | null = null;
    let cooldownUntil = 0;
    let extraLoaded = false;
    let smallImages = false;
    const debris: Debris[] = [];
    let dripTimer = 0;

    function branchX(y: number) {
      const wavelength = mobile ? 420 : 600;
      return baseX + Math.sin((y / wavelength) * Math.PI * 2 - 0.6) * amplitude;
    }

    function rightX(y: number) {
      return width - (mobile ? 7 : 18) + Math.sin(y / 310 + 1.2) * (mobile ? 4 : 10);
    }

    function limbStart(limb: Limb) {
      const left = branchX(limb.y);
      return left + (width - left) * 0.3;
    }

    function limbY(limb: Limb, x: number) {
      const start = limbStart(limb);
      const t = clamp((x - start) / Math.max(1, width - start), 0, 1);
      const curve = Math.sin(t * Math.PI) * (mobile ? 4 : 11) * (limb.index % 2 ? -0.7 : 1);
      const sway = media.matches ? 0 : Math.sin(forestTime() * 0.9 + limb.index) * (mobile ? 0.6 : 1.5);
      return limb.y + curve + (limb.bend + sway) * Math.sin(t * Math.PI * 0.85);
    }

    function surface(limb: Limb, x: number) {
      return limbY(limb, x) - horizontalHeight * 0.045;
    }

    function positionFor(scroll: number) {
      if (!points.length) return 0;
      if (scroll <= points[0].scroll) return points[0].y;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (scroll <= b.scroll) {
          if (b.scroll <= a.scroll) return b.y;
          return lerp(a.y, b.y, ease((scroll - a.scroll) / (b.scroll - a.scroll)));
        }
      }
      return points[points.length - 1].y;
    }

    function stopAt(scroll: number) {
      return stops.find((s) => scroll >= s.start - 1 && scroll <= s.end + 1);
    }

    function loadExtra() {
      if (disposed) return;
      extraLoaded = true;
      renderer.load(POSES.filter((p) => !VERTICAL.includes(p) && !p.startsWith("banana")), smallImages);
    }

    function measure() {
      if (disposed) return;
      const oldWidth = width;
      width = document.documentElement.clientWidth;
      height = window.innerHeight;
      mobile = width < 768;
      if (mobile) {
        frameSize = width < 360 ? 76 : 88;
        branchWidth = 30;
        horizontalHeight = 38;
        amplitude = 3;
        baseX = 22;
      } else if (width < 1200) {
        frameSize = 142;
        branchWidth = 46;
        horizontalHeight = 66;
        amplitude = 10;
        baseX = 43;
      } else {
        frameSize = width >= 1600 ? 220 : 200;
        branchWidth = width >= 1600 ? 90 : 80;
        horizontalHeight = width >= 1600 ? 112 : 96;
        amplitude = width >= 1600 ? 22 : 16;
        baseX = width >= 1600 ? 82 : 68;
      }

      const dpr = pixelRatio();
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.resize(frameSize, dpr);
      smallImages = width < 1200;
      renderer.load(VERTICAL, smallImages);
      if (extraLoaded) loadExtra();

      const scroll = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - height);
      const sections = SECTION_IDS.flatMap((id) => {
        const el = document.getElementById(id);
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ id, top: r.top + scroll, bottom: r.bottom + scroll, height: r.height }];
      });

      const previousLimbs = limbs;
      limbs = Array.from(document.querySelectorAll<HTMLElement>("[data-horizontal-branch]")).map((el, index) => {
        const r = el.getBoundingClientRect();
        return {
          y: r.top + scroll + r.height * 0.43,
          index,
          bend: previousLimbs[index]?.bend ?? 0,
          velocity: previousLimbs[index]?.velocity ?? 0,
        };
      });
      if (excursion) {
        const replacement = limbs[excursion.limb.index];
        if (replacement && oldWidth === width) excursion.limb = replacement;
        else finishExcursion(performance.now());
      }

      const raw: Omit<Stop, "start" | "end">[] = [];
      const scrolls: number[] = [];
      sections.forEach((section, i) => {
        const y = section.top + section.height / 2;
        raw.push({ kind: "rest", section: section.id, y });
        scrolls.push(clamp(y - height / 2, 0, maxScroll));
        const next = sections[i + 1];
        if (next) {
          const boundary = (section.bottom + next.top) / 2;
          raw.push({ kind: "expression", section: section.id, y: boundary });
          scrolls.push(clamp(boundary - height / 2, 0, maxScroll));
        }
      });

      stops = raw.map((s, i) => {
        const before = i > 0 ? scrolls[i] - scrolls[i - 1] : scrolls[i];
        const after = i < raw.length - 1 ? scrolls[i + 1] - scrolls[i] : maxScroll - scrolls[i];
        const desired = Math.min(70, height * 0.08);
        return {
          ...s,
          start: Math.max(0, scrolls[i] - Math.min(desired, Math.max(0, before) * 0.22)),
          end: Math.min(maxScroll, scrolls[i] + Math.min(desired, Math.max(0, after) * 0.22)),
        };
      });
      if (stops[0] && stops[1]) stops[0].end = Math.max(stops[0].end, Math.min(70, stops[1].start * 0.3));
      const last = stops[stops.length - 1];
      if (last && last.end >= maxScroll - 1) last.end = maxScroll;

      points = [];
      for (const s of stops) {
        points.push({ scroll: s.start, y: s.y });
        if (s.end > s.start) points.push({ scroll: s.end, y: s.y });
      }
      branchEnd = sections.length ? sections[sections.length - 1].bottom - 8 : 0;
      targetY = positionFor(scroll);
      if (!initialized || media.matches) {
        currentY = targetY;
        initialized = true;
      }
      dirty = true;
      wake();
    }

    function drawVertical(scroll: number, right: boolean) {
      const bw = right ? branchWidth * 0.58 : branchWidth;
      const tileHeight = bw * branch.naturalHeight / branch.naturalWidth;
      const step = 12;
      const bottom = Math.min(height, branchEnd - scroll);
      for (let y = 0; y < bottom; y += step) {
        const docY = y + scroll;
        let remaining = Math.min(step, bottom - y);
        let offset = 0;
        while (remaining > 0.01) {
          const shifted = docY + offset + (right ? tileHeight * 0.37 : 0);
          const within = ((shifted % tileHeight) + tileHeight) % tileHeight;
          const length = Math.min(remaining, tileHeight - within);
          const x = right ? rightX(docY + offset) : branchX(docY + offset);
          const taper = clamp((branchEnd - docY - offset) / 110, 0, 1);
          const w = bw * (0.15 + 0.85 * taper);
          ctx!.drawImage(
            branch, 0, within / tileHeight * branch.naturalHeight,
            branch.naturalWidth, Math.max(0.1, length / tileHeight * branch.naturalHeight),
            x - w / 2, y + offset, w, length + 0.7
          );
          offset += length;
          remaining -= length;
        }
      }
    }

    // Draw a curved branch by mapping narrow vertical strips of the same
    // photographic bark and foliage along a continuous path.
    function drawCurved(
      start: number,
      end: number,
      path: (x: number) => number,
      thickness: number,
      scroll: number,
      seed: number,
      taperStart: boolean
    ) {
      const tileWidth = thickness * horizontal.naturalWidth / horizontal.naturalHeight;
      const step = mobile ? 9 : 14;
      for (let x = start; x < end; x += step) {
        const length = Math.min(step, end - x);
        const distance = x - start;
        const within = ((distance + seed * tileWidth * 0.29) % tileWidth + tileWidth) % tileWidth;
        const usable = Math.min(length, tileWidth - within);
        const t = distance / Math.max(1, end - start);
        const grow = taperStart ? 0.28 + 0.72 * ease(distance / (mobile ? 18 : 38)) : 1;
        const taper = grow * (1 - 0.18 * t);
        const y = path(x) - scroll;
        const slope = (path(x + 2) - path(x - 2)) / 4;
        const h = thickness * taper;
        ctx!.save();
        ctx!.translate(x, y);
        ctx!.rotate(Math.atan(slope));
        ctx!.drawImage(
          horizontal,
          within / tileWidth * horizontal.naturalWidth, 0,
          Math.max(0.1, usable / tileWidth * horizontal.naturalWidth), horizontal.naturalHeight,
          0, -h / 2, usable / Math.cos(Math.atan(slope)) + 0.8, h
        );
        ctx!.restore();
        if (usable < length - 0.01) {
          const rest = length - usable;
          ctx!.drawImage(
            horizontal, 0, 0, rest / tileWidth * horizontal.naturalWidth, horizontal.naturalHeight,
            x + usable, path(x + usable) - scroll - h / 2, rest + 0.8, h
          );
        }
      }
    }

    function drawBranches(scroll: number, now: number) {
      ctx!.clearRect(0, 0, width, height);
      if (!branch.complete || !branch.naturalWidth) return;
      drawVertical(scroll, false);
      ctx!.globalAlpha = 0.82;
      drawVertical(scroll, true);
      ctx!.globalAlpha = 1;

      if (horizontal.complete && horizontal.naturalWidth) {
        for (const limb of limbs) {
          const screenY = limb.y - scroll;
          if (screenY < -420 || screenY > height + 420) continue;
          const left = branchX(limb.y);
          const start = limbStart(limb);

          // Flowing vines sweep from the left trunk into the right-hand
          // canopy, alternating their direction between sections.
          const bendDirection = limb.index % 2 ? -1 : 1;
          const flow = (x: number) => {
            const t = clamp((x - left) / Math.max(1, width - left), 0, 1);
            const reach = mobile ? 62 : 125;
            const wind = media.matches ? 0 : forestWind(forestTime()) * (mobile ? 1 : 3);
            const sweep = bendDirection * Math.cos(t * Math.PI) * -reach;
            const wave = Math.sin(t * Math.PI * 2 + limb.index * .65) * Math.sin(t * Math.PI);
            return limb.y + sweep * .72 + (wave * (mobile ? 12 : 30) + wind) * Math.sin(t * Math.PI);
          };
          ctx!.globalAlpha = .88;
          drawCurved(left, width + 4, flow, horizontalHeight * .55, scroll, limb.index + 1, true);
          ctx!.globalAlpha = 1;
          drawCurved(start, width + 4, (x) => limbY(limb, x), horizontalHeight, scroll, limb.index, true);
        }
      }

      // Smaller branches extend along the outer edges within each section,
      // carrying the same bark and foliage between the main limbs.
      if (horizontal.complete && horizontal.naturalWidth) {
        for (let i = 0; i < limbs.length; i++) {
          const limb = limbs[i];
          const nextY = limbs[i + 1]?.y ?? branchEnd;
          const mid = (limb.y + nextY) / 2;
          if (mid - scroll < -250 || mid - scroll > height + 250) continue;
          const wind = media.matches ? 0 : forestWind(forestTime() + i) * 3;

          const rightStart = width - (mobile ? 24 : Math.min(110, width * .075));
          const rightFlow = (x: number) => {
            const t = clamp((x - rightStart) / (width - rightStart), 0, 1);
            return mid - (1 - t) * (mobile ? 35 : 85) + Math.sin(t * Math.PI) * (mobile ? 5 : 16) + wind * (1 - t);
          };
          ctx!.globalAlpha = .72;
          drawCurved(rightStart, width + 4, rightFlow, horizontalHeight * .48, scroll, i + 2, true);

          const left = branchX(mid + 100);
          const leftEnd = left + (mobile ? 18 : 65);
          const leftFlow = (x: number) => {
            const t = clamp((x - left) / (leftEnd - left), 0, 1);
            return mid + 100 - t * t * (mobile ? 25 : 65) + wind * t;
          };
          drawCurved(left, leftEnd, leftFlow, horizontalHeight * .42, scroll, i + 3, false);
          ctx!.globalAlpha = 1;
        }
      }

      for (const d of debris) {
        const alpha = 1 - d.age / d.life;
        ctx!.save();
        ctx!.globalAlpha = clamp(alpha * 1.5, 0, 1);
        ctx!.translate(d.x, d.y - scroll);
        if (d.drop) {
          ctx!.fillStyle = "rgba(190, 225, 220, .75)";
          ctx!.beginPath();
          ctx!.ellipse(0, 0, 1.1, 2.4, 0, 0, Math.PI * 2);
          ctx!.fill();
        } else {
          ctx!.rotate(d.rotation);
          ctx!.fillStyle = document.documentElement.dataset.forestTheme === "day" ? "#4d8b35" : "#326b3d";
          ctx!.beginPath();
          ctx!.ellipse(0, 0, mobile ? 2.5 : 4, mobile ? 1.2 : 1.8, 0, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.restore();
      }
      lastBranchDraw = now;
    }

    function burst(x: number, y: number, amount: number) {
      const count = mobile ? Math.ceil(amount / 2) : amount;
      const day = document.documentElement.dataset.forestTheme === "day";
      for (let i = 0; i < count; i++) {
        debris.push({
          x: x + (Math.random() - 0.5) * 24,
          y,
          vx: (Math.random() - 0.5) * 100,
          vy: -30 - Math.random() * 90,
          age: 0,
          life: 0.8 + Math.random() * 0.7,
          rotation: Math.random() * Math.PI * 2,
          drop: day && i % 2 === 0,
        });
      }
      if (debris.length > 40) debris.splice(0, debris.length - 40);
    }

    function landingX(limb: Limb) {
      return limbStart(limb) + Math.min(mobile ? 28 : 70, (width - limbStart(limb)) * 0.12);
    }

    function rightStop(limb: Limb) {
      return rightX(limb.y) - frameSize * (mobile ? 0.48 : 0.43);
    }

    function enter(e: Excursion, phase: Phase) {
      e.phase = phase;
      e.elapsed = 0;
      e.fromX = e.x;
      e.fromY = e.y;
      const limb = e.limb;
      switch (phase) {
        case "prepare": e.duration = 0.65; break;
        case "jump": e.duration = mobile ? 0.8 : 1.0; break;
        case "land": e.duration = 0.3; break;
        case "lower": e.duration = 0.55; break;
        case "hang": e.duration = 1.8; break;
        case "raise": e.duration = 0.65; break;
        case "walk-right":
          e.duration = clamp(Math.abs(rightStop(limb) - e.x) / (mobile ? 105 : 260), 1.4, 4.8);
          break;
        case "kick-prepare": e.duration = 0.28; break;
        case "kick": e.duration = 0.32; break;
        case "backflip": e.duration = 1.0; break;
        case "flip-land": e.duration = 0.3; break;
        case "wave": e.duration = 2.0; break;
        case "turn": e.duration = 0.25; break;
        case "walk-left":
          e.duration = clamp(Math.abs(e.x - landingX(limb)) / (mobile ? 115 : 290), 1.4, 4.5);
          break;
        case "return-prepare": e.duration = 0.35; break;
        case "return": e.duration = mobile ? 0.8 : 1.0; break;
        case "cancel": e.duration = 0.45; break;
      }
      monkey!.dataset.action = phase;
    }

    const NEXT: Partial<Record<Phase, Phase>> = {
      prepare: "jump",
      jump: "land",
      land: "lower",
      lower: "hang",
      hang: "raise",
      raise: "walk-right",
      "walk-right": "kick-prepare",
      "kick-prepare": "kick",
      kick: "backflip",
      backflip: "flip-land",
      "flip-land": "wave",
      wave: "turn",
      turn: "walk-left",
      "walk-left": "return-prepare",
      "return-prepare": "return",
    };

    function finishExcursion(now: number) {
      excursion = null;
      cooldownUntil = now + 14000;
      idleSince = now;
      delete monkey!.dataset.action;
      greeting!.style.opacity = "0";
      dirty = true;
    }

    function tryStart(now: number, scroll: number) {
      if (media.matches || excursion || moving || now < cooldownUntil) return;
      if (now - idleSince < 4200 || now - lastScrollTime < 4200) return;
      if (!["walk-a", "walk-b", "walk-c", "hang", "leap", "crouch", "kick", "tuck", "wave-a", "wave-b"].every((p) => renderer.ready(p as Pose))) {
        if (!extraLoaded) loadExtra();
        return;
      }
      const candidates = limbs.filter((limb) => {
        const y = limb.y - scroll;
        return y > 64 + frameSize * 0.65 && y < height - frameSize * 0.65;
      });
      if (!candidates.length) return;
      candidates.sort((a, b) => Math.abs(a.y - currentY) - Math.abs(b.y - currentY));
      const limb = candidates[0];
      const x = branchX(currentY);
      excursion = {
        limb, phase: "prepare", elapsed: 0, duration: 0.65,
        fromX: x, fromY: currentY, x, y: currentY,
        pose: "present", flip: false, rotation: 0, gait: 0,
      };
      enter(excursion, "prepare");
    }

    function impact(limb: Limb, x: number, strength: number) {
      limb.velocity += strength;
      burst(x, surface(limb, x), strength > 60 ? 7 : 4);
      dirty = true;
    }

    function updateExcursion(e: Excursion, dt: number, now: number) {
      e.elapsed += dt;
      const t = clamp(e.elapsed / e.duration, 0, 1);
      const limb = e.limb;
      const land = landingX(limb);
      const right = rightStop(limb);
      const flipLand = right - frameSize * (mobile ? 0.65 : 0.85);
      e.rotation = 0;

      switch (e.phase) {
        case "prepare":
          e.x = branchX(currentY);
          e.y = currentY;
          e.pose = t < 0.45 ? "present" : "crouch";
          e.flip = false;
          break;
        case "jump": {
          const tx = land, ty = surface(limb, land);
          e.x = lerp(e.fromX, tx, t);
          e.y = lerp(e.fromY, ty, t) - Math.sin(t * Math.PI) * frameSize * 0.55;
          e.pose = t < 0.82 ? "leap" : "crouch";
          e.rotation = lerp(-0.32, 0.28, t);
          e.flip = false;
          break;
        }
        case "land":
          e.x = land;
          e.y = surface(limb, land);
          e.pose = t < 0.65 ? "crouch" : "walk-a";
          break;
        case "lower": {
          const x = land + frameSize * 0.12;
          e.x = lerp(e.fromX, x, ease(t));
          const top = surface(limb, x);
          const bottom = limbY(limb, x);
          if (t < .5) {
            const p = ease(t * 2);
            e.pose = "tuck";
            e.y = lerp(top - frameSize * .12, bottom + frameSize * .12, p);
            e.rotation = p * Math.PI;
          } else {
            const p = ease((t - .5) * 2);
            e.pose = "hang";
            e.y = bottom;
            e.rotation = lerp(-.28, 0, p);
          }
          break;
        }
        case "hang": {
          e.x = land + frameSize * 0.12;
          e.y = limbY(limb, e.x);
          e.pose = "hang";
          // Damped pendulum motion around the gripping feet.
          e.rotation = Math.sin(e.elapsed * 4.2) * 0.20 * Math.exp(-e.elapsed * 0.45);
          break;
        }
        case "raise": {
          e.x = land + frameSize * 0.12;
          if (t < .35) {
            const p = ease(t / .35);
            e.pose = "hang";
            e.y = limbY(limb, e.x);
            e.rotation = -.3 * Math.sin(p * Math.PI);
          } else if (t < .72) {
            const p = ease((t - .35) / .37);
            e.pose = "tuck";
            e.y = lerp(limbY(limb, e.x) + frameSize * .12, surface(limb, e.x) - frameSize * .12, p);
            e.rotation = lerp(Math.PI, 0, p);
          } else {
            e.pose = "crouch";
            e.y = surface(limb, e.x);
            e.rotation = 0;
          }
          break;
        }
        case "walk-right":
        case "walk-left": {
          const destination = e.phase === "walk-right" ? right : land;
          // Accelerate gradually and slow down before stopping.
          const p = t < 0.15 ? (t * t) / (0.3 * 0.85)
            : t > 0.85 ? 1 - ((1 - t) * (1 - t)) / (0.3 * 0.85)
            : (t - 0.075) / 0.85;
          const previousX = e.x;
          e.x = lerp(e.fromX, destination, clamp(p, 0, 1));
          e.y = surface(limb, e.x);
          e.gait += Math.abs(e.x - previousX) / (frameSize * 0.32);
          e.pose = WALK_CYCLE[Math.floor(e.gait * 4) % WALK_CYCLE.length];
          e.flip = e.phase === "walk-left";
          const slope = (limbY(limb, e.x + 3) - limbY(limb, e.x - 3)) / 6;
          e.rotation = Math.atan(slope);
          break;
        }
        case "kick-prepare":
          e.flip = false;
          e.pose = "crouch";
          e.x = right;
          e.y = surface(limb, right);
          break;
        case "kick": {
          const kick = renderer.dimensions("kick");
          const kickX = width - (kick.left + kick.w) + 2;
          e.x = lerp(e.fromX, kickX, ease(t * 1.6));
          e.y = surface(limb, right) - frameSize * 0.28 - Math.sin(t * Math.PI) * frameSize * 0.12;
          e.pose = "kick";
          e.flip = false;
          e.rotation = -0.08 * Math.sin(t * Math.PI);
          break;
        }
        case "backflip": {
          const tx = flipLand;
          const ty = surface(limb, tx);
          const centerOffset = frameSize * 0.22;
          e.x = lerp(e.fromX, tx, ease(t));
          const base = lerp(e.fromY, ty - centerOffset, t);
          e.y = base - Math.sin(t * Math.PI) * frameSize * 0.65;
          e.pose = t > 0.12 && t < 0.86 ? "tuck" : "crouch";
          // Facing right, a backflip rotates counterclockwise.
          e.rotation = -ease(t) * Math.PI * 2;
          e.flip = false;
          if (t > 0.86) {
            e.y = lerp(e.y, ty, (t - 0.86) / 0.14);
            e.rotation = 0;
          }
          break;
        }
        case "flip-land":
          e.x = flipLand;
          e.y = surface(limb, flipLand);
          e.pose = "crouch";
          break;
        case "wave":
          e.x = flipLand;
          e.y = surface(limb, flipLand);
          e.pose = Math.floor(e.elapsed / 0.32) % 2 === 0 ? "wave-a" : "wave-b";
          e.rotation = Math.sin(e.elapsed * 5) * 0.025;
          break;
        case "turn":
          e.pose = "crouch";
          e.flip = t > 0.5;
          e.y = surface(limb, e.x);
          break;
        case "return-prepare":
          e.pose = "crouch";
          e.flip = true;
          e.y = surface(limb, e.x);
          break;
        case "return":
        case "cancel": {
          const tx = branchX(currentY), ty = currentY;
          e.x = lerp(e.fromX, tx, t);
          e.y = lerp(e.fromY, ty, t) - Math.sin(t * Math.PI) * frameSize * (e.phase === "cancel" ? 0.3 : 0.5);
          e.flip = tx < e.fromX;
          e.pose = t < 0.85 ? "leap" : "neutral";
          e.rotation = e.pose === "leap" ? (e.flip ? -1 : 1) * lerp(-0.25, 0.25, t) : 0;
          if (e.pose === "neutral") e.flip = false;
          break;
        }
      }

      if (t >= 1) {
        if (e.phase === "return" || e.phase === "cancel") {
          finishExcursion(now);
          return;
        }
        const next = NEXT[e.phase];
        if (next) {
          if (next === "land" || next === "flip-land") impact(limb, e.x, next === "flip-land" ? 85 : 65);
          if (next === "backflip") burst(width - 8, e.y, 8);
          if (next === "raise") limb.velocity += 35;
          const remainder = Math.max(0, e.elapsed - e.duration);
          enter(e, next);
          if (remainder > .001) updateExcursion(e, remainder, now);
        }
      }
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || document.hidden) return;
      const dt = lastTime ? Math.max(0, Math.min((now - lastTime) / 1000, 1)) : 1 / 60;
      lastTime = now;
      const scroll = window.scrollY;
      const reduced = media.matches;
      targetY = positionFor(scroll);

      const previous = currentY;
      if (reduced) {
        currentY = targetY;
      } else {
        const distance = Math.abs(targetY - currentY);
        if (distance > height * 1.25) {
          currentY = targetY - Math.sign(targetY - currentY) * height * 0.35;
        }
        const sinceScroll = now - lastMovement;
        const speed = sinceScroll > 450 ? 24 : 14;
        currentY += (targetY - currentY) * (1 - Math.exp(-dt * speed));
        if (Math.abs(targetY - currentY) < 0.75 || sinceScroll > 900) currentY = targetY;
      }
      gait += Math.abs(currentY - previous) / (frameSize * 0.42);

      const settled = Math.abs(targetY - currentY) < 1;
      if (moving && (reduced || (settled && now - lastMovement > 140))) {
        moving = false;
        idleSince = now;
      }

      const stop = stopAt(scroll);
      const stopKey = stop ? `${stop.kind}-${stop.section}` : "";
      if (stopKey !== activeStop) {
        activeStop = stopKey;
        expressionOffset = (expressionOffset + 1) % EXPRESSIONS.length;
        if (!moving) idleSince = now;
      }

      // Branch elasticity: a damped spring responds to landings and hanging.
      let branchMoving = false;
      for (const limb of limbs) {
        const load = excursion?.limb === limb && ["hang", "lower", "raise"].includes(excursion.phase) ? (mobile ? 2 : 5) : 0;
        if (!reduced) {
          const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
          const h = dt / steps;
          for (let i = 0; i < steps; i++) {
            const acceleration = -95 * (limb.bend - load) - 10 * limb.velocity;
            limb.velocity += acceleration * h;
            limb.bend += limb.velocity * h;
          }
          if (Math.abs(limb.bend) > 0.02 || Math.abs(limb.velocity) > 0.02) branchMoving = true;
        } else {
          limb.bend = limb.velocity = 0;
        }
      }

      if (!reduced) {
        dripTimer -= dt;
        if (dripTimer <= 0) {
          dripTimer = 0.25 + Math.random() * 0.45;
          if (document.documentElement.dataset.forestTheme === "day") {
            const visible = limbs.filter((l) => l.y - scroll > -20 && l.y - scroll < height);
            if (visible.length && debris.length < 40) {
              const limb = visible[Math.floor(Math.random() * visible.length)];
              const x = lerp(limbStart(limb), width, Math.random());
              debris.push({
                x, y: limbY(limb, x) + horizontalHeight * 0.12,
                vx: 0, vy: 10, age: 0, life: 1.1, rotation: 0, drop: true,
              });
            }
          }
        }
        for (let i = debris.length - 1; i >= 0; i--) {
          const d = debris[i];
          d.age += dt;
          d.vy += (d.drop ? 420 : 150) * dt;
          d.x += (d.vx + (d.drop ? 0 : forestWind(forestTime()) * 25)) * dt;
          d.y += d.vy * dt;
          d.vx *= Math.exp(-dt * 1.5);
          d.rotation += dt * 4;
          if (d.age >= d.life) debris.splice(i, 1);
        }
      }

      tryStart(now, scroll);
      if (excursion) updateExcursion(excursion, dt, now);

      let pose: Pose;
      let x = branchX(currentY);
      let y = currentY - scroll;
      let rotation = 0;
      let flip = false;
      let scaleX = 1, scaleY = 1;
      let kind: BodyMotion["kind"] = "vertical";
      let motionAmount = 0;
      let motionGait = gait;

      if (excursion) {
        const e = excursion as Excursion;
        pose = e.pose;
        x = e.x;
        y = e.y - scroll;
        rotation = e.rotation;
        flip = e.flip;
        const walking = e.phase === "walk-right" || e.phase === "walk-left";
        kind = e.phase === "hang" ? "hanging"
          : ["jump", "backflip", "kick", "return", "cancel"].includes(e.phase) ? "air"
          : e.phase === "prepare" ? "vertical" : "horizontal";
        motionAmount = walking ? 1 : 0;
        motionGait = e.gait;
        if (walking) y -= Math.abs(Math.sin(e.gait * Math.PI * 2)) * frameSize * 0.012;
        if (["prepare", "kick-prepare", "return-prepare", "land", "flip-land"].includes(e.phase) && pose === "crouch") {
          const compression = Math.sin(clamp(e.elapsed / e.duration, 0, 1) * Math.PI);
          scaleY = 1 - compression * 0.07;
          scaleX = 1 + compression * 0.04;
        }
        monkey!.dataset.state = "horizontal-branch";
      } else if (moving && !reduced) {
        const cycle = direction === "down" ? DOWN_CYCLE : UP_CYCLE;
        pose = cycle[Math.floor(gait * 4) % cycle.length];
        // A brief turn when the visitor reverses direction.
        if (turnedAt && now - turnedAt < 160) pose = "neutral";
        monkey!.dataset.state = direction === "down" ? "descending" : "ascending";
        motionAmount = 1;
        kind = direction === "down" ? "descending" : "ascending";
      } else {
        const elapsed = now - idleSince;
        pose = "neutral";
        if (!reduced && elapsed > 900) {
          const expressionTime = 1800;
          const gap = 1500;
          const cycle = expressionTime + gap;
          const index = Math.floor((elapsed - 900) / cycle);
          const within = (elapsed - 900) % cycle;
          if (within < expressionTime) pose = EXPRESSIONS[(index + expressionOffset) % EXPRESSIONS.length];
        }
        monkey!.dataset.state = "resting";
      }

      if (!excursion) {
        const slope = (branchX(currentY + 8) - branchX(currentY - 8)) / 16;
        rotation = -Math.atan(slope) * 0.8;
        if (!reduced && moving) {
          // Alternate propulsion and brief gripping pauses without drifting
          // away from the visitor's scroll position.
          const pulse = Math.sin(gait * Math.PI * 2);
          x += (direction === "down" ? 1 : -1) * pulse * frameSize * 0.008;
          rotation += pulse * (direction === "down" ? 0.035 : 0.025);
          y += Math.abs(pulse) * (direction === "down" ? 1.2 : -1.8);
        }
      }

      monkey!.dataset.pose = pose;
      monkey!.dataset.section = stop?.section ?? "";
      renderer.draw(pose, {
        time: forestTime(),
        gait: motionGait,
        moving: motionAmount,
        kind,
        wind: forestWind(forestTime()),
      }, reduced);

      monkey!.style.transform =
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rotation.toFixed(4)}rad) scale(${flip ? -scaleX : scaleX}, ${scaleY.toFixed(3)})`;
      monkey!.style.opacity = branch.complete && branch.naturalWidth ? "1" : "0";

      const waving = !!excursion && (excursion as Excursion).phase === "wave";
      greeting!.style.opacity = waving ? "1" : "0";
      if (waving) {
        const gx = clamp(x, 30, width - 30);
        const gy = y - frameSize * 0.58;
        greeting!.style.transform = `translate3d(${gx.toFixed(2)}px, ${gy.toFixed(2)}px, 0) translate(-50%, -100%)`;
      }

      const interval = mobile ? 80 : 50;
      if (dirty || now - lastBranchDraw >= interval && (!reduced || branchMoving)) {
        drawBranches(scroll, now);
        dirty = false;
      }

      if (!reduced) {
        if (moving || !settled || excursion || branchMoving) {
          frame = requestAnimationFrame(tick);
        } else {
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(wake, 50);
        }
      }
    }

    function wake() {
      if (disposed || document.hidden) return;
      window.clearTimeout(idleTimer);
      idleTimer = 0;
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function onScroll() {
      const scroll = window.scrollY;
      const delta = scroll - lastScroll;
      if (Math.abs(delta) < 0.5) return;
      lastScroll = scroll;
      lastScrollTime = performance.now();
      const next = positionFor(scroll);
      if (Math.abs(next - targetY) > 0.5 || Math.abs(next - currentY) > 1) {
        const nextDirection = delta > 0 ? "down" : "up";
        if (nextDirection !== direction) turnedAt = performance.now();
        direction = nextDirection;
        moving = true;
        lastMovement = performance.now();
      }
      if (excursion && excursion.phase !== "cancel") {
        if (media.matches) finishExcursion(performance.now());
        else enter(excursion, "cancel");
      }
      targetY = next;
      dirty = true;
      wake();
    }

    function onVisibility() {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        window.clearTimeout(idleTimer);
      } else {
        lastTime = 0;
        dirty = true;
        wake();
      }
    }

    function onMotionChange() {
      moving = false;
      if (excursion) finishExcursion(performance.now());
      debris.length = 0;
      currentY = targetY;
      dirty = true;
      wake();
    }

    const onImage = () => {
      dirty = true;
      wake();
    };
    branch.onload = onImage;
    horizontal.onload = onImage;

    let resizeFrame = 0;
    const scheduleMeasure = () => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        measure();
      });
    };
    const observer = new ResizeObserver(scheduleMeasure);
    const main = document.querySelector("main");
    if (main) observer.observe(main);

    measure();
    root.dataset.ready = "true";
    const extraTimer = window.setTimeout(loadExtra, 800);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("load", scheduleMeasure);
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotionChange);
    void document.fonts.ready.then(() => {
      if (!disposed) scheduleMeasure();
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      window.clearTimeout(idleTimer);
      window.clearTimeout(extraTimer);
      observer.disconnect();
      branch.onload = null;
      horizontal.onload = null;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("load", scheduleMeasure);
      document.removeEventListener("visibilitychange", onVisibility);
      media.removeEventListener("change", onMotionChange);
    };
  }, []);

  return (
    <div ref={rootRef} className="forest-monkey-layer" aria-hidden="true">
      <canvas ref={canvasRef} className="forest-monkey-branch" />
      <div ref={monkeyRef} className="forest-monkey">
        <canvas ref={spriteRef} className="forest-monkey-sprite" />
      </div>
      <div ref={greetingRef} className="monkey-greeting">Hi!</div>
    </div>
  );
}
