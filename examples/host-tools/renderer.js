// Renderer side of host-tools: Alt+M prints host versions, Alt+O opens the mods folder.
BetterT3.register({
  id: "host-tools",
  name: "Host tools",
  description: "Alt+M host versions · Alt+O open mods folder",
  async start(ctx) {
    const onKey = async (e) => {
      if (!e.altKey) return;
      if (e.key.toLowerCase() === "m") { const v = await ctx.main("host-tools", "versions"); ctx.toast(`electron ${v.electron} · node ${v.node}`); }
      if (e.key.toLowerCase() === "o") await ctx.main("host-tools", "openModsDir");
    };
    window.addEventListener("keydown", onKey); ctx.onUnload(() => window.removeEventListener("keydown", onKey));
    return { stop() {} };
  },
});
