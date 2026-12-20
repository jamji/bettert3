// Renderer mod: wraps window.fetch to observe the client's API traffic.
BetterT3.register({
  id: "graphql-inspector",
  name: "GraphQL inspector",
  description: "Observes GraphQL traffic (Alt+G copies last operation)",
  start(ctx) {
    const stats = { total: 0, byName: {} , last: null };
    ctx.patch(window, "fetch", (orig) => async function (input, init) {
      const url = typeof input === "string" ? input : input?.url;
      const res = await orig.apply(this, arguments);
      try {
        if (/\/graphql(\?|$)/.test(url || "") && init?.body) {
          const body = JSON.parse(init.body);
          const name = body.operationName || "(anonymous)";
          stats.total++; stats.byName[name] = (stats.byName[name] || 0) + 1;
          stats.last = { operationName: name, query: String(body.query || "").slice(0, 4000), variables: body.variables };
        }
      } catch {}
      return res;
    });
    const onKey = async (e) => {
      if (e.altKey && e.key.toLowerCase() === "g") {
        if (!stats.last) return ctx.toast("No GraphQL operation seen yet");
        await navigator.clipboard.writeText(JSON.stringify(stats.last, null, 2));
        ctx.toast(`Copied "${stats.last.operationName}" (${stats.total} ops seen)`);
      }
    };
    window.addEventListener("keydown", onKey); ctx.onUnload(() => window.removeEventListener("keydown", onKey));
    // Surface the count in the panel badge on demand
    const iv = setInterval(() => { const b = document.getElementById("bettert3-root")?.shadowRoot?.querySelector(".badge"); if (b) b.title = `${stats.total} GraphQL ops`; }, 2000);
    ctx.onUnload(() => clearInterval(iv));
    return { stats, stop() { ctx.log("graphql-inspector saw", stats.total, "ops"); } };
  },
});
