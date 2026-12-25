// R272 inter-demo navigation (EvoForge-private #35 — the owner,
// checking the r271 preview: "The inter demo navigation is not
// consistent... We probably do need a very slim top/tab menu that
// allows the user to move among the demos without having to go back
// and forth").
//
// ONE slim tab strip, identical on every surface: the launcher, all
// five Mosaic variants and (via the r272 patch carrier) both ALife
// shells. Tabs: Home (the launcher) + one per experience. The current
// surface's tab carries aria-current="page", has no href and does not
// navigate; every other tab is a plain relative link, so the strip
// resolves identically at the deployment root and under any
// preview/<name>/ subpath. This strip REPLACES the per-surface
// navigation dialects (the Mosaic "All EvoForge experiences" text
// link, the ALife toolbars' home anchors) — it does not supplement
// them.
//
// Labels: the demo names are product names and are carried verbatim
// in every language, exactly as the launcher's demo cards already
// carry them; the localised labels are Home and the strip's own
// aria-label, in the launcher's three languages (EN/DE/TH) under the
// same selection rule as liteLang() in launcher.ts (an explicit
// ?lang= wins, then the browser language, then en). The Mosaic app
// has no i18n layer (its strings are English throughout — r271
// finding), so its strip is built with lang "en"; the ALife shells
// localise their own strip in the patch carrier.
export type DemoNavId = "home" | "craft" | "motif" | "emblem" | "mosaic" | "legacy" | "arena";
export type DemoNavLang = "en" | "de" | "th";

const HOME_LABEL: Readonly<Record<DemoNavLang, string>> = { en: "Home", de: "Startseite", th: "หน้าแรก" };
const NAV_LABEL: Readonly<Record<DemoNavLang, string>> = { en: "Demo navigation", de: "Demo-Navigation", th: "การนำทางเดโม" };

// hrefs are relative to the SPA root (the launcher document). The
// Arena tab lands on the Arena's own entry page in the profile the
// launcher itself leads with (its primary Observe action).
const ITEMS: readonly { id: DemoNavId; name: string; href: string }[] = [
  { id: "home", name: "Home", href: "./" },
  { id: "craft", name: "Craft Lab 3.0", href: "./?experience=mosaic-craft" },
  { id: "motif", name: "Motif & Heraldry Lab", href: "./?experience=mosaic-motifs" },
  { id: "emblem", name: "Emblems & flags", href: "./?experience=mosaic-emblems" },
  { id: "mosaic", name: "Mosaic Atelier 2.0", href: "./?experience=mosaic" },
  { id: "legacy", name: "Legacy Mosaic 1.0.0", href: "./?experience=mosaic-legacy" },
  { id: "arena", name: "ALife Creature Arena", href: "./experiences/alife/index.html?mode=observe" },
];

export function demoNavLang(): DemoNavLang {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "de" || q === "th") return q;
  const n = (navigator.languages?.[0] || navigator.language || "en").toLowerCase();
  return n.startsWith("de") ? "de" : n.startsWith("th") ? "th" : "en";
}

export function buildDemoNav(current: DemoNavId, lang: DemoNavLang): HTMLElement {
  const nav = document.createElement("nav");
  nav.className = "demo-nav";
  nav.setAttribute("aria-label", NAV_LABEL[lang]);
  for (const item of ITEMS) {
    const a = document.createElement("a");
    a.className = "demo-nav-tab";
    a.textContent = item.id === "home" ? HOME_LABEL[lang] : item.name;
    a.dataset.demoNav = item.id;
    if (item.id === current) {
      // The current demo's tab is a marker, not a control: no href,
      // so it cannot navigate (and is not focusable).
      a.setAttribute("aria-current", "page");
      a.classList.add("demo-nav-current");
    } else {
      a.href = item.href;
    }
    nav.append(a);
  }
  return nav;
}
