import { updateSettings } from "../api.js";

export const language = $state<{ showTranslated: boolean }>({ showTranslated: true });

export function toggleShowTranslated() {
  language.showTranslated = !language.showTranslated;
  void updateSettings({ showTranslated: language.showTranslated });
}

// Called once by the settings bootstrap once the server value has loaded.
export function hydrateShowTranslated(showTranslated: boolean) {
  language.showTranslated = showTranslated;
}

export function displayTitle(event: { title: string; translatedTitle: string | null }): string {
  return language.showTranslated && event.translatedTitle ? event.translatedTitle : event.title;
}
