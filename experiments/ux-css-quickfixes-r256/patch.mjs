// WP-A ux-css-quickfixes (EvoForge-private #30) — CSS/viewport-only patch.
// Applies on top of the R241 package bytes: run AFTER
// experiments/r241-night-quick-controls/patch.mjs, against the same paired
// dist layout it uses. Presentation only; no simulation change; the inline
// script is not touched.
//   F-06: floor compact Observe status/legend text at 12px and let
//         #lite-state wrap instead of one-line ellipsis truncation.
//   F-07: viewport-fit=cover so the existing env(safe-area-inset-*) rules
//         take effect on notched devices.
//   F-08: one global @media (pointer:coarse) 44px min-height floor for
//         interactive elements on the full/Studio surface (additive
//         override appended after all existing style blocks).
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
// Exact input: the R241 output bytes (post r241-night-quick-controls patch),
// identical to the live preview ALife bytes verified 2026-12-21.
assert.equal(H(original), 'd3e3b9847e176ce2cdafd1a0d389902cec7e6ec9c9c937d4a8e6ea373a0fd37a');
assert.equal((original.match(/viewport-fit/g) || []).length, 0);

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 80));
  return s.split(from).join(to);
};

let s = original;
// F-07 — viewport-fit=cover on the ALife shell.
s = rep(s,
  '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />');
// F-06 + F-08 — one override style block appended after every existing
// style block (immediately before </head>), so it wins the cascade at
// equal specificity without editing any existing rule.
const block = '<style id="ux-css-quickfixes-r256">\n'
  + '/* WP-A ux-css-quickfixes (EvoForge-private #30): F-06 12px floor + wrap for compact Observe status text; F-08 global coarse-pointer 44px floor. Presentation only; no simulation change. */\n'
  + 'body.observe-lite #lite-state{font-size:12px;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.25}\n'
  + 'body.observe-lite #lite-guild-legend{font-size:12px}\n'
  + 'body.observe-lite #lite-day-phase{font-size:12px}\n'
  + 'body.observe-lite .lite-color-row label{font-size:12px}\n'
  + '@media (pointer:coarse){button,select,summary,input[type=checkbox],input[type=radio],input[type=range]{min-height:44px}}\n'
  + '</style>';
s = rep(s, '</head>', block + '</head>');
assert.equal((s.match(/ux-css-quickfixes-r256/g) || []).length, 1);
assert.equal((s.match(/viewport-fit=cover/g) || []).length, 1);

await writeFile(path, s);
await mkdir('ux-css-quickfixes-evidence', { recursive: true });
await writeFile('ux-css-quickfixes-evidence/patch.json', JSON.stringify({
  scope: 'CSS/viewport only (WP-A: F-06, F-07, F-08 for the R241 ALife bytes)',
  before: H(original), after: H(s)
}, null, 2));
console.log('WP-A patch applied:', H(original), '->', H(s));
