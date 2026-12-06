# 名人工作習慣側寫：審閱稿（A4b，第四輪：名單更新）

資料在 `packages/content/data/celebrities.json`，格式契約在 `packages/content/data/celebrities.schema.json`。
每人有六個特徵。有出處的特徵給 1–5 分；找不到可靠出處的特徵給 `null`（信心「未知」），並在 `notes` 說明原因。每人另有一句有出處的工作習慣軼事。內容只描述工作風格，不評價才華，也不放照片或肖像描述。

## G2 決議

- **配對採用 mean-impute**：名人缺少的特徵當作 z = 0，使用者向量永遠用滿六個特徵，相似度是兩個六維向量的一般 cosine。null-aware 只保留在模擬腳本中做對照。
- **卡片理由**：只從名人有分數、而且貢獻 z_u,j × z_c,j 為正的特徵中，取貢獻最大的兩個。
- **同分**：依 `id` 升冪排序打破，只是最後手段；目前沒有兩人分數完全相同。
- **卡片顯示**：英文名 `name_en`、`discipline` 與 `era`（例如「軟體工程師・20–21 世紀」）。`name_zh` 仍保留在資料裡（schema 必填）。`field`、`country`、`region`、`living` 只在內部使用，不顯示；卡片不提在世與否。
- **文字規則**：任何可能出現在 UI 的文字（軼事、出處摘要、notes）都不提死亡經過、疾病、自殺、攻擊事件或政治。測試會檢查。

## 第四輪變更（名單更新）

產品負責人認為原名單離開發者與學生太遠（愛達、巴爾扎克、紫式部、朱銘……）。這一輪把名單換成以電腦、網路、開源、遊戲與 AI 為主，再加上日常生活中認得的創作者（動畫、漫畫、電影、流行音樂、小說）。規則不變：42 人、不收政治人物與爭議人物、性別與地區分散、在世者只用公開資料、每個分數都有出處。

- **保留 18 人**，資料與出處沿用第三輪定稿，沒有重新研究：Ada Lovelace、Grace Hopper、Alan Turing、Margaret Hamilton、Donald Knuth、Linus Torvalds、Yukihiro Matsumoto、Andrew Tridgell、Shigeru Miyamoto、Marie Curie、Chien-Shiung Wu、Katherine Johnson、Maryam Mirzakhani、Ryuichi Sakamoto、Lea Salonga、Haruki Murakami、Ang Lee、Yayoi Kusama。
- **新增 24 人**，每人由研究 agent 用 WebSearch／WebFetch 實際打開出處頁面後給分：Ken Thompson、Dennis Ritchie、Barbara Liskov、Radia Perlman、Steve Wozniak、Tim Berners-Lee、Guido van Rossum、Mark Shuttleworth、Evan You、Fei-Fei Li、Andrej Karpathy、John Carmack、Satoru Iwata、Eric Barone、Demis Hassabis、Yoko Shimomura、Taylor Swift、Jay Chou、Ursula K. Le Guin、Hideo Kojima、Hayao Miyazaki、Eiichiro Oda、Rumiko Takahashi、Christopher Nolan。
- **移除 24 人**：Tu Youyou、Rosalind Franklin、Albert Einstein、Charles Darwin、Srinivasa Ramanujan、Wolfgang Amadeus Mozart、Ludwig van Beethoven、Clara Schumann、Virginia Woolf、Toni Morrison、Franz Kafka、Honoré de Balzac、Murasaki Shikibu、Sanmao、Jorge Luis Borges、Naguib Mahfouz、Katherine Mansfield、Leonardo da Vinci、Vincent van Gogh、Katsushika Hokusai、Georgia O'Keeffe、Ju Ming、Lin Hwai-min、El Anatsui。原因是名單調性，不是資料問題；他們的側寫留在 git 歷史中，需要時可以加回。
- 程式／電腦、遊戲與 AI 相關的人共 26 人。經典人物（20 世紀中葉以前成名）只留愛達、圖靈、霍普、居禮、吳健雄與凱瑟琳·強森。
- 臺灣：李安、周杰倫（`country` 為臺灣）；吳健雄的 `country` 仍是「中華民國／美國」。
- 必要地區：非洲（Mark Shuttleworth，南非）、中東（Maryam Mirzakhani）、東南亞（Lea Salonga）、大洋洲（Andrew Tridgell）。
- `packages/content/src/celebrities.test.ts` 的 schema checker 測試原本拿達爾文當變造對象；達爾文移除後改用六個特徵都有分數、且沒有低信心特徵的 Andrej Karpathy。

### 第三輪留下的修正

保留者的第三輪修正（霍普 night 改為 3（低）、漢彌爾頓 burst 改為未知、坂本龍一 burst 改為 5（中）、era 依生卒年重算、Paris Review 引文改用 Open Culture 等）都還在。被移除者的修正紀錄見 git 歷史。

## 需要人工確認

1. **Paris Review 引文**：村上春樹的 *Paris Review* 訪談頁擋自動請求（HTTP 403）。他的 `night` 分數與軼事另外引用 Open Culture 的整理，已核對；原文仍需人工打開確認。
2. **phys.org 的 Mirzakhani 報導**：軼事的第二個出處對自動請求回應驗證頁，無法核對內文；第一個出處（維基百科）已核對。
3. **擋爬蟲的新出處**：Taylor Swift 的 Time 報導（time.com）與 Christopher Nolan 的 HuffPost UK 報導，研究時能打開，但事後用 curl 檢查回應 HTTP 406。請人工打開確認仍在線。
4. **間接出處**：Carmack 的 night 引用 Cal Newport 對《Masters of Doom》的轉述，沒有核對書本原文；Karpathy 的 night 與 burst 引用第三方逐字稿網站（lexfridman.com 原頁 404）。
5. **刻意不用的說法**：Thompson「三週寫出 Unix」（出處說約一個月，軼事寫一個月）、Iwata「親手壓縮金銀版資料」（來源自己說證據弱）、Barone「重畫美術好幾次」、Nolan「手寫劇本」、Evan You「一夜寫出 Vite」都查不到可靠頁面，沒有使用。
6. **Le Guin 的作息**：軼事「清晨五點半起床，寫作寫到中午」出自她 1988 年公開的理想作息；她兒子說實際上不是每天如此，night 因此給 2 而不是 1。
7. **Fei-Fei Li 的維基百科頁面**：有幾處疑似錯誤（例如 HAI 成立年份），這些內容都沒有使用。
8. **新增者的出處摘要**：每個 URL 都由研究 agent 打開過；摘要由 agent 撰寫、我抽查。上線前建議再請人逐條看過新增 24 人的出處。

## 配對規則（給 B3 實作）

1. **標準化**：每個特徵 j 只用非 null 的分數計算 μ_j、σ_j（上線時改用參考母體），z_c,j = (x_c,j − μ_j) / σ_j。
2. **缺值**：名人 c 的 null 特徵視為 z_c,j = 0。
3. **相似度**：sim(u, c) = z_u · z_c ／ (‖z_u‖ · ‖z_c‖)，兩個都是六維向量；使用者向量永遠用滿六個特徵。
4. **同分**：sim 完全相同時依 `id` 升冪排序（字串比較）。
5. **理由**：只在名人有分數、而且 z_u,j × z_c,j > 0 的特徵裡，取最大的兩個。符合條件的不足兩個時，只用一個；一個都沒有時，不寫特徵理由，只放軼事。
6. **分母為 0**：任一向量長度為 0 時 sim 記為 0。

## 分布風險

### 方法

- 使用者：10,000 人，六個特徵的 z-score 各自獨立，服從標準常態分布。
- 名人：用 42 人已知分數的平均與標準差做 z-score。
- 配對：依上面的規則，top-1 是第一名，top-3 是卡片上的三張。
- 重跑：`node packages/content/scripts/simulate-matches.ts [users=10000] [seed=42] [mean-impute|null-aware]`，預設是 mean-impute。不需要依賴，同一個 seed 輸出相同。

### 結果：契約算法（mean-impute）

```text
users=10000 seed=42 mode=mean-impute celebrities=42
trait mean: night=3.87 burst=3.13 volume=3.74 iterate=4.10 breadth=3.52 collab=3.74
trait std:  night=1.15 burst=1.28 volume=0.84 iterate=0.61 breadth=0.98 collab=1.18
known scores per trait: night=15 burst=30 volume=39 iterate=29 breadth=42 collab=42
uniform share would be 2.4%

| rank | id | name | known traits | top-1 share | top-3 share |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | barbara-liskov | 芭芭拉·利斯科夫 | 5 | 4.5% | 8.8% |
| 2 | radia-perlman | 拉迪亞·珀爾曼 | 5 | 4.4% | 8.4% |
| 3 | andrej-karpathy | 安德烈·卡帕西 | 6 | 3.7% | 8.8% |
| 4 | haruki-murakami | 村上春樹 | 5 | 3.6% | 9.9% |
| 5 | grace-hopper | 葛麗絲·霍普 | 5 | 3.4% | 7.0% |
| 6 | john-carmack | 約翰·卡馬克 | 6 | 3.2% | 8.3% |
| 7 | donald-knuth | 高德納 | 5 | 3.2% | 8.2% |
| 8 | steve-wozniak | 史蒂夫·沃茲尼克 | 6 | 3.1% | 8.7% |
| 9 | marie-curie | 瑪麗·居禮 | 5 | 3.1% | 7.9% |
| 10 | hideo-kojima | 小島秀夫 | 5 | 2.9% | 8.0% |
| 11 | hayao-miyazaki | 宮崎駿 | 5 | 2.9% | 7.0% |
| 12 | ursula-k-le-guin | 娥蘇拉·勒瑰恩 | 6 | 2.9% | 8.8% |
| 13 | jay-chou | 周杰倫 | 5 | 2.8% | 8.1% |
| 14 | eiichiro-oda | 尾田榮一郎 | 6 | 2.7% | 8.4% |
| 15 | yayoi-kusama | 草間彌生 | 5 | 2.7% | 7.3% |
| 16 | chien-shiung-wu | 吳健雄 | 5 | 2.6% | 6.9% |
| 17 | ken-thompson | 肯·湯普森 | 6 | 2.6% | 8.8% |
| 18 | eric-barone | 艾瑞克·巴隆 | 5 | 2.6% | 8.7% |
| 19 | dennis-ritchie | 丹尼斯·里奇 | 5 | 2.6% | 6.8% |
| 20 | taylor-swift | 泰勒絲 | 5 | 2.6% | 6.0% |
| 21 | demis-hassabis | 德米斯·哈薩比斯 | 4 | 2.5% | 7.0% |
| 22 | ada-lovelace | 愛達·勒芙蕾絲 | 5 | 2.4% | 7.4% |
| 23 | yoko-shimomura | 下村陽子 | 5 | 2.3% | 7.9% |
| 24 | guido-van-rossum | 吉多·范羅蘇姆 | 5 | 2.2% | 6.0% |
| 25 | christopher-nolan | 克里斯多福·諾蘭 | 4 | 2.2% | 8.0% |
| 26 | fei-fei-li | 李飛飛 | 4 | 2.1% | 6.8% |
| 27 | margaret-hamilton | 瑪格麗特·漢彌爾頓 | 5 | 2.1% | 8.1% |
| 28 | linus-torvalds | 林納斯·托瓦茲 | 5 | 2.0% | 6.4% |
| 29 | alan-turing | 艾倫·圖靈 | 3 | 2.0% | 6.8% |
| 30 | andrew-tridgell | 安德魯·崔吉爾 | 4 | 1.9% | 6.9% |
| 31 | lea-salonga | 莉亞·莎隆加 | 3 | 1.8% | 5.6% |
| 32 | ryuichi-sakamoto | 坂本龍一 | 4 | 1.8% | 6.2% |
| 33 | rumiko-takahashi | 高橋留美子 | 5 | 1.7% | 6.8% |
| 34 | ang-lee | 李安 | 4 | 1.6% | 6.0% |
| 35 | tim-berners-lee | 提姆·柏納茲-李 | 5 | 1.6% | 5.8% |
| 36 | evan-you | 尤雨溪 | 5 | 1.5% | 5.9% |
| 37 | yukihiro-matsumoto | 松本行弘 | 4 | 1.3% | 7.1% |
| 38 | shigeru-miyamoto | 宮本茂 | 4 | 1.2% | 5.3% |
| 39 | maryam-mirzakhani | 瑪麗安·米爾札哈尼 | 3 | 1.1% | 5.0% |
| 40 | katherine-johnson | 凱瑟琳·強森 | 4 | 0.9% | 5.1% |
| 41 | satoru-iwata | 岩田聰 | 4 | 0.9% | 4.8% |
| 42 | mark-shuttleworth | 馬克·沙特爾沃思 | 2 | 0.8% | 4.2% |

top-10 celebrities take 35.1% of top-1 matches
above 15% top-1 share: none
never a top-1 match: none
identical score vectors: none
```

- **前 10 名合計 35.1%**（均分時為 24%），沒有人超過 15% 的熱門門檻；最高的是芭芭拉·利斯科夫，4.5%。
- 每個人都至少拿過一次第一名；最少的是馬克·沙特爾沃思，0.8%（只有兩個已知特徵）。
- 上線用的 `CELEBRITY_BIAS` 由 `tools/calibrate` 在合成使用者上重新擬合（見下節）。

### 對照：null-aware（未採用）

```text
users=10000 seed=42 mode=null-aware celebrities=42
trait mean: night=3.87 burst=3.13 volume=3.74 iterate=4.10 breadth=3.52 collab=3.74
trait std:  night=1.15 burst=1.28 volume=0.84 iterate=0.61 breadth=0.98 collab=1.18
known scores per trait: night=15 burst=30 volume=39 iterate=29 breadth=42 collab=42
uniform share would be 2.4%

| rank | id | name | known traits | top-1 share | top-3 share |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | mark-shuttleworth | 馬克·沙特爾沃思 | 2 | 12.8% | 22.1% |
| 2 | alan-turing | 艾倫·圖靈 | 3 | 8.2% | 14.7% |
| 3 | maryam-mirzakhani | 瑪麗安·米爾札哈尼 | 3 | 5.3% | 14.7% |
| 4 | christopher-nolan | 克里斯多福·諾蘭 | 4 | 4.1% | 10.1% |
| 5 | radia-perlman | 拉迪亞·珀爾曼 | 5 | 3.5% | 7.0% |
| 6 | donald-knuth | 高德納 | 5 | 3.4% | 8.1% |
| 7 | lea-salonga | 莉亞·莎隆加 | 3 | 3.3% | 11.2% |
| 8 | haruki-murakami | 村上春樹 | 5 | 2.9% | 8.4% |
| 9 | yoko-shimomura | 下村陽子 | 5 | 2.9% | 8.4% |
| 10 | fei-fei-li | 李飛飛 | 4 | 2.9% | 7.0% |
| 11 | yayoi-kusama | 草間彌生 | 5 | 2.8% | 6.8% |
| 12 | jay-chou | 周杰倫 | 5 | 2.7% | 7.2% |
| 13 | barbara-liskov | 芭芭拉·利斯科夫 | 5 | 2.7% | 6.8% |
| 14 | eric-barone | 艾瑞克·巴隆 | 5 | 2.5% | 8.4% |
| 15 | chien-shiung-wu | 吳健雄 | 5 | 2.5% | 6.0% |
| 16 | dennis-ritchie | 丹尼斯·里奇 | 5 | 2.3% | 5.1% |
| 17 | taylor-swift | 泰勒絲 | 5 | 2.2% | 5.4% |
| 18 | ryuichi-sakamoto | 坂本龍一 | 4 | 2.1% | 6.1% |
| 19 | hayao-miyazaki | 宮崎駿 | 5 | 2.0% | 5.2% |
| 20 | margaret-hamilton | 瑪格麗特·漢彌爾頓 | 5 | 1.9% | 6.7% |
| 21 | yukihiro-matsumoto | 松本行弘 | 4 | 1.9% | 9.6% |
| 22 | linus-torvalds | 林納斯·托瓦茲 | 5 | 1.8% | 5.2% |
| 23 | satoru-iwata | 岩田聰 | 4 | 1.8% | 5.7% |
| 24 | steve-wozniak | 史蒂夫·沃茲尼克 | 6 | 1.7% | 5.7% |
| 25 | rumiko-takahashi | 高橋留美子 | 5 | 1.6% | 6.1% |
| 26 | guido-van-rossum | 吉多·范羅蘇姆 | 5 | 1.5% | 4.3% |
| 27 | andrej-karpathy | 安德烈·卡帕西 | 6 | 1.5% | 4.9% |
| 28 | ada-lovelace | 愛達·勒芙蕾絲 | 5 | 1.5% | 6.4% |
| 29 | marie-curie | 瑪麗·居禮 | 5 | 1.5% | 5.8% |
| 30 | eiichiro-oda | 尾田榮一郎 | 6 | 1.4% | 5.2% |
| 31 | andrew-tridgell | 安德魯·崔吉爾 | 4 | 1.3% | 7.8% |
| 32 | evan-you | 尤雨溪 | 5 | 1.3% | 4.9% |
| 33 | shigeru-miyamoto | 宮本茂 | 4 | 1.2% | 5.4% |
| 34 | hideo-kojima | 小島秀夫 | 5 | 1.2% | 5.7% |
| 35 | katherine-johnson | 凱瑟琳·強森 | 4 | 1.0% | 7.6% |
| 36 | tim-berners-lee | 提姆·柏納茲-李 | 5 | 1.0% | 4.0% |
| 37 | john-carmack | 約翰·卡馬克 | 6 | 0.9% | 4.4% |
| 38 | ursula-k-le-guin | 娥蘇拉·勒瑰恩 | 6 | 0.9% | 4.8% |
| 39 | ken-thompson | 肯·湯普森 | 6 | 0.6% | 4.6% |
| 40 | ang-lee | 李安 | 4 | 0.6% | 6.4% |
| 41 | grace-hopper | 葛麗絲·霍普 | 5 | 0.5% | 3.7% |
| 42 | demis-hassabis | 德米斯·哈薩比斯 | 4 | 0.5% | 6.5% |

top-10 celebrities take 49.2% of top-1 matches
above 15% top-1 share: none
never a top-1 match: none
identical score vectors: none
```

- null-aware 下已知特徵少的人變成熱門（Shuttleworth 只有兩個已知特徵，拿到約 13% 的第一名），這仍是 G2 採用 mean-impute 的原因。

### 校準（tools/calibrate）

名單變了，`packages/model/src/calibration.ts` 的 `CELEBRITY_BIAS`（每人一個 id）與 `SIMILARITY_ANCHORS` 必須重新擬合。用與 2026-12-05 相同的合成資料（`synth --n 3000 --seed 2027`，holdout `--seed 2028`）重跑 `calibrate.sh run --mode synthetic`：

| 檢查 | 目標 | 結果 |
| --- | --- | --- |
| 名人 top-1 占比，最大 | ≤ 6% | 4.97% |
| 可被配到第一名的名人 | 42 / 42 | 42 / 42 |
| \|CELEBRITY_BIAS\|，最大 | ≤ 0.08 | 0.080 |
| Holdout：名人 top-1 占比，最大 | ≤ 6% | 4.98% |
| Holdout：可被配到第一名的名人 | 42 / 42 | 42 / 42 |

新的 `SIMILARITY_ANCHORS` 是 0.601／0.791／0.947 對應 600／800／950‰。`USER_FEATURE_STATS` 與 mbti 門檻只跟使用者端有關，不變。

### 後續

上線後用試玩資料的真實 μ、σ 重跑一次；真實使用者的特徵不會互相獨立。

## 名單總表

— 表示未知（null）。

| # | 名字 | English | 領域 | 職業 | 年代 | 性別 | 地區 | night | burst | volume | iterate | breadth | collab | 已知 |
| ---: | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 愛達·勒芙蕾絲 | Ada Lovelace | 程式 | 數學家 | 19 世紀 | 女 | 歐洲（英國） | — | 4 | 2 | 4 | 4 | 4 | 5 |
| 2 | 葛麗絲·霍普 | Grace Hopper | 程式 | 電腦科學家 | 20 世紀 | 女 | 北美（美國） | 3 | — | 4 | 4 | 4 | 5 | 5 |
| 3 | 艾倫·圖靈 | Alan Turing | 程式 | 數學家 | 20 世紀 | 男 | 歐洲（英國） | — | — | 3 | — | 5 | 3 | 3 |
| 4 | 瑪格麗特·漢彌爾頓 | Margaret Hamilton | 程式 | 軟體工程師 | 20–21 世紀 | 女 | 北美（美國） | 4 | — | 4 | 5 | 3 | 4 | 5 |
| 5 | 肯·湯普森 | Ken Thompson | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 北美（美國） | 5 | 5 | 4 | 3 | 4 | 3 | 6 |
| 6 | 丹尼斯·里奇 | Dennis Ritchie | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 北美（美國） | 4 | — | 3 | 4 | 3 | 5 | 5 |
| 7 | 高德納 | Donald Knuth | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 北美（美國） | — | 2 | 4 | 5 | 3 | 1 | 5 |
| 8 | 芭芭拉·利斯科夫 | Barbara Liskov | 程式 | 電腦科學家 | 20–21 世紀 | 女 | 北美（美國） | — | 1 | 3 | 4 | 3 | 4 | 5 |
| 9 | 拉迪亞·珀爾曼 | Radia Perlman | 程式 | 網路工程師 | 20–21 世紀 | 女 | 北美（美國） | — | 5 | 4 | 2 | 3 | 3 | 5 |
| 10 | 史蒂夫·沃茲尼克 | Steve Wozniak | 程式 | 電腦工程師 | 20–21 世紀 | 男 | 北美（美國） | 4 | 5 | 2 | 4 | 4 | 2 | 6 |
| 11 | 提姆·柏納茲-李 | Tim Berners-Lee | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 歐洲（英國） | — | 4 | 3 | 4 | 4 | 5 | 5 |
| 12 | 林納斯·托瓦茲 | Linus Torvalds | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 歐洲（芬蘭） | — | 2 | 5 | 4 | 2 | 5 | 5 |
| 13 | 吉多·范羅蘇姆 | Guido van Rossum | 程式 | 程式語言設計者 | 20–21 世紀 | 男 | 歐洲（荷蘭） | — | 4 | 3 | 4 | 2 | 5 | 5 |
| 14 | 松本行弘 | Yukihiro Matsumoto | 程式 | 程式語言設計者 | 20–21 世紀 | 男 | 東亞（日本） | — | — | 3 | 4 | 2 | 4 | 4 |
| 15 | 安德魯·崔吉爾 | Andrew Tridgell | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 大洋洲（澳洲） | — | 4 | 4 | — | 4 | 4 | 4 |
| 16 | 馬克·沙特爾沃思 | Mark Shuttleworth | 程式 | Ubuntu 創辦人 | 20–21 世紀 | 男 | 非洲（南非） | — | — | — | — | 5 | 5 | 2 |
| 17 | 尤雨溪 | Evan You | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 東亞（中國） | — | 3 | 4 | 4 | 3 | 4 | 5 |
| 18 | 李飛飛 | Fei-Fei Li | 程式 | 電腦科學家 | 20–21 世紀 | 女 | 北美（美國） | — | 2 | 4 | — | 4 | 5 | 4 |
| 19 | 安德烈·卡帕西 | Andrej Karpathy | 程式 | AI 研究者 | 20–21 世紀 | 男 | 北美（斯洛伐克／加拿大） | 5 | 4 | 4 | 4 | 3 | 3 | 6 |
| 20 | 約翰·卡馬克 | John Carmack | 程式 | 遊戲程式設計師 | 20–21 世紀 | 男 | 北美（美國） | 5 | 2 | 4 | 4 | 5 | 3 | 6 |
| 21 | 岩田聰 | Satoru Iwata | 程式 | 遊戲程式設計師 | 20–21 世紀 | 男 | 東亞（日本） | — | 4 | 4 | — | 4 | 5 | 4 |
| 22 | 宮本茂 | Shigeru Miyamoto | 程式 | 遊戲設計師 | 20–21 世紀 | 男 | 東亞（日本） | — | — | 4 | 4 | 4 | 5 | 4 |
| 23 | 艾瑞克·巴隆 | Eric Barone | 程式 | 獨立遊戲開發者 | 20–21 世紀 | 男 | 北美（美國） | — | 2 | 2 | 4 | 5 | 1 | 5 |
| 24 | 德米斯·哈薩比斯 | Demis Hassabis | 科學 | AI 研究者 | 20–21 世紀 | 男 | 歐洲（英國） | 5 | 2 | — | — | 5 | 5 | 4 |
| 25 | 瑪麗·居禮 | Marie Curie | 科學 | 物理學家／化學家 | 19–20 世紀 | 女 | 歐洲（波蘭／法國） | — | 2 | 4 | 5 | 4 | 4 | 5 |
| 26 | 吳健雄 | Chien-Shiung Wu | 科學 | 物理學家 | 20 世紀 | 女 | 東亞（中華民國／美國） | 4 | — | 4 | 5 | 2 | 4 | 5 |
| 27 | 凱瑟琳·強森 | Katherine Johnson | 科學 | 數學家 | 20–21 世紀 | 女 | 北美（美國） | — | — | 4 | 4 | 2 | 4 | 4 |
| 28 | 瑪麗安·米爾札哈尼 | Maryam Mirzakhani | 科學 | 數學家 | 20–21 世紀 | 女 | 中東（伊朗） | — | — | — | 4 | 2 | 4 | 3 |
| 29 | 下村陽子 | Yoko Shimomura | 音樂 | 遊戲作曲家 | 20–21 世紀 | 女 | 東亞（日本） | — | 4 | 5 | 4 | 3 | 2 | 5 |
| 30 | 坂本龍一 | Ryuichi Sakamoto | 音樂 | 作曲家 | 20–21 世紀 | 男 | 東亞（日本） | — | 5 | 4 | — | 4 | 5 | 4 |
| 31 | 莉亞·莎隆加 | Lea Salonga | 音樂 | 歌手／演員 | 20–21 世紀 | 女 | 東南亞（菲律賓） | — | — | 4 | — | 4 | 4 | 3 |
| 32 | 泰勒絲 | Taylor Swift | 音樂 | 歌手／詞曲創作者 | 20–21 世紀 | 女 | 北美（美國） | 4 | 4 | 5 | — | 3 | 4 | 5 |
| 33 | 周杰倫 | Jay Chou | 音樂 | 歌手／作曲家 | 20–21 世紀 | 男 | 東亞（臺灣） | 4 | 4 | 4 | — | 4 | 3 | 5 |
| 34 | 村上春樹 | Haruki Murakami | 文學 | 小說家 | 20–21 世紀 | 男 | 東亞（日本） | 1 | 1 | 4 | — | 3 | 1 | 5 |
| 35 | 娥蘇拉·勒瑰恩 | Ursula K. Le Guin | 文學 | 小說家 | 20–21 世紀 | 女 | 北美（美國） | 2 | 1 | 4 | 4 | 5 | 2 | 6 |
| 36 | 小島秀夫 | Hideo Kojima | 藝術 | 遊戲設計師 | 20–21 世紀 | 男 | 東亞（日本） | — | 4 | 4 | 5 | 4 | 4 | 5 |
| 37 | 宮崎駿 | Hayao Miyazaki | 藝術 | 動畫導演 | 20–21 世紀 | 男 | 東亞（日本） | — | 4 | 3 | 5 | 4 | 5 | 5 |
| 38 | 尾田榮一郎 | Eiichiro Oda | 藝術 | 漫畫家 | 20–21 世紀 | 男 | 東亞（日本） | 3 | 2 | 5 | 4 | 3 | 3 | 6 |
| 39 | 高橋留美子 | Rumiko Takahashi | 藝術 | 漫畫家 | 20–21 世紀 | 女 | 東亞（日本） | 5 | 4 | 5 | — | 2 | 3 | 5 |
| 40 | 克里斯多福·諾蘭 | Christopher Nolan | 藝術 | 電影導演 | 20–21 世紀 | 男 | 歐洲（英國） | — | — | 2 | 4 | 2 | 4 | 4 |
| 41 | 李安 | Ang Lee | 藝術 | 電影導演 | 20–21 世紀 | 男 | 東亞（臺灣） | — | 2 | 3 | — | 5 | 5 | 4 |
| 42 | 草間彌生 | Yayoi Kusama | 藝術 | 藝術家 | 20–21 世紀 | 女 | 東亞（日本） | — | 2 | 5 | 4 | 4 | 3 | 5 |

在世與否只記在資料的 `living` 欄位，卡片不顯示。

## 分布統計

| 領域 | 人數 |
| --- | ---: |
| 程式 | 23 |
| 科學 | 5 |
| 音樂 | 5 |
| 文學 | 2 |
| 藝術 | 7 |

| 性別 | 人數 |
| --- | ---: |
| 男 | 26 |
| 女 | 16 |

| 地區 | 人數 |
| --- | ---: |
| 北美 | 15 |
| 東亞 | 15 |
| 歐洲 | 8 |
| 大洋洲 | 1 |
| 非洲 | 1 |
| 中東 | 1 |
| 東南亞 | 1 |

| 在世（資料欄位） | 人數 |
| --- | ---: |
| 在世 | 29 |
| 已故 | 13 |

| 年代 | 人數 |
| --- | ---: |
| 19 世紀 | 1 |
| 19–20 世紀 | 1 |
| 20 世紀 | 3 |
| 20–21 世紀 | 37 |

女性在各領域的分布：程式 6、科學 4、音樂 3、文學 1、藝術 2。

臺灣 2 人：周杰倫、李安。亞洲共 16 人。

### 分數與信心分布

| 特徵 | 1 | 2 | 3 | 4 | 5 | 未知 | 高信心 | 中信心 | 低信心 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| night（深夜） | 1 | 1 | 2 | 6 | 5 | 27 | 4 | 8 | 3 |
| burst（爆發） | 3 | 10 | 1 | 12 | 4 | 12 | 4 | 22 | 4 |
| volume（產量） | 0 | 4 | 8 | 21 | 6 | 3 | 11 | 27 | 1 |
| iterate（反覆修改） | 0 | 1 | 1 | 21 | 6 | 13 | 4 | 16 | 9 |
| breadth（跨領域） | 0 | 8 | 11 | 16 | 7 | 0 | 10 | 31 | 1 |
| collab（協作） | 3 | 3 | 9 | 14 | 13 | 0 | 23 | 19 | 0 |

每人已知特徵數：2 個 1 人、3 個 3 人、4 個 10 人、5 個 22 人、6 個 6 人。

## 每人側寫

格式：分數（信心）。有分數的特徵列出處；低信心與未知的特徵附說明。

### 1. 愛達·勒芙蕾絲（Ada Lovelace）

卡片：Ada Lovelace・數學家・19 世紀　內部：`ada-lovelace` · 程式 · 女 · 歐洲（英國） · 保留

**軼事**：替一篇譯文寫的註記，長度是原文的三倍（[出處 1](https://en.wikipedia.org/wiki/Ada_Lovelace)：她為譯文加上 A–G 七篇註記，約為譯文長度的三倍。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 1842–43 年間集中完成 Menabrea 論文的翻譯與七篇註記。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 傳世的主要著作就是這份譯文與註記。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 註記與 Babbage 往返書信討論後才定稿。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 自稱追求「詩意的科學」，把數學與想像力結合。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 與 Charles Babbage 長期通信，共同發展分析機的構想。 |

### 2. 葛麗絲·霍普（Grace Hopper）

卡片：Grace Hopper・電腦科學家・20 世紀　內部：`grace-hopper` · 程式 · 女 · 北美（美國） · 保留

**軼事**：小時候為了搞懂鬧鐘，連拆了七個（[出處 1](https://en.wikipedia.org/wiki/Grace_Hopper)：七歲時拆了七個鬧鐘研究原理，母親才發現。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | [1](https://mathwomen.agnesscott.org/women/hopper.htm) 她和助手常需全天 24 小時輪流操作、監看 Mark I。<br>**低信心說明**：來源描述的是機器全天運轉時的輪值，不是個人偏好的工作時段；只能確定有夜間值班，取 3、信心低。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 主導 A-0、FLOW-MATIC 等早期編譯語言，並參與 COBOL。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) Mark II 團隊在繼電器裡找到飛蛾，她讓這則除錯故事廣為流傳。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 數學博士出身，後投入電腦、程式語言標準與海軍教育。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 擔任 CODASYL 委員會的技術顧問，許多舊部屬也是成員。 |

### 3. 艾倫·圖靈（Alan Turing）

卡片：Alan Turing・數學家・20 世紀　內部：`alan-turing` · 程式 · 男 · 歐洲（英國） · 保留

**軼事**：需要開會時，曾從布萊切利一路跑到倫敦（[出處 1](https://en.wikipedia.org/wiki/Alan_Turing)：他有時從 Bletchley Park 跑 40 英里到倫敦開會，具馬拉松選手水準。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 論文數量不多，但涵蓋可計算性、密碼分析、AI 與形態發生。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 研究橫跨數理邏輯、密碼破解、早期電腦設計、人工智慧與生物形態發生。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) Bletchley Park 期間領導 Hut 8 團隊，理論工作則多半獨力完成。 |

### 4. 瑪格麗特·漢彌爾頓（Margaret Hamilton）

卡片：Margaret Hamilton・軟體工程師・20–21 世紀　內部：`margaret-hamilton` · 程式 · 女 · 北美（美國） · 保留

**軼事**：為了讓軟體被當成正式工程，開始用「軟體工程」一詞（[出處 1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer))：她說開始用 software engineering 一詞，是為了和硬體等工程區分。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.technologyreview.com/2019/08/16/579/margaret-hamilton/) 她常在晚上與週末帶著女兒到實驗室工作。 |
| burst（爆發） | — | 未知 | **未知原因**：原引用的頁面只說明阿波羅計畫有發射期限，不足以判斷她的產出節奏；未找到更直接的來源，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 生涯發表超過 130 篇論文與報告、約 60 個專案。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 強調錯誤偵測與復原；登月時軟體在警報中仍優先處理關鍵任務。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 從 SAGE 防空系統、氣象軟體做到 Apollo 飛行軟體。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 領導 MIT 儀器實驗室的軟體工程部門。 |

### 5. 肯·湯普森（Ken Thompson）

卡片：Ken Thompson・電腦科學家・20–21 世紀　內部：`ken-thompson` · 程式 · 男 · 北美（美國） · 新增

**軼事**：每週寫一個元件，一個月寫出 Unix 雛形（[出處 1](https://linfo.org/thompson.html)：他一週寫核心、一週寫 shell、一週寫編輯器、一週寫組譯器，一個多月完成最初的 Unix。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 中 | [1](https://www.infoworld.com/article/2611980/in-their-own-words--unix-pioneers-remember-the-good-times.html?page=6) 同事回憶他習慣寫程式到凌晨，也說他和里奇常午後才上班、一路做到深夜。 |
| burst（爆發） | 5 | 高 | [1](https://linfo.org/thompson.html) 家人出遠門的一個多月裡，他每週寫一個元件：核心、shell、編輯器與組譯器。<br>[2](https://spectrum.ieee.org/the-strange-birth-and-long-life-of-unix) 妻子帶新生兒回老家一個月，他趁這段時間寫出 Unix 的一大部分。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ken_Thompson) 作品包括 Unix、B 語言、ed 編輯器、UTF-8、Plan 9、Go 語言與西洋棋機 Belle。 |
| iterate（反覆修改） | 3 | 低 | [1](https://www.computerhistory.org/fellowawards/hall/ken-thompson/) 他說過最有生產力的一天，是丟掉了一千行程式碼。<br>**低信心說明**：只有他「丟掉一千行程式碼」的名言，顯示重視精簡改寫，但缺少具體修改流程紀錄，故給中間分數並標為低信心。 |
| breadth（跨領域） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ken_Thompson) 橫跨作業系統、程式語言、正規表示式、文字編碼與西洋棋電腦等領域。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ken_Thompson) 長期與里奇合作 Unix，也與 Rob Pike 合作；但他說最初兩三版 Unix 是獨自完成。 |

### 6. 丹尼斯·里奇（Dennis Ritchie）

卡片：Dennis Ritchie・電腦科學家・20–21 世紀　內部：`dennis-ritchie` · 程式 · 男 · 北美（美國） · 新增

**軼事**：常午後才進辦公室，一路寫到深夜（[出處 1](https://www.infoworld.com/article/2611980/in-their-own-words--unix-pioneers-remember-the-good-times.html?page=6)：同事 Rudd Canaday 回憶湯普森和里奇通常午後才上班，工作到深夜。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.infoworld.com/article/2611980/in-their-own-words--unix-pioneers-remember-the-good-times.html?page=6) 同事 Rudd Canaday 說湯普森和里奇通常午後才來上班，一路工作到深夜。 |
| burst（爆發） | — | 未知 | **未知原因**：查過維基百科、他的 Unix 與 C 語言史文章與同事回憶，沒有找到短期衝刺式的工作紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Dennis_Ritchie) 創造 C 語言、共同開發 Unix、合著《The C Programming Language》，也參與 Plan 9 與 Inferno。 |
| iterate（反覆修改） | 4 | 中 | [1](https://cscie26.dce.harvard.edu/~dce-lib113/reference/c/c_history.html) 他先擴充 B 成 NB，再演變成 C；之後多年持續加入新型別、改善可攜性。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Dennis_Ritchie) 在哈佛主修物理與應用數學，博士論文研究計算複雜度，之後投入作業系統與程式語言。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Dennis_Ritchie) 與湯普森共同打造 Unix，與 Kernighan 合著 C 語言經典教科書。<br>[2](https://pdos.csail.mit.edu/6.828/2005/readings/ritchie79evolution.html) 他寫道團隊想打造一個能凝聚夥伴的系統，檔案系統是三人在黑板上一起設計的。 |

### 7. 高德納（Donald Knuth）

卡片：Donald Knuth・電腦科學家・20–21 世紀　內部：`donald-knuth` · 程式 · 男 · 北美（美國） · 保留

**軼事**：1990 年起不用 email，好專心寫書（[出處 1](https://www-cs-faculty.stanford.edu/~knuth/email.html)：他說自己的工作需要長時間專注，所以停用 email。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到每天下午 1 點到 4 點午睡的記載，無法推出夜間工作比例，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 《電腦程式設計藝術》自 1962 年起持續撰寫數十年。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 著有多冊《電腦程式設計藝術》，並開發 TeX 與 METAFONT。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Knuth_reward_check) 書中每找到一個錯誤，就寄出親自設計的獎金支票。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 橫跨演算法分析、數位排版，也是管風琴演奏者。 |
| collab（協作） | 1 | 高 | [1](https://www-cs-faculty.stanford.edu/~knuth/email.html) 他自 1990 年起不使用電子郵件，以保留長時間專注。 |

### 8. 芭芭拉·利斯科夫（Barbara Liskov）

卡片：Barbara Liskov・電腦科學家・20–21 世紀　內部：`barbara-liskov` · 程式 · 女 · 北美（美國） · 新增

**軼事**：設計 CLU 時每週開會，累積 78 份設計筆記（[出處 1](https://www.cs.tufts.edu/~nr/cs257/archive/barbara-liskov/clu-history.pdf)：小組每週開設計會議，共寫了 78 份內部設計筆記。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 CLU 歷史論文與訪談，都沒有提到她的工作時段，標為未知。 |
| burst（爆發） | 1 | 中 | [1](https://www.cs.tufts.edu/~nr/cs257/archive/barbara-liskov/clu-history.pdf) CLU 設計小組固定每週開設計會議，78 份設計筆記從 1973 年 12 月寫到 1979 年 7 月。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Barbara_Liskov) 數十年間主導 CLU、Argus、Venus、Thor 等語言與系統，並合著多本書。 |
| iterate（反覆修改） | 4 | 中 | [1](https://www.cs.tufts.edu/~nr/cs257/archive/barbara-liskov/clu-history.pdf) 構想在會議中提出、由個人發展、再於後續會議評估並重做，逐輪修改設計。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Barbara_Liskov) 研究橫跨程式語言、方法論、分散式系統、作業系統、資料庫與容錯。 |
| collab（協作） | 4 | 高 | [1](https://www.cs.tufts.edu/~nr/cs257/archive/barbara-liskov/clu-history.pdf) 她說 CLU 的設計是真正的團隊合作，與三位研究生共同設計，由她做最後決定。<br>[2](https://www.theregister.com/2021/09/16/barbara_liskov_interview/) 訪談中她列出多位參與 CLU 的學生與合作者。 |

### 9. 拉迪亞·珀爾曼（Radia Perlman）

卡片：Radia Perlman・網路工程師・20–21 世紀　內部：`radia-perlman` · 程式 · 女 · 北美（美國） · 新增

**軼事**：想出生成樹後，寫了首詩當論文摘要（[出處 1](https://www.networkworld.com/article/724261/lan-wan-living-legends-radia-perlman-layer-3-wizard.html)：她說想通演算法後興奮得無法專心，那週寫了一首詩作為論文摘要。；[出處 2](https://en.wikipedia.org/wiki/Radia_Perlman)：她為生成樹協定寫了名為〈Algorhyme〉的詩。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到她在接到問題當晚想出生成樹的單一事件，查無長期工作時段的描述，標為未知。 |
| burst（爆發） | 5 | 中 | [1](https://www.networkworld.com/article/724261/lan-wan-living-legends-radia-perlman-layer-3-wizard.html) 週五下午接到問題，當晚就想通生成樹演算法，週一、週二寫成約 25 頁的說明。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Radia_Perlman) 維基百科記載她擁有超過 100 項專利，並著有網路與資安教科書。 |
| iterate（反覆修改） | 2 | 低 | [1](https://www.networkworld.com/article/724261/lan-wan-living-legends-radia-perlman-layer-3-wizard.html) 文章說因為設計很簡單，精修這個想法並沒有花多少時間。<br>**低信心說明**：僅有生成樹「很快就精修完成」一例，據此推論修改次數少，信心低。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Radia_Perlman) 工作涵蓋生成樹、IS-IS、TRILL 等網路協定，也研究公開金鑰信任模型等資安題目。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Radia_Perlman) 與 Yakov Rekhter 合作制定 OSI 路由標準，資安教科書則與三位作者合著。 |

### 10. 史蒂夫·沃茲尼克（Steve Wozniak）

卡片：Steve Wozniak・電腦工程師・20–21 世紀　內部：`steve-wozniak` · 程式 · 男 · 北美（美國） · 新增

**軼事**：連續四個晚上在 Atari 趕出《打磚塊》（[出處 1](https://en.wikipedia.org/wiki/Breakout_(video_game))：為了四天的期限，他連續四個晚上在 Atari 做出《打磚塊》原型。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.apple2history.org/museum/articles/byte8412/) 他在 BYTE 訪談說，白天在 HP 做計算機晶片，晚上做自己的業餘專案。<br>[2](https://en.wikipedia.org/wiki/Breakout_(video_game)) 他白天是 HP 工程師，連續四個晚上到 Atari 完成《打磚塊》原型。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Breakout_(video_game)) 賈伯斯承諾四天內交出原型，沃茲尼克連續四個晚上趕工完成。<br>[2](https://gamedeveloper.com/design/woz-was-here---steve-wozniak-on-his-gaming-past) 他回憶在 Atari 做《打磚塊》的那四天，深深影響了 Apple II 的設計。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Steve_Wozniak) 代表作集中在 Apple I、Apple II 等少數幾件關鍵設計。 |
| iterate（反覆修改） | 4 | 低 | [1](https://www.apple2history.org/museum/articles/byte8412/) 他說設計動機完全是省晶片，會一再想技巧把電路再精簡掉幾顆晶片。<br>**低信心說明**：來源描述的是反覆精簡晶片數的打磨，而非多次重寫草稿，因此信心標為低。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Steve_Wozniak) 包辦 Apple I 的硬體、電路板與作業系統，之後也做萬用遙控器、教學與創辦組織。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Steve_Wozniak) Apple I 的硬體、電路板與作業系統都由他一人設計，賈伯斯負責行銷。 |

### 11. 提姆·柏納茲-李（Tim Berners-Lee）

卡片：Tim Berners-Lee・電腦科學家・20–21 世紀　內部：`tim-berners-lee` · 程式 · 男 · 歐洲（英國） · 新增

**軼事**：約兩個月寫出世界第一個網頁瀏覽器（[出處 1](https://en.wikipedia.org/wiki/WorldWideWeb)：他說第一版瀏覽器開發約兩個月，1990 年 12 月 25 日前完成。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過維基百科、W3C 個人簡介與 CERN 歷史頁面，沒有找到描述他工作時段的資料，標為未知。 |
| burst（爆發） | 4 | 高 | [1](https://en.wikipedia.org/wiki/WorldWideWeb) 他在 NeXT 電腦上約兩個月寫出第一版網頁瀏覽器，1990 年聖誕節前完成。<br>[2](https://www.w3.org/History.html) 1990 年 10 月動工，11 月已有瀏覽器編輯器與第一台網頁伺服器，聖誕節可展示。 |
| volume（產量） | 3 | 中 | [1](https://www.w3.org/People/Berners-Lee/Longer.html) 他寫了第一個網頁伺服器與客戶端，更早還寫過排版軟體與多工作業系統。 |
| iterate（反覆修改） | 4 | 低 | [1](https://www.w3.org/History.html) 1989 年的提案先原樣再發一次，1990 年 10 月才與 Cailliau 改寫成新版本。<br>[2](https://www.w3.org/People/Berners-Lee/Longer.html) 早年未發表的 Enquire 程式，成為後來全球資訊網的概念基礎。<br>**低信心說明**：從 Enquire 到網路提案再到改寫版本，顯示想法經多年反覆打磨，但這是對歷程的推論，故為低信心。 |
| breadth（跨領域） | 4 | 高 | [1](https://www.w3.org/People/Berners-Lee/Longer.html) 牛津物理系畢業，做過電信、排版軟體、即時控制韌體，後來投入網路標準與個人資料自主。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Tim_Berners-Lee) 與 Robert Cailliau 合作推動網路，1994 年在 MIT 創立制定網頁標準的 W3C。 |

### 12. 林納斯·托瓦茲（Linus Torvalds）

卡片：Linus Torvalds・軟體工程師・20–21 世紀　內部：`linus-torvalds` · 程式 · 男 · 歐洲（芬蘭） · 保留

**軼事**：工具授權沒了，就自己動手寫出 Git（[出處 1](https://en.wikipedia.org/wiki/Git)：BitKeeper 免費授權取消後，他在 2005 年 4 月 6 日宣布 Git，隔天（4 月 7 日）就能用 Git 管理 Git 自己的原始碼。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：訪談只說工作時數長、工作量隨發布週期起伏，沒有提到時段，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) Linux 核心以固定節奏發布，每個版本先開合併窗口再進入候選版。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 創造並長年維護 Linux 核心，也寫出 Git。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) 核心每個版本都經過多輪候選版（rc）修正才發布。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 主要投入作業系統核心與版本控制兩個領域。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 透過 Linux kernel mailing list 與全球開發者協作。 |

### 13. 吉多·范羅蘇姆（Guido van Rossum）

卡片：Guido van Rossum・程式語言設計者・20–21 世紀　內部：`guido-van-rossum` · 程式 · 男 · 歐洲（荷蘭） · 新增

**軼事**：趁聖誕假期在家，寫起 Python 直譯器（[出處 1](https://www.python.org/doc/essays/foreword/)：1989 年聖誕節那週辦公室關門，他在家用自己的電腦開始寫 Python。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過維基百科、Dropbox 專訪與 Python 官網文章，沒有找到描述他工作時段的資料，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://www.python.org/doc/essays/foreword/) 1989 年 12 月辦公室放假，他用家裡的電腦找個嗜好專案，開始寫 Python 直譯器。<br>[2](https://en.wikipedia.org/wiki/Guido_van_Rossum) 他說 Python 是為了填滿聖誕節那一週的「嗜好」程式專案。 |
| volume（產量） | 3 | 低 | [1](https://en.wikipedia.org/wiki/History_of_Python) 他是 Python 的主要作者，直到 2018 年都主導語言方向。<br>**低信心說明**：來源只說他是 Python 主要作者並長年主導，沒有程式量或作品數的具體數字，故推估為中等。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/History_of_Python) Python 3.0 刻意打破相容性，以修正語言的根本設計缺陷。<br>[2](https://blog.dropbox.com/topics/work-culture/-the-mind-at-work--guido-van-rossum-on-how-python-makes-thinking) 他建議先用 Python 寫出原型，再依學到的東西重寫，第二版會好得多。 |
| breadth（跨領域） | 2 | 低 | [1](https://en.wikipedia.org/wiki/Guido_van_Rossum) 職涯從 ABC 語言到 Python，在 CWI、Google、Dropbox、微軟都以 Python 為工作核心。<br>**低信心說明**：來源顯示他整個職涯都圍繞程式語言與 Python，推論偏專精，但沒有直接評論廣度的資料。 |
| collab（協作） | 5 | 高 | [1](https://peps.python.org/pep-0001/) PEP 是向社群提案、凝聚共識的設計文件；早期所有設計權最終都來自他。<br>[2](https://en.wikipedia.org/wiki/Guido_van_Rossum) 他擔任 Python 的「終身仁慈獨裁者」到 2018 年，之後加入指導委員會。 |

### 14. 松本行弘（Yukihiro Matsumoto）

卡片：Yukihiro Matsumoto・程式語言設計者・20–21 世紀　內部：`yukihiro-matsumoto` · 程式 · 男 · 東亞（日本） · 保留

**軼事**：設計 Ruby 時，把寫程式的人開不開心放在第一位（[出處 1](https://en.wikipedia.org/wiki/Ruby_(programming_language))：他說 Ruby 的主要目的是讓程式設計師有生產力、享受寫程式、感到快樂。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只有二手簡介說他早年常加班到深夜，指的是當時的公司工作，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 設計 Ruby，之後又做了 mruby 與 Streem。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 自 1995 年公開後持續演進，至今仍定期發布新版。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 工作重心長期放在程式語言設計。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 由他與社群的核心提交者共同維護。 |

### 15. 安德魯·崔吉爾（Andrew Tridgell）

卡片：Andrew Tridgell・軟體工程師・20–21 世紀　內部：`andrew-tridgell` · 程式 · 男 · 大洋洲（澳洲） · 保留

**軼事**：博士生時用封包監聽器分析協定，做出第一版 Samba（[出處 1](https://en.wikipedia.org/wiki/Samba_(software))：他在澳洲國立大學讀博士時，用封包監聽器分析協定，寫出第一版 Samba。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Samba_(software)) 1991 年 12 月到 1992 年 1 月間做出第一版 Samba，1 月上半就連發 0.1、0.5、1.0 三個版本。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Andrew_Tridgell) 寫出 Samba、rsync、rzip、ccache，並參與 ArduPilot。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Andrew_Tridgell) 從網路檔案伺服器、壓縮演算法做到無人機自動駕駛，也在大學教書。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Rsync) rsync 由他與 Paul Mackerras 合寫。<br>[2](https://en.wikipedia.org/wiki/Andrew_Tridgell) 與 CanberraUAV 團隊合作開發無人機。 |

### 16. 馬克·沙特爾沃思（Mark Shuttleworth）

卡片：Mark Shuttleworth・Ubuntu 創辦人・20–21 世紀　內部：`mark-shuttleworth` · 程式 · 男 · 非洲（南非） · 新增

**軼事**：自己用 Python 寫 RSA，凌晨兩點簽出第一份簽章（[出處 1](https://freesoftwaremagazine.com/articles/shuttleworth_interview)：他回憶凌晨兩點，自己用 Python 寫的 RSA 實作產生出 OpenSSL 能驗證的數位簽章。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到一次凌晨兩點寫出 RSA 簽章的回憶，不足以代表作息，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：訪談與報導都沒有描述他個人的衝刺或趕工模式，標為未知。 |
| volume（產量） | — | 未知 | **未知原因**：找不到他個人程式或作品產出量的紀錄，標為未知。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：找不到他個人反覆修改作品的紀錄，標為未知。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Mark_Shuttleworth) 當過 Debian 開發者，創立憑證公司 Thawte，自費上太空站，再創立 Canonical 與 Ubuntu，也做創投與基金會。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Mark_Shuttleworth) 從 Debian 郵件論壇找人組成 Ubuntu 團隊，在社群中被稱為 SABDFL。 |

### 17. 尤雨溪（Evan You）

卡片：Evan You・軟體工程師・20–21 世紀　內部：`evan-you` · 程式 · 男 · 東亞（中國） · 新增

**軼事**：Vue 從頭重寫過兩次，每半年就重新想一遍（[出處 1](https://www.freecodecamp.org/news/between-the-wires-an-interview-with-vue-js-creator-evan-you-e383cbf57cc4/)：Vue 曾從頭重寫兩次；他說每隔半年回看舊程式碼都得重新思考問題。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到偶爾通宵修 bug 的紀錄，沒有描述固定工作時段，標為未知。 |
| burst（爆發） | 3 | 低 | [1](https://github.com/readme/growing-vue) 他提到曾在演講前整夜修一個 bug。<br>[2](https://corecursive.com/vue-with-evan-you/) 早期把所有空閒時間投入 Vue，提交紀錄幾乎天天都是綠的，連週末也不例外。<br>**低信心說明**：既有演講前通宵趕工的衝刺，也有天天提交的穩定節奏，兩者並存，故給中段分數。 |
| volume（產量） | 4 | 中 | [1](https://corecursive.com/vue-with-evan-you/) 下班與週末持續開發 Vue，提交圖幾乎全綠，並自己寫文件、修 bug、發版。 |
| iterate（反覆修改） | 4 | 高 | [1](https://www.freecodecamp.org/news/between-the-wires-an-interview-with-vue-js-creator-evan-you-e383cbf57cc4/) Vue 曾從頭重寫兩次；他說每隔半年回看舊程式碼都得重新思考問題。 |
| breadth（跨領域） | 3 | 中 | [1](https://www.freecodecamp.org/news/between-the-wires-an-interview-with-vue-js-creator-evan-you-e383cbf57cc4/) 大學主修藝術與藝術史，後取得設計與科技碩士，程式靠自學。 |
| collab（協作） | 4 | 中 | [1](https://stackoverflow.blog/2025/10/10/vite-is-like-the-united-nations-of-javascript/) 他說公司聘了許多 Vite、Vitest 的開源貢獻者，這些專案已成為社群。 |

### 18. 李飛飛（Fei-Fei Li）

卡片：Fei-Fei Li・電腦科學家・20–21 世紀　內部：`fei-fei-li` · 程式 · 女 · 北美（美國） · 新增

**軼事**：動員 4.9 萬名群眾標註，打造 ImageNet（[出處 1](https://en.wikipedia.org/wiki/ImageNet)：ImageNet 透過 Mechanical Turk，由 167 國約 4.9 萬名工作者完成標註。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過維基百科、Fortune 與史丹佛 HAI 報導，都沒有描述她的工作時段，標為未知。 |
| burst（爆發） | 2 | 低 | [1](https://en.wikipedia.org/wiki/ImageNet) ImageNet 從 2006 年開始構想，標註工作由 2008 年 7 月持續到 2010 年 4 月。<br>**低信心說明**：ImageNet 是歷時數年的長期計畫，據此推論她偏向長期持續投入而非短期衝刺，信心低。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Fei-Fei_Li) 她發表超過 300 篇同儕審查論文。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：查無她反覆修改作品或回憶錄草稿的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Fei-Fei_Li) 物理學士出身，研究橫跨電腦視覺與認知神經科學，也參與 AI 治理與教育推廣。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/ImageNet) ImageNet 動員 167 國、約 4.9 萬名工作者篩選標註逾 1.6 億張候選圖片。<br>[2](https://en.wikipedia.org/wiki/Fei-Fei_Li) 共同創立 AI4ALL、共同主持史丹佛 HAI，並與他人共同創辦 World Labs。 |

### 19. 安德烈·卡帕西（Andrej Karpathy）

卡片：Andrej Karpathy・AI 研究者・20–21 世紀　內部：`andrej-karpathy` · 程式 · 男 · 北美（斯洛伐克／加拿大） · 新增

**軼事**：讀博時常工作到凌晨三點才睡（[出處 1](https://rosetta.to/u/lexfridman/andrej-karpathy-tesla-ai-self-driving-optimus-aliens-and-agi-lex-fridman-podcast)：他說讀博時通常凌晨三點才睡，因為那時一切安靜不會被打擾。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 高 | [1](https://rosetta.to/u/lexfridman/andrej-karpathy-tesla-ai-self-driving-optimus-aliens-and-agi-lex-fridman-podcast) 他在 Lex Fridman 訪談中說自己絕對是夜貓子，讀博時通常凌晨三點才睡。 |
| burst（爆發） | 4 | 中 | [1](https://rosetta.to/u/lexfridman/andrej-karpathy-tesla-ai-self-driving-optimus-aliens-and-agi-lex-fridman-podcast) 他說需要連續好幾天沉浸在一個問題裡，喜歡偶爾對某件事著迷。 |
| volume（產量） | 4 | 中 | [1](https://karpathy.ai/) 個人網站列出 micrograd、char-rnn、ConvNetJS 等大量開源專案、三個部落格與 YouTube 課程。 |
| iterate（反覆修改） | 4 | 中 | [1](https://karpathy.github.io/2019/04/25/recipe/) 他主張訓練神經網路要由簡入繁、一次只改一處並逐步驗證。<br>[2](https://github.com/karpathy/nanoGPT) nanoGPT 是他重寫 minGPT 而成，之後又由 nanochat 接替。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Andrej_Karpathy) 主修電腦科學與物理，做過研究、帶過特斯拉 AI，也做 AI 教育，早年還拍魔術方塊教學。 |
| collab（協作） | 3 | 中 | [1](https://karpathy.ai/) 在特斯拉帶領 Autopilot 電腦視覺團隊，2023 年回 OpenAI 組建新團隊；另列出許多個人開源專案。 |

### 20. 約翰·卡馬克（John Carmack）

卡片：John Carmack・遊戲程式設計師・20–21 世紀　內部：`john-carmack` · 程式 · 男 · 北美（美國） · 新增

**軼事**：把上班時間一小時一小時往後挪到深夜（[出處 1](https://calnewport.com/john-carmacks-deep-nights/)：《Masters of Doom》記載他逐步把工作時段挪到傍晚開始、天亮前結束。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 中 | [1](https://calnewport.com/john-carmacks-deep-nights/) 引述《Masters of Doom》：他把上班時間一小時一小時往後挪，變成傍晚開始寫程式、天亮前收工。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/John_Carmack) 他說整個職涯都維持每週約六十小時、一週六天每天十小時的節奏，從未倦怠。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/John_Carmack) 擔任《德軍總部 3D》《毀滅戰士》《雷神之鎚》系列主程式，引擎還授權給許多其他遊戲。 |
| iterate（反覆修改） | 4 | 低 | [1](https://thiscageisworms.com/2013/12/16/wil-shipley-on-john-carmacks-code/) 文章引述 Wil Shipley：每一代遊戲引擎他都從零重寫，連基本函式也重新寫過。<br>**低信心說明**：「每代引擎從零重寫」出自第三方部落格的轉述，非本人訪談，信心標為低。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/John_Carmack) 從遊戲引擎跨到火箭公司 Armadillo Aerospace、Oculus VR 技術長，再到通用人工智慧研究。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/John_Carmack) 與 id Software 夥伴合作並公開遊戲原始碼，但也偏好長時間獨處專注、閉關寫程式。 |

### 21. 岩田聰（Satoru Iwata）

卡片：Satoru Iwata・遊戲程式設計師・20–21 世紀　內部：`satoru-iwata` · 程式 · 男 · 東亞（日本） · 新增

**軼事**：讀完原始碼，一週就移植好寶可夢對戰系統（[出處 1](https://en.wikipedia.org/wiki/Satoru_Iwata)：他讀了《寶可夢 紅・綠》的原始碼，一週內就把對戰系統移植到《寶可夢競技場》。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到他常在週末與假日工作的記載，沒有工作時段的資料，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Satoru_Iwata) 他讀了《寶可夢 紅・綠》的原始碼，一週內就把對戰系統移植到新遊戲。<br>[2](https://www.pocketgamer.com/features/4-times-satoru-iwata-was-a-programming-badass/) 他曾到 HAL 擔任除錯負責人約三週，讓《任天堂明星大亂鬥 DX》準時上市。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Satoru_Iwata) 參與《MOTHER 2》、多款星之卡比等大量遊戲，並自 2006 年起主持「社長訪談」系列。<br>[2](https://en.wikipedia.org/wiki/Iwata_Asks) 「社長訪談」依主機分類，收錄超過兩百則訪談條目。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：《MOTHER 2》從零重寫的是他人留下的程式，不代表本人的修改習慣，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Satoru_Iwata) 從程式設計師做到 HAL 與任天堂社長，也親自主持 Nintendo Direct 與訪談。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Iwata_Asks) 他在「社長訪談」中與宮本茂、櫻井政博等眾多開發者深入對談。<br>[2](https://en.wikipedia.org/wiki/Satoru_Iwata) 1993 年接任 HAL 社長，之後領導任天堂，鼓勵創作者照自己的想法冒險嘗試。 |

### 22. 宮本茂（Shigeru Miyamoto）

卡片：Shigeru Miyamoto・遊戲設計師・20–21 世紀　內部：`shigeru-miyamoto` · 程式 · 男 · 東亞（日本） · 保留

**軼事**：把童年探索山林洞穴的經驗，做成遊戲（[出處 1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto)：小時候在京都郊外探索田野與洞穴，啟發了《薩爾達》的探索感。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 主導或製作《瑪利歐》《薩爾達傳說》等多個系列。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以反覆試玩調整手感聞名；坊間「延期的遊戲終究會變好」一語常被誤傳為他所說，未採用。<br>**低信心說明**：反覆試玩的說法來自多篇訪談轉述，未找到一手來源，信心低。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 把園藝、養狗、健身等生活興趣轉成遊戲點子。<br>[2](https://en.wikipedia.org/wiki/Wii_Fit) 全家開始健身並記錄體重，成了 Wii Fit 的起點。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以製作人身分帶領任天堂多個開發團隊。 |

### 23. 艾瑞克·巴隆（Eric Barone）

卡片：Eric Barone・獨立遊戲開發者・20–21 世紀　內部：`eric-barone` · 程式 · 男 · 北美（美國） · 新增

**軼事**：四年半每天工作約十小時，獨自做完整款遊戲（[出處 1](https://en.wikipedia.org/wiki/Eric_Barone)：他獨自花四年半做出《星露谷物語》，平均每天工作十小時、一週七天。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：找不到描述他工作時段（白天或深夜）的可靠來源，標為未知。 |
| burst（爆發） | 2 | 低 | [1](https://en.wikipedia.org/wiki/Eric_Barone) 開發《星露谷物語》的四年半間，平均每天工作十小時、一週七天。<br>[2](https://gamedeveloper.com/design/road-to-the-igf-concernedape-s-i-stardew-valley-i-) 他說每天至少做八小時，除非不得已才休一天。<br>**低信心說明**：來源描述的是連續數年每天固定長時間工作，屬於長期穩定的高強度節奏，而非短期衝刺，因此給低分但信心低。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Eric_Barone) 作品集中在《星露谷物語》及其長年更新，新作《幽靈巧克力師》仍在開發中。 |
| iterate（反覆修改） | 4 | 中 | [1](https://gamedeveloper.com/design/road-to-the-igf-concernedape-s-i-stardew-valley-i-) 他自稱是完美主義者，覺得很難和別人一起工作。<br>[2](https://apps.apple.com/au/story/id1440669118) App Store 專文指出，他自我要求的完美主義差點拖垮整個開發。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Eric_Barone) 一人包辦遊戲設計、程式、動畫、美術、作曲與劇本。 |
| collab（協作） | 1 | 高 | [1](https://gamedeveloper.com/design/road-to-the-igf-concernedape-s-i-stardew-valley-i-) 他說喜歡獨自工作、保有完全掌控，不必向任何人解釋。<br>[2](https://en.wikipedia.org/wiki/Stardew_Valley) 他是《星露谷物語》唯一的開發者，自己畫所有像素美術並製作音樂與音效。 |

### 24. 德米斯·哈薩比斯（Demis Hassabis）

卡片：Demis Hassabis・AI 研究者・20–21 世紀　內部：`demis-hassabis` · 科學 · 男 · 歐洲（英國） · 新增

**軼事**：晚上十點開始第二個工作天，做到凌晨四點（[出處 1](https://fortune.com/2026/02/12/google-gemini-boss-demis-hassabis-starts-second-workday-10pm-hits-true-peak-1am/)：白天開會，晚上十點開始第二個工作天做到凌晨四點，專心思考與研究。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 高 | [1](https://fortune.com/2026/02/12/google-gemini-boss-demis-hassabis-starts-second-workday-10pm-hits-true-peak-1am/) 白天開會，晚上十點開始第二個工作天做到凌晨四點，專心思考與研究，凌晨一點最有精神。 |
| burst（爆發） | 2 | 中 | [1](https://fortune.com/2026/02/12/google-gemini-boss-demis-hassabis-starts-second-workday-10pm-hits-true-peak-1am/) 白天會議、深夜研究的雙班作息他已固定維持多年。<br>[2](https://officechai.com/ai/have-been-working-100-hour-weeks-for-the-last-4-years-google-deepmind-ceo-demis-hassabis) 他說近三四年每週工作一百小時、一年五十週，並稱這是常態。 |
| volume（產量） | — | 未知 | **未知原因**：查了維基百科與訪談，沒有可衡量個人產出量的紀錄，標為未知。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：查了訪談與報導，沒有關於反覆修改或重寫習慣的描述，標為未知。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Demis_Hassabis) 西洋棋神童、遊戲設計與程式、認知神經科學博士，後創立 DeepMind 並以 AlphaFold 獲諾貝爾化學獎。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Demis_Hassabis) 共同創辦並領導 DeepMind，也主持 Isomorphic Labs，與團隊做出 AlphaGo、AlphaFold。 |

### 25. 瑪麗·居禮（Marie Curie）

卡片：Marie Curie・物理學家／化學家・19–20 世紀　內部：`marie-curie` · 科學 · 女 · 歐洲（波蘭／法國） · 保留

**軼事**：在改裝的舊棚屋裡，處理數噸礦石找新元素（[出處 1](https://en.wikipedia.org/wiki/Marie_Curie)：居禮夫婦沒有正式實驗室，研究多在 ESPCI 旁改裝的棚屋進行。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：常被引述夜裡回棚屋看鐳發光，但在 Project Gutenberg 版《Pierre Curie》（含自傳筆記）中未找到這段，只見二手轉述，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 為了提煉極微量的新元素，必須長年處理數噸礦石。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 兩度獲得諾貝爾獎，發表大量放射性研究。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 反覆分離、提煉瀝青鈾礦，才取得鐳與釙。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 橫跨物理與化學，也推動行動 X 光車的應用。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 與丈夫 Pierre Curie 共同研究、聯名發表。 |

### 26. 吳健雄（Chien-Shiung Wu）

卡片：Chien-Shiung Wu・物理學家・20 世紀　內部：`chien-shiung-wu` · 科學 · 女 · 東亞（中華民國／美國） · 保留

**軼事**：為了極低溫實驗，到國家標準局借設備合作（[出處 1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu)：宇稱實驗需要低溫設備與液態氣體專長，她到國家標準局進行。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.scientificamerican.com/blog/guest-blog/channeling-ada-lovelace-chien-shiung-wu-courageous-hero-of-physics/) 研究生時就常在實驗室待到凌晨，這個名聲跟了她整個職涯。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 參與曼哈頓計畫，並在 β 衰變領域發表大量實驗。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 以精密實驗著稱；宇稱實驗需在極低溫下反覆校準。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 專注實驗核物理。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 宇稱實驗與國家標準局的低溫團隊合作完成。 |

### 27. 凱瑟琳·強森（Katherine Johnson）

卡片：Katherine Johnson・數學家・20–21 世紀　內部：`katherine-johnson` · 科學 · 女 · 北美（美國） · 保留

**軼事**：葛倫升空前，指名要她親手驗算電腦的軌道（[出處 1](https://en.wikipedia.org/wiki/Katherine_Johnson)：John Glenn 要求她親自覆核電子計算機算出的軌道數字。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 計算水星、阿波羅等多次任務的軌道。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 電子計算機上線後，仍被指派親手覆核電腦算出的軌道。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 專注軌道力學計算。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 身為 NACA／NASA「人工計算員」團隊的一員，後參與任務簡報。 |

### 28. 瑪麗安·米爾札哈尼（Maryam Mirzakhani）

卡片：Maryam Mirzakhani・數學家・20–21 世紀　內部：`maryam-mirzakhani` · 科學 · 女 · 中東（伊朗） · 保留

**軼事**：在大張紙上畫圖，再把公式寫在圖的四周（[出處 1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani)：解題時會在紙上畫塗鴉，再把數學公式寫在圖的旁邊。；[出處 2](https://phys.org/news/2017-07-maths-genius-maryam-mirzakhani-dies.html)：報導描述她在大張白紙上畫圖思考。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：未找到描述其產出節奏的可靠來源，標為未知。 |
| volume（產量） | — | 未知 | **未知原因**：論文數量難以和其他人直接比較，標為未知。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 自稱是「慢」的數學家，要花力氣才看得見數學的美。<br>**低信心說明**：「慢」描述的是思考方式，未直接說明是否反覆修改，信心低。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 研究集中在雙曲幾何、模空間與動力系統等相近領域。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 與 Alex Eskin、Amir Mohammadi 合作得出「魔杖定理」。 |

### 29. 下村陽子（Yoko Shimomura）

卡片：Yoko Shimomura・遊戲作曲家・20–21 世紀　內部：`yoko-shimomura` · 音樂 · 女 · 東亞（日本） · 新增

**軼事**：《快打旋風II》幾乎所有配樂都出自她手（[出處 1](https://en.wikipedia.org/wiki/Yoko_Shimomura)：她為《快打旋風II》寫了除三首以外的全部配樂。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：搜尋英日文訪談（含 shmuplations、RealSound、ITmedia）都沒有提到她的作曲時段，標為未知。 |
| burst（爆發） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Yoko_Shimomura) 製作《超級瑪利歐 RPG》時又被找去做《前線任務》，她說同時趕兩份配樂讓自己工作過量。<br>[2](https://nlab.itmedia.co.jp/cont/articles/3282707/) 她說近兩年大型作品接連重疊，一直忙得團團轉。<br>**低信心說明**：只有同時趕兩部配樂、大型作品重疊的描述，沒有具體趕工天數，推測偏衝刺型。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Yoko_Shimomura) 在 Capcom 參與超過 16 款遊戲，之後為《王國之心》全系列、《Final Fantasy XV》等大量作品配樂。 |
| iterate（反覆修改） | 4 | 低 | [1](https://realsound.jp/tech/2024/02/post-1562082.html) 她提到為某首曲子提案時被退件非常多次。<br>[2](https://shmuplations.com/?p=22510) 她說自己在編寫每個音的演奏表情時極度講究細節。<br>**低信心說明**：只有提案常被退件與細修演奏表情的自述，推測修改量偏多，缺少直接的改稿次數。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yoko_Shimomura) 作品風格涵蓋搖滾、電子、管弦樂與晶片音樂，主要集中在遊戲配樂。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Yoko_Shimomura) 曾與其他作曲家共同配樂，但《Tobal No.1》之後有十年都獨自負責整部配樂。<br>[2](https://www.rpgsite.net/interview/4686-interview-yoko-shimomura-talks-writing-some-of-the-genres-most-iconic-music) 她說會和導演多次討論，以共享作品的世界觀。 |

### 30. 坂本龍一（Ryuichi Sakamoto）

卡片：Ryuichi Sakamoto・作曲家・20–21 世紀　內部：`ryuichi-sakamoto` · 音樂 · 男 · 東亞（日本） · 保留

**軼事**：專輯《12》獨自完成，每首曲名都是日期（[出處 1](https://en.wikipedia.org/wiki/12_(Ryuichi_Sakamoto_album))：專輯《12》全由他以鋼琴與合成器獨自完成，曲名都是日期。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到他凌晨錄環境音的記載，不足以代表創作時段，標為未知。 |
| burst（爆發） | 5 | 中 | [1](https://screenanarchy.com/2016/07/japan-cuts-2016-interview-nagasaki-memories-of-my-son-composer-sakamoto-ryuichi-on-oshima-and-bertol.html) 他說電影配樂常在片子最後才找他；《末代皇帝》原本只給一週，最後兩週內寫完全部配樂。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 個人專輯、電影配樂與合作作品眾多。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 橫跨電子音樂、電影配樂、古典鋼琴，也演出電影。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 與 YMO 及大量藝術家合作。 |

### 31. 莉亞·莎隆加（Lea Salonga）

卡片：Lea Salonga・歌手／演員・20–21 世紀　內部：`lea-salonga` · 音樂 · 女 · 東南亞（菲律賓） · 保留

**軼事**：十歲錄出第一張專輯，之後舞台、配唱、錄音並行（[出處 1](https://en.wikipedia.org/wiki/Lea_Salonga)：她十歲以專輯 Small Voice 出道，之後橫跨舞台、電影配唱與錄音。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：未找到描述其產出節奏的可靠來源，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 十歲發行第一張金唱片，之後持續演出舞台劇、電影並發行專輯。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改或排練習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 舞台劇、電影、動畫配唱、電視節目導師與錄音都有。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 主要在百老匯與西區的劇團製作中演出，並為迪士尼動畫配唱。 |

### 32. 泰勒絲（Taylor Swift）

卡片：Taylor Swift・歌手／詞曲創作者・20–21 世紀　內部：`taylor-swift` · 音樂 · 女 · 北美（美國） · 新增

**軼事**：半夜想到歌的點子，寫完才睡得著（[出處 1](https://time.com/3983600/taylor-swift-vanity-fair)：她常在半夜冒出歌曲點子，不寫完就睡不著。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 低 | [1](https://time.com/3983600/taylor-swift-vanity-fair) 她常在半夜冒出歌曲點子，不寫完就睡不著。<br>[2](https://www.capitalfm.com/artists/taylor-swift/willow-written-10-minutes-aaron-dessner/) Aaron Dessner 說〈'tis the damn season〉是她在半夜寫成，隔天早上才拿給他聽。<br>**低信心說明**：來源只說靈感常在半夜出現、會寫完才睡，沒有完整作息紀錄，因此信心偏低。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)) 《folklore》2020 年 4 月底才開始遠端合寫，原定隔年發行，卻在 7 月就完成推出。<br>[2](https://www.capitalfm.com/artists/taylor-swift/willow-written-10-minutes-aaron-dessner/) Dessner 表示她不到十分鐘就從頭到尾寫完〈willow〉並傳回給他。<br>[3](https://en.wikipedia.org/wiki/Evermore_(Taylor_Swift_album)) 《evermore》在《folklore》發行約五個月後就接著推出。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Taylor_Swift) 已發行十二張錄音室專輯，並重錄了其中四張早期專輯。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：搜尋她的修改與草稿習慣，只找到與 Max Martin 即興回放片段的描述，不足以判斷修改程度，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Taylor_Swift) 曲風橫跨鄉村、流行與獨立民謠，也自己執導音樂錄影帶與短片。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)) 《folklore》與 Aaron Dessner、Jack Antonoff 分隔兩地互傳檔案完成，幾個月間幾乎每天聯絡。<br>[2](https://en.wikipedia.org/wiki/Taylor_Swift) 長期與 Max Martin、Jack Antonoff、Aaron Dessner 等製作人合作，但《Speak Now》全由她獨自寫成。 |

### 33. 周杰倫（Jay Chou）

卡片：Jay Chou・歌手／作曲家・20–21 世紀　內部：`jay-chou` · 音樂 · 男 · 東亞（臺灣） · 新增

**軼事**：說自己一天可以寫出兩首歌（[出處 1](https://www.storm.mg/article/47607)：他說自己一天可以寫兩首歌，速度很快。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 低 | [1](https://www.storm.mg/article/47607) 他回憶 19 歲住在唱片公司，晚上在公司做音樂不會吵到別人。<br>**低信心說明**：只有他自述早年住在公司、晚上做音樂的回憶，沒有近年作息資料，因此信心偏低。 |
| burst（爆發） | 4 | 中 | [1](https://www.storm.mg/article/47607) 他說自己一天可以寫兩首歌，速度很快。<br>[2](https://www.setn.com/news/1577653) 阿Ken 轉述他在希臘靈感一來就要當場買吉他寫歌，會利用一般人的休息時間創作。 |
| volume（產量） | 4 | 中 | [1](https://zh.wikipedia.org/zh-tw/周杰倫) 2026 年發行第 16 張錄音室專輯，也替 S.H.E.、劉德華等歌手作曲。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：搜尋他修改作品與草稿的習慣，只找到請方文山改歌詞字數的片段，不足以判斷，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://zh.wikipedia.org/zh-tw/周杰倫) 除了唱歌作曲，也自編自導自演電影《不能說的·秘密》並包辦大部分配樂。 |
| collab（協作） | 3 | 中 | [1](https://zh.wikipedia.org/zh-tw/周杰倫) 與作詞人方文山長期合作，兩人的合作作品最受青睞。<br>[2](https://www.storm.mg/article/47607) 他說當年翻方文山的歌詞本挑適合的唱進去，兩人因此開始合作。 |

### 34. 村上春樹（Haruki Murakami）

卡片：Haruki Murakami・小說家・20–21 世紀　內部：`haruki-murakami` · 文學 · 男 · 東亞（日本） · 保留

**軼事**：清晨四點起床，寫五六小時，下午去跑步（[出處 1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami)：寫長篇時四點起床工作五到六小時，下午跑步或游泳。；[出處 2](https://openculture.com/2021/07/haruki-murakamis-daily-routine-up-at-400-a-m-5-6-hours-of-writing-then-a-10k-run.html)：整理他的作息：清晨四點起床，寫五到六小時，之後跑步（或游泳）。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫長篇時清晨四點起床，工作五到六小時。<br>[2](https://openculture.com/2021/07/haruki-murakamis-daily-routine-up-at-400-a-m-5-6-hours-of-writing-then-a-10k-run.html) 整理他的作息：清晨四點起床，寫五到六小時，之後跑步（或游泳）。<br>**說明**：Paris Review 頁面擋自動請求，原文引用需人工核對；Open Culture 的整理已核對。 |
| burst（爆發） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 每天重複同樣的作息，把規律當成必要條件。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 長篇、短篇、隨筆與翻譯作品眾多。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：訪談提到會改寫多次，但未查到可逐字引用的段落，信心低。沒有可直接引用的來源，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 除了小說也翻譯英文小說、寫非虛構與跑步隨筆。 |
| collab（協作） | 1 | 中 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫作是獨自的工作，日常以跑步維持體力。 |

### 35. 娥蘇拉·勒瑰恩（Ursula K. Le Guin）

卡片：Ursula K. Le Guin・小說家・20–21 世紀　內部：`ursula-k-le-guin` · 文學 · 女 · 北美（美國） · 新增

**軼事**：清晨五點半起床，寫作寫到中午（[出處 1](https://www.openculture.com/2019/01/ursula-k-le-guins-daily-routine-the-discipline-that-fueled-her-imagination.html)：她的理想作息是清晨 5 點半起床、早餐後寫作到中午。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 2 | 中 | [1](https://www.openculture.com/2019/01/ursula-k-le-guins-daily-routine-the-discipline-that-fueled-her-imagination.html) 她的理想作息是清晨 5 點半起床、早餐後寫作到中午，晚上 8 點後就不寫。<br>[2](https://sites.google.com/newmyths.com/newmythscomarchive/nonfiction/an-interview-with-ursula-k-le-guin) 孩子小時她在晚上九點到午夜寫作，孩子上學後很高興能回到早上寫。 |
| burst（爆發） | 1 | 中 | [1](https://www.openculture.com/2019/01/ursula-k-le-guins-daily-routine-the-discipline-that-fueled-her-imagination.html) 她公開的作息表把每天上午固定留給寫作，下午閱讀、聽音樂與處理信件。<br>[2](https://writersdigest.com/be-inspired/2001-interview-ursula-k-le-guin) 她說理想的一天包含五小時持續寫作，並在早上進行。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ursula_K._Le_Guin) 寫了二十多部長篇小說、上百篇短篇，還有詩集、散文與童書。 |
| iterate（反覆修改） | 4 | 低 | [1](https://sites.google.com/newmyths.com/newmythscomarchive/nonfiction/an-interview-with-ursula-k-le-guin) 她每天先重讀前一天寫的內容並開始修改重寫，再接著往下寫。<br>**低信心說明**：只有每天重讀並改寫前一天內容的自述，推測修改量偏多，沒有改稿次數的紀錄。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ursula_K._Le_Guin) 橫跨科幻、奇幻、寫實小說、詩、散文與文學評論，也翻譯了《道德經》。 |
| collab（協作） | 2 | 中 | [1](https://sites.google.com/newmyths.com/newmythscomarchive/nonfiction/an-interview-with-ursula-k-le-guin) 她說作品完成之前不給任何人看。<br>[2](https://www.nhpr.org/2015-08-29/ursula-k-le-guin-steers-her-craft-into-a-new-century) 她寫了寫作指南《Steering the Craft》，也開設寫作工作坊。 |

### 36. 小島秀夫（Hideo Kojima）

卡片：Hideo Kojima・遊戲設計師・20–21 世紀　內部：`hideo-kojima` · 藝術 · 男 · 東亞（日本） · 新增

**軼事**：續作劇情因測試玩家太喜歡而改寫（[出處 1](https://en.wikipedia.org/wiki/Hideo_Kojima)：開發中途測試玩家太喜歡劇情，他認為太主流，於是改寫。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到平日工作、週末看電影讀書的描述，沒有工作時段，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://gameranx.com/updates/id/116386/article/hideo-kojima-shares-fond-memories-from-konami-days/) 他回憶早期在 Konami 只有五人做遊戲時，每天只睡三小時。<br>[2](https://www.pcgamer.com/au/games/hideo-kojima-is-tired-while-crunching-on-death-stranding-2-and-wonders-how-long-hell-be-able-to-keep-making-games-every-day-feels-like-im-racing-against-the-clock/) 趕工《Death Stranding 2》時直呼疲累，說每天都像在跟時間賽跑。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hideo_Kojima) 自 1986 年起參與數十款遊戲，擔任導演、編劇、製作人或設計。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Hideo_Kojima) 《Death Stranding 2》劇情在疫情後改寫，開發中途又因測試玩家太喜歡而再改一次。 |
| breadth（跨領域） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Hideo_Kojima) 身兼遊戲導演、編劇與製作人，出版散文書，也製作電影改編、主持電影節目。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hideo_Kojima) 與諾曼・李杜斯、麥斯・米克森等演員及多位導演、作曲家合作。 |

### 37. 宮崎駿（Hayao Miyazaki）

卡片：Hayao Miyazaki・動畫導演・20–21 世紀　內部：`hayao-miyazaki` · 藝術 · 男 · 東亞（日本） · 新增

**軼事**：每一場戲的每一格畫面都親自檢查（[出處 1](https://gizmodo.com/former-ghibli-details-the-large-amount-of-work-that-goe-1784906815)：前吉卜力員工說每一場戲的草稿、每一格畫面都要經宮崎駿本人檢查。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只查到紀錄片中他早上十點進工作室，沒有夜間工作比例的紀錄，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hayao_Miyazaki) 《天空之城》時程緊迫，他得在正常上班時間前後整天工作。<br>[2](https://gizmodo.com/former-ghibli-details-the-large-amount-of-work-that-goe-1784906815) 前吉卜力製作人說趕工期間每晚只睡幾小時，沒有人能休假。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Hayao_Miyazaki) 執導多部長片與電視動畫，《風之谷》漫畫七卷共 1,060 頁。<br>[2](https://en.wikipedia.org/wiki/Princess_Mononoke) 《魔法公主》約 14.4 萬張賽璐珞，估計近 8 萬張由他親自繪製或修改。 |
| iterate（反覆修改） | 5 | 高 | [1](https://gizmodo.com/former-ghibli-details-the-large-amount-of-work-that-goe-1784906815) 每一場戲的草稿、每一格畫面都必須由宮崎駿本人檢查。<br>[2](https://en.wikipedia.org/wiki/Hayao_Miyazaki) 完美主義讓《風之谷》漫畫多次延期，還曾撤回已畫好的章節。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hayao_Miyazaki) 身兼動畫師、導演、編劇、作家與漫畫家，也設計吉卜力新工作室、寫主題曲歌詞。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Hayao_Miyazaki) 與高畑勳、鈴木敏夫長年合作，並從製作初期就和久石讓一起做配樂。<br>[2](https://kotaku.com/the-way-hayao-miyazaki-works-sounds-stressful-1841035846) 他畫分鏡帶領整個吉卜力團隊，製作中段起與動畫師開會審閱原畫。 |

### 38. 尾田榮一郎（Eiichiro Oda）

卡片：Eiichiro Oda・漫畫家・20–21 世紀　內部：`eiichiro-oda` · 藝術 · 男 · 東亞（日本） · 新增

**軼事**：清晨五點起床，一路畫到凌晨兩點（[出處 1](https://www.animenewsnetwork.com/news/2012-11-29/one-piece-creator-eiichiro-oda/i-sleep-from-2-to-5-a.m)：報導指他清晨五點起床，工作到凌晨兩點，沒有休假。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 中 | [1](https://www.animenewsnetwork.com/news/2012-11-29/one-piece-creator-eiichiro-oda/i-sleep-from-2-to-5-a.m) 報導指他清晨五點起床工作到凌晨兩點，只睡凌晨兩點到五點。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/One_Piece) 每週前三天畫分鏡，其餘時間完成墨線與上色，自 1997 年起每週連載。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/One_Piece) 《航海王》連載超過千話、百餘卷，創下單一作者漫畫最多發行量的金氏紀錄。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Eiichiro_Oda) 他與編輯都形容他是熱衷工作的完美主義者。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Eiichiro_Oda) 除了漫畫，也為劇場版寫故事、畫 120 多張指導圖，並擔任電影與真人影集監製。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/One_Piece) 會動的角色全由他親手畫，背景則由助手依他的草圖完成。 |

### 39. 高橋留美子（Rumiko Takahashi）

卡片：Rumiko Takahashi・漫畫家・20–21 世紀　內部：`rumiko-takahashi` · 藝術 · 女 · 東亞（日本） · 新增

**軼事**：分鏡從晚上十一點畫到清晨六點（[出處 1](https://soranews24.com/2021/06/04/oh-it-turns-out-manga-creator-rumiko-takahashis-schedule-is-even-crazier-than-we-thought/)：她每天晚上十一點開始畫分鏡，約到清晨六點完成六頁。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 高 | [1](https://soranews24.com/2021/06/04/oh-it-turns-out-manga-creator-rumiko-takahashis-schedule-is-even-crazier-than-we-thought/) 她畫分鏡從晚上十一點到清晨六點，作畫也常熬到早上九點才收工。<br>[2](https://soranews24.com/2021/06/02/manga-legend-rumiko-takahashi-reveals-her-insane-working-schedule/) 她公開的作息中，晚上九點開始作畫，隔天早上九點才去睡。 |
| burst（爆發） | 4 | 中 | [1](https://soranews24.com/2021/06/04/oh-it-turns-out-manga-creator-rumiko-takahashis-schedule-is-even-crazier-than-we-thought/) 每週一話的流程包含分鏡三天、作畫兩天半，等於連續五個通宵。<br>[2](https://soranews24.com/2021/06/02/manga-legend-rumiko-takahashi-reveals-her-insane-working-schedule/) 三天內集中畫完一週的稿子，其餘四天不畫圖。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Rumiko_Takahashi) 從《福星小子》到《犬夜叉》等多部長篇連載，作品流通量超過 2.3 億冊。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：查到作息與分工的報導，但沒有找到她修改草稿或重畫次數的紀錄，標為未知。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Rumiko_Takahashi) 創作幾乎全為漫畫，以喜劇、愛情與奇幻題材為主，動畫多由他人改編。 |
| collab（協作） | 3 | 中 | [1](https://soranews24.com/2021/06/04/oh-it-turns-out-manga-creator-rumiko-takahashis-schedule-is-even-crazier-than-we-thought/) 她畫完角色墨線後交給助手團隊處理背景與收尾，有空時也一起貼網點。<br>[2](https://en.wikipedia.org/wiki/Rumiko_Takahashi) 《福星小子》時期與兩位助手同住小公寓，2009 年也和安達充合作短篇。 |

### 40. 克里斯多福·諾蘭（Christopher Nolan）

卡片：Christopher Nolan・電影導演・20–21 世紀　內部：`christopher-nolan` · 藝術 · 男 · 歐洲（英國） · 新增

**軼事**：不用智慧型手機，劇本親手送到演員手上（[出處 1](https://www.etonline.com/why-oppenheimer-director-christopher-nolan-does-not-send-emails-or-use-a-smartphone-208043)：他說寫自己的劇本時用智慧型手機沒幫助；演員說劇本都是他親手交的紙本。；[出處 2](https://huffingtonpost.co.uk/entry/oppenheimer-director-christopher-nolan-wont-carry-smartphone_uk_64b4db18e4b0ad7b75f3bdec)：他不用電子郵件，親手把劇本交給席尼・墨菲等演員。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：沒有找到描述他寫作或工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：劇本常醞釀多年、斷續撰寫，但查不到每日作息或短期衝刺的紀錄，標為未知。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Christopher_Nolan) 二十多年間執導約十二部長片，《奧本海默》是第十二部。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Christopher_Nolan) 《天能》劇本寫了五年以上，《頂尖對決》劇本也斷續琢磨約五年。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Christopher_Nolan) 通常身兼編劇、導演與製片，專注電影，並堅持底片、IMAX 與實拍特效。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Christopher_Nolan) 艾瑪・湯瑪斯自 1997 年起製作他所有電影，也常與弟弟喬納森合寫劇本。 |

### 41. 李安（Ang Lee）

卡片：Ang Lee・電影導演・20–21 世紀　內部：`ang-lee` · 藝術 · 男 · 東亞（臺灣） · 保留

**軼事**：當了六年家庭主夫，在家寫劇本等機會（[出處 1](https://en.wikipedia.org/wiki/Ang_Lee)：畢業後他在家當了六年家庭主夫，直到拿到新聞局的劇本獎。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 長片產量穩定，約數年一部。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 導演十多部長片。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：常被形容反覆打磨劇本，但未找到可靠的一手來源，信心低。沒有可直接引用的來源，標為未知。 |
| breadth（跨領域） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 家庭劇、武俠、西部、科幻與 3D 都拍過。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 與製片兼編劇 James Schamus 長期合作。 |

### 42. 草間彌生（Yayoi Kusama）

卡片：Yayoi Kusama・藝術家・20–21 世紀　內部：`yayoi-kusama` · 藝術 · 女 · 東亞（日本） · 保留

**軼事**：數十年如一日，每天走進工作室畫點點（[出處 1](https://www.theartstory.org/artist/kusama-yayoi/)：她數十年來每天都在自設的工作室創作。；[出處 2](https://en.wikipedia.org/wiki/Yayoi_Kusama)：她以圓點與「無限網」等重複圖案聞名。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：二手報導說她每天上午 9 點到傍晚 6 點在工作室，但可存取的來源只說她每天創作、從早畫到晚，無法核對時段，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://www.theartstory.org/artist/kusama-yayoi/) 數十年來每天都在自設的工作室創作。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 作品數量龐大，涵蓋繪畫、雕塑與裝置。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 以圓點與「無限網」反覆重複的圖案聞名。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 繪畫、雕塑、裝置、行為藝術、小說與時尚都有。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 曾與 Donald Judd、Eva Hesse 共用工作室大樓。 |

## 未收錄的候選與原因

| 候選 | 原因 |
| --- | --- |
| 唐鳳 | 曾任數位發展部部長，屬政治人物。 |
| Elon Musk | 公共爭議與政治色彩鮮明。 |
| Richard Stallman | 近年有公共爭議。 |
| Brendan Eich、David Heinemeier Hansson | 近年有公共爭議。 |
| Markus Persson（Notch） | 近年有公共爭議。 |
| Yann LeCun、Geoffrey Hinton | 近年常就 AI 政策與政治公開表態；先避開。 |
| Timnit Gebru、Mira Murati | 與前雇主的公開爭議。 |
| J. K. Rowling | 近年有公共爭議。 |
| Jensen Huang、Lisa Su | 以企業經營者身分聞名，工作習慣的公開資料多是商業報導；名額留給創作者。 |
| Fabrice Bellard、Hedy Lamarr | 適合，但名額不足；女性名額另有人選。 |
| 運動員 | schema 的 `field` 沒有運動類別，不改 schema 就無法收錄。 |
| 第三輪名單中被移除的 24 人 | 見「第四輪變更」；資料仍在 git 歷史。 |

## 研究方法與限制

- 保留的 18 人沿用第三輪定稿的出處（以英文維基百科為主，另有 Nobel 官方頁、Knuth 個人頁、MIT Technology Review、Open Culture 等）。
- 新增的 24 人分成六組，由研究 agent 依同一份規則書研究：只用實際打開的頁面、不用搜尋摘要、找不到就給 null 並寫明查過哪些來源、低信心要寫推論。出處包括維基百科、Computer History Museum、IEEE Spectrum、InfoWorld 的 Unix 口述歷史、python.org、Network World、Fortune、Game Developer、Anime News Network、SoraNews24、Open Culture、風傳媒、三立新聞網等。
- 維基百科與報導都是二手來源，沒有回頭核對它們引用的原始書目。
- 軼事每句不超過 30 字（以字素計）。
- 在世者只用公開資料：維基百科、公開訪談、個人網站。
