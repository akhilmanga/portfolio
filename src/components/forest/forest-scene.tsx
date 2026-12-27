"use client";

import { useEffect, useRef } from "react";
import assets from "@/lib/forest-assets.json";
import { ForestImage } from "./forest-image";
import { isMobileDevice, pixelRatio } from "./budget";
import { getForestTheme, themedAsset, useForestTheme, type ForestTheme } from "./theme";

function sceneImage(name: "rainforest" | "arches", theme: ForestTheme, host: HTMLElement) {
  const asset = assets[themedAsset(name, theme)];
  const desired = Math.min(host.clientWidth * pixelRatio(), isMobileDevice() ? 1024 : 3840);
  return (asset.webp.find((v) => v.width >= desired) ?? asset.webp[asset.webp.length - 1]).src;
}

export function ForestScene({
  kind,
  className = "",
}: {
  kind: "hero" | "security" | "arches";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const name = kind === "arches" ? "arches" : "rainforest";
  const theme = useForestTheme();
  const instanceRef = useRef<ReturnType<typeof import("./engine").createForestScene> | null>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let instance: ReturnType<typeof import("./engine").createForestScene> | null = null;
    let loading = false;
    let visible = false;
    let nearby = false;
    let disposed = false;
    let generation = 0;

    const load = async () => {
      if (instance || loading || disposed || (!visible && !nearby)) return;
      // Reduced-motion visitors see the static photographic backgrounds.
      if (media.matches && kind !== "security") return;
      loading = true;
      const current = generation;
      try {
        const { createForestScene } = await import("./engine");
        if (disposed || current !== generation) return;

        const initialTheme = getForestTheme();
        const image = kind !== "security" ? sceneImage(name, initialTheme, host) : undefined;
        const resolved = themedAsset(name, initialTheme);
        instance = createForestScene({
          host,
          kind,
          image,
          theme: initialTheme,
          original: resolved === "rainforest" && !assets.rainforest.custom,
          reduced: media.matches,
          onReady: () => { host.dataset.ready = "true"; },
          onError: () => { host.dataset.ready = "false"; },
        });
        instanceRef.current = instance;
        const latestTheme = getForestTheme();
        if (latestTheme !== initialTheme) {
          const latestAsset = themedAsset(name, latestTheme);
          instance.setTheme(
            latestTheme,
            kind !== "security" ? sceneImage(name, latestTheme, host) : undefined,
            latestAsset === "rainforest" && !assets.rainforest.custom
          );
        }
        instance.setVisible(visible);
      } catch {
        host.dataset.ready = "false";
      } finally {
        if (current === generation) loading = false;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        instance?.setVisible(visible);
        if (visible) void load();
      },
      { threshold: 0 }
    );
    observer.observe(host);

    // Prepare upcoming scenes before their section's entrance animation begins.
    const preload = new IntersectionObserver(
      ([entry]) => {
        nearby = entry.isIntersecting;
        if (nearby) void load();
      },
      { rootMargin: "100% 0px 100% 0px", threshold: 0 }
    );
    if (kind !== "hero") preload.observe(host);

    const onPreference = () => {
      generation++;
      loading = false;
      instance?.dispose();
      instance = null;
      instanceRef.current = null;
      host.dataset.ready = "false";
      void load();
    };
    media.addEventListener("change", onPreference);

    return () => {
      disposed = true;
      generation++;
      observer.disconnect();
      preload.disconnect();
      media.removeEventListener("change", onPreference);
      instance?.dispose();
      instance = null;
      instanceRef.current = null;
    };
  }, [kind, name]);

  useEffect(() => {
    const host = ref.current;
    if (!host || !instanceRef.current) return;
    const resolved = themedAsset(name, theme);
    instanceRef.current.setTheme(
      theme,
      kind !== "security" ? sceneImage(name, theme, host) : undefined,
      resolved === "rainforest" && !assets.rainforest.custom
    );
  }, [theme, kind, name]);

  return (
    <div ref={ref} className={`forest-scene forest-scene-${kind} ${className}`} aria-hidden="true">
      {kind !== "security" ? (
        <ForestImage name={name} priority={kind === "hero"} className={`forest-background forest-grade-${name}`} />
      ) : (
        <svg className="security-fallback" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="155" stroke="#10b981" strokeOpacity=".3" strokeDasharray="2 8" />
          <ellipse cx="200" cy="235" rx="160" ry="45" stroke="#34d399" strokeOpacity=".3" strokeDasharray="2 8" />
          <g stroke="#34d399" strokeOpacity=".65" strokeWidth="2" strokeLinecap="round">
            <path d="M200 335V180M200 250L135 190L95 145M135 190L120 120M200 215L265 155L310 120M265 155L275 90M200 180V90M200 130L160 85M200 120L235 75M200 335L130 350M200 335L275 350" />
          </g>
        </svg>
      )}
    </div>
  );
}
