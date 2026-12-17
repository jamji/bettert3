// Renderer side: an "Agents" page in Settings → BetterT3 that adds/removes omp as a T3 agent.
BetterT3.register({
  id: "omp-agent", name: "OMP agent", description: "Add omp (oh-my-pi) to T3 as its own agent, next to Pi",
  version: "2.0.0", author: "BetterT3",
  async start(ctx) {
    const omp = await ctx.main("omp-agent", "ompPath");
    const BT = BetterT3.BT;
    BetterT3.registerPage({
      id: "agents", title: "Agents", icon: '<path d="M12 3v9m0 0a3 3 0 1 0 3 3M3 12h3m12 0h3M6 6l2 2m10-2-2 2"/>',
      mount: async (body, head) => {
        head.append(BT.h("h1", {}, "Agents"), BT.h("span", { class: "sub" }, "Extra agents for T3, added the native way: a second Pi instance that runs another pi-compatible binary"));
        const list = await ctx.main("omp-agent", "list");
        for (const a of list) body.append(BT.h("div", { class: "card" }, BT.h("div", { class: "top", style: "cursor:default" },
          BT.h("div", { class: "avatar emoji" }, "🟠"),
          BT.h("div", { class: "meta" }, BT.h("div", { class: "name" }, a.name, BT.h("span", { class: "v" }, a.id)), BT.h("div", { class: "desc" }, "Runs omp via BetterT3's pi-RPC shim. Manage it in T3 → Settings → Providers; pick it when starting a thread.")),
          BT.h("div", { class: "rowbtns" }, BT.h("button", { class: "btn sm", onclick: async () => { await ctx.main("omp-agent", "remove", a.id); ctx.toast("Removed. Restart T3 to apply."); BT.refresh(); } }, "Remove")))));
        if (!list.length) body.append(BT.h("div", { class: "empty" }, BT.h("div", {}, "No extra agents yet."),
          BT.h("button", { class: "btn pri", onclick: async () => { try { await ctx.main("omp-agent", "add"); ctx.toast("OMP added. Restart T3 to apply."); BT.refresh(); } catch (e) { ctx.toast(String(e.message || e)); } } }, omp ? "Add omp as an agent" : "omp not found on PATH"),
          BT.h("div", { style: { fontSize: "12px" } }, omp ? `omp: ${omp}` : "Install omp (omp.sh) or make sure it's on PATH")));
        body.append(BT.h("div", { class: "mono" }, "How it works: T3 supports multiple instances of its Pi provider. BetterT3 adds one named OMP with its binary path pointed at a small shim that speaks pi's RPC to omp. T3's own code is never modified."));
      },
    });
    return { stop() {} };
  },
});
