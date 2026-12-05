# User feedback, 2026-12-05 (first test on a laptop, Brave on macOS, `pnpm dev`)

The user's own words are quoted. Only the first two screenshots were saved as files; the other three are described below.

## 1. Home: "The readabilities are REALLY, REALLY bad"

Files: `home-desktop.png` (whole page, desktop) and `home-cta-cluster.webp` (lower half, zoomed in).

- The galaxy's brightest region sits right behind the call-to-action cluster: the duration line 約 3 分鐘, the two ghost buttons 我沒有 agent and 只玩心理測驗, and the underlined privacy link all sit on bright blue rings and dots. They are close to unreadable.
- The middle of the page is an empty dark band. The bright picture sits exactly where the text is, not in the empty space.
- A constellation ornament (circle and line) crosses the subtitle.
- The dark text on the accent button 拆開我的 2026 is acceptable, but the button sits on the brightest area.

## 2. Home header: "This doesn't look inside the vertical container"

Not saved as a file. Desktop crop of the header:

- The kicker and the start of the wordmark line up with the column's left edge, but the wordmark `Unwrapped` runs well past the column's right edge.
- The CTA cluster below is centered in the column, so the header looks as if it does not belong to the same vertical container.
- This is V1-2; P2a is fixing it in `routes/index`.

## 3. `/start` modules step: "這個 UX 對於新用戶來說太 confusing 了，他們不知道這個網站會這樣運作，請用更友善一點的文字"

Not saved as a file.

- Nothing tells a first-time user how the site works: you pick data, the site gives you a prompt, you paste it into your own AI agent, which runs a tool on your computer and gives you a string, and you paste that string back.
- The step opens with 要讓 agent 讀哪些？ followed by six toggles named GitHub, 本機 git, Agent 對話, Shell 指令, 語意分析 and Leak Receipts. Each toggle has the same disclosure, 讀什麼、送什麼, so the label repeats six times. The names are jargon.
- Under the GitHub toggle, 卡片上的名字 is an empty input with no explanation. Under 本機 git there is commit 用的 email with an empty input, then ＋ 再加一個.
- Legibility: the form scrolls over the galaxy, so from 本機 git down, the labels, toggles and dividers sit on bright rings. The orbit ring, the 042° label and the planet glow are behind the inputs, and a constellation line crosses the GitHub name input.
- The sticky 下一步 button overlaps the last row (Leak Receipts / 讀什麼、送什麼) and the 21 個 story counter. They collide.

## 4. `/start?step=prompt`: "這裡我傾向被重新設計，有 Agent 的 Logo，更形象化一點"

Not saved as a file.

- Title 貼給你的 agent, then a box holding the whole raw prompt in small text (about 15 lines) with a 複製 pill in the corner.
- The commands break mid-word: `npx @sitcon/unwrapped@1.0.0 coll` / `ect`, and `final` / `ize`.
- The bottom bar's 上一步 and the ghost button 我拿到字串了 sit on the brightest part of the galaxy and are close to unreadable.
- The user wants this step redesigned: agent logos, more visual and illustrative.
