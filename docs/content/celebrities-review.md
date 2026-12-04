# 名人工作習慣側寫：審閱稿（A4b → G2）

這份文件給 G2 審閱用，資料本體在 `packages/content/data/celebrities.json`，格式契約在 `packages/content/data/celebrities.schema.json`。
每人有六個 1–5 分的特徵、每個分數的出處或低信心說明，以及一句有出處的工作習慣軼事。內容只描述工作風格，不評價才華，也不放照片或肖像描述。

## 審閱時請先看

1. **兩組分數完全相同**：葛麗絲·霍普＝宮本茂（3 3 4 4 4 5），坂本龍一＝林懷民（3 3 4 3 4 5）。分數相同的兩人，配對時永遠同分，需要你調整其中一人，或由配對邏輯決定同分時怎麼排。見〈分布風險〉。
2. **`night` 幾乎沒有資訊**：42 人中 36 人的 `night` 是低信心，34 人取中間值 3。多數傳記不記錄幾點工作，這個特徵在配對裡的權重實際上很小。可接受，或改成只用有出處的人。見〈分布風險〉。
3. **兩位今年過世**：依目前的維基百科，瑪格麗特·漢彌爾頓（2026-09-30）與草間彌生（2026-08-14）已過世，`living` 設為 `false`。上線時機與用語是否要避開，請你決定。
4. **兩個出處無法自動檢查**：村上春樹與童妮·摩里森的 *Paris Review* 訪談頁擋自動請求（HTTP 403）。內容是常被引用的段落，但我沒有逐字核對，請人工確認。其餘 57 個網址都回 200。
5. **地區偏重**：歐洲 21 人、東亞 13 人，非洲、中東、東南亞與大洋洲 0 人。我排除了幾位候選人，因為他們和政治有關或有爭議，結果這些地區沒有合適的人選。名單見〈未收錄的候選與原因〉。

## 名單總表

| # | 名字 | English | 領域 | 職業 | 年代 | 性別 | 地區 | 在世 | night | burst | volume | iterate | breadth | collab |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 愛達·勒芙蕾絲 | Ada Lovelace | 程式 | 數學家 | 19 世紀 | 女 | 歐洲（英國） | 否 | 3 | 4 | 2 | 4 | 4 | 4 |
| 2 | 葛麗絲·霍普 | Grace Hopper | 程式 | 電腦科學家 | 20 世紀 | 女 | 北美（美國） | 否 | 3 | 3 | 4 | 4 | 4 | 5 |
| 3 | 瑪格麗特·漢彌爾頓 | Margaret Hamilton | 程式 | 軟體工程師 | 20 世紀 | 女 | 北美（美國） | 否 | 3 | 4 | 4 | 5 | 3 | 4 |
| 4 | 艾倫·圖靈 | Alan Turing | 程式 | 數學家 | 20 世紀 | 男 | 歐洲（英國） | 否 | 3 | 3 | 3 | 3 | 5 | 3 |
| 5 | 林納斯·托瓦茲 | Linus Torvalds | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 歐洲（芬蘭） | 是 | 3 | 2 | 5 | 4 | 2 | 5 |
| 6 | 高德納 | Donald Knuth | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 北美（美國） | 是 | 3 | 2 | 4 | 5 | 3 | 1 |
| 7 | 松本行弘 | Yukihiro Matsumoto | 程式 | 程式語言設計者 | 20–21 世紀 | 男 | 東亞（日本） | 是 | 3 | 3 | 3 | 4 | 2 | 4 |
| 8 | 提姆·柏內茲-李 | Tim Berners-Lee | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 歐洲（英國） | 是 | 3 | 4 | 3 | 3 | 3 | 4 |
| 9 | 宮本茂 | Shigeru Miyamoto | 程式 | 遊戲設計師 | 20–21 世紀 | 男 | 東亞（日本） | 是 | 3 | 3 | 4 | 4 | 4 | 5 |
| 10 | 瑪麗·居禮 | Marie Curie | 科學 | 物理學家／化學家 | 19–20 世紀 | 女 | 歐洲（波蘭／法國） | 否 | 3 | 2 | 4 | 5 | 4 | 4 |
| 11 | 吳健雄 | Chien-Shiung Wu | 科學 | 物理學家 | 20 世紀 | 女 | 東亞（中國／美國） | 否 | 3 | 3 | 4 | 5 | 2 | 4 |
| 12 | 屠呦呦 | Tu Youyou | 科學 | 藥學家 | 20–21 世紀 | 女 | 東亞（中國） | 是 | 3 | 3 | 3 | 5 | 3 | 4 |
| 13 | 羅莎琳·富蘭克林 | Rosalind Franklin | 科學 | 化學家 | 20 世紀 | 女 | 歐洲（英國） | 否 | 3 | 2 | 3 | 5 | 3 | 3 |
| 14 | 凱瑟琳·強森 | Katherine Johnson | 科學 | 數學家 | 20 世紀 | 女 | 北美（美國） | 否 | 3 | 3 | 4 | 4 | 2 | 4 |
| 15 | 愛因斯坦 | Albert Einstein | 科學 | 物理學家 | 20 世紀 | 男 | 歐洲（德國／美國） | 否 | 3 | 5 | 4 | 4 | 3 | 3 |
| 16 | 達爾文 | Charles Darwin | 科學 | 博物學家 | 19 世紀 | 男 | 歐洲（英國） | 否 | 2 | 1 | 4 | 5 | 4 | 4 |
| 17 | 拉馬努金 | Srinivasa Ramanujan | 科學 | 數學家 | 20 世紀 | 男 | 南亞（印度） | 否 | 3 | 5 | 5 | 1 | 1 | 4 |
| 18 | 尼古拉·特斯拉 | Nikola Tesla | 科學 | 發明家 | 19–20 世紀 | 男 | 歐洲（塞爾維亞裔美國人） | 否 | 4 | 4 | 4 | 2 | 4 | 1 |
| 19 | 珍古德 | Jane Goodall | 科學 | 靈長類學家 | 20–21 世紀 | 女 | 歐洲（英國） | 否 | 2 | 1 | 3 | 3 | 4 | 4 |
| 20 | 莫札特 | Wolfgang Amadeus Mozart | 音樂 | 作曲家 | 18 世紀 | 男 | 歐洲（奧地利） | 否 | 4 | 4 | 5 | 2 | 3 | 3 |
| 21 | 巴哈 | Johann Sebastian Bach | 音樂 | 作曲家 | 18 世紀 | 男 | 歐洲（德國） | 否 | 3 | 1 | 5 | 3 | 2 | 4 |
| 22 | 貝多芬 | Ludwig van Beethoven | 音樂 | 作曲家 | 18–19 世紀 | 男 | 歐洲（德國） | 否 | 3 | 3 | 3 | 5 | 2 | 1 |
| 23 | 克拉拉·舒曼 | Clara Schumann | 音樂 | 鋼琴家／作曲家 | 19 世紀 | 女 | 歐洲（德國） | 否 | 3 | 2 | 4 | 3 | 3 | 5 |
| 24 | 賀德佳 | Hildegard of Bingen | 音樂 | 作曲家／修女 | 12 世紀 | 女 | 歐洲（德國） | 否 | 3 | 3 | 4 | 3 | 5 | 3 |
| 25 | 坂本龍一 | Ryuichi Sakamoto | 音樂 | 作曲家 | 20–21 世紀 | 男 | 東亞（日本） | 否 | 3 | 3 | 4 | 3 | 4 | 5 |
| 26 | 村上春樹 | Haruki Murakami | 文學 | 小說家 | 20–21 世紀 | 男 | 東亞（日本） | 是 | 1 | 1 | 4 | 4 | 3 | 1 |
| 27 | 阿嘉莎·克莉絲蒂 | Agatha Christie | 文學 | 小說家 | 20 世紀 | 女 | 歐洲（英國） | 否 | 3 | 2 | 5 | 3 | 3 | 1 |
| 28 | 維吉尼亞·吳爾芙 | Virginia Woolf | 文學 | 小說家 | 20 世紀 | 女 | 歐洲（英國） | 否 | 3 | 3 | 4 | 4 | 4 | 4 |
| 29 | 童妮·摩里森 | Toni Morrison | 文學 | 小說家 | 20–21 世紀 | 女 | 北美（美國） | 否 | 1 | 3 | 3 | 5 | 3 | 3 |
| 30 | 卡夫卡 | Franz Kafka | 文學 | 小說家 | 20 世紀 | 男 | 歐洲（奧匈帝國（布拉格）） | 否 | 5 | 5 | 2 | 4 | 1 | 1 |
| 31 | 巴爾扎克 | Honoré de Balzac | 文學 | 小說家 | 19 世紀 | 男 | 歐洲（法國） | 否 | 5 | 5 | 5 | 5 | 2 | 1 |
| 32 | 紫式部 | Murasaki Shikibu | 文學 | 作家 | 11 世紀 | 女 | 東亞（日本） | 否 | 3 | 3 | 4 | 3 | 3 | 3 |
| 33 | 三毛 | Sanmao | 文學 | 作家 | 20 世紀 | 女 | 東亞（臺灣） | 否 | 3 | 3 | 4 | 3 | 4 | 2 |
| 34 | 波赫士 | Jorge Luis Borges | 文學 | 作家 | 20 世紀 | 男 | 拉丁美洲（阿根廷） | 否 | 3 | 3 | 3 | 3 | 4 | 4 |
| 35 | 達文西 | Leonardo da Vinci | 藝術 | 藝術家／發明家 | 15–16 世紀 | 男 | 歐洲（義大利） | 否 | 3 | 4 | 2 | 5 | 5 | 3 |
| 36 | 梵谷 | Vincent van Gogh | 藝術 | 畫家 | 19 世紀 | 男 | 歐洲（荷蘭） | 否 | 3 | 5 | 5 | 3 | 1 | 2 |
| 37 | 葛飾北齋 | Katsushika Hokusai | 藝術 | 浮世繪畫家 | 18–19 世紀 | 男 | 東亞（日本） | 否 | 3 | 3 | 5 | 4 | 4 | 3 |
| 38 | 喬治亞·歐姬芙 | Georgia O'Keeffe | 藝術 | 畫家 | 20 世紀 | 女 | 北美（美國） | 否 | 3 | 2 | 4 | 4 | 2 | 2 |
| 39 | 草間彌生 | Yayoi Kusama | 藝術 | 藝術家 | 20–21 世紀 | 女 | 東亞（日本） | 否 | 3 | 2 | 5 | 4 | 4 | 3 |
| 40 | 朱銘 | Ju Ming | 藝術 | 雕塑家 | 20–21 世紀 | 男 | 東亞（臺灣） | 否 | 3 | 3 | 4 | 4 | 3 | 3 |
| 41 | 林懷民 | Lin Hwai-min | 藝術 | 編舞家 | 20–21 世紀 | 男 | 東亞（臺灣） | 是 | 3 | 3 | 4 | 3 | 4 | 5 |
| 42 | 李安 | Ang Lee | 藝術 | 電影導演 | 20–21 世紀 | 男 | 東亞（臺灣） | 是 | 3 | 2 | 3 | 4 | 5 | 5 |

## 分布統計

| 領域 | 人數 |
| --- | ---: |
| 程式 | 9 |
| 科學 | 10 |
| 音樂 | 6 |
| 文學 | 9 |
| 藝術 | 8 |

| 性別 | 人數 |
| --- | ---: |
| 男 | 24 |
| 女 | 18 |

| 地區 | 人數 |
| --- | ---: |
| 歐洲 | 21 |
| 東亞 | 13 |
| 北美 | 6 |
| 南亞 | 1 |
| 拉丁美洲 | 1 |

| 在世 | 人數 |
| --- | ---: |
| 已故 | 33 |
| 在世 | 9 |

| 年代 | 人數 |
| --- | ---: |
| 11 世紀 | 1 |
| 12 世紀 | 1 |
| 15–16 世紀 | 1 |
| 18 世紀 | 2 |
| 18–19 世紀 | 2 |
| 19 世紀 | 5 |
| 19–20 世紀 | 2 |
| 20 世紀 | 14 |
| 20–21 世紀 | 14 |

女性在各領域的分布：程式 3、科學 6、音樂 2、文學 5、藝術 2。

台灣 4 人：三毛、朱銘、林懷民、李安。亞洲共 14 人（東亞 13、南亞 1）。

### 分數與信心分布

| 特徵 | 1 | 2 | 3 | 4 | 5 | 高信心 | 中信心 | 低信心 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| night（深夜） | 2 | 2 | 34 | 2 | 2 | 3 | 3 | 36 |
| burst（爆發） | 4 | 9 | 18 | 6 | 5 | 8 | 16 | 18 |
| volume（產量） | 0 | 3 | 10 | 20 | 9 | 11 | 31 | 0 |
| iterate（反覆修改） | 1 | 2 | 13 | 15 | 11 | 6 | 20 | 16 |
| breadth（跨領域） | 3 | 8 | 13 | 14 | 4 | 3 | 39 | 0 |
| collab（協作） | 7 | 3 | 11 | 14 | 7 | 18 | 22 | 2 |

評分規則：每個特徵都有可直接引用的出處時給高或中信心；找不到可靠紀錄時標低信心，在 `notes` 寫推論依據，並多半取中間值 3，讓這一項在 z-score 後接近 0、不左右配對。

## 分布風險

### 方法

- 使用者：10,000 人，六個特徵的 z-score 各自獨立，服從標準常態分布。
- 名人：用 42 人自己的平均與標準差做 z-score。上線時應改用參考母體的 μ、σ，但兩邊的五級分數尺度相同，用名人自己的統計量足以看出熱門配對。
- 配對：cosine 相似度最高者為 top-1，前三名為卡片上的三張（top-3）。分數完全相同時隨機決定順序。
- 重跑：`node packages/content/scripts/simulate-matches.ts [users=10000] [seed=42]`，不需要任何依賴，同一個 seed 輸出相同。

### 輸出（seed 42）

```text
users=10000 seed=42 celebrities=42
trait mean: night=3.00 burst=2.98 volume=3.83 iterate=3.79 breadth=3.19 collab=3.26
trait std:  night=0.69 burst=1.10 volume=0.84 iterate=0.96 breadth=1.07 collab=1.29
uniform share would be 2.4%

| rank | id | name | top-1 share | top-3 share |
| ---: | --- | --- | ---: | ---: |
| 1 | toni-morrison | 童妮·摩里森 | 4.0% | 8.6% |
| 2 | albert-einstein | 愛因斯坦 | 3.4% | 8.4% |
| 3 | franz-kafka | 卡夫卡 | 3.4% | 8.5% |
| 4 | yukihiro-matsumoto | 松本行弘 | 3.3% | 8.2% |
| 5 | jane-goodall | 珍古德 | 3.1% | 7.9% |
| 6 | katsushika-hokusai | 葛飾北齋 | 3.0% | 7.5% |
| 7 | tim-berners-lee | 提姆·柏內茲-李 | 3.0% | 7.9% |
| 8 | honore-de-balzac | 巴爾扎克 | 3.0% | 8.1% |
| 9 | margaret-hamilton | 瑪格麗特·漢彌爾頓 | 3.0% | 7.7% |
| 10 | clara-schumann | 克拉拉·舒曼 | 3.0% | 7.5% |
| 11 | haruki-murakami | 村上春樹 | 3.0% | 8.9% |
| 12 | wolfgang-amadeus-mozart | 莫札特 | 2.9% | 7.7% |
| 13 | murasaki-shikibu | 紫式部 | 2.8% | 7.6% |
| 14 | georgia-okeeffe | 喬治亞·歐姬芙 | 2.8% | 7.5% |
| 15 | leonardo-da-vinci | 達文西 | 2.7% | 6.9% |
| 16 | nikola-tesla | 尼古拉·特斯拉 | 2.6% | 8.0% |
| 17 | linus-torvalds | 林納斯·托瓦茲 | 2.6% | 7.2% |
| 18 | katherine-johnson | 凱瑟琳·強森 | 2.5% | 7.6% |
| 19 | srinivasa-ramanujan | 拉馬努金 | 2.5% | 8.1% |
| 20 | ludwig-van-beethoven | 貝多芬 | 2.5% | 7.5% |
| 21 | yayoi-kusama | 草間彌生 | 2.5% | 7.1% |
| 22 | hildegard-of-bingen | 賀德佳 | 2.5% | 6.8% |
| 23 | sanmao | 三毛 | 2.4% | 7.7% |
| 24 | johann-sebastian-bach | 巴哈 | 2.3% | 8.0% |
| 25 | rosalind-franklin | 羅莎琳·富蘭克林 | 2.3% | 7.0% |
| 26 | vincent-van-gogh | 梵谷 | 2.3% | 7.7% |
| 27 | donald-knuth | 高德納 | 2.1% | 6.9% |
| 28 | charles-darwin | 達爾文 | 2.1% | 6.8% |
| 29 | agatha-christie | 阿嘉莎·克莉絲蒂 | 2.0% | 7.2% |
| 30 | marie-curie | 瑪麗·居禮 | 2.0% | 6.0% |
| 31 | ada-lovelace | 愛達·勒芙蕾絲 | 1.9% | 6.9% |
| 32 | alan-turing | 艾倫·圖靈 | 1.9% | 7.1% |
| 33 | virginia-woolf | 維吉尼亞·吳爾芙 | 1.9% | 6.1% |
| 34 | ju-ming | 朱銘 | 1.8% | 6.6% |
| 35 | ang-lee | 李安 | 1.8% | 4.8% |
| 36 | jorge-luis-borges | 波赫士 | 1.8% | 6.2% |
| 37 | chien-shiung-wu | 吳健雄 | 1.7% | 7.0% |
| 38 | tu-youyou | 屠呦呦 | 1.7% | 6.6% |
| 39 | lin-hwai-min | 林懷民 | 1.1% | 5.1% |
| 40 | ryuichi-sakamoto | 坂本龍一 | 1.0% | 5.3% |
| 41 | grace-hopper | 葛麗絲·霍普 | 1.0% | 5.0% |
| 42 | shigeru-miyamoto | 宮本茂 | 1.0% | 5.1% |

top-10 celebrities take 32.1% of top-1 matches
never a top-1 match: none
identical score vectors: [3 3 4 4 4 5] grace-hopper = shigeru-miyamoto; [3 3 4 3 4 5] ryuichi-sakamoto = lin-hwai-min
```

### 解讀

- **沒有莫札特式的獨大**：top-1 最高的是童妮·摩里森，約 4.0%；均分是 2.4%。前 10 名合計約 32%，均分時為 24%。熱門程度大約是均分的 1.7 倍，還在可接受範圍。莫札特約 2.9%，接近均分。
- **熱門的原因**：排前面的人，分數都在幾個高變異特徵上偏向極端，例如摩里森的 night=1、iterate=5，卡夫卡與巴爾扎克的 night=5、burst=5。cosine 只看方向，極端的人涵蓋的方向比較「乾淨」，所以吃到比較多使用者。
- **冷門的原因**：分數相同的兩組（霍普＝宮本茂、坂本龍一＝林懷民）互相分票，各約 1%。如果配對邏輯遇到同分時固定取第一個，宮本茂與林懷民會永遠拿不到 top-1。第一版模擬就是這樣：兩人都是 0%。
- **night 幾乎不影響結果**：34 人取 3，標準差只有 0.69，變異主要來自少數幾人。使用者的深夜 commit 比例大多只會和這幾位名人產生差異：卡夫卡、巴爾扎克、特斯拉、莫札特、村上春樹、摩里森、達爾文、珍古德。

### 建議（請 G2 決定）

1. 調整霍普或宮本茂、坂本龍一或林懷民其中一人的分數，前提是有出處支持；或由配對邏輯在同分時以 id 雜湊決定順序，不要固定取第一個。
2. 上線後用試玩資料的真實 μ、σ 再跑一次。真實使用者不會是獨立的標準常態，例如深夜 commit 與爆發衝刺可能正相關，熱門名單會跟著變。
3. 如果之後有人的 top-1 佔比超過 5%，可以在配對時把熱門名人的 cosine 乘上一個小於 1 的權重，或在三張卡裡保證至少一張是冷門名人。

## 每人側寫

格式：分數（信心）。每項列出出處；低信心項目附推論依據。

### 1. 愛達·勒芙蕾絲（Ada Lovelace）

`ada-lovelace` · 程式／數學家 · 19 世紀 · 女 · 歐洲（英國） · 已故

**軼事**：替一篇譯文寫的註記，長度是原文的三倍（[出處](https://en.wikipedia.org/wiki/Ada_Lovelace)：她為譯文加上 A–G 七篇註記，約為譯文長度的三倍。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 1842–43 年間集中完成 Menabrea 論文的翻譯與七篇註記。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 傳世的主要著作就是這份譯文與註記。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 註記與 Babbage 往返書信討論後才定稿。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 自稱追求「詩意的科學」，把數學與想像力結合。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 與 Charles Babbage 長期通信，共同發展分析機的構想。 |

### 2. 葛麗絲·霍普（Grace Hopper）

`grace-hopper` · 程式／電腦科學家 · 20 世紀 · 女 · 北美（美國） · 已故

**軼事**：小時候為了搞懂鬧鐘，連拆了七個（[出處](https://en.wikipedia.org/wiki/Grace_Hopper)：七歲時拆了七個鬧鐘研究原理，母親才發現。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 主導 A-0、FLOW-MATIC 等早期編譯語言，並參與 COBOL。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) Mark II 團隊在繼電器裡找到飛蛾，她讓這則除錯故事廣為流傳。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 數學博士出身，後投入電腦、程式語言標準與海軍教育。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 擔任 CODASYL 委員會的技術顧問，許多舊部屬也是成員。 |

### 3. 瑪格麗特·漢彌爾頓（Margaret Hamilton）

`margaret-hamilton` · 程式／軟體工程師 · 20 世紀 · 女 · 北美（美國） · 已故

**軼事**：為了和硬體平起平坐，開始使用「軟體工程」一詞（[出處](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer))：她說開始用 software engineering 一詞，是為了和硬體等工程區分。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 阿波羅登月計畫有固定發射期限，軟體須在時程內完成。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 生涯發表超過 130 篇論文與報告、約 60 個專案。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 強調錯誤偵測與復原；登月時軟體在警報中仍優先處理關鍵任務。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 從 SAGE 防空系統、氣象軟體做到 Apollo 飛行軟體。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 領導 MIT 儀器實驗室的軟體工程部門。 |

### 4. 艾倫·圖靈（Alan Turing）

`alan-turing` · 程式／數學家 · 20 世紀 · 男 · 歐洲（英國） · 已故

**軼事**：需要開會時，曾從布萊切利一路跑到倫敦（[出處](https://en.wikipedia.org/wiki/Alan_Turing)：他有時從 Bletchley Park 跑 40 英里到倫敦開會，具馬拉松選手水準。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 論文數量不多，但涵蓋可計算性、密碼分析、AI 與形態發生。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 研究橫跨數理邏輯、密碼破解、早期電腦設計、人工智慧與生物形態發生。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) Bletchley Park 期間領導 Hut 8 團隊，理論工作則多半獨力完成。 |

### 5. 林納斯·托瓦茲（Linus Torvalds）

`linus-torvalds` · 程式／軟體工程師 · 20–21 世紀 · 男 · 歐洲（芬蘭） · 在世

**軼事**：工具授權沒了，就自己動手寫出 Git（[出處](https://en.wikipedia.org/wiki/Git)：BitKeeper 免費授權取消後，他在 2005 年 4 月開始寫 Git，4 月 8 日出現第一個 commit。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) Linux 核心以固定節奏發布，每個版本先開合併窗口再進入候選版。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 創造並長年維護 Linux 核心，也寫出 Git。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) 核心每個版本都經過多輪候選版（rc）修正才發布。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 主要投入作業系統核心與版本控制兩個領域。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 透過 Linux kernel mailing list 與全球開發者協作。 |

### 6. 高德納（Donald Knuth）

`donald-knuth` · 程式／電腦科學家 · 20–21 世紀 · 男 · 北美（美國） · 在世

**軼事**：1990 年起不用 email，好專心寫書（[出處](https://www-cs-faculty.stanford.edu/~knuth/email.html)：他說自己的工作需要長時間專注，所以停用 email。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 《電腦程式設計藝術》自 1962 年起持續撰寫數十年。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 著有多冊《電腦程式設計藝術》，並開發 TeX 與 METAFONT。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Knuth_reward_check) 書中每找到一個錯誤，就寄出親自設計的獎金支票。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 橫跨演算法分析、數位排版，也是管風琴演奏者。 |
| collab（協作） | 1 | 高 | [1](https://www-cs-faculty.stanford.edu/~knuth/email.html) 他自 1990 年起不使用電子郵件，以保留長時間專注。 |

### 7. 松本行弘（Yukihiro Matsumoto）

`yukihiro-matsumoto` · 程式／程式語言設計者 · 20–21 世紀 · 男 · 東亞（日本） · 在世

**軼事**：設計 Ruby 時，把寫程式的人開不開心放在第一位（[出處](https://en.wikipedia.org/wiki/Ruby_(programming_language))：他說 Ruby 的主要目的是讓程式設計師有生產力、享受寫程式、感到快樂。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 設計 Ruby，之後又做了 mruby 與 Streem。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 自 1995 年公開後持續演進，至今仍定期發布新版。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 工作重心長期放在程式語言設計。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 由他與社群的核心提交者共同維護。 |

### 8. 提姆·柏內茲-李（Tim Berners-Lee）

`tim-berners-lee` · 程式／電腦科學家 · 20–21 世紀 · 男 · 歐洲（英國） · 在世

**軼事**：花兩個月，在 1990 年聖誕節前做出第一個瀏覽器（[出處](https://en.wikipedia.org/wiki/WorldWideWeb)：他表示第一版在 1990 年 12 月 25 日前完成，開發約兩個月。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/WorldWideWeb) 第一個網頁瀏覽器在約兩個月的開發後、1990 年聖誕節前完成。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tim_Berners-Lee) 做出第一個網頁瀏覽器與伺服器，之後主要投入標準工作。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tim_Berners-Lee) 從軟體開發延伸到網路標準、資料主權與教育。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Tim_Berners-Lee) 創辦 W3C，以委員會方式推動網路標準。 |

### 9. 宮本茂（Shigeru Miyamoto）

`shigeru-miyamoto` · 程式／遊戲設計師 · 20–21 世紀 · 男 · 東亞（日本） · 在世

**軼事**：把童年探索山林洞穴的經驗，做成遊戲（[出處](https://en.wikipedia.org/wiki/Shigeru_Miyamoto)：小時候在京都郊外探索田野與洞穴，啟發了《薩爾達》的探索感。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 主導或製作《瑪利歐》《薩爾達傳說》等多個系列。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以反覆試玩調整手感聞名；坊間「延期的遊戲終究會變好」一語常被誤傳為他所說，未採用。<br>**低信心說明**：反覆試玩的說法來自多篇訪談轉述，未找到一手來源，信心低。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 把園藝、養狗、健身等生活興趣轉成遊戲點子。<br>[2](https://en.wikipedia.org/wiki/Wii_Fit) 全家開始健身並記錄體重，成了 Wii Fit 的起點。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以製作人身分帶領任天堂多個開發團隊。 |

### 10. 瑪麗·居禮（Marie Curie）

`marie-curie` · 科學／物理學家／化學家 · 19–20 世紀 · 女 · 歐洲（波蘭／法國） · 已故

**軼事**：在改裝的解剖棚屋裡，處理數噸礦石找新元素（[出處](https://en.wikipedia.org/wiki/Marie_Curie)：居禮夫婦沒有正式實驗室，研究多在 ESPCI 旁改裝的棚屋進行。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：常被引述「夜裡回棚屋看鐳發光」，但出自其回憶錄的轉述，未查到可直接引用的來源，取中間值。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 為了提煉極微量的新元素，必須長年處理數噸礦石。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 兩度獲得諾貝爾獎，發表大量放射性研究。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 反覆分離、提煉瀝青鈾礦，才取得鐳與釙。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 橫跨物理與化學，一戰時還推動行動 X 光車。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 與丈夫 Pierre Curie 共同研究、聯名發表。 |

### 11. 吳健雄（Chien-Shiung Wu）

`chien-shiung-wu` · 科學／物理學家 · 20 世紀 · 女 · 東亞（中國／美國） · 已故

**軼事**：為了極低溫實驗，到國家標準局借設備合作（[出處](https://en.wikipedia.org/wiki/Chien-Shiung_Wu)：宇稱實驗需要低溫設備與液態氣體專長，她到國家標準局進行。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 參與曼哈頓計畫，並在 β 衰變領域發表大量實驗。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 以精密實驗著稱；宇稱實驗需在極低溫下反覆校準。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 專注實驗核物理。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 宇稱實驗與國家標準局的低溫團隊合作完成。 |

### 12. 屠呦呦（Tu Youyou）

`tu-youyou` · 科學／藥學家 · 20–21 世紀 · 女 · 東亞（中國） · 在世

**軼事**：從一部古籍的記載，改用低溫萃取青蒿（[出處](https://en.wikipedia.org/wiki/Tu_Youyou)：她說受到東晉葛洪著作的啟發，改用低溫萃取。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 主要成果集中在青蒿素與其衍生物。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 先前以熱水萃取無效，她改用低溫萃取才分離出有效成分。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 結合中醫古籍與現代藥物化學。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 在國家「523 任務」的研究團隊中工作。<br>[2](https://www.nobelprize.org/prizes/medicine/2015/tu/facts/) 諾貝爾獎官方頁面列出她的得獎貢獻。 |

### 13. 羅莎琳·富蘭克林（Rosalind Franklin）

`rosalind-franklin` · 科學／化學家 · 20 世紀 · 女 · 歐洲（英國） · 已故

**軼事**：從煤炭、DNA 到病毒，都用 X 光繞射追根究柢（[出處](https://en.wikipedia.org/wiki/Rosalind_Franklin)：她以 X 光晶體學研究煤、DNA 與病毒的結構。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 研究依序從煤、DNA 到病毒，各自持續數年。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 37 歲過世，留下煤、DNA 與病毒結構的論文。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 以細緻、反覆的 X 光繞射實驗取得 Photo 51 等影像。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 研究對象跨煤炭、DNA 與菸草鑲嵌病毒。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 與學生 Raymond Gosling 合作，與 Maurice Wilkins 關係緊張。 |

### 14. 凱瑟琳·強森（Katherine Johnson）

`katherine-johnson` · 科學／數學家 · 20 世紀 · 女 · 北美（美國） · 已故

**軼事**：葛倫升空前，指名要她親手驗算電腦的軌道（[出處](https://en.wikipedia.org/wiki/Katherine_Johnson)：John Glenn 要求她親自覆核電子計算機算出的軌道數字。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 計算水星、阿波羅等多次任務的軌道。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 電子計算機上線後，仍被指派親手覆核電腦算出的軌道。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 專注軌道力學計算。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 身為 NACA／NASA「人工計算員」團隊的一員，後參與任務簡報。 |

### 15. 愛因斯坦（Albert Einstein）

`albert-einstein` · 科學／物理學家 · 20 世紀 · 男 · 歐洲（德國／美國） · 已故

**軼事**：在專利局上班的同一年，發表四篇關鍵論文（[出處](https://en.wikipedia.org/wiki/Annus_mirabilis_papers)：1905 年他在伯恩專利局任職時寫出奇蹟年論文。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：坊間「每天睡十小時」的說法來源不一，未採用，取中間值。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Annus_mirabilis_papers) 1905 年一年內發表四篇改變物理學的論文。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 一生發表數百篇論文。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 廣義相對論從 1907 年起反覆修正，到 1915 年才完成。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 以理論物理為主，兼及統計力學、量子論與科普寫作。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 與同學 Marcel Grossmann 合作處理廣義相對論的數學。 |

### 16. 達爾文（Charles Darwin）

`charles-darwin` · 科學／博物學家 · 19 世紀 · 男 · 歐洲（英國） · 已故

**軼事**：每天沿自己闢的「沙徑」散步思考（[出處](https://en.wikipedia.org/wiki/Down_House)：沙徑（Sandwalk）被稱為達爾文的「思考小徑」。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Down_House) 在唐恩小築以規律的白天作息工作，固定到「沙徑」散步思考。 |
| burst（爆發） | 1 | 高 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 從 1838 年想到天擇，到 1859 年才出版《物種起源》。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 出版多部專書，並留下大量通信。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 《物種起源》前五版的用字都持續修訂。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 研究地質、藤壺、蘭花、蚯蚓與演化。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 仰賴龐大的通信網絡蒐集證據。 |

### 17. 拉馬努金（Srinivasa Ramanujan）

`srinivasa-ramanujan` · 科學／數學家 · 20 世紀 · 男 · 南亞（印度） · 已故

**軼事**：筆記本寫下近 3,900 條結果，多半不附證明（[出處](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan)：他獨立整理近 3,900 個結果，主要是恆等式與方程式。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 短短一生在筆記本裡獨立寫下大量結果。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 一生獨立整理出近 3,900 個結果。 |
| iterate（反覆修改） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 常直接寫下結果而不附證明，許多由後人證明。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 專注於數論、級數與連分數。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 在劍橋與 G. H. Hardy 密切合作。 |

### 18. 尼古拉·特斯拉（Nikola Tesla）

`nikola-tesla` · 科學／發明家 · 19–20 世紀 · 男 · 歐洲（塞爾維亞裔美國人） · 已故

**軼事**：曾整夜修好輪船的發電機，隔天直接上班（[出處](https://en.wikipedia.org/wiki/Nikola_Tesla)：他徹夜修理 SS Oregon 號的發電機，清晨遇到愛迪生與 Batchelor。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Nikola_Tesla) 曾整夜修理 SS Oregon 號的發電機，被愛迪生調侃徹夜未歸。 |
| burst（爆發） | 4 | 低 | **低信心說明**：缺少產出節奏的可靠紀錄，依其實驗計畫時程推估。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Nikola_Tesla) 持有大量專利，涵蓋交流電、無線電與照明。 |
| iterate（反覆修改） | 2 | 低 | [1](https://en.wikipedia.org/wiki/Nikola_Tesla) 自傳中稱先在腦中構思到完整才動手。<br>**低信心說明**：此說出自其自傳，屬自述，信心低。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Nikola_Tesla) 研究交流電、無線傳輸、X 光與振盪器。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Nikola_Tesla) 多半獨自在自己的實驗室工作。 |

### 19. 珍古德（Jane Goodall）

`jane-goodall` · 科學／靈長類學家 · 20–21 世紀 · 女 · 歐洲（英國） · 已故

**軼事**：在岡貝觀察黑猩猩，一看就是數十年（[出處](https://en.wikipedia.org/wiki/Jane_Goodall)：她自 1960 年開始岡貝研究，回憶錄名為《與黑猩猩的三十年》。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 2 | 低 | **低信心說明**：野外觀察依動物作息在白天進行，屬推論，信心低。 |
| burst（爆發） | 1 | 高 | [1](https://en.wikipedia.org/wiki/Jane_Goodall) 1960 年起在坦尚尼亞岡貝長期觀察黑猩猩。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Jane_Goodall) 出版多部研究著作與科普書。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Jane_Goodall) 從田野研究延伸到保育、教育與寫作。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Jane_Goodall) 在 Louis Leakey 指導下開始研究，之後成立研究所與保育組織。 |

### 20. 莫札特（Wolfgang Amadeus Mozart）

`wolfgang-amadeus-mozart` · 音樂／作曲家 · 18 世紀 · 男 · 歐洲（奧地利） · 已故

**軼事**：35 年的人生，寫下六百多部作品（[出處](https://en.wikipedia.org/wiki/List_of_compositions_by_Wolfgang_Amadeus_Mozart)：Köchel 目錄收錄他六百多部作品。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 低 | **低信心說明**：常被引述他給父親的信描述寫到深夜，但未查到可直接引用的一手來源。《唐喬望尼》序曲「首演前一夜寫成」屬軼聞，未採用。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 晚年短時間內寫出最後三部交響曲等大量名作。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/List_of_compositions_by_Wolfgang_Amadeus_Mozart) 35 歲過世前留下六百多部作品。 |
| iterate（反覆修改） | 2 | 低 | **低信心說明**：「從不修改」屬常見誤傳；草稿存在，但修改程度難以量化，信心低。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 歌劇、交響曲、協奏曲、室內樂各類型都寫。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 與劇作家 Da Ponte 合作多部歌劇。 |

### 21. 巴哈（Johann Sebastian Bach）

`johann-sebastian-bach` · 音樂／作曲家 · 18 世紀 · 男 · 歐洲（德國） · 已故

**軼事**：在萊比錫，幾乎每個主日都要交出新清唱劇（[出處](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach)：萊比錫教會在主日與節日都需要清唱劇。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 1 | 高 | [1](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach) 萊比錫教會每個主日與節日都需要新的清唱劇。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach) BWV 目錄收錄上千首作品。 |
| iterate（反覆修改） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach) 常改編、重用自己的舊作。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach) 以教會音樂與鍵盤音樂為核心。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Johann_Sebastian_Bach) 帶領合唱團與學生演出，家族也多是音樂家。 |

### 22. 貝多芬（Ludwig van Beethoven）

`ludwig-van-beethoven` · 音樂／作曲家 · 18–19 世紀 · 男 · 歐洲（德國） · 已故

**軼事**：在草稿上反覆琢磨，連耳聾都寫在草稿邊（[出處](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven)：他曾在草稿上寫下：別再把耳聾當祕密，即使在藝術裡。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：「黎明即起」的作息出自傳記作者 Schindler 的轉述，可靠性有爭議，取中間值。 |
| burst（爆發） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 作品產量隨健康與聽力起伏，有明顯的高產與低產期。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 交響曲九首，作品數量少於莫札特與巴哈。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 在草稿上反覆修改主題，留下大量手稿。<br>[2](https://en.wikipedia.org/wiki/Beethoven%27s_musical_style) 作品風格以動機發展與反覆琢磨聞名。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 專注器樂與少量聲樂作品。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 失聰後與人以「談話簿」溝通，多半獨自作曲。 |

### 23. 克拉拉·舒曼（Clara Schumann）

`clara-schumann` · 音樂／鋼琴家／作曲家 · 19 世紀 · 女 · 歐洲（德國） · 已故

**軼事**：演奏生涯長達 61 年，同時養育八個孩子（[出處](https://en.wikipedia.org/wiki/Clara_Schumann)：她與羅伯特·舒曼育有八名子女，演奏生涯長達 61 年。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 演奏生涯長達 61 年。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 舉辦大量巡迴演奏，也有作曲與教學作品。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 身兼鋼琴家、作曲家、教師，並編輯羅伯特·舒曼的作品。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 與羅伯特·舒曼、布拉姆斯關係密切，共同推廣作品。 |

### 24. 賀德佳（Hildegard of Bingen）

`hildegard-of-bingen` · 音樂／作曲家／修女 · 12 世紀 · 女 · 歐洲（德國） · 已故

**軼事**：還自創了一套語言 Lingua Ignota（[出處](https://en.wikipedia.org/wiki/Hildegard_of_Bingen)：她以發明人工語言 Lingua Ignota 聞名。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：12 世紀資料有限，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hildegard_of_Bingen) 留下聖歌、神學、醫學與自然史著作。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Hildegard_of_Bingen) 興趣涵蓋神祕神學、醫學、植物學與音樂。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Hildegard_of_Bingen) 修道院中由秘書協助記錄她的異象與著作。 |

### 25. 坂本龍一（Ryuichi Sakamoto）

`ryuichi-sakamoto` · 音樂／作曲家 · 20–21 世紀 · 男 · 東亞（日本） · 已故

**軼事**：最後一張專輯獨自完成，每首曲名都是日期（[出處](https://en.wikipedia.org/wiki/12_(Ryuichi_Sakamoto_album))：最後一張個人專輯《12》全由他以鋼琴與合成器獨自完成，曲名都是日期。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 個人專輯、電影配樂與合作作品眾多。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 橫跨電子音樂、電影配樂、古典鋼琴，也演出電影。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 與 YMO 及大量藝術家合作。 |

### 26. 村上春樹（Haruki Murakami）

`haruki-murakami` · 文學／小說家 · 20–21 世紀 · 男 · 東亞（日本） · 在世

**軼事**：清晨四點起床，寫五六小時，下午去跑步（[出處](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami)：寫長篇時四點起床工作五到六小時，下午跑步或游泳。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫長篇時清晨四點起床，工作五到六小時。 |
| burst（爆發） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 每天重複同樣的作息，把規律當成必要條件。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 長篇、短篇、隨筆與翻譯作品眾多。 |
| iterate（反覆修改） | 4 | 低 | **低信心說明**：訪談提到會改寫多次，但未查到可逐字引用的段落，信心低。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 除了小說也翻譯英文小說、寫非虛構與跑步隨筆。 |
| collab（協作） | 1 | 中 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫作是獨自的工作，日常以跑步維持體力。 |

### 27. 阿嘉莎·克莉絲蒂（Agatha Christie）

`agatha-christie` · 文學／小說家 · 20 世紀 · 女 · 歐洲（英國） · 已故

**軼事**：每年一本，被做成「聖誕節的克莉絲蒂」（[出處](https://en.wikipedia.org/wiki/Agatha_Christie)：HarperCollins 以「A Christie for Christmas」行銷她的新書。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Agatha_Christie) 出版社長年以「聖誕節的克莉絲蒂」為行銷，約每年一本。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Agatha_Christie) 寫出 66 部推理小說與 14 部短篇集。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Agatha_Christie) 除了推理，也寫劇本，並以筆名寫愛情小說。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Agatha_Christie) 作品幾乎都獨立完成。 |

### 28. 維吉尼亞·吳爾芙（Virginia Woolf）

`virginia-woolf` · 文學／小說家 · 20 世紀 · 女 · 歐洲（英國） · 已故

**軼事**：和丈夫在家用手動印刷機印書，創辦出版社（[出處](https://en.wikipedia.org/wiki/Hogarth_Press)：夫妻 1917 年買下手動印刷機，在家手工印書。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 小說、散文、評論，加上多年的日記與書信。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 從少女時期就寫日記，把片段與速寫累積成作品。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 小說家、評論家，也經營出版社。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Hogarth_Press) 與丈夫 Leonard 共同經營霍加斯出版社。 |

### 29. 童妮·摩里森（Toni Morrison）

`toni-morrison` · 文學／小說家 · 20–21 世紀 · 女 · 北美（美國） · 已故

**軼事**：天還沒亮就起床，看著光線出現開始寫（[出處](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison)：她說習慣在天亮前起床，迎著光寫作。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison) 習慣天亮前起床，看著光線出現時開始寫。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 11 部長篇小說，另有評論與童書。 |
| iterate（反覆修改） | 5 | 中 | [1](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison) 訪談中談到大量改寫。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 小說家、Random House 編輯與大學教授。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 身為編輯，協助其他作家出版。 |

### 30. 卡夫卡（Franz Kafka）

`franz-kafka` · 文學／小說家 · 20 世紀 · 男 · 歐洲（奧匈帝國（布拉格）） · 已故

**軼事**：一個晚上一口氣寫完〈判決〉（[出處](https://en.wikipedia.org/wiki/Franz_Kafka)：他只用一個晚上就寫完〈判決〉。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 白天在保險公司上班，寫作只能利用下班後的時間。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 〈判決〉一夜寫成，之後進入高產期。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 生前發表的作品不多，多數長篇未完成。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 許多作品未完成，臨終要求友人燒毀手稿。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 專注於小說與短篇。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 寫作獨自進行，靠友人 Max Brod 整理出版。 |

### 31. 巴爾扎克（Honoré de Balzac）

`honore-de-balzac` · 文學／小說家 · 19 世紀 · 男 · 歐洲（法國） · 已故

**軼事**：午夜起床，靠黑咖啡一路寫到隔天（[出處](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac)：他午夜起床寫作，靠無數杯黑咖啡撐著。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 傍晚睡到午夜，起床後寫上好幾個小時。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 常連續寫作 15 小時以上，自稱曾 48 小時只休息 3 小時。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 《人間喜劇》收錄近百部小說與故事。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 執著修改，把印刷校樣改得密密麻麻。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 以小說為主。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 寫作完全獨立進行。 |

### 32. 紫式部（Murasaki Shikibu）

`murasaki-shikibu` · 文學／作家 · 11 世紀 · 女 · 東亞（日本） · 已故

**軼事**：一邊當宮中女官，一邊寫《源氏物語》（[出處](https://en.wikipedia.org/wiki/Murasaki_Shikibu)：她是平安時代宮廷的女官，以《源氏物語》聞名。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：平安時代資料有限，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Murasaki_Shikibu) 《源氏物語》長達 54 帖，另有日記與和歌集。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Murasaki_Shikibu) 小說、日記與詩歌兼備。 |
| collab（協作） | 3 | 低 | **低信心說明**：宮中作品在女官間傳閱，但缺少協作的直接證據，取中間值 3。 |

### 33. 三毛（Sanmao）

`sanmao` · 文學／作家 · 20 世紀 · 女 · 東亞（臺灣） · 已故

**軼事**：把撒哈拉沙漠的日常生活，寫成一篇篇散文（[出處](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6))：1974 年起以撒哈拉沙漠的日常為題材發表作品。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：常被說是夜間寫作，但未查到可靠出處，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6)) 1976 年起陸續出版《撒哈拉的故事》等散文集。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 4 | 中 | [1](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6)) 散文、有聲書，也編寫電影《滾滾紅塵》劇本。 |
| collab（協作） | 2 | 低 | **低信心說明**：以個人散文為主，劇本有合作，屬推論。 |

### 34. 波赫士（Jorge Luis Borges）

`jorge-luis-borges` · 文學／作家 · 20 世紀 · 男 · 拉丁美洲（阿根廷） · 已故

**軼事**：和好友共用一個筆名，合寫推理小說（[出處](https://en.wikipedia.org/wiki/Jorge_Luis_Borges)：他與 Bioy Casares 合寫多部作品，部分以筆名 H. Bustos Domecq 發表，包括戲仿推理系列。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 以短篇、詩與散文為主，篇幅精簡。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 作家、譯者、圖書館館長，也長期替雜誌撰稿。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 與 Adolfo Bioy Casares 長期合寫，並共用筆名。 |

### 35. 達文西（Leonardo da Vinci）

`leonardo-da-vinci` · 藝術／藝術家／發明家 · 15–16 世紀 · 男 · 歐洲（義大利） · 已故

**軼事**：一幅《蒙娜麗莎》，可能斷斷續續畫了十多年（[出處](https://en.wikipedia.org/wiki/Mona_Lisa)：畫作年代標為約 1503–1506，可能延續到約 1517 年。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 同時進行許多計畫，留下大量未完成的作品。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 傳世的主要畫作不到 25 件，但筆記數量龐大。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Mona_Lisa) 《蒙娜麗莎》約 1503 年動筆，可能一直畫到 1517 年。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 筆記橫跨解剖、天文、植物、地圖與工程。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 經營工作坊，有學徒協助。 |

### 36. 梵谷（Vincent van Gogh）

`vincent-van-gogh` · 藝術／畫家 · 19 世紀 · 男 · 歐洲（荷蘭） · 已故

**軼事**：最後兩年畫出大半作品，一生約 2,100 件（[出處](https://en.wikipedia.org/wiki/Vincent_van_Gogh)：約 2,100 件作品中，大部分完成於最後兩年。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：畫過星夜與夜間咖啡館，但沒有夜間工作比例的可靠紀錄，取中間值。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 大部分作品都在生命最後兩年完成。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 十年多一點創作約 2,100 件作品。 |
| iterate（反覆修改） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 同一題材常畫成系列，例如向日葵與麥田。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 專注繪畫。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 與弟弟 Theo 長年通信，曾與高更短暫同住作畫。 |

### 37. 葛飾北齋（Katsushika Hokusai）

`katsushika-hokusai` · 藝術／浮世繪畫家 · 18–19 世紀 · 男 · 東亞（日本） · 已故

**軼事**：一生用過至少三十個畫號，畫風跟著變（[出處](https://en.wikipedia.org/wiki/Hokusai)：北齋一生至少用過三十個名號，數量冠於同時代畫家。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Hokusai) 一生作品數以萬計，包括《富嶽三十六景》。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 畫風多次轉變，每個時期都換用新的畫號。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 版畫、繪本、肉筆畫與畫譜都有涉獵。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 與出版商合作版畫系列，女兒應為也協助作畫。 |

### 38. 喬治亞·歐姬芙（Georgia O'Keeffe）

`georgia-okeeffe` · 藝術／畫家 · 20 世紀 · 女 · 北美（美國） · 已故

**軼事**：同一個主題，常連畫成一整個系列（[出處](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe)：她的作品常以系列呈現，例如日出系列與炭筆抽象系列。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 創作生涯長達數十年，持續產出。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 留下大量花卉、風景與抽象作品。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 同一主題常畫成系列，例如日出系列與炭筆抽象。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 專注繪畫。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 與攝影家 Stieglitz 合作展出，創作則獨立。 |

### 39. 草間彌生（Yayoi Kusama）

`yayoi-kusama` · 藝術／藝術家 · 20–21 世紀 · 女 · 東亞（日本） · 已故

**軼事**：長住醫院，把創作當成每天面對病的方法（[出處](https://en.wikipedia.org/wiki/Yayoi_Kusama)：她自 1977 年起自願住在東京的精神病院，稱藝術是她主要的因應方式。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 自 1977 年起長住醫院，持續在附近工作室穩定創作。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 作品數量龐大，涵蓋繪畫、雕塑與裝置。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 以圓點與「無限網」反覆重複的圖案聞名。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 繪畫、雕塑、裝置、行為藝術、小說與時尚都有。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 與 Donald Judd、Eva Hesse 共用工作室大樓，晚年由團隊協助。 |

### 40. 朱銘（Ju Ming）

`ju-ming` · 藝術／雕塑家 · 20–21 世紀 · 男 · 東亞（臺灣） · 已故

**軼事**：為了做太極系列，先自己去練太極拳（[出處](https://en.wikipedia.org/wiki/Ju_Ming)：1976 年他依楊英風建議練太極，鍛鍊身心紀律。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 長期創作太極與人間兩大系列，並建朱銘美術館。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 太極、人間系列持續擴充數十年。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 從木雕轉向銅、不鏽鋼與海綿翻銅等材料。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 已成名後仍拜楊英風為師，重新學習。 |

### 41. 林懷民（Lin Hwai-min）

`lin-hwai-min` · 藝術／編舞家 · 20–21 世紀 · 男 · 東亞（臺灣） · 在世

**軼事**：先寫小說成名，才轉身去編舞（[出處](https://en.wikipedia.org/wiki/Lin_Hwai-min)：1969 年小說〈蟬〉廣受年輕讀者歡迎，1973 年創辦雲門。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 3 | 低 | **低信心說明**：缺少產出節奏的直接紀錄，取中間值 3。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 長期擔任雲門駐團編舞家，作品眾多。 |
| iterate（反覆修改） | 3 | 低 | **低信心說明**：缺少修改習慣的直接紀錄，取中間值 3。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 先以小說〈蟬〉成名，後轉向編舞。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 1973 年創辦雲門舞集並擔任藝術總監。 |

### 42. 李安（Ang Lee）

`ang-lee` · 藝術／電影導演 · 20–21 世紀 · 男 · 東亞（臺灣） · 在世

**軼事**：當了六年家庭主夫，在家寫劇本等機會（[出處](https://en.wikipedia.org/wiki/Ang_Lee)：畢業後他在家當了六年家庭主夫，直到拿到新聞局的劇本獎。）

| 特徵 | 分數 | 信心 | 出處／依據 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 低 | **低信心說明**：未見可靠的作息紀錄，取中間值 3。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 長片產量穩定，約數年一部。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 導演十多部長片。 |
| iterate（反覆修改） | 4 | 低 | **低信心說明**：常被形容反覆打磨劇本，但未找到可靠的一手來源，信心低。 |
| breadth（跨領域） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 家庭劇、武俠、西部、科幻與 3D 都拍過。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 與製片兼編劇 James Schamus 長期合作。 |

## 未收錄的候選與原因

| 候選 | 原因 |
| --- | --- |
| 唐鳳 | 曾任數位發展部部長，屬政治人物。 |
| J. K. Rowling | 近年有公共爭議。 |
| 畢卡索 | 私生活與對待伴侶的方式有爭議。 |
| Richard Feynman | 對女性的言行有爭議，改收特斯拉。 |
| 芙烈達·卡蘿 | 政治色彩鮮明（共產黨員），改收歐姬芙。 |
| 金庸 | 曾參與香港基本法起草，帶政治色彩，改收波赫士以補拉丁美洲。 |
| 李遠哲 | 曾公開參與總統選舉表態，帶政治色彩。 |
| 鄧麗君 | 公開的工作習慣資料太少，難以給分。 |
| 非洲、中東、東南亞人選 | 想到的候選（例如 Wangari Maathai、Chinua Achebe）多半帶政治色彩，或工作習慣的出處不足。歡迎 G2 補人。 |

## 研究方法與限制

- 出處以英文維基百科為主，另用 Nobel 官方頁、Knuth 的個人頁與 *Paris Review* 訪談。維基百科是二手來源，我沒有回頭核對它引用的原始書目。
- 核對程度：42 句軼事與其出處，以及生卒年（決定 `living`），都在下載的條目原文中逐條比對過關鍵句。分數的出處摘要是我依條目內容整理的，其中部分逐句比對過，其餘沒有，G2 可以抽查。
- 檢查時排除的誤傳，例如：莫札特「從不修改」、《唐喬望尼》序曲「首演前一夜寫成」、宮本茂「延期的遊戲終究會變好」、愛因斯坦「每天睡十小時」。這些說法都沒有寫進分數或軼事，只記在 notes。
- 特斯拉 iterate 的依據是本人自傳，屬自述，已標低信心。
- 軼事每句不超過 30 字（以字素計），用在卡片理由的後半句。
- 在世者只用公開資料：維基百科、公開訪談、個人網站。

