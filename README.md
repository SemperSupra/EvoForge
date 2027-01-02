# pinned/r197 — durable R197 base package for candidate workflows

`r197.zip` is the pinned R197 paired-package base that every EvoForge
candidate qualification workflow (r255 onward) builds its ALife subtree from.

- sha256: `9a3e41c7cbbced95374f0e71ffdcab4560d100cbd0f7d0907a85a70cd9d623eb`
- size: 245442 bytes
- Contents: 32 files; `experiences/alife/compiled.wasm` sha256
  `6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4` (frozen).

History: until 2027-01-02 the workflows downloaded this zip from GitHub
Actions artifact 15586726591. Actions artifacts expire; the artifact was
purged (HTTP 404) and qualification run 53303901138 (r278) died at the
download step. Owner decision 2027-01-02 (EvoForge-private #36): commit the
pinned zip and re-point the workflows. This branch is that durable home.

## How workflows consume it

Fetch by ref via the contents API (raw media type), then assert the sha256
before unzipping — the hash is the pin; this branch must never be force-moved
or given different bytes under the same path:

    curl --fail --silent --show-error --location --retry 3 \
      -H "Authorization: Bearer $GH_TOKEN" \
      -H 'Accept: application/vnd.github.raw+json' \
      'https://api.github.com/repos/SemperSupra/EvoForge/contents/r197.zip?ref=pinned/r197' \
      -o paired/r197.zip
    echo '9a3e41c7cbbced95374f0e71ffdcab4560d100cbd0f7d0907a85a70cd9d623eb  paired/r197.zip' | sha256sum -c -

First consumer: `.github/workflows/r278-color-cycling.yml` on
`rdte/color-cycling-r278`. Future candidate batches copy that step verbatim.
