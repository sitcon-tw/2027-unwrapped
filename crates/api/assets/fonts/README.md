# Card font

`NotoSansTC[wght].ttf`: Noto Sans TC, variable weight axis (100-900), used by the
server-rendered cards (`src/cards/render.rs`, embedded with `include_bytes!`).

- Upstream: https://github.com/google/fonts/blob/main/ofl/notosanstc/NotoSansTC%5Bwght%5D.ttf
  (Google Fonts repository, `ofl/notosanstc`), fetched 2026-12-04.
- Font version: see the `name` table (version string 2.004 at the time of fetching).
- SHA-256: `864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f`
- License: SIL Open Font License 1.1, in `OFL.txt` next to this file (same upstream folder).

The full font is bundled on purpose: card text is user-chosen CJK, so subsetting would drop
glyphs.
