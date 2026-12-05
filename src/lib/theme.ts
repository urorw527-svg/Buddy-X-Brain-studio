import type { ThemeMood } from "./workspace";

const THEME_CLASSES = [
  "dark",
  "theme-dark",
  "theme-deep",
  "theme-light",
  "theme-ocean",
  "theme-sunset",
] as const;

export function applyThemeMood(theme: ThemeMood) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove(...THEME_CLASSES);
  if (theme !== "light") {
    root.classList.add("dark");
  }
  root.classList.add(`theme-${theme}`);
}

export const THEME_MOODS: Array<{
  id: ThemeMood;
  label: string;
  description: string;
  swatch: string;
}> = [
  {
    id: "dark",
    label: "Emerald Dark",
    description: "Balanced studio dark with emerald glow",
    swatch: "oklch(0.78 0.17 160)",
  },
  {
    id: "deep",
    label: "Deep Obsidian",
    description: "Ultra-deep midnight black for focus",
    swatch: "oklch(0.72 0.19 265)",
  },
  {
    id: "ocean",
    label: "Deep Ocean",
    description: "Cool cyan & abyssal slate tones",
    swatch: "oklch(0.76 0.15 210)",
  },
  {
    id: "sunset",
    label: "Warm Dusk",
    description: "Cozy amber & plum evening mood",
    swatch: "oklch(0.76 0.16 45)",
  },
  {
    id: "light",
    label: "Crisp Light",
    description: "Clean daylight workspace",
    swatch: "oklch(0.55 0.16 160)",
  },
];
