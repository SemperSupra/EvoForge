# EvoForge Observe v0.1.0-beta.1

First formal public Observe beta, released from the exact already qualified R197 product artifact. **This is a prerelease, not an unrestricted stable release.**

**[Open the online beta — English](https://sempersupra.github.io/EvoForge/preview/r197/experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en)** · [Deutsch](https://sempersupra.github.io/EvoForge/preview/r197/experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=de) · [ไทย](https://sempersupra.github.io/EvoForge/preview/r197/experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=th)

## What's included

- Five curated starter worlds, current single-parent mutation simulation and plant-food resource field.
- Observe-only compact profile, camera orbit/zoom, Guardian edge view, simulated day/night clock, pause/resume and recoverable entry.
- Common simulation with lazy WebGPU or CPU/WASM–WebGL2 rendering.
- Compact English, German and Thai controls. Human translation and accessibility review remains open.

The field is a resource model, not independently evolving plant organisms. The exact archive contains additional research experiences; Studio/Play, Mosaic and those other experiences are outside this Observe beta's qualified support scope.

## Verified evidence

| Gate | Result |
|---|---|
| [R197 exact build and browser](https://github.com/SemperSupra/EvoForge/actions/runs/46843704722) | 5/5 jobs |
| [R199 combined qualification](https://github.com/SemperSupra/EvoForge/actions/runs/47044508942) | 15/15 jobs; independently verified 21 archives, 1,615 screenshot hashes and 45 Observe endurance journeys |
| [R197 guarded online publication](https://github.com/SemperSupra/EvoForge/actions/runs/47047248759) | 3/3 jobs; 250/250 HTTPS hashes |
| [R202 live lifecycle](https://github.com/SemperSupra/EvoForge/actions/runs/47055172362) | 4/4 jobs; three ten-minute hosted-browser sessions, zero recorded page/HTTP/request errors; 250/250 live hashes |

Actual hosted Ubuntu Chromium and WebKit (CPU/WASM–WebGL2), and macOS Chromium (WebGPU/Metal) were exercised. This is not a blanket claim for all browser versions or physical devices.

## Known limitations

- Physical iPhone/Android touch, thermal/battery behavior, background/foreground lifecycle and real native accessibility have not been accepted. Hosted iOS Simulator historically exhibited GL1285 at tick zero; actual device comparison is outstanding.
- Native VoiceOver, desktop keyboard and fluent EN/DE/TH visual/terminology acceptance remain open. Do not equate automated clock geometry or OCR measurements with human readability.
- Offline/PWA behavior is unqualified. The online lifecycle runs observed no registered service workers.
- Studio selector correction and nighttime rendering research are separate future candidates, not included. Fluid slosh, later biology, evolvers and authoring are outside the frozen Observe scope.

## Download and verify

The `evoforge-observe-v0.1.0-beta.1-site.zip` asset is the original unmodified 32-file R197 archive. Verify it and the accompanying metadata using `sha256sum -c SHA256SUMS`; after extracting to a separate directory, run `sha256sum -c site.sha256` from that directory using the accompanying file manifest. The online link is the recommended supported evaluation path; serving extracted files over a suitable HTTP(S) server is not separately certified as an offline install.

Archive SHA-256: `9a3e41c7cbbced95374f0e71ffdcab4560d100cbd0f7d0907a85a70cd9d623eb`.

Tag `observe-v0.1.0-beta.1` identifies exact tested public source `d7921292749802f470f2c4452b3c24690e3ed08b`. Internal package `0.2.0-rc.31`, Arena `0.1.0-rdte.40` and research-only identifiers intentionally remain unchanged. The external beta designation and release manifest do not alter any product file.

## Noninterference and rollback

This formal GitHub prerelease points to the existing named online evaluation; it does not deploy Pages or modify the previous stable root. Stable R50 source `02d587a0d684fb59af5d097ca6b81dfd5c87bf0a` and historical preview paths remain unchanged. Stable promotion requires separate authorized acceptance and rollback disposition.
