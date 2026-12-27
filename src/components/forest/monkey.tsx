"use client";

import { useEffect, useRef } from "react";
import assets from "@/lib/monkey-assets.json";
import { pixelRatio } from "./budget";

type Pose = keyof typeof assets;
type Stop = {
  kind: "banana" | "expression";
  section: string;
  y: number;
  start: number;
  end: number;
};
type Point = { scroll: number; y: number };

const SECTION_IDS = ["top", "about", "experience", "security", "ai-safety", "projects", "contact"];
const EXPRESSIONS: Pose[] = ["think", "bored", "grin", "scratch"];
const POSES = Object.keys(assets) as Pose[];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Capuchins descend headfirst, braking with their limbs, and climb upward
// by alternating diagonal reaches. Their long tails provide balance.
export function ForestMonkey() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monkeyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const monkey = monkeyRef.current;
    if (!root || !canvas || !monkey) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const images = new Map<Pose, HTMLImageElement>();
    monkey.querySelectorAll<HTMLImageElement>("img[data-pose]").forEach((img) => {
      images.set(img.dataset.pose as Pose, img);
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
    let activePose: Pose | null = null;
    let activeStop = "";
    let dirty = true;

    function branchX(y: number) {
      const wavelength = mobile ? 420 : 600;
      return baseX + Math.sin((y / wavelength) * Math.PI * 2 - 0.6) * amplitude;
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

      for (const pose of POSES) {
        const img = images.get(pose);
        if (!img) continue;
        const a = assets[pose];
        const w = frameSize * a.size;
        const h = w * a.height / a.width;
        img.style.width = `${w}px`;
        img.style.height = `${h}px`;
        img.style.left = `${-w * a.anchorX}px`;
        img.style.top = `${-h * a.anchorY}px`;
        const src = width < 1200 ? a.small : a.src;
        if (img.getAttribute("src") !== src) img.src = src;
      }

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
        raw.push({ kind: "banana", section: section.id, y, scroll: clamp(y - height / 2, 0, maxScroll) });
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
        const desired = s.kind === "banana" ? Math.min(100, height * 0.11) : Math.min(48, height * 0.055);
        return {
          kind: s.kind,
          section: s.section,
          y: s.y,
          start: Math.max(0, s.scroll - Math.min(desired, Math.max(0, before) * 0.22)),
          end: Math.min(maxScroll, s.scroll + Math.min(desired, Math.max(0, after) * 0.22)),
        };
      });

      // Give the opening banana stop a short hold as the visitor begins scrolling.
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

    function setPose(pose: Pose) {
      if (activePose === pose) return;
      for (const [name, img] of images) {
        img.classList.toggle("is-active", name === pose);
      }
      activePose = pose;
      monkey!.dataset.pose = pose;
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
        // Navigation jumps should bring the monkey back into view promptly.
        if (distance > height * 1.25) {
          currentY = targetY - Math.sign(targetY - currentY) * height * 0.35;
        }
        const sinceScroll = now - lastMovement;
        const speed = sinceScroll > 450 ? 24 : 14;
        currentY += (targetY - currentY) * (1 - Math.exp(-dt * speed));
        if (Math.abs(targetY - currentY) < 0.75 || sinceScroll > 900) currentY = targetY;
      }
      gait += Math.abs(currentY - previous);

      const settled = Math.abs(targetY - currentY) < 1;
      if (moving && (reduced || (settled && now - lastMovement > 140))) {
        moving = false;
        idleSince = now;
      }

      const stop = stopAt(scroll);
      const stopKey = stop ? `${stop.kind}-${stop.section}` : "";
      if (stopKey !== activeStop) {
        activeStop = stopKey;
        if (!moving) idleSince = now;
      }

      let pose: Pose;
      if (moving && !reduced) {
        const alternate = Math.floor(gait / (mobile ? 24 : 38)) % 2 === 1;
        pose = direction === "down"
          ? (alternate ? "down-b" : "down-a")
          : (alternate ? "climb-b" : "climb-a");
        monkey!.dataset.state = direction === "down" ? "descending" : "ascending";
      } else if (stop?.kind === "banana") {
        const elapsed = now - idleSince;
        if (reduced) pose = "banana-hold";
        else if (elapsed < 450) pose = stop.section === "top" && scroll < 2 ? "neutral" : "banana-hold";
        else pose = Math.floor((elapsed - 450) / 650) % 2 === 0 ? "banana-eat" : "banana-hold";
        monkey!.dataset.state = "eating";
      } else {
        const index = reduced ? 0 : Math.floor((now - idleSince) / 1500) % EXPRESSIONS.length;
        pose = EXPRESSIONS[index];
        monkey!.dataset.state = "resting";
      }
      setPose(pose);
      monkey!.dataset.section = stop?.section ?? "";

      const x = branchX(currentY);
      const y = currentY - scroll;
      const slope = (branchX(currentY + 8) - branchX(currentY - 8)) / 16;
      let rotation = -Math.atan(slope) * 180 / Math.PI * 0.65;
      let bob = 0;
      if (!reduced) {
        if (moving) {
          bob = Math.sin(gait / 18) * 1.5;
          rotation += Math.sin(gait / 30) * 2;
        } else if (pose === "scratch") {
          rotation += Math.sin(now / 115) * 2.2;
        } else if (pose === "banana-eat") {
          rotation += Math.sin(now / 150) * 1.1;
        } else {
          rotation += Math.sin(now / 850) * 0.8;
        }
      }
      monkey!.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + bob).toFixed(2)}px, 0) rotate(${rotation.toFixed(2)}deg)`;
      monkey!.style.opacity = branch.complete && branch.naturalWidth ? "1" : "0";

      if (dirty || Math.abs(scroll - lastDrawnScroll) > 0.01) {
        drawBranch(scroll);
        dirty = false;
      }

      // Keep idle gestures gentle without rendering every frame indefinitely.
      if (!reduced) {
        if (moving || !settled) {
          frame = requestAnimationFrame(tick);
        } else {
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(wake, pose === "scratch" || pose === "banana-eat" ? 100 : 250);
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
      if (!frame) lastTime = performance.now();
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
        {POSES.map((pose) => (
          <img
            key={pose}
            data-pose={pose}
            alt=""
            width={assets[pose].width}
            height={assets[pose].height}
            decoding="async"
            draggable={false}
          />
        ))}
      </div>
    </div>
  );
}
