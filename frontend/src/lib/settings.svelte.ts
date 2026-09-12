import { fetchSettings } from "../api.js";
import { hydrateHiddenEvents } from "./hidden.svelte.js";
import { hydrateShowTranslated } from "./language.svelte.js";
import { hydrateTheme } from "./theme.svelte.js";

export async function loadSettings() {
  const settings = await fetchSettings();
  hydrateTheme(settings.theme);
  hydrateShowTranslated(settings.showTranslated);
  hydrateHiddenEvents(settings.hiddenEvents);
}
