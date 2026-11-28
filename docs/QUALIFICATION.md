# Reproducing and qualifying an EvoForge release candidate

The source, locked dependencies, deterministic renderer fixtures, distribution allowlist and pinned compiler recipes are included. No private repository or previous GitHub Actions artifact is required to rebuild. Canonical development and evidence reconciliation precede reviewed public projection; public qualification runs only the curated public source.

## Reproduce an already pinned candidate

Prerequisites: Git, a local Docker-compatible Docker engine, Bash, curl, GNU coreutils and tar. The compiler image is qualified for linux/amd64; no arm64 compiler qualification is asserted. On Windows use a supported WSL Linux engine. Project npm dependencies, tests and builds run inside disposable containers, with no host npm installation.

```sh
git clone --branch rdte/mvp-release-r107 https://github.com/SemperSupra/EvoForge.git
cd EvoForge
bash scripts/build-alpine-candidate.sh /tmp/evoforge-candidate
```

The output directory must not exist. The script resolves an exact Git source, verifies the reviewed `package.json` and lockfile hashes, downloads public pinned compiler inputs, audits locked application dependencies and checks required license text. After dependency prefetch it performs two independent application builds with networking disabled. Both builds run type checks, unit/server tests, the production build and the distribution allowlist validator. Their manifests must match each other and the separately reviewed expected manifest.

The output contains the site, deterministic site tar, compiler export, dependency inventory and build receipts. `PASS_BUILD_ONLY` means these build checks completed; it does not represent browser/native/security/provenance acceptance. A missing historical package or mismatched input fails closed. Do not silently substitute versions or copy an observed hash into a production pin without review.

Serve the generated `site` directory over HTTP using a local static server. Do not open the HTML as a file URL. The live site is [EvoForge](https://sempersupra.github.io/EvoForge/).

## Acquire and review a new candidate manifest

Changing shipped source changes its manifest. The discovery step must therefore be distinct from the pinned release run.

1. Freeze the reviewed candidate source and dependency versions. Set the builder's `package_sha` and `lockfile_sha` to the actual committed file hashes (`sha256sum package.json package-lock.json`). Keep all compiler/version/license pins intact.
2. Run the public manifest-acquisition workflow from a pull request into `rdte/experimental-preview-r106`. It checks out the exact PR head, not the synthetic merge commit, and invokes the explicit observation mode:

   ```sh
   bash scripts/build-alpine-candidate.sh /tmp/evoforge-observation HEAD --observe-manifest
   ```

3. Inspect `manifest-acquisition-evidence`: exact `source.txt`, dependency hashes, both successful build logs, equal `dist-1.sha256` / `dist-2.sha256`, allowlist results and `manifest-observed.sha256`. Inspect the corresponding site artifact. Record the actual run, artifact digest and source. Observation ends with `OBSERVED_BUILD_ONLY`; it does not export a qualified compiler image or provide the `PASS_BUILD_ONLY` marker consumed by production qualification. Its workflow cannot sign or deploy.
4. Review the observed manifest, then commit its SHA-256 as the builder's `manifest_sha`. After observation, only the pin change may enter that final freeze; compare the exact Git delta. If source, dependencies, configuration or assets change, repeat acquisition. The pin is in a build script excluded from the served site, so this pin-only commit must leave distribution bytes unchanged.
5. Run strict public qualification on the resulting exact commit. The bounded `rdte/mvp-qualified-r107` push trigger qualifies the frozen R107 source while preserving the current `release-source` deployment pointer; both refs must identify the same accepted commit before later root promotion. The regular `release-source` push and manual qualification routes remain available. It rebuilds independently and verifies the reviewed pin. Never sign or promote the acquisition artifact. A mismatch is a failed gate requiring investigation.

Prepare and review any qualification-workflow or documentation changes before acquiring the final manifest; the subsequent freeze changes only the manifest pin. The acquisition workflow retains source and failure evidence with bounded artifact retention. It does not weaken the default builder: omitting `--observe-manifest` always enforces the reviewed distribution pin.

## Mandatory final release qualification

The public qualification workflow runs these checks against the same exact source:

- **Debian tooling:** pinned Trixie tooling container, type checks, unit/server tests, distribution build/allowlist and all canonical RGBA golden fixtures. Project dependencies remain inside the disposable container.
- **Reproducible distribution:** pinned Alpine compiler, locked dependency/license checks and two independent offline application builds. Both manifests must equal each other, the reviewed manifest pin and the Debian distribution manifest.
- **Actual compiler security:** fresh OS and npm-language inventory, application dependency audit and no unresolved high/critical compiler findings.
- **Isolated production browser:** restore the exact compiler image from the same run; add the pinned system Chromium and full ICU in a separate image; scan the actual image; run canonical goldens and built-site user-route/playback/lens checks with networking disabled. Verify distribution hashes before and after testing.
- **Native WebGPU:** run the built-site native smoke with Apple Metal, reject software fallback, and check both modes, seven environments and responsive interactions. Hosted native execution does not establish physical phone/tablet support.
- **Signed provenance:** require successful same-run Debian/build/browser/native receipts and equal manifests, verify the deterministic archive, then sign and independently verify it. The signature binds the exact run/source/artifact; it grants no publication permission.

The current production smoke validates stable candidate identity across gallery, rings, individual radar and clustered radar presentations. It uses each pane's direct disclosure and the separate measured-candidate roster, checks keyboard group expansion and verifies that view filters neither delete candidates nor advance evolution. Dedicated experience qualification separately exercises staged presentation, responsive layout, offline migration, storage, loss/recovery and longer endurance on the final candidate.

No failed, missing or skipped gate is acceptance. Physical-device reliability, assistive technology, human visual/audio acceptance, actual autonomous-agent usability and measured performance budgets remain separate acceptance evidence; record actual scope and unresolved results. Manifest matching, a green workflow or a successful simulation start does not establish those properties.

## Guarded publication and recovery

Qualification does not deploy. The Pages promotion workflow must pin the eligible source, successful qualification run, signed subject, manifest and exact artifact identities. Update the workflow separately, then add the exact new approval receipt as its own single-file commit. Do not mix the approval with implementation or workflow changes.

The promotion workflow rechecks source/run/artifact identity and signed provenance, verifies the official Pages archive, rejects drift immediately before deployment and verifies each published file over HTTPS. Preserve the previous qualified artifact and its source/manifest for a separately authorized rollback. Preview and production storage/cache scopes and any migration require explicit verification; a preview namespace must not silently replace the production user's saved data.

Only standard free public GitHub-hosted execution is admitted by this release path. It needs neither private credentials in public runners nor Agent Dispatch. Unrelated private source, development history, DLE, raw intake and environment secrets stay outside the public projection.
