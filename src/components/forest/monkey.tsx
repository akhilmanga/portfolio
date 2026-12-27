"use client";

import { useEffect, useRef } from "react";
import assets from "@/lib/monkey-assets.json";
import { pixelRatio } from "./budget";
import { MonkeyRenderer, type BodyMotion } from "./monkey-renderer";
import { forestTime, forestWind } from "./wind";

type Pose = keyof typeof assets;
type Stop = {
  kind: "greeting" | "expression";
  section: string;
  y: number;
  start: number;
  end: number;
};
type Point = { scroll: number; y: number };

const SECTION_IDS = ["top", "about", "experience", "security", "ai-safety", "projects", "contact"];
const EXPRESSIONS: Pose[] = ["present", "bored", "grin", "scratch", "think"];
const UP_CYCLE: Pose[] = ["climb-a", "climb-c", "climb-b", "climb-c"];
const DOWN_CYCLE: Pose[] = ["down-a", "down-c", "down-b", "down-c"];
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const POSES = Object.keys(assets) as Pose[];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Capuchins descend headfirst, braking with their limbs, and climb upward
// by alternating diagonal reaches. Their long tails provide balance.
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
    const renderer = new MonkeyRenderer(sprite, () => {
      dirty = true;
      wake();
    });

    const branch = new Image();
    branch.decoding = "async";
    branch.src = "/images/monkey/branch.webp";

    let width = 0;
    let height = 0;
    let mobile = false;
    let frameSize = 200;
    let branchWidth = 64;
    let baseX = 60;
    let amplitude = 12;
    let branchEnd = 0;
    let stops: Stop[] = [];
    let points: Point[] = [];
    let currentY = 0;
    let targetY = 0;
    let lastScroll = window.scrollY;
    let lastDrawnScroll = -1;
    let direction: "down" | "up" = "down";
    let moving = false;
    let lastMovement = 0;
    let idleSince = performance.now();
    let gait = 0;
    let frame = 0;
    let lastTime = 0;
    let idleTimer = 0;
    let disposed = false;
    let initialized = false;
    let activeStop = "";
    let dirty = true;
    let velocity = 0;
    let motionAmount = 0;
    let rotation = 0;
    let tailLag = 0;
    let expressionOffset = 0;
    let windTime = 0;
    let lastBranchDraw = 0;

    function branchX(y: number) {
      const wavelength = mobile ? 420 : 600;
      const sway = media.matches ? 0 : forestWind(windTime) * (mobile ? .35 : 1.4)
        * Math.sin(y / 370 + windTime * .35);
      return baseX + Math.sin((y / wavelength) * Math.PI * 2 - 0.6) * amplitude + sway;
    }

    function positionFor(scroll: number) {
      if (!points.length) return 0;
      if (scroll <= points[0].scroll) return points[0].y;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (scroll <= b.scroll) {
          if (b.scroll <= a.scroll) return b.y;
          const t = clamp((scroll - a.scroll) / (b.scroll - a.scroll), 0, 1);
          const eased = t * t * (3 - 2 * t);
          return a.y + (b.y - a.y) * eased;
        }
      }
      return points[points.length - 1].y;
    }

    function stopAt(scroll: number) {
      // A tall mobile hero can place its greeting stop below the opening view.
      if (stops[0] && scroll < stops[0].start) return stops[0];
      return stops.find((s) => scroll >= s.start - 1 && scroll <= s.end + 1);
    }

    function measure() {
      if (disposed) return;
      width = document.documentElement.clientWidth;
      height = window.innerHeight;
      mobile = width < 768;
      if (mobile) {
        frameSize = width < 360 ? 76 : 88;
        branchWidth = 30;
        amplitude = 3;
        baseX = 22;
      } else if (width < 1200) {
        frameSize = 142;
        branchWidth = 46;
        amplitude = 10;
        baseX = 43;
      } else {
        frameSize = width >= 1600 ? 220 : 200;
        branchWidth = width >= 1600 ? 90 : 80;
        amplitude = width >= 1600 ? 22 : 16;
        baseX = width >= 1600 ? 82 : 68;
      }

      const dpr = pixelRatio();
      const canvasWidth = Math.min(width, Math.ceil(baseX + amplitude + branchWidth + 40));
      canvas!.width = Math.round(canvasWidth * dpr);
      canvas!.height = Math.round(height * dpr);
      canvas!.style.width = `${canvasWidth}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderer.resize(frameSize, dpr);
      renderer.load(POSES, width < 1200);

      const scroll = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - height);
      const sections = SECTION_IDS.flatMap((id) => {
        const el = document.getElementById(id);
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [{ id, top: r.top + scroll, bottom: r.bottom + scroll, height: r.height }];
      });

      const raw: { kind: Stop["kind"]; section: string; y: number; scroll: number }[] = [];
      sections.forEach((section, i) => {
        const y = section.top + section.height / 2;
        raw.push({ kind: "greeting", section: section.id, y, scroll: clamp(y - height / 2, 0, maxScroll) });
        const next = sections[i + 1];
        if (next) {
          const boundary = (section.bottom + next.top) / 2;
          raw.push({
            kind: "expression",
            section: section.id,
            y: boundary,
            scroll: clamp(boundary - height / 2, 0, maxScroll),
          });
        }
      });

      stops = raw.map((s, i) => {
        const before = i > 0 ? s.scroll - raw[i - 1].scroll : s.scroll;
        const after = i < raw.length - 1 ? raw[i + 1].scroll - s.scroll : maxScroll - s.scroll;
        const desired = s.kind === "greeting" ? Math.min(100, height * 0.11) : Math.min(48, height * 0.055);
        return {
          kind: s.kind,
          section: s.section,
          y: s.y,
          start: Math.max(0, s.scroll - Math.min(desired, Math.max(0, before) * 0.22)),
          end: Math.min(maxScroll, s.scroll + Math.min(desired, Math.max(0, after) * 0.22)),
        };
      });

      // Give the opening greeting stop a short hold as the visitor begins scrolling.
      if (stops[0] && stops[0].start === 0 && stops[1]) {
        stops[0].end = Math.max(stops[0].end, Math.min(70, stops[1].start * 0.3));
      }
      const last = stops[stops.length - 1];
      if (last && last.end >= maxScroll - 1) last.end = maxScroll;

      points = [];
      for (const s of stops) {
        points.push({ scroll: s.start, y: s.y });
        if (s.end > s.start) points.push({ scroll: s.end, y: s.y });
      }
      branchEnd = sections.length ? sections[sections.length - 1].bottom - 24 : 0;
      targetY = positionFor(scroll);
      if (!initialized || media.matches) {
        currentY = targetY;
        initialized = true;
      }
      dirty = true;
      wake();
    }

    function drawBranch(scroll: number) {
      ctx!.clearRect(0, 0, width, height);
      if (!branch.complete || !branch.naturalWidth) return;
      const tileHeight = branchWidth * branch.naturalHeight / branch.naturalWidth;
      const step = 4;
      const top = Math.max(0, -scroll);
      const bottom = Math.min(height, branchEnd - scroll);
      for (let y = top; y < bottom; y += step) {
        const docY = y + scroll;
        let remaining = Math.min(step, bottom - y);
        let offset = 0;
        while (remaining > 0.01) {
          const within = ((docY + offset) % tileHeight + tileHeight) % tileHeight;
          const length = Math.min(remaining, tileHeight - within);
          const x = branchX(docY + offset);
          const endDistance = branchEnd - (docY + offset);
          const taper = clamp(endDistance / 110, 0, 1);
          const w = branchWidth * (0.15 + 0.85 * taper);
          ctx!.drawImage(
            branch,
            0,
            within / tileHeight * branch.naturalHeight,
            branch.naturalWidth,
            Math.max(0.1, length / tileHeight * branch.naturalHeight),
            x - w / 2,
            y + offset,
            w,
            length + 0.65
          );
          offset += length;
          remaining -= length;
        }
      }
      lastDrawnScroll = scroll;
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || document.hidden) return;
      const dt = lastTime ? Math.max(0, Math.min((now - lastTime) / 1000, 1)) : 1 / 60;
      lastTime = now;
      windTime = forestTime();
      const scroll = window.scrollY;
      const reduced = media.matches;
      targetY = positionFor(scroll);

      const previous = currentY;
      if (reduced) {
        currentY = targetY;
        velocity = 0;
      } else {
        const distance = Math.abs(targetY - currentY);
        // Navigation jumps should bring the monkey back into view promptly.
        if (distance > height * 1.25) {
          currentY = targetY - Math.sign(targetY - currentY) * height * .35;
          velocity = 0;
        }
        // A critically damped spring gives each climb acceleration and braking.
        const sinceScroll = now - lastMovement;
        const omega = sinceScroll > 300 ? 24 : direction === "down" ? 16 : 18;
        const offset = currentY - targetY;
        const temp = (velocity + omega * offset) * dt;
        const decay = Math.exp(-omega * dt);
        velocity = (velocity - omega * temp) * decay;
        currentY = targetY + (offset + temp) * decay;
        if (Math.abs(targetY - currentY) < .6 && Math.abs(velocity) < 12) {
          currentY = targetY;
          velocity = 0;
        }
      }

      const traveled = Math.abs(currentY - previous);
      // Descending monkeys take shorter, more deliberate steps.
      const stride = frameSize * (direction === "down" ? .36 : .44);
      gait += Math.min(traveled, frameSize) / stride;

      const settled = Math.abs(targetY - currentY) < 1;
      if (moving && (reduced || (settled && now - lastMovement > 140))) {
        moving = false;
        idleSince = now;
      }

      const desiredMotion = moving && !reduced ? 1 : 0;
      motionAmount += (desiredMotion - motionAmount) * (1 - Math.exp(-dt * (moving ? 18 : 9)));
      if (reduced) motionAmount = 0;

      const stop = stopAt(scroll);
      const stopKey = stop ? `${stop.kind}-${stop.section}` : "";
      if (stopKey !== activeStop) {
        activeStop = stopKey;
        expressionOffset = (expressionOffset + 1) % EXPRESSIONS.length;
        if (!moving) idleSince = now;
      }

      let pose: Pose = "neutral";
      let waving = false;
      let wave = 0;
      const elapsed = now - idleSince;
      if (moving && !reduced) {
        const cycle = direction === "down" ? DOWN_CYCLE : UP_CYCLE;
        pose = cycle[Math.floor(gait * 4) % cycle.length];
        monkey!.dataset.state = direction === "down" ? "descending" : "ascending";
      } else if (stop?.kind === "greeting") {
        // Settle onto the branch, raise a hand, wave, and lower it before resting.
        const period = 6200;
        const t = elapsed % period;
        if (reduced || (t >= 100 && t < 3080)) {
          pose = "wave-a";
          waving = true;
          wave = reduced ? 0 : smooth(100, 400, t) * (1 - smooth(2780, 3080, t));
          monkey!.dataset.state = "greeting";
        } else {
          monkey!.dataset.state = "resting";
        }
      } else {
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

      monkey!.dataset.pose = pose;
      monkey!.dataset.section = stop?.section ?? "";

      let x = branchX(currentY);
      let y = currentY - scroll;
      // Align the spine with the curve ahead of and behind the torso.
      const span = frameSize * .22;
      const slope = (branchX(currentY + span) - branchX(currentY - span)) / (2 * span);
      let targetRotation = -Math.atan(slope) * .85;
      const phase = gait * Math.PI * 2;

      if (!reduced) {
        const weightShift = Math.sin(phase);
        if (direction === "down") {
          // Keep the body close to the bark while the hind feet brake.
          x += weightShift * frameSize * .006 * motionAmount;
          targetRotation += (.025 + weightShift * .035) * motionAmount;
        } else {
          // Hips shift over the supporting foot as the opposite arm reaches.
          x += weightShift * frameSize * .009 * motionAmount;
          targetRotation += (-.025 + weightShift * .045) * motionAmount;
        }
        if (waving) targetRotation += Math.sin(windTime * 3.2) * .018 * wave;
        rotation += (targetRotation - rotation) * (1 - Math.exp(-dt * 14));
        const desiredLag = clamp(velocity / 1800, -1, 1);
        tailLag += (desiredLag - tailLag) * (1 - Math.exp(-dt * 7));
      } else {
        rotation = targetRotation;
        tailLag = 0;
      }

      const kind: BodyMotion["kind"] = motionAmount > .01
        ? (direction === "down" ? "descending" : "ascending")
        : "vertical";
      renderer.draw(pose, {
        time: windTime,
        gait,
        moving: motionAmount,
        kind,
        wind: forestWind(windTime) + tailLag * .5,
        wave,
      }, reduced);

      monkey!.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rotation.toFixed(4)}rad)`;
      monkey!.style.opacity = branch.complete && branch.naturalWidth ? "1" : "0";

      greeting!.style.opacity = waving ? "1" : "0";
      if (waving) {
        // On narrow screens, keep the greeting above the monkey along the left edge.
        const gx = mobile ? 4 : Math.max(8, x + frameSize * .40);
        const gy = mobile
          ? (y - frameSize * .48 - 32 >= 76 ? y - frameSize * .48 - 32 : y + frameSize * .46)
          : clamp(y - frameSize * .48, 76, height - 48);
        greeting!.style.transform = `translate3d(${gx.toFixed(2)}px, ${gy.toFixed(2)}px, 0)`;
      }

      if (dirty || Math.abs(scroll - lastDrawnScroll) > .01 || !reduced) {
        if (dirty || Math.abs(scroll - lastDrawnScroll) > .01 || now - lastBranchDraw > (mobile ? 100 : 66)) {
          drawBranch(scroll);
          lastBranchDraw = now;
          dirty = false;
        }
      }

      if (!reduced) {
        if (moving || !settled || motionAmount > .01) {
          frame = requestAnimationFrame(tick);
        } else {
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(wake, waving ? 33 : 66);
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
      const next = positionFor(scroll);
      if (Math.abs(next - targetY) > 0.5 || Math.abs(next - currentY) > 1) {
        direction = delta > 0 ? "down" : "up";
        moving = true;
        lastMovement = performance.now();
      }
      targetY = next;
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
      velocity = 0;
      currentY = targetY;
      dirty = true;
      wake();
    }

    branch.onload = () => {
      dirty = true;
      wake();
    };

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
      observer.disconnect();
      branch.onload = null;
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
