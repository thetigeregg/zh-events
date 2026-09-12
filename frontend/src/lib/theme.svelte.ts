import { updateSettings } from "../api.js";
import type { ThemeMode } from "../types.js";

export type { ThemeMode };

function applyTheme(mode: ThemeMode) {
  if (mode === "auto") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", mode);
  }
}

export const theme = $state<{ mode: ThemeMode }>({ mode: "auto" });

export function setTheme(mode: ThemeMode) {
  theme.mode = mode;
  applyTheme(mode);
  void updateSettings({ theme: mode });
}

// Called once by the settings bootstrap once the server value has loaded.
export function hydrateTheme(mode: ThemeMode) {
  theme.mode = mode;
  applyTheme(mode);
}
