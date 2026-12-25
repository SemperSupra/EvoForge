// R272 ALife layer (EvoForge-private #35 — the owner, checking the
// r271 preview: "The 'inter demo' navigation is not consistent. We
// probably do need a very slim top/tab menu that allows the user to
// move among the demos without having to go back and forth").
// Chained AFTER experiments/polish-r267/patch.mjs in the integrated
// package (r268–r271 were source-only and did not touch the ALife
// bytes); input is the exact r267 output (sha256 db0b0709…).
// Shell/presentation only — no simulation, RPC schema, or wasm
// change (wasm hash-asserted in the workflow).
//
// The two ALife shells gain the same slim inter-demo tab strip the
// launcher and the Mosaic variants carry from source
// (src/ui/demo-nav.ts): Home + one tab per experience, the Arena tab
// marked aria-current="page" with no href (inert), every other tab a
// relative link (../../…) so the strip resolves identically at the
// deployment root and under any preview/<name>/ subpath. The strip
// is fixed at the top of the viewport (38px + the safe-area inset)
// and both shells' own bars shift down by exactly the strip height:
// #experience-toolbar keeps its 8px offset below the strip and
// #lite-toolbar sits directly under it. The strip REPLACES the
// shells' home navigation — the full toolbar's "All experiences"
// anchor and the lite toolbar's "Exit" anchor are removed; every
// other control those bars carry (pause, Worlds, the daylight cycle,
// the controls toggle, the settings trigger installChrome appends)
// is untouched. The in-dialog return links (start dialog, error
// dialog) are dialog actions, not the surface navigation bar, and
// stay. The r135 localisation re-labels the lite toolbar's first
// anchor if one exists (guarded `if(exit)`), so removing the Exit
// anchor is safe; the strip localises its own Home label and
// aria-label with the page's language rule (?lang= wins, then the
// browser language, then en — the observeLang rule), via the small
// script at the end of <body>. Demo names are product names and stay
// verbatim in all three languages, as on the launcher's cards.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), 'db0b0709f6793577a48e3d746e5e97414a7f170d931b86f670e110833210fb4c'); // exact r267 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// --- 1: strip styles + toolbar offsets, last in <head> so they win
// ties against the shells' own bar rules (the lite toolbar's top is
// also set by a body.observe-lite rule of higher specificity, which
// is overridden separately below at the same specificity, later in
// the document).
rep('</head>',
`<style id="demo-nav-style">
:root{--demo-nav-h:calc(38px + env(safe-area-inset-top,0px))}
#demo-nav{position:fixed;top:0;left:0;right:0;height:var(--demo-nav-h);z-index:34;display:flex;align-items:center;gap:2px;box-sizing:border-box;padding:env(safe-area-inset-top,0px) 8px 0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;background:var(--ef-surface,#17232e);color:var(--ef-ink,#f4f7fa);font:13px system-ui;border-bottom:1px solid var(--ef-border,rgba(127,127,127,.35))}
#demo-nav::-webkit-scrollbar{display:none}
#demo-nav a{display:inline-flex;align-items:center;flex:0 0 auto;white-space:nowrap;min-height:30px;padding:0 10px;border-radius:6px;color:inherit;text-decoration:none}
#demo-nav a:hover{background:rgba(127,127,127,.18)}
#demo-nav a:focus-visible{outline:2px solid var(--ef-accent,#9ce5ff);outline-offset:2px}
#demo-nav a[aria-current="page"]{background:var(--ef-active,rgba(156,229,255,.18));font-weight:650;cursor:default}
#experience-toolbar{top:calc(var(--demo-nav-h) + 8px)}
#lite-toolbar{top:var(--demo-nav-h)}
body.observe-lite #lite-toolbar{top:var(--demo-nav-h)}
</style>
</head>`);

// --- 2: the strip itself, first element in <body>.
rep('<body data-color-mode="accents">',
`<body data-color-mode="accents">
  <nav id="demo-nav" aria-label="Demo navigation"><a href="../../" data-demo-nav="home">Home</a><a href="../../?experience=mosaic-craft">Craft Lab 3.0</a><a href="../../?experience=mosaic-motifs">Motif &amp; Heraldry Lab</a><a href="../../?experience=mosaic-emblems">Emblems &amp; flags</a><a href="../../?experience=mosaic">Mosaic Atelier 2.0</a><a href="../../?experience=mosaic-legacy">Legacy Mosaic 1.0.0</a><a aria-current="page">ALife Creature Arena</a></nav>`);

// --- 3: the full shell's home anchor is replaced by the strip.
rep('<a href="../../">All experiences</a>\n    ', '');

// --- 4: the lite shell's Exit anchor is replaced by the strip.
rep('<nav id="lite-toolbar" aria-label="Observe controls"><a href="../../">Exit</a>',
    '<nav id="lite-toolbar" aria-label="Observe controls">');

// --- 5: strip localisation (Home label + aria-label), same language
// rule as the page's observeLang; self-contained and failure-safe.
rep('</body>',
`<script id="demo-nav-script">
(function(){try{var norm=function(v){return String(v||'').toLowerCase().split(/[-_]/)[0];};var req=norm(new URLSearchParams(location.search).get('lang'));var nav0=norm((navigator.languages&&navigator.languages[0])||navigator.language||'en');var lang=['en','de','th'].indexOf(req)>=0?req:(['en','de','th'].indexOf(nav0)>=0?nav0:'en');var HOME={en:'Home',de:'Startseite',th:'หน้าแรก'};var LABEL={en:'Demo navigation',de:'Demo-Navigation',th:'การนำทางเดโม'};var nav=document.getElementById('demo-nav');if(!nav)return;nav.setAttribute('aria-label',LABEL[lang]);var home=nav.querySelector('[data-demo-nav="home"]');if(home)home.textContent=HOME[lang];}catch(e){}})();
</script>
</body>`);

await writeFile(path, s);
console.log(JSON.stringify({ batch: 'R272 demo nav (slim inter-demo tab strip on both ALife shells; home anchors replaced)', input: H(original), output: H(s) }));
