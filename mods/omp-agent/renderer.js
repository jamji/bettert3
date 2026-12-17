// Renderer side of omp-agent: the toggle lives in Settings → BetterT3 → Mods. The value is pushed to a
// small flag file that the server-side hook (server.cjs) reads when T3 launches the Pi agent.
BetterT3.register({
  id: "omp-agent", name: "Run the Pi agent with the omp binary", description: "Launch omp (oh-my-pi) instead of pi for T3's Pi agent",
  version: "1.0.0", author: "BetterT3",
  settings: [{ key: "enabled", type: "toggle", label: "Use omp for new Pi threads", default: false, hint: "T3 launches omp (oh-my-pi) with pi's RPC. Existing threads keep running on pi. Needs a T3 restart after enabling." }],
  async start(ctx) {
    const v = await ctx.main("omp-agent", "ompVersion");
    await ctx.main("omp-agent", "set", !!ctx.settings.enabled);
    if (ctx.settings.enabled) ctx.toast(v.ok ? `New Pi threads run on ${v.version} (after T3 restarts)` : "omp not found on PATH — install it or set OMP_BIN");
    else if (v.ok) ctx.log(`omp available: ${v.version} (toggle "Use omp for new Pi threads" to enable)`);
    return { stop() {} };
  },
});
