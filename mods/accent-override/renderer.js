// Renderer mod: runs inside the app page. Call BetterT3.register({ id, name, description, start(ctx) }).
BetterT3.register({
  id: "accent-override",
  name: "Accent override",
  description: "Force the UI accent colour",
  start(ctx) {
    const color = ctx.storage.get("color", "#ff2ec4");
    ctx.injectCSS(`html, html.dark, html[data-theme-selected] { --accent: ${color} !important; --ring: ${color} !important; }`);
    // Change it from DevTools: BetterT3.list() -> find instance; or localStorage["bettert3:accent-override:color"] then Reload mods.
    return { setColor: (c) => ctx.storage.set("color", c), stop() {} };
  },
});
