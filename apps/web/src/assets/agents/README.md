# Agent marks

The F3 agent picker (`apps/web/src/flow/agent-picker.tsx`) shows which AI coding agents the prompt works with. `marks.ts` holds their logos as SVG path data only. We do not depend on the npm package.

| Agent             | Simple Icons slug              | Icon data licence                                                                                                               |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code       | `claudecode`                   | CC0 1.0                                                                                                                         |
| Gemini CLI        | `googlegemini` (Google Gemini) | CC0 1.0                                                                                                                         |
| Cursor            | `cursor`                       | CC0 1.0                                                                                                                         |
| GitHub Copilot    | `githubcopilot`                | MIT (Simple Icons takes it from GitHub Primer's `copilot-24` octicon)                                                           |
| OpenCode          | `opencode`                     | CC0 1.0                                                                                                                         |
| Windsurf          | `windsurf`                     | CC0 1.0                                                                                                                         |
| Cline             | `cline`                        | CC0 1.0                                                                                                                         |
| Codex             | none                           | Simple Icons 16.39.0 has no Codex or OpenAI icon, so the picker draws a neutral glyph (`flow/flow-icons.tsx`) next to the name. |
| Antigravity, Kiro | none                           | Simple Icons 16.39.0 has neither, so they get the same neutral glyph as Codex.                                                  |

- **Source:** Simple Icons 16.39.0, <https://simpleicons.org>. The files are `icons/<slug>.svg` from <https://cdn.jsdelivr.net/npm/simple-icons@16.39.0/>.
- **Retrieved:** 2026-12-05 (OpenCode, Windsurf and Cline: 2026-12-08).
- **Licence:** Simple Icons releases its icon data under CC0 1.0 Universal, except where an icon says otherwise. Copilot's data is MIT, as the table shows. The trademarks belong to their owners.
- **How we use them:** the marks only say "this prompt works in that tool". They stay monochrome (`currentColor`, Starlight Cream) and unaltered: no recolouring per brand, no cropping or merging, and nothing that implies a partnership or endorsement.
- **Updating:** copy the single `d` attribute from the pinned version's SVG into `marks.ts`, then update the version and date here.
