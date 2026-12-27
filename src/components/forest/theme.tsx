"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { CloudRain, Moon } from "lucide-react";
import type { ForestAssetName } from "./forest-image";
import assets from "@/lib/forest-assets.json";

export type ForestTheme = "night" | "day";
export const THEME_EVENT = "forest-theme-change";
const STORAGE_KEY = "forest-theme";

export function getForestTheme(): ForestTheme {
  return typeof document !== "undefined" && document.documentElement.dataset.forestTheme === "day"
    ? "day"
    : "night";
}

function subscribe(callback: () => void) {
  window.addEventListener(THEME_EVENT, callback);
  return () => window.removeEventListener(THEME_EVENT, callback);
}

export function useForestTheme() {
  return useSyncExternalStore<ForestTheme>(subscribe, getForestTheme, () => "night");
}

let transitionRequest = 0;
let requestedTheme: ForestTheme | null = null;

function applyTheme(theme: ForestTheme) {
  document.documentElement.dataset.forestTheme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme still works when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

async function setTheme(theme: ForestTheme) {
  if ((requestedTheme ?? getForestTheme()) === theme) return;
  const request = ++transitionRequest;
  const root = document.documentElement;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof document.startViewTransition !== "function") {
    requestedTheme = null;
    delete root.dataset.forestTransition;
    applyTheme(theme);
    return;
  }
  requestedTheme = theme;

  // Load the destination landscapes before capturing the outgoing scene.
  const names = (["rainforest", "arches"] as const).map((name) => themedAsset(name, theme));
  const preloads = names.map((name) => new Promise<void>((resolve) => {
    const img = new Image();
    const variants = assets[name].webp;
    img.onload = img.onerror = () => resolve();
    img.src = (variants.find((v) => v.width >= window.innerWidth) ?? variants[variants.length - 1]).src;
  }));
  await Promise.race([
    Promise.all(preloads),
    new Promise<void>((resolve) => window.setTimeout(resolve, 700)),
  ]);
  if (request !== transitionRequest) return;

  root.dataset.forestTransition = theme === "day" ? "dawn" : "dusk";
  const transition = document.startViewTransition(async () => {
    if (request !== transitionRequest) return;
    flushSync(() => applyTheme(theme));

    // Wait briefly for visible WebGL scenes to receive their new textures.
    const deadline = performance.now() + 650;
    while (performance.now() < deadline && request === transitionRequest) {
      const pending = Array.from(document.querySelectorAll<HTMLCanvasElement>(".forest-webgl")).some((canvas) => {
        const r = canvas.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight && canvas.dataset.theme !== theme;
      });
      if (!pending) break;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
    }
  });
  transition.ready.catch(() => {});
  transition.updateCallbackDone.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    if (request === transitionRequest) {
      delete root.dataset.forestTransition;
      requestedTheme = null;
    }
  });
}

export function themedAsset(name: ForestAssetName, theme: ForestTheme): ForestAssetName {
  if (name === "rainforest") {
    if (theme === "day") return "rainforest-day";
    return assets.rainforest.custom && !assets.night.custom ? "rainforest" : "night";
  }
  if (name === "arches") return theme === "day" ? "arches-day" : "arches";
  return name;
}

export function ForestThemeToggle() {
  const theme = useForestTheme();
  return (
    <div className="forest-theme-toggle" role="group" aria-label="Forest theme">
      <button
        type="button"
        aria-pressed={theme === "night"}
        aria-label="Dark forest night"
        title="Dark forest night"
        onClick={() => setTheme("night")}
      >
        <Moon aria-hidden="true" />
        <span>Night</span>
      </button>
      <button
        type="button"
        aria-pressed={theme === "day"}
        aria-label="Daytime rainforest with rain"
        title="Daytime rainforest with rain"
        onClick={() => setTheme("day")}
      >
        <CloudRain aria-hidden="true" />
        <span>Rainy day</span>
      </button>
    </div>
  );
}
