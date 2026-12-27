"use client";

import { useEffect, useRef } from "react";
import { PARTICLE_BUDGET, isMobileDevice, pixelRatio } from "./budget";
import { getForestTheme, THEME_EVENT } from "./theme";

export function ForestAmbient() {
  const ref = useRef<HTMLCanvasElement>(null);
  const progress = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = isMobileDevice();
    const count = PARTICLE_BUDGET[mobile ? "mobile" : "desktop"].ambient;
    canvas.dataset.particles = String(count);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let frame = 0;
    let last = 0;
    let time = 0;
    let disposed = false;

    const pointer = { x: -1000, y: -1000, active: false };
    const ripples: { x: number; y: number; age: number }[] = [];
    const particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      size: 1 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.8,
      leaf: i % 7 === 0,
      rotation: Math.random() * Math.PI * 2,
    }));

    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const spriteCtx = sprite.getContext("2d");
    if (spriteCtx) {
      const gradient = spriteCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gradient.addColorStop(0, "rgba(134, 239, 172, 1)");
      gradient.addColorStop(0.25, "rgba(52, 211, 153, .45)");
      gradient.addColorStop(1, "rgba(16, 185, 129, 0)");
      spriteCtx.fillStyle = gradient;
      spriteCtx.fillRect(0, 0, 32, 32);
    }

    let theme = getForestTheme();
    const splashes: { x: number; y: number; age: number; size: number }[] = [];

    function drawRain() {
      if (!ctx) return;
      ctx.lineCap = "round";
      for (const p of particles) {
        const x = p.x * width + p.ox;
        const y = p.y * height + p.oy;
        const depth = (p.speed - 0.4) / 0.8;
        const edge = Math.min(1, Math.abs(p.x - 0.5) * 2);
        if (p.leaf) {
          // Occasional heavier droplets dripping from the canopy.
          ctx.fillStyle = `rgba(35, 105, 112, ${0.18 + edge * 0.25})`;
          ctx.beginPath();
          ctx.ellipse(x, y, 1.1 + depth, 2.5 + depth * 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const length = 9 + depth * 23;
        const slant = 0.13 + Math.sin(time * 0.45) * 0.035;
        ctx.strokeStyle = `rgba(35, 85, 100, ${0.30 + depth * 0.28 + edge * 0.16})`;
        ctx.lineWidth = 0.8 + depth * 1.0;
        ctx.beginPath();
        ctx.moveTo(x, y - length);
        ctx.lineTo(x + length * slant, y);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + depth * 0.3})`;
        ctx.lineWidth = 0.45 + depth * 0.4;
        ctx.beginPath();
        ctx.moveTo(x + 1, y - length * 0.8);
        ctx.lineTo(x + length * slant + 1, y);
        ctx.stroke();
      }
      for (const s of splashes) {
        const t = s.age / 0.65;
        ctx.strokeStyle = `rgba(35, 100, 112, ${Math.max(0, 0.4 * (1 - t))})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 2 + t * s.size, 0.8 + t * s.size * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (t < 0.5) {
          const jump = Math.sin(t * Math.PI * 2) * 5;
          ctx.beginPath();
          ctx.moveTo(s.x - 2 - t * 8, s.y - jump);
          ctx.lineTo(s.x - 3 - t * 9, s.y - jump - 1);
          ctx.moveTo(s.x + 2 + t * 8, s.y - jump);
          ctx.lineTo(s.x + 3 + t * 9, s.y - jump - 1);
          ctx.stroke();
        }
      }
      for (const r of ripples) {
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 8 + r.age * 110, 4 + r.age * 45, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(20, 105, 110, ${Math.max(0, 0.4 * (1 - r.age / 1.3))})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      if (theme === "day") {
        drawRain();
        return;
      }
      const nightCount = mobile ? 60 : 140;
      for (let i = 0; i < Math.min(nightCount, particles.length); i++) {
        const p = particles[i];
        const x = p.x * width + p.ox;
        const y = p.y * height + p.oy;
        // Keep the central reading area calmer.
        const edge = Math.min(1, Math.abs(p.x - 0.5) * 2);
        const alpha = (0.12 + edge * 0.68) * (0.55 + 0.45 * Math.sin(time * 1.4 + p.phase));
        if (p.leaf) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.rotation + time * p.speed * 0.5);
          ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(time * p.speed + p.phase)));
          const s = 3.5 + p.size * 2.2;
          ctx.fillStyle = `rgba(52, 150, 91, ${0.35 + edge * 0.4})`;
          ctx.beginPath();
          ctx.moveTo(-s, 0);
          ctx.quadraticCurveTo(0, -s * 0.9, s, 0);
          ctx.quadraticCurveTo(0, s * 0.9, -s, 0);
          ctx.fill();
          ctx.strokeStyle = "rgba(110, 231, 160, .35)";
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-s, 0);
          ctx.lineTo(s, 0);
          ctx.stroke();
          ctx.restore();
        } else {
          const r = p.size * 3.5;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
          ctx.globalAlpha = 1;
        }
      }
      for (const r of ripples) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, 8 + r.age * 150, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${Math.max(0, 0.35 * (1 - r.age / 1.3))})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(pixelRatio(), Math.sqrt((3840 * 2160) / (width * height)));
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || document.hidden || media.matches) return;
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      time += dt;
      for (const p of particles) {
        if (theme === "day") {
          const depth = (p.speed - 0.4) / 0.8;
          const velocity = p.leaf ? 180 + depth * 160 : 480 + depth * 620;
          p.y += dt * velocity / Math.max(height, 1);
          if (!p.leaf) p.x += dt * velocity * (0.13 + Math.sin(time * 0.45) * 0.035) / Math.max(width, 1);
          const impact = 0.72 + ((p.phase + Math.PI) / (Math.PI * 2)) * 0.28;
          if (p.y > impact) {
            if (splashes.length < (mobile ? 12 : 35) && (p.leaf || Math.random() < 0.35)) {
              splashes.push({ x: p.x * width, y: p.y * height, age: 0, size: 5 + depth * 12 });
            }
            p.y = -0.03 - Math.random() * 0.15;
            p.x = Math.random() * 1.1 - 0.1;
          }
        } else if (p.leaf) {
          p.y += dt * 0.018 * p.speed;
          p.x += Math.sin(time * 0.7 + p.phase) * dt * 0.012;
        } else {
          p.y -= dt * 0.006 * p.speed;
          p.x += Math.cos(time * 0.4 + p.phase) * dt * 0.005;
        }
        if (p.y > 1.03) p.y = -0.03;
        if (p.y < -0.03) p.y = 1.03;
        if (p.x > 1.03) p.x = -0.03;
        if (p.x < -0.03) p.x = 1.03;

        if (pointer.active) {
          const dx = p.x * width + p.ox - pointer.x;
          const dy = p.y * height + p.oy - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 130 && d > 0.1) {
            const f = (1 - d / 130) * 650 * dt;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
          }
        }
        p.vx += (-p.ox * 5 - p.vx * 3.5) * dt;
        p.vy += (-p.oy * 5 - p.vy * 3.5) * dt;
        p.ox += p.vx * dt;
        p.oy += p.vy * dt;
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        splashes[i].age += dt;
        if (splashes[i].age > 0.65) splashes.splice(i, 1);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age > 1.3) ripples.splice(i, 1);
      }
      draw();
      frame = requestAnimationFrame(tick);
    }

    function sync() {
      const run = !disposed && !document.hidden && !media.matches;
      canvas!.dataset.running = String(run);
      if (run && !frame) {
        last = 0;
        frame = requestAnimationFrame(tick);
      } else if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      if (media.matches) {
        ripples.length = 0;
        for (const p of particles) p.ox = p.oy = p.vx = p.vy = 0;
        draw();
      }
    }

    let activeCard: HTMLElement | null = null;
    function onMove(e: PointerEvent) {
      if (media.matches) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>(".painted-panel") : null;
      if (activeCard && activeCard !== target) {
        activeCard.style.removeProperty("--tilt-x");
        activeCard.style.removeProperty("--tilt-y");
        activeCard.classList.remove("is-lit");
      }
      activeCard = target;
      if (target) {
        const r = target.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        target.style.setProperty("--light-x", `${x * 100}%`);
        target.style.setProperty("--light-y", `${y * 100}%`);
        target.classList.add("is-lit");
        if (e.pointerType === "mouse" && target.classList.contains("hover-lift")) {
          target.style.setProperty("--tilt-x", `${(0.5 - y) * 3}deg`);
          target.style.setProperty("--tilt-y", `${(x - 0.5) * 3}deg`);
        }
      }
    }
    function onDown(e: PointerEvent) {
      onMove(e);
      if (media.matches) return;
      if (ripples.length >= 4) ripples.shift();
      ripples.push({ x: e.clientX, y: e.clientY, age: 0 });
    }
    function onEnd(e: PointerEvent) {
      if (e.pointerType !== "mouse") {
        pointer.active = false;
        activeCard?.classList.remove("is-lit");
      }
    }
    function onLeave() {
      pointer.active = false;
    }
    function onScroll() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress.current) {
        progress.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
      }
    }

    // Pause decorative CSS animations outside the viewport.
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle("forest-offscreen", !entry.isIntersecting);
      }
    });
    document.querySelectorAll("main section, .forest-divider").forEach((el) => observer.observe(el));

    function onTheme() {
      theme = getForestTheme();
      canvas!.dataset.weather = theme === "day" ? "rain" : "fireflies";
      splashes.length = 0;
      ripples.length = 0;
      draw();
    }
    onTheme();
    window.addEventListener(THEME_EVENT, onTheme);

    resize();
    sync();
    onScroll();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onEnd, { passive: true });
    window.addEventListener("pointercancel", onEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", sync);
    media.addEventListener("change", sync);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener(THEME_EVENT, onTheme);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", sync);
      media.removeEventListener("change", sync);
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="forest-ambient" aria-hidden="true" />
      <div ref={progress} className="forest-progress" aria-hidden="true" />
    </>
  );
}
