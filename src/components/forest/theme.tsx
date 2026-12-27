"use client";

import { useSyncExternalStore } from "react";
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

function setTheme(theme: ForestTheme) {
  document.documentElement.dataset.forestTheme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme still works when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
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
