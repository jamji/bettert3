// Renderer side: an "Agents" page in Settings → BetterT3 that adds/removes omp as a T3 agent.
BetterT3.register({
  id: "omp-agent", name: "OMP agent", description: "Add omp (oh-my-pi) to T3 as its own agent, next to Pi",
  version: "2.0.0", author: "BetterT3",
  async start(ctx) {
    const omp = await ctx.main("omp-agent", "ompPath");
    const BT = BetterT3.BT;
    const OMP_LOGO = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImciIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj4KICAgICAgPHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZjg0ZmNjIiAvPgogICAgICA8c3RvcCBvZmZzZXQ9Ii41IiBzdG9wLWNvbG9yPSIjOTM2MmY0IiAvPgogICAgICA8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwMGRiZTQiIC8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogIDwvZGVmcz4KICA8cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxMiIgZmlsbD0iIzBmMGExNCIgLz4KICA8cGF0aCBmaWxsPSJ1cmwoI2cpIiBkPSJNMTAgMTRoNDV2OWgtOXYzM2gtOVYyM2gtOXYyMmgtOVYyM2gtOXoiIC8+Cjwvc3ZnPgo=';
    // T3 shows Pi's icon for our instance (same driver). Swap in omp's own mark on T3's Providers list.
    const swapIcon = (root) => {
      if (!(root instanceof Element)) return;
      for (const row of root.querySelectorAll("*")) {
        if (row.children.length > 4 || !/^OMP \(oh-my-pi\)/.test((row.textContent || "").trim())) continue;
        if (row.querySelector("[data-bettert3-omp-logo]")) continue;
        const svg = row.querySelector("svg"); if (!svg) continue;
        const img = document.createElement("img"); img.src = OMP_LOGO; img.dataset.bettert3OmpLogo = ""; img.width = 18; img.height = 18; img.style.cssText = "border-radius:5px;display:block";
        svg.replaceWith(img); return;
      }
    };
    { // T3 re-renders its Providers list often; swap the icon whenever the settings content changes (throttled).
      let queued = false; const run = () => { queued = false; swapIcon(document.querySelector('[aria-label="Settings content"]') || document.body); };
      const obs = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } });
      const start = () => document.body ? obs.observe(document.body, { childList: true, subtree: true }) : setTimeout(start, 50);
      start(); run(); ctx.onUnload(() => obs.disconnect());
    }
    BetterT3.registerPage({
      id: "agents", title: "Agents", icon: '<path d="M12 3v9m0 0a3 3 0 1 0 3 3M3 12h3m12 0h3M6 6l2 2m10-2-2 2"/>',
      mount: async (body, head) => {
        head.append(BT.h("h1", {}, "Agents"), BT.h("span", { class: "sub" }, "Extra agents for T3, added the native way: a second Pi instance that runs another pi-compatible binary"));
        const list = await ctx.main("omp-agent", "list");
        for (const a of list) body.append(BT.h("div", { class: "card" }, BT.h("div", { class: "top", style: "cursor:default" },
          BT.h("div", { class: "avatar emoji", html: `<img src="${OMP_LOGO}" width="26" height="26" style="border-radius:7px;display:block">` }),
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
