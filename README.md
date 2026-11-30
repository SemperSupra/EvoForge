# EvoForge

EvoForge is a local-first browser laboratory for evolutionary art and artificial-life simulations. No account or backend is required.

**This branch contains a reproducible release candidate.** The live site is [EvoForge](https://sempersupra.github.io/EvoForge/). It remains on its previously published version until a qualified candidate is promoted.

## Start here

The exact published R152 named review remains available at [Observe R152](https://sempersupra.github.io/EvoForge/preview/r152/experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en). R157 is an isolated remediation candidate, not an accepted live version.

The source branch `rdte/r155-experience-remediation` is built and tested by the pinned [R157 qualification workflow](https://github.com/SemperSupra/EvoForge/blob/rdte/r155-experience-remediation/.github/workflows/r155-experience-remediation.yml). Review that workflow for exact toolchain and projection order. Serve the qualified distribution over HTTP; do not open the HTML as a file URL. Use the Debian tooling container for canonical tests. See the [user and action-contract guide](docs/USAGE.md).

## Experiences in this candidate

- Craft Lab, Motif & Heraldry Lab, Emblems & Flags, Mosaic Atelier and Legacy Mosaic: select, compare, evolve and save deterministic CPU-rendered artwork. Recipes include an exact engine version. Canonical RGBA replay and golden hashes are tested separately from encoded images.
- ALife Creature Arena: experimental dual-backend simulation. Observe is read-only; Studio Play exposes validated interventions. A qualified WebGPU adapter or CPU/WASM–WebGL2 compatibility backend is required; cross-device bit-exactness is not claimed. The launcher remains available without WebGPU.

See [user guide](docs/USAGE.md) and [reproduction guide](docs/QUALIFICATION.md).

## Qualification

R157 qualification uses the pinned public workflow, container tests and canonical goldens, exact dual assembly and numerical WASM identity, source-bound topology checks and real browser regression. Browser scenarios must demonstrate actual feature visibility and intent/effective-state feedback; screenshots and receipts are retained. The separately approved publisher preserves historical/stable bytes and verifies live hashes. No failed, missing or skipped required gate counts as acceptance. Mobile viewport emulation is not physical device qualification.

## Source and license

This is a curated release snapshot, not a research notebook or development-history mirror. The MIT license applies to the included project source. The arena incorporates an owner-supplied generated prototype with project adaptations; raw intake artifacts are deliberately not needed to build or test the shipped implementation. Preserve the license and notices in redistributions. Dependencies have their own licenses.

Contributions are invite-only under the repository's existing contribution policy. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
