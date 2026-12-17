// Hides T3's voice-input (microphone) button. Matches by aria-label first, and by the Lucide
// microphone icon's path as a fallback, so it keeps working if either one changes.
BetterT3.register({
  id: "hide-voice-button",
  name: "Hide voice button",
  description: "Remove the microphone / voice-input button from the composer",
  version: "1.0.0",
  author: "BetterT3",
  settings: [{ key: "alsoAnnotate", type: "toggle", label: "Also hide in annotation popovers", default: true, hint: "The mic inside the screenshot-annotation voice note" }],
  start(ctx) {
    const LABELS = ["Start voice input", "Voice input", "Dictation"];
    const MIC_PATH = /^M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z/i; // lucide `mic`
    const HIDE = "[data-bettert3-hide-voice]{display:none!important}";
    const labelSel = LABELS.map((l) => `button[aria-label="${l}"],button[title="${l}"]`).join(",");
    const removeCss = ctx.injectCSS(`${labelSel}{display:none!important}${HIDE}`);
    const mark = (btn) => { if (btn && !btn.hasAttribute("data-bettert3-hide-voice")) btn.setAttribute("data-bettert3-hide-voice", ""); };
    const scan = (root) => {
      if (!(root instanceof Element)) return;
      for (const b of root.querySelectorAll('button,[role=button]')) {
        const svg = b.querySelector("svg");
        if (!svg || b.closest("[data-bettert3-hide-voice]")) continue;
        const isMic = svg.querySelector(`path[d^="M12 2a3 3 0 0 0-3 3v7"]`) || MIC_PATH.test(svg.querySelector("path")?.getAttribute("d") || "");
        if (isMic) mark(b);
      }
    };
    const annotate = () => { if (!ctx.settings?.alsoAnnotate) return; scan(document); };
    scan(document);
    const off = ctx.observe('button:has(svg)', (b) => scan(b), { root: document });
    ctx.onUnload(off);
    return { onSettingsChange: annotate, stop() {} };
  },
});
