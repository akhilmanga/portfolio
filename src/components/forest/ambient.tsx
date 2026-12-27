"use client";

import { useEffect, useRef } from "react";
import { PARTICLE_BUDGET, isMobileDevice, pixelRatio } from "./budget";
import { getForestTheme, THEME_EVENT } from "./theme";
import { forestTime, forestWind } from "./wind";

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
    const splashes: { x: number; y: number; age: number; size: number; seed: number }[] = [];
    let rainMix = theme === "day" ? 1 : 0;
    let scrollOffset = 0;

    // Pre-render tapered, motion-blurred drops at three depths.
    const rainSprites = [0, 1, 2].map((layer) => {
      const drop = document.createElement("canvas");
      drop.width = 24;
      drop.height = 128;
      const c = drop.getContext("2d");
      if (c) {
        const g = c.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, "rgba(225, 240, 238, 0)");
        g.addColorStop(.35, "rgba(225, 240, 238, .16)");
        g.addColorStop(.8, "rgba(235, 247, 245, .65)");
        g.addColorStop(.94, "rgba(255, 255, 255, .95)");
        g.addColorStop(1, "rgba(235, 247, 245, 0)");
        const shade = c.createLinearGradient(0, 0, 0, 128);
        shade.addColorStop(0, "rgba(30, 65, 68, 0)");
        shade.addColorStop(.6, "rgba(30, 65, 68, .32)");
        shade.addColorStop(.92, "rgba(30, 65, 68, .75)");
        shade.addColorStop(1, "rgba(30, 65, 68, 0)");
        c.fillStyle = shade;
        c.beginPath();
        c.moveTo(12, 0);
        c.quadraticCurveTo(13, 80, 17, 116);
        c.quadraticCurveTo(12, 128, 7, 116);
        c.quadraticCurveTo(11, 80, 12, 0);
        c.fill();
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(11.5, 4);
        c.quadraticCurveTo(12, 80, 14.5, 115);
        c.quadraticCurveTo(11.5, 125, 9.5, 115);
        c.quadraticCurveTo(11, 80, 11.5, 4);
        c.fill();
        if (layer === 2) {
          // A soft halo represents foreground drops that are out of focus.
          const halo = c.createLinearGradient(0, 0, 24, 0);
          halo.addColorStop(0, "rgba(40, 75, 75, 0)");
          halo.addColorStop(.5, "rgba(40, 75, 75, .12)");
          halo.addColorStop(1, "rgba(40, 75, 75, 0)");
          c.fillStyle = halo;
          c.beginPath();
          c.ellipse(12, 88, 12, 38, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      return drop;
    });

    function rainSlant(x: number) {
      const t = forestTime();
      return .10 + forestWind(t) * .16 + Math.sin(t * .6 + x * 3.5) * .025;
    }

    function drawRain() {
      if (!ctx) return;
      ctx.lineCap = "round";
      const t = forestTime();
      // Rain intensity rises and falls as showers pass through the canopy.
      const intensity = .78 + .16 * Math.sin(t * .21) + .06 * Math.sin(t * .53 + 1);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const visibility = Math.max(.35, Math.min(1, (intensity - (i / particles.length) * .95) * 12 + .15));
        if (visibility <= 0) continue;
        const x = p.x * width + p.ox;
        const y = p.y * height + p.oy;
        const depth = (p.speed - .4) / .8;
        const edge = Math.min(1, Math.abs(p.x - .5) * 2);
        const slant = rainSlant(p.x);
        if (p.leaf) {
          // Larger canopy droplets stretch as they accelerate.
          const r = .8 + depth * 1.15;
          ctx.globalAlpha = rainMix * visibility * (.3 + edge * .35);
          ctx.fillStyle = "rgba(40, 85, 85, .65)";
          ctx.beginPath();
          ctx.moveTo(x - slant * 5, y - r * 4);
          ctx.quadraticCurveTo(x + r * 1.4, y - r, x + r, y + r * .5);
          ctx.arc(x, y + r * .5, r, 0, Math.PI);
          ctx.quadraticCurveTo(x - r * 1.2, y - r, x - slant * 5, y - r * 4);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.85)";
          ctx.fillRect(x - r * .35, y, Math.max(.6, r * .5), r);
          continue;
        }
        const layer = depth < .38 ? 0 : depth < .82 ? 1 : 2;
        const velocity = 420 + depth * depth * 850 + depth * 180;
        const length = velocity * (.022 + depth * .012);
        const thickness = layer === 0 ? 3 : layer === 1 ? 4.8 : 8;
        const glint = .88 + .12 * Math.sin(t * 3 + p.phase);
        ctx.globalAlpha = rainMix * visibility * glint * (.48 + depth * .48 + edge * .12);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-Math.atan(slant));
        ctx.drawImage(rainSprites[layer], -thickness / 2, -length, thickness, length);
        ctx.restore();
      }
      ctx.globalAlpha = rainMix;

      for (const s of splashes) {
        const t = s.age / .8;
        const fade = Math.max(0, 1 - t);
        const radius = 1.5 + (1 - Math.pow(1 - t, 2)) * s.size;
        ctx.strokeStyle = `rgba(30, 80, 78, ${.32 * fade})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + .7, radius, radius * .28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(245, 255, 250, ${.65 * fade})`;
        ctx.lineWidth = .8;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, radius, radius * .28, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        if (t > .18) {
          const inner = radius * .55;
          ctx.strokeStyle = `rgba(235, 250, 245, ${.4 * fade})`;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, inner, inner * .28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (s.age < .38) {
          const a = s.age;
          for (let j = 0; j < 5; j++) {
            const direction = (j - 2) / 2;
            const variation = .75 + .25 * Math.sin(s.seed + j * 2.4);
            const vx = direction * s.size * 3.2 * variation;
            const vy = -(65 + (j % 2) * 25) * variation;
            const dx = vx * a;
            const dy = vy * a + 240 * a * a;
            if (dy > 1) continue;
            ctx.fillStyle = `rgba(240, 252, 248, ${.85 * (1 - a / .38)})`;
            ctx.beginPath();
            ctx.ellipse(s.x + dx, s.y + dy, .65 + s.size * .035, 1 + s.size * .045, direction * .5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      for (const r of ripples) {
        for (let ring = 0; ring < 2; ring++) {
          const age = r.age - ring * .16;
          if (age < 0) continue;
          ctx.beginPath();
          ctx.ellipse(r.x, r.y, 8 + age * 110, 4 + age * 45, 0, 0, Math.PI * 2);
          ctx.strokeStyle = ring === 0
            ? `rgba(245, 255, 250, ${Math.max(0, .65 * (1 - r.age / 1.3))})`
            : `rgba(20, 105, 110, ${Math.max(0, .35 * (1 - r.age / 1.3))})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      if (rainMix > 0) drawRain();
      if (rainMix >= 1) return;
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
          ctx.globalAlpha = 1 - rainMix;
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
          ctx.globalAlpha = Math.max(0, alpha) * (1 - rainMix);
          ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
          ctx.globalAlpha = 1 - rainMix;
        }
      }
      for (const r of ripples) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, 8 + r.age * 150, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${Math.max(0, 0.35 * (1 - r.age / 1.3))})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
          ctx.globalAlpha = 1;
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
      const targetMix = theme === "day" ? 1 : 0;
      rainMix += (targetMix - rainMix) * (1 - Math.exp(-dt * 1.8));
      if (Math.abs(targetMix - rainMix) < .005) rainMix = targetMix;
      for (const p of particles) {
        if (theme === "day") {
          const depth = (p.speed - .4) / .8;
          const velocity = p.leaf ? 160 + depth * 220 : 420 + depth * depth * 850 + depth * 180;
          const slant = rainSlant(p.x);
          p.y += dt * velocity / Math.max(height, 1);
          p.x += dt * velocity * slant * (p.leaf ? .45 : 1) / Math.max(width, 1);
          // Deeper drops travel farther before reaching the forest floor.
          const impact = .58 + depth * .30 + ((p.phase + Math.PI) / (Math.PI * 2)) * .12;
          if (p.y > impact) {
            if (splashes.length < (mobile ? 12 : 35) && (p.leaf || Math.random() < .28 + depth * .3)) {
              splashes.push({ x: p.x * width, y: p.y * height, age: 0, size: 4 + depth * 13, seed: p.phase });
            }
            p.y = -0.03 - Math.random() * 0.15;
            p.x = Math.random() * 1.1 - 0.1;
          }
        } else if (p.leaf) {
          p.y += dt * 0.018 * p.speed;
          p.x += (Math.sin(time * 0.7 + p.phase) * .012 + forestWind(forestTime()) * .012) * dt;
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
        if (splashes[i].age > 0.8) splashes.splice(i, 1);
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
        rainMix = theme === "day" ? 1 : 0;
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
      const delta = window.scrollY - scrollOffset;
      scrollOffset = window.scrollY;
      if (!media.matches && Math.abs(delta) < height) {
        for (const splash of splashes) splash.y -= delta;
        for (const ripple of ripples) ripple.y -= delta;
      }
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
      if (media.matches) rainMix = theme === "day" ? 1 : 0;
      ripples.length = 0;
      draw();
    }
    onTheme();
    window.addEventListener(THEME_EVENT, onTheme);

    resize();
    sync();
    scrollOffset = window.scrollY;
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
