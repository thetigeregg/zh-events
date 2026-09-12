import { mount } from "svelte";
import App from "./App.svelte";
import { loadSettings } from "./lib/settings.svelte.js";
import "./styles/app.css";

const target = document.getElementById("app");
if (!target) throw new Error("missing #app root element");

mount(App, { target });
void loadSettings();
