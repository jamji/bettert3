// Renderer mod: runs inside the app page. Call BetterT3.register({ id, name, description, settings, start(ctx) }).
// Settings declared here get controls in the BetterT3 GUI (Mods → expand the card).
BetterT3.register({
  id: "accent-override",
  name: "Accent override",
  description: "Force the UI accent colour",
  version: "1.1.0",
  author: "BetterT3",
  settings: [
    { key: "color", type: "color", label: "Accent colour", default: "#ff2ec4" },
    { key: "ring", type: "toggle", label: "Also tint focus rings", default: true, hint: "Applies the colour to --ring as well" },
    { key: "where", type: "select", label: "Scope", default: "everywhere", options: [{ value: "everywhere", label: "Whole app" }, { value: "sidebar", label: "Sidebar only" }] },
  ],
  start(ctx) {
    // Works with the current loader (ctx.settings) and older ones (storage only).
    const defaults = { color: "#ff2ec4", ring: true, where: "everywhere" };
    const read = () => { const v = {}; for (const k of Object.keys(defaults)) v[k] = ctx.storage.get(k, defaults[k]); return v; };
    let remove = null;
    const apply = (v) => {
      v = v && v.color ? v : (ctx.settings || read());
      remove?.();
      const scope = v.where === "sidebar" ? "html [data-sidebar], html [data-sidebar] *" : "html, html.dark, html[data-theme-selected]";
      remove = ctx.injectCSS(`${scope} { --accent: ${v.color} !important; ${v.ring ? `--ring: ${v.color} !important;` : ""} }`);
    };
    apply();
    return { onSettingsChange: apply, stop() {} };
  },
});
