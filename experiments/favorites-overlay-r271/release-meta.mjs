// R271 release metadata writer (EvoForge-private #34).
//
// Integrated candidate: the Pick/Skip/Favorite three-verb selection
// model is replaced by ONE overlay favorite toggle per candidate
// (favorited = parent pool for the next generation AND saved to the
// Library; no favorites = the existing unpicked path; Skip deleted),
// persisted picks migrate to Library favorites at load (skips drop),
// and the workspace top chrome is consolidated — design options in a
// disclosure closed by default at every viewport, the Paused/status
// bar and the Stage timeline bar merged into one transport strip.
import { readFileSync, writeFileSync } from "node:fs";
const target = new URL("../../public/release.json", import.meta.url);
const release = JSON.parse(readFileSync(target, "utf8"));
release.qualification = "r271-integrated-favorites-overlay-research-not-release";
release.notes = "R271 integrated candidate: one overlay favorite toggle per candidate replaces the Pick/Skip/Favorite button row (favorited candidates are the parent pool and are saved to the Library; Skip is deleted; header/funnel counters say Favorited N); stored picks from earlier sessions migrate to Library favorites at load and stored skips drop; design options collapse into a disclosure closed by default and the status and stage-timeline bars merge into one transport strip (desktop grid start 353px -> 215px of 800; phone 317px -> 312px of 844). ALife bytes are byte-identical to the r264-r270 line. Research preview only; not a release.";
writeFileSync(target, `${JSON.stringify(release, null, 2)}\n`);
console.log(release.qualification);
