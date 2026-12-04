# 名人工作習慣側寫：審閱稿（A4b → G2，第二輪）

資料在 `packages/content/data/celebrities.json`，格式契約在 `packages/content/data/celebrities.schema.json`。
每人有六個特徵。有出處的特徵給 1–5 分；找不到可靠出處的特徵給 `null`（信心「未知」），並在 `notes` 說明原因。每人另有一句有出處的工作習慣軼事。內容只描述工作風格，不評價才華，也不放照片或肖像描述。

## 需要人工確認

1. **兩段 Paris Review 引文**：村上春樹（清晨四點起床）與童妮·摩里森（天亮前起床）的 `night` 分數與軼事都引用 *Paris Review* 訪談，該站擋自動請求（HTTP 403），我無法核對原文，請人工打開確認。
2. **只有三個已知特徵的人**：共 11 人（艾倫·圖靈、瑪麗安·米爾札哈尼、坂本龍一、莉亞·莎隆加、紫式部、三毛、波赫士、納吉布·馬哈福茲、凱瑟琳·曼斯菲爾、林懷民、艾爾·安納崔）。依目前的配對規則，他們會變成熱門配對：前 10 名中有 10 人屬於這一組，見〈分布風險〉。請決定要接受、補研究，還是改用〈分布風險〉裡的替代算法。
3. **坂本龍一與林懷民分數完全相同**（`— — 4 — 4 5`）。依 id 排序打破同分後，林懷民（lin-…）永遠排在坂本龍一（ryuichi-…）前面，坂本龍一在模擬中從未拿到第一名，只會出現在三張卡的後兩張。如果要改，需要替其中一人補到有出處的新特徵。
4. **Andrew Tridgell 與 BitKeeper**：他在 2005 年對 BitKeeper 協定做逆向工程，導致 BitKeeper 取消 Linux 社群的免費授權。這是技術社群內的爭議，不是公共爭議，我判斷可以收錄，請確認。
5. **Naguib Mahfouz**：他的小說《Children of Gebelawi》曾引發宗教爭議，他本人在 1994 年遇刺。他是受害者，不是爭議人物，我判斷可以收錄，請確認。
6. **分數摘要抽查**：42 句軼事、新加入 6 人的所有分數、以及第二輪所有 `night` 分數，都在下載的原文中比對過關鍵句。第一輪留下的其他分數摘要只抽查過一部分。

## 第二輪變更

### 深夜（night）重新研究

逐人查了 Mason Currey《Daily Rituals》系列的公開摘錄、傳記、書信與訪談。現在 13 人有出處，29 人標為未知。第一輪那 34 個預設 3 分已全部移除。

| 人物 | night | 信心 | 依據 |
| --- | ---: | --- | --- |
| 達爾文 | 1 | 高 | 兒子 Francis 記錄：早上 8 點到 9 點半在書房工作，他認為這是最好的工作時段。 |
| 貝多芬 | 1 | 中 | 黎明即起，馬上開始工作；午餐後散步度過大半個下午。 |
| 村上春樹 | 1 | 高 | 寫長篇時清晨四點起床，工作五到六小時。 |
| 維吉尼亞·吳爾芙 | 1 | 中 | 在 Monk's House 每天早餐後就構思場景，在花園的寫作小屋寫作。 |
| 童妮·摩里森 | 1 | 高 | 習慣天亮前起床，看著光線出現時開始寫。 |
| 喬治亞·歐姬芙 | 1 | 中 | 1966 年受訪時說喜歡黎明起床，認為早上是最好的時間。 |
| 達文西 | 2 | 低 | Bandello 記述他畫《最後的晚餐》時，有時從日出畫到日落不休息。 |
| 莫札特 | 3 | 中 | 1782 年給姊姊的信：早上 6 點起床作曲到 9 點，晚上常寫到凌晨 1 點。 |
| 葛麗絲·霍普 | 4 | 低 | 她和助手常需全天 24 小時輪流操作、監看 Mark I。 |
| 瑪格麗特·漢彌爾頓 | 4 | 中 | 她常在晚上與週末帶著女兒到實驗室工作。 |
| 吳健雄 | 4 | 中 | 研究生時就常在實驗室待到凌晨，這個名聲跟了她整個職涯。 |
| 卡夫卡 | 5 | 中 | 早上 8 點到下午 6 點的工作讓他很難專心寫作；〈判決〉在一夜之間寫成。 |
| 巴爾扎克 | 5 | 高 | 傍晚睡到午夜，起床後寫上好幾個小時。 |

值得一提的未知：瑪麗·居禮（「夜裡回棚屋看鐳發光」只見二手轉述，Project Gutenberg 版《Pierre Curie》中找不到）、愛因斯坦（只有白天往返研究院的記載）、高德納（只知道每天下午 1–4 點午睡）、草間彌生（「每天 9 點到 6 點」只見於無法存取的二手報導）、馬哈福茲（Paris Review 據說提到他退休前在夜裡寫作，但無法核對）。

### 其他特徵：有出處，否則未知

第一輪中，所有「低信心而且沒有出處」的分數都改成 `null`，原本的推論寫進 `notes`。補到出處、改為有分數的有兩項：三毛的 `burst`（1976–77 年連出四本書）與紫式部的 `burst`（《源氏物語》約寫了十二年）。現在每個非 null 分數都至少有一個出處，schema 與測試都會檢查。

### 地區調整：移除與新增

| 移除 | 原因 | 新增（領域、地區） |
| --- | --- | --- |
| 提姆·柏內茲-李 | 工作時段、修改習慣都查不到出處，分數多半靠預設值。 | Andrew Tridgell（程式、大洋洲／澳洲） |
| 尼古拉·特斯拉 | 作息與修改習慣多出自本人自傳的自述，可靠性低。 | Maryam Mirzakhani（科學、中東／伊朗） |
| 珍古德 | 工作時段只能推論；騰出科學名額。 | （科學名額由 Mirzakhani 補上，見上一列） |
| 賀德佳 | 12 世紀資料有限，六項中三項只能取預設值。 | Lea Salonga（音樂、東南亞／菲律賓） |
| 巴哈 | 歐洲作曲家已有莫札特與貝多芬。 | El Anatsui（藝術、非洲／迦納） |
| 阿嘉莎·克莉絲蒂 | 歐洲文學名額偏多。 | Naguib Mahfouz（文學、非洲／埃及）、Katherine Mansfield（文學、大洋洲／紐西蘭） |

移除 6 人（歐洲 6），新增 6 人（非洲 2、中東 1、東南亞 1、大洋洲 2），總數仍是 42。女性移除 3 人（珍古德、賀德佳、克莉絲蒂），新增 3 人（Mirzakhani、Salonga、Mansfield），仍是 18 人。

### 其他

- **同分**：霍普與宮本茂重新評分後已不再相同；坂本龍一與林懷民仍相同。同分改用 id 升冪排序打破，模擬也照這個規則跑，不再隨機。
- **漢彌爾頓與草間彌生**：依目前的維基百科，兩人分別在 2026 年 9 月與 8 月過世，`living` 為 `false`。卡片只顯示領域與年代。我檢查過兩人的軼事與 notes，沒有任何文字以「還在世」為前提；草間彌生的軼事改為「自願長住醫院，每天走到附近的工作室創作」，出處摘要寫明「直到過世」。
- **林懷民的軼事**：從生涯事實（先寫小說）改成工作習慣：「送每位舞者一本書，在排練空檔一起讀書討論」。

## 配對規則（給 B3 實作）

1. **標準化**：每個特徵 j 只用非 null 的分數計算 μ_j、σ_j（上線時改用參考母體），z_c,j = (x_c,j − μ_j) / σ_j；null 保持 null。
2. **相似度**：K 是名人 c 有分數的特徵集合。sim(u, c) = Σ_{j∈K} z_u,j · z_c,j ／ (‖z_u,K‖ · ‖z_c,K‖)。使用者向量的長度也只算 K 裡的特徵；null 特徵在分子與分母都不出現。
3. **同分**：sim 完全相同時依 `id` 升冪排序（字串比較）。
4. **理由**：卡片理由取 z_u,j × z_c,j 最大的兩個 j，只在 K 裡挑；名人已知特徵不足兩個時（目前沒有這種人，最少是三個），只用一個。
5. **分母為 0**：使用者在 K 上全部是 0 時 sim 記為 0。

## 分布風險

### 方法

- 使用者：10,000 人，六個特徵的 z-score 各自獨立，服從標準常態分布。
- 名人：用 42 人已知分數的平均與標準差做 z-score。
- 配對：依上面的規則，top-1 是第一名，top-3 是卡片上的三張。
- 重跑：`node packages/content/scripts/simulate-matches.ts [users=10000] [seed=42] [null-aware|mean-impute]`。不需要依賴，同一個 seed 輸出相同。

### 結果：契約算法（null-aware）

```text
users=10000 seed=42 mode=null-aware celebrities=42
trait mean: night=2.54 burst=3.00 volume=3.80 iterate=4.25 breadth=3.14 collab=3.47
trait std:  night=1.60 burst=1.39 volume=0.87 iterate=0.83 breadth=1.06 collab=1.25
known scores per trait: night=13 burst=25 volume=40 iterate=28 breadth=42 collab=38
uniform share would be 2.4%

| rank | id | name | known traits | top-1 share | top-3 share |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | katherine-mansfield | 凱瑟琳·曼斯菲爾 | 3 | 7.5% | 15.0% |
| 2 | alan-turing | 艾倫·圖靈 | 3 | 7.1% | 13.5% |
| 3 | naguib-mahfouz | 納吉布·馬哈福茲 | 3 | 6.7% | 12.5% |
| 4 | maryam-mirzakhani | 瑪麗安·米爾札哈尼 | 3 | 6.0% | 14.7% |
| 5 | sanmao | 三毛 | 3 | 5.6% | 12.6% |
| 6 | murasaki-shikibu | 紫式部 | 3 | 5.4% | 11.7% |
| 7 | jorge-luis-borges | 波赫士 | 3 | 5.0% | 12.2% |
| 8 | lin-hwai-min | 林懷民 | 3 | 4.6% | 10.5% |
| 9 | lea-salonga | 莉亞·莎隆加 | 3 | 4.0% | 8.4% |
| 10 | el-anatsui | 艾爾·安納崔 | 3 | 3.9% | 11.2% |
| 11 | ju-ming | 朱銘 | 4 | 3.5% | 10.4% |
| 12 | tu-youyou | 屠呦呦 | 4 | 3.4% | 8.1% |
| 13 | chien-shiung-wu | 吳健雄 | 5 | 2.7% | 6.4% |
| 14 | srinivasa-ramanujan | 拉馬努金 | 5 | 2.5% | 5.3% |
| 15 | wolfgang-amadeus-mozart | 莫札特 | 5 | 2.4% | 6.2% |
| 16 | katsushika-hokusai | 葛飾北齋 | 4 | 2.3% | 8.0% |
| 17 | clara-schumann | 克拉拉·舒曼 | 4 | 2.1% | 6.0% |
| 18 | albert-einstein | 愛因斯坦 | 5 | 2.1% | 6.0% |
| 19 | toni-morrison | 童妮·摩里森 | 5 | 1.9% | 6.2% |
| 20 | yukihiro-matsumoto | 松本行弘 | 4 | 1.8% | 9.1% |
| 21 | donald-knuth | 高德納 | 5 | 1.8% | 7.2% |
| 22 | rosalind-franklin | 羅莎琳·富蘭克林 | 5 | 1.6% | 5.7% |
| 23 | vincent-van-gogh | 梵谷 | 5 | 1.4% | 6.4% |
| 24 | honore-de-balzac | 巴爾扎克 | 6 | 1.4% | 5.0% |
| 25 | linus-torvalds | 林納斯·托瓦茲 | 5 | 1.3% | 4.8% |
| 26 | haruki-murakami | 村上春樹 | 5 | 1.2% | 6.7% |
| 27 | ang-lee | 李安 | 4 | 1.2% | 5.5% |
| 28 | franz-kafka | 卡夫卡 | 6 | 1.1% | 4.8% |
| 29 | ludwig-van-beethoven | 貝多芬 | 6 | 1.1% | 4.5% |
| 30 | georgia-okeeffe | 喬治亞·歐姬芙 | 6 | 1.1% | 3.8% |
| 31 | margaret-hamilton | 瑪格麗特·漢彌爾頓 | 6 | 1.1% | 4.1% |
| 32 | ada-lovelace | 愛達·勒芙蕾絲 | 5 | 1.0% | 5.1% |
| 33 | katherine-johnson | 凱瑟琳·強森 | 4 | 1.0% | 8.6% |
| 34 | shigeru-miyamoto | 宮本茂 | 4 | 0.6% | 3.0% |
| 35 | andrew-tridgell | 安德魯·崔吉爾 | 4 | 0.6% | 5.7% |
| 36 | virginia-woolf | 維吉尼亞·吳爾芙 | 5 | 0.5% | 2.8% |
| 37 | grace-hopper | 葛麗絲·霍普 | 5 | 0.4% | 1.7% |
| 38 | leonardo-da-vinci | 達文西 | 6 | 0.3% | 3.3% |
| 39 | marie-curie | 瑪麗·居禮 | 5 | 0.3% | 3.2% |
| 40 | charles-darwin | 達爾文 | 6 | 0.2% | 1.6% |
| 41 | yayoi-kusama | 草間彌生 | 5 | 0.1% | 4.7% |
| 42 | ryuichi-sakamoto | 坂本龍一 | 3 | 0.0% | 7.8% |

top-10 celebrities take 56.0% of top-1 matches
above 15% top-1 share: none
never a top-1 match: ryuichi-sakamoto
identical score vectors: [- - 4 - 4 5] ryuichi-sakamoto = lin-hwai-min
```

- **沒有人超過 15%**：第一名是凱瑟琳·曼斯菲爾，7.5%；均分是 2.4%。
- **前 10 名合計 56.0%**（均分時為 24%），比第一輪的 32% 更集中。前 10 名中有 10 人只有三個已知特徵。
- **原因**：null-aware cosine 只在名人的已知特徵上比較。維度越少，cosine 的分布越分散，越容易出現接近 1 的值，所以資料少的人會搶走第一名。這是演算法本身的性質，與那些人的分數高低無關。
- 反過來，資料完整、分數又集中在平均附近的人很少拿到第一名，例如達爾文、居禮、達文西、草間彌生。

### 對照：未知當作平均（mean-impute）

把 null 當成 z = 0：名人那一項不貢獻分子，使用者那一項仍算進分母。等於把「不知道」解讀成「和平均一樣」。

```text
users=10000 seed=42 mode=mean-impute celebrities=42
trait mean: night=2.54 burst=3.00 volume=3.80 iterate=4.25 breadth=3.14 collab=3.47
trait std:  night=1.60 burst=1.39 volume=0.87 iterate=0.83 breadth=1.06 collab=1.25
known scores per trait: night=13 burst=25 volume=40 iterate=28 breadth=42 collab=38
uniform share would be 2.4%

| rank | id | name | known traits | top-1 share | top-3 share |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | virginia-woolf | 維吉尼亞·吳爾芙 | 5 | 4.4% | 7.2% |
| 2 | franz-kafka | 卡夫卡 | 6 | 3.8% | 8.1% |
| 3 | margaret-hamilton | 瑪格麗特·漢彌爾頓 | 6 | 3.8% | 9.1% |
| 4 | albert-einstein | 愛因斯坦 | 5 | 3.7% | 8.8% |
| 5 | srinivasa-ramanujan | 拉馬努金 | 5 | 3.6% | 8.1% |
| 6 | grace-hopper | 葛麗絲·霍普 | 5 | 3.5% | 6.3% |
| 7 | chien-shiung-wu | 吳健雄 | 5 | 3.4% | 8.8% |
| 8 | toni-morrison | 童妮·摩里森 | 5 | 3.3% | 8.3% |
| 9 | murasaki-shikibu | 紫式部 | 3 | 3.1% | 8.0% |
| 10 | ju-ming | 朱銘 | 4 | 3.1% | 8.3% |
| 11 | alan-turing | 艾倫·圖靈 | 3 | 3.0% | 7.1% |
| 12 | honore-de-balzac | 巴爾扎克 | 6 | 3.0% | 9.0% |
| 13 | georgia-okeeffe | 喬治亞·歐姬芙 | 6 | 2.9% | 8.0% |
| 14 | donald-knuth | 高德納 | 5 | 2.8% | 8.0% |
| 15 | tu-youyou | 屠呦呦 | 4 | 2.7% | 7.6% |
| 16 | rosalind-franklin | 羅莎琳·富蘭克林 | 5 | 2.7% | 7.6% |
| 17 | yukihiro-matsumoto | 松本行弘 | 4 | 2.7% | 7.6% |
| 18 | wolfgang-amadeus-mozart | 莫札特 | 5 | 2.6% | 7.3% |
| 19 | marie-curie | 瑪麗·居禮 | 5 | 2.6% | 6.3% |
| 20 | sanmao | 三毛 | 3 | 2.5% | 7.7% |
| 21 | linus-torvalds | 林納斯·托瓦茲 | 5 | 2.5% | 7.0% |
| 22 | ada-lovelace | 愛達·勒芙蕾絲 | 5 | 2.4% | 7.4% |
| 23 | haruki-murakami | 村上春樹 | 5 | 2.3% | 8.2% |
| 24 | charles-darwin | 達爾文 | 6 | 2.2% | 7.0% |
| 25 | katherine-mansfield | 凱瑟琳·曼斯菲爾 | 3 | 2.2% | 8.1% |
| 26 | el-anatsui | 艾爾·安納崔 | 3 | 2.0% | 6.9% |
| 27 | katsushika-hokusai | 葛飾北齋 | 4 | 2.0% | 7.1% |
| 28 | ludwig-van-beethoven | 貝多芬 | 6 | 2.0% | 7.7% |
| 29 | andrew-tridgell | 安德魯·崔吉爾 | 4 | 2.0% | 6.9% |
| 30 | leonardo-da-vinci | 達文西 | 6 | 1.9% | 7.1% |
| 31 | clara-schumann | 克拉拉·舒曼 | 4 | 1.9% | 6.0% |
| 32 | yayoi-kusama | 草間彌生 | 5 | 1.8% | 7.0% |
| 33 | naguib-mahfouz | 納吉布·馬哈福茲 | 3 | 1.6% | 6.4% |
| 34 | maryam-mirzakhani | 瑪麗安·米爾札哈尼 | 3 | 1.6% | 7.4% |
| 35 | katherine-johnson | 凱瑟琳·強森 | 4 | 1.5% | 7.3% |
| 36 | ang-lee | 李安 | 4 | 1.4% | 5.3% |
| 37 | vincent-van-gogh | 梵谷 | 5 | 1.4% | 7.7% |
| 38 | shigeru-miyamoto | 宮本茂 | 4 | 1.2% | 5.0% |
| 39 | jorge-luis-borges | 波赫士 | 3 | 1.2% | 5.8% |
| 40 | lin-hwai-min | 林懷民 | 3 | 1.0% | 5.0% |
| 41 | lea-salonga | 莉亞·莎隆加 | 3 | 0.9% | 3.9% |
| 42 | ryuichi-sakamoto | 坂本龍一 | 3 | 0.0% | 2.8% |

top-10 celebrities take 35.7% of top-1 matches
above 15% top-1 share: none
never a top-1 match: ryuichi-sakamoto
identical score vectors: [- - 4 - 4 5] ryuichi-sakamoto = lin-hwai-min
```

- 前 10 名合計降到 35.7%，第一名是維吉尼亞·吳爾芙 4.4%，分布接近第一輪。
- 代價：資料少的人比較難被配到，因為分母包含他們沒有資料的特徵。

### 建議（請 G2 決定）

1. **改用 mean-impute**。它等於把 null-aware 的結果乘上 ‖z_u,K‖ / ‖z_u‖，這個權重的期望值約為 √(|K| / 6)。模擬中前 10 名的佔比從約 56% 降到約 36%。這會改變上面的配對規則，需要你同意後再通知 B3。
2. 若維持 null-aware，至少替只有三個已知特徵的人補研究，或從名單中替換。
3. 上線後用試玩資料的真實 μ、σ 重跑一次；真實使用者的特徵不會互相獨立。

## 名單總表

— 表示未知（null）。

| # | 名字 | English | 領域 | 職業 | 年代 | 性別 | 地區 | night | burst | volume | iterate | breadth | collab | 已知 |
| ---: | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 愛達·勒芙蕾絲 | Ada Lovelace | 程式 | 數學家 | 19 世紀 | 女 | 歐洲（英國） | — | 4 | 2 | 4 | 4 | 4 | 5 |
| 2 | 葛麗絲·霍普 | Grace Hopper | 程式 | 電腦科學家 | 20 世紀 | 女 | 北美（美國） | 4 | — | 4 | 4 | 4 | 5 | 5 |
| 3 | 瑪格麗特·漢彌爾頓 | Margaret Hamilton | 程式 | 軟體工程師 | 20 世紀 | 女 | 北美（美國） | 4 | 4 | 4 | 5 | 3 | 4 | 6 |
| 4 | 艾倫·圖靈 | Alan Turing | 程式 | 數學家 | 20 世紀 | 男 | 歐洲（英國） | — | — | 3 | — | 5 | 3 | 3 |
| 5 | 林納斯·托瓦茲 | Linus Torvalds | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 歐洲（芬蘭） | — | 2 | 5 | 4 | 2 | 5 | 5 |
| 6 | 高德納 | Donald Knuth | 程式 | 電腦科學家 | 20–21 世紀 | 男 | 北美（美國） | — | 2 | 4 | 5 | 3 | 1 | 5 |
| 7 | 松本行弘 | Yukihiro Matsumoto | 程式 | 程式語言設計者 | 20–21 世紀 | 男 | 東亞（日本） | — | — | 3 | 4 | 2 | 4 | 4 |
| 8 | 宮本茂 | Shigeru Miyamoto | 程式 | 遊戲設計師 | 20–21 世紀 | 男 | 東亞（日本） | — | — | 4 | 4 | 4 | 5 | 4 |
| 9 | 安德魯·崔吉爾 | Andrew Tridgell | 程式 | 軟體工程師 | 20–21 世紀 | 男 | 大洋洲（澳洲） | — | 4 | 4 | — | 4 | 4 | 4 |
| 10 | 瑪麗·居禮 | Marie Curie | 科學 | 物理學家／化學家 | 19–20 世紀 | 女 | 歐洲（波蘭／法國） | — | 2 | 4 | 5 | 4 | 4 | 5 |
| 11 | 吳健雄 | Chien-Shiung Wu | 科學 | 物理學家 | 20 世紀 | 女 | 東亞（中國／美國） | 4 | — | 4 | 5 | 2 | 4 | 5 |
| 12 | 屠呦呦 | Tu Youyou | 科學 | 藥學家 | 20–21 世紀 | 女 | 東亞（中國） | — | — | 3 | 5 | 3 | 4 | 4 |
| 13 | 羅莎琳·富蘭克林 | Rosalind Franklin | 科學 | 化學家 | 20 世紀 | 女 | 歐洲（英國） | — | 2 | 3 | 5 | 3 | 3 | 5 |
| 14 | 凱瑟琳·強森 | Katherine Johnson | 科學 | 數學家 | 20 世紀 | 女 | 北美（美國） | — | — | 4 | 4 | 2 | 4 | 4 |
| 15 | 愛因斯坦 | Albert Einstein | 科學 | 物理學家 | 20 世紀 | 男 | 歐洲（德國／美國） | — | 5 | 4 | 4 | 3 | 3 | 5 |
| 16 | 達爾文 | Charles Darwin | 科學 | 博物學家 | 19 世紀 | 男 | 歐洲（英國） | 1 | 1 | 4 | 5 | 4 | 4 | 6 |
| 17 | 拉馬努金 | Srinivasa Ramanujan | 科學 | 數學家 | 20 世紀 | 男 | 南亞（印度） | — | 5 | 5 | 1 | 1 | 4 | 5 |
| 18 | 瑪麗安·米爾札哈尼 | Maryam Mirzakhani | 科學 | 數學家 | 20–21 世紀 | 女 | 中東（伊朗） | — | — | — | 4 | 2 | 4 | 3 |
| 19 | 莫札特 | Wolfgang Amadeus Mozart | 音樂 | 作曲家 | 18 世紀 | 男 | 歐洲（奧地利） | 3 | 4 | 5 | — | 3 | 3 | 5 |
| 20 | 貝多芬 | Ludwig van Beethoven | 音樂 | 作曲家 | 18–19 世紀 | 男 | 歐洲（德國） | 1 | 3 | 3 | 5 | 2 | 1 | 6 |
| 21 | 克拉拉·舒曼 | Clara Schumann | 音樂 | 鋼琴家／作曲家 | 19 世紀 | 女 | 歐洲（德國） | — | 2 | 4 | — | 3 | 5 | 4 |
| 22 | 坂本龍一 | Ryuichi Sakamoto | 音樂 | 作曲家 | 20–21 世紀 | 男 | 東亞（日本） | — | — | 4 | — | 4 | 5 | 3 |
| 23 | 莉亞·莎隆加 | Lea Salonga | 音樂 | 歌手／演員 | 20–21 世紀 | 女 | 東南亞（菲律賓） | — | — | 4 | — | 4 | 4 | 3 |
| 24 | 村上春樹 | Haruki Murakami | 文學 | 小說家 | 20–21 世紀 | 男 | 東亞（日本） | 1 | 1 | 4 | — | 3 | 1 | 5 |
| 25 | 維吉尼亞·吳爾芙 | Virginia Woolf | 文學 | 小說家 | 20 世紀 | 女 | 歐洲（英國） | 1 | — | 4 | 4 | 4 | 4 | 5 |
| 26 | 童妮·摩里森 | Toni Morrison | 文學 | 小說家 | 20–21 世紀 | 女 | 北美（美國） | 1 | — | 3 | 5 | 3 | 3 | 5 |
| 27 | 卡夫卡 | Franz Kafka | 文學 | 小說家 | 20 世紀 | 男 | 歐洲（奧匈帝國（布拉格）） | 5 | 5 | 2 | 4 | 1 | 1 | 6 |
| 28 | 巴爾扎克 | Honoré de Balzac | 文學 | 小說家 | 19 世紀 | 男 | 歐洲（法國） | 5 | 5 | 5 | 5 | 2 | 1 | 6 |
| 29 | 紫式部 | Murasaki Shikibu | 文學 | 作家 | 11 世紀 | 女 | 東亞（日本） | — | 2 | 4 | — | 3 | — | 3 |
| 30 | 三毛 | Sanmao | 文學 | 作家 | 20 世紀 | 女 | 東亞（臺灣） | — | 4 | 4 | — | 4 | — | 3 |
| 31 | 波赫士 | Jorge Luis Borges | 文學 | 作家 | 20 世紀 | 男 | 拉丁美洲（阿根廷） | — | — | 3 | — | 4 | 4 | 3 |
| 32 | 納吉布·馬哈福茲 | Naguib Mahfouz | 文學 | 小說家 | 20–21 世紀 | 男 | 非洲（埃及） | — | 2 | 5 | — | 4 | — | 3 |
| 33 | 凱瑟琳·曼斯菲爾 | Katherine Mansfield | 文學 | 作家 | 20 世紀 | 女 | 大洋洲（紐西蘭） | — | — | 2 | 4 | 2 | — | 3 |
| 34 | 達文西 | Leonardo da Vinci | 藝術 | 藝術家／發明家 | 15–16 世紀 | 男 | 歐洲（義大利） | 2 | 4 | 2 | 5 | 5 | 3 | 6 |
| 35 | 梵谷 | Vincent van Gogh | 藝術 | 畫家 | 19 世紀 | 男 | 歐洲（荷蘭） | — | 5 | 5 | 3 | 1 | 2 | 5 |
| 36 | 葛飾北齋 | Katsushika Hokusai | 藝術 | 浮世繪畫家 | 18–19 世紀 | 男 | 東亞（日本） | — | — | 5 | 4 | 4 | 3 | 4 |
| 37 | 喬治亞·歐姬芙 | Georgia O'Keeffe | 藝術 | 畫家 | 20 世紀 | 女 | 北美（美國） | 1 | 2 | 4 | 4 | 2 | 2 | 6 |
| 38 | 草間彌生 | Yayoi Kusama | 藝術 | 藝術家 | 20–21 世紀 | 女 | 東亞（日本） | — | 2 | 5 | 4 | 4 | 3 | 5 |
| 39 | 朱銘 | Ju Ming | 藝術 | 雕塑家 | 20–21 世紀 | 男 | 東亞（臺灣） | — | — | 4 | 4 | 3 | 3 | 4 |
| 40 | 林懷民 | Lin Hwai-min | 藝術 | 編舞家 | 20–21 世紀 | 男 | 東亞（臺灣） | — | — | 4 | — | 4 | 5 | 3 |
| 41 | 李安 | Ang Lee | 藝術 | 電影導演 | 20–21 世紀 | 男 | 東亞（臺灣） | — | 2 | 3 | — | 5 | 5 | 4 |
| 42 | 艾爾·安納崔 | El Anatsui | 藝術 | 雕塑家 | 20–21 世紀 | 男 | 非洲（迦納） | — | 1 | — | — | 3 | 5 | 3 |

在世與否只記在資料的 `living` 欄位，卡片不顯示。

## 分布統計

| 領域 | 人數 |
| --- | ---: |
| 程式 | 9 |
| 科學 | 9 |
| 音樂 | 5 |
| 文學 | 10 |
| 藝術 | 9 |

| 性別 | 人數 |
| --- | ---: |
| 男 | 24 |
| 女 | 18 |

| 地區 | 人數 |
| --- | ---: |
| 歐洲 | 15 |
| 東亞 | 13 |
| 北美 | 6 |
| 大洋洲 | 2 |
| 非洲 | 2 |
| 南亞 | 1 |
| 中東 | 1 |
| 東南亞 | 1 |
| 拉丁美洲 | 1 |

| 在世（資料欄位） | 人數 |
| --- | ---: |
| 已故 | 31 |
| 在世 | 11 |

| 年代 | 人數 |
| --- | ---: |
| 11 世紀 | 1 |
| 15–16 世紀 | 1 |
| 18 世紀 | 1 |
| 18–19 世紀 | 2 |
| 19 世紀 | 5 |
| 19–20 世紀 | 1 |
| 20 世紀 | 14 |
| 20–21 世紀 | 17 |

女性在各領域的分布：程式 3、科學 6、音樂 2、文學 5、藝術 2。

台灣 4 人：三毛、朱銘、林懷民、李安。亞洲共 15 人。

### 分數與信心分布

| 特徵 | 1 | 2 | 3 | 4 | 5 | 未知 | 高信心 | 中信心 | 低信心 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| night（深夜） | 6 | 1 | 1 | 3 | 2 | 29 | 4 | 7 | 2 |
| burst（爆發） | 3 | 10 | 1 | 6 | 5 | 17 | 6 | 19 | 0 |
| volume（產量） | 0 | 4 | 8 | 20 | 8 | 2 | 10 | 30 | 0 |
| iterate（反覆修改） | 1 | 0 | 1 | 15 | 11 | 14 | 6 | 19 | 3 |
| breadth（跨領域） | 3 | 9 | 12 | 15 | 3 | 0 | 2 | 40 | 0 |
| collab（協作） | 5 | 2 | 9 | 14 | 8 | 4 | 19 | 19 | 0 |

每人已知特徵數：3 個 11 人、4 個 9 人、5 個 15 人、6 個 7 人。

## 每人側寫

格式：分數（信心）。有分數的特徵列出處；低信心與未知的特徵附說明。

### 1. 愛達·勒芙蕾絲（Ada Lovelace）

`ada-lovelace` · 程式／數學家 · 19 世紀 · 女 · 歐洲（英國）

**軼事**：替一篇譯文寫的註記，長度是原文的三倍（[出處](https://en.wikipedia.org/wiki/Ada_Lovelace)：她為譯文加上 A–G 七篇註記，約為譯文長度的三倍。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 1842–43 年間集中完成 Menabrea 論文的翻譯與七篇註記。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 傳世的主要著作就是這份譯文與註記。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 註記與 Babbage 往返書信討論後才定稿。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 自稱追求「詩意的科學」，把數學與想像力結合。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Ada_Lovelace) 與 Charles Babbage 長期通信，共同發展分析機的構想。 |

### 2. 葛麗絲·霍普（Grace Hopper）

`grace-hopper` · 程式／電腦科學家 · 20 世紀 · 女 · 北美（美國）

**軼事**：小時候為了搞懂鬧鐘，連拆了七個（[出處](https://en.wikipedia.org/wiki/Grace_Hopper)：七歲時拆了七個鬧鐘研究原理，母親才發現。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 低 | [1](https://agnesscott.edu/lriddle/women/hopper.htm) 她和助手常需全天 24 小時輪流操作、監看 Mark I。<br>**低信心說明**：來源描述的是機器全天運轉時的輪班，不是個人偏好的工作時段，信心低。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 主導 A-0、FLOW-MATIC 等早期編譯語言，並參與 COBOL。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) Mark II 團隊在繼電器裡找到飛蛾，她讓這則除錯故事廣為流傳。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 數學博士出身，後投入電腦、程式語言標準與海軍教育。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Grace_Hopper) 擔任 CODASYL 委員會的技術顧問，許多舊部屬也是成員。 |

### 3. 瑪格麗特·漢彌爾頓（Margaret Hamilton）

`margaret-hamilton` · 程式／軟體工程師 · 20 世紀 · 女 · 北美（美國）

**軼事**：為了和硬體平起平坐，開始使用「軟體工程」一詞（[出處](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer))：她說開始用 software engineering 一詞，是為了和硬體等工程區分。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.technologyreview.com/2019/08/16/579/margaret-hamilton/) 她常在晚上與週末帶著女兒到實驗室工作。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 阿波羅登月計畫有固定發射期限，軟體須在時程內完成。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 生涯發表超過 130 篇論文與報告、約 60 個專案。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 強調錯誤偵測與復原；登月時軟體在警報中仍優先處理關鍵任務。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 從 SAGE 防空系統、氣象軟體做到 Apollo 飛行軟體。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Margaret_Hamilton_(software_engineer)) 領導 MIT 儀器實驗室的軟體工程部門。 |

### 4. 艾倫·圖靈（Alan Turing）

`alan-turing` · 程式／數學家 · 20 世紀 · 男 · 歐洲（英國）

**軼事**：需要開會時，曾從布萊切利一路跑到倫敦（[出處](https://en.wikipedia.org/wiki/Alan_Turing)：他有時從 Bletchley Park 跑 40 英里到倫敦開會，具馬拉松選手水準。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 論文數量不多，但涵蓋可計算性、密碼分析、AI 與形態發生。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Alan_Turing) 研究橫跨數理邏輯、密碼破解、早期電腦設計、人工智慧與生物形態發生。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Alan_Turing) Bletchley Park 期間領導 Hut 8 團隊，理論工作則多半獨力完成。 |

### 5. 林納斯·托瓦茲（Linus Torvalds）

`linus-torvalds` · 程式／軟體工程師 · 20–21 世紀 · 男 · 歐洲（芬蘭）

**軼事**：工具授權沒了，就自己動手寫出 Git（[出處](https://en.wikipedia.org/wiki/Git)：BitKeeper 免費授權取消後，他在 2005 年 4 月開始寫 Git，4 月 8 日出現第一個 commit。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：訪談只說工作時數長、工作量隨發布週期起伏，沒有提到時段，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) Linux 核心以固定節奏發布，每個版本先開合併窗口再進入候選版。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 創造並長年維護 Linux 核心，也寫出 Git。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Linux_kernel) 核心每個版本都經過多輪候選版（rc）修正才發布。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 主要投入作業系統核心與版本控制兩個領域。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Linus_Torvalds) 透過 Linux kernel mailing list 與全球開發者協作。 |

### 6. 高德納（Donald Knuth）

`donald-knuth` · 程式／電腦科學家 · 20–21 世紀 · 男 · 北美（美國）

**軼事**：1990 年起不用 email，好專心寫書（[出處](https://www-cs-faculty.stanford.edu/~knuth/email.html)：他說自己的工作需要長時間專注，所以停用 email。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到每天下午 1 點到 4 點午睡的記載，無法推出夜間工作比例，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 《電腦程式設計藝術》自 1962 年起持續撰寫數十年。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 著有多冊《電腦程式設計藝術》，並開發 TeX 與 METAFONT。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Knuth_reward_check) 書中每找到一個錯誤，就寄出親自設計的獎金支票。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Donald_Knuth) 橫跨演算法分析、數位排版，也是管風琴演奏者。 |
| collab（協作） | 1 | 高 | [1](https://www-cs-faculty.stanford.edu/~knuth/email.html) 他自 1990 年起不使用電子郵件，以保留長時間專注。 |

### 7. 松本行弘（Yukihiro Matsumoto）

`yukihiro-matsumoto` · 程式／程式語言設計者 · 20–21 世紀 · 男 · 東亞（日本）

**軼事**：設計 Ruby 時，把寫程式的人開不開心放在第一位（[出處](https://en.wikipedia.org/wiki/Ruby_(programming_language))：他說 Ruby 的主要目的是讓程式設計師有生產力、享受寫程式、感到快樂。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只有二手簡介說他早年常加班到深夜，指的是當時的公司工作，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 設計 Ruby，之後又做了 mruby 與 Streem。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 自 1995 年公開後持續演進，至今仍定期發布新版。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Yukihiro_Matsumoto) 工作重心長期放在程式語言設計。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ruby_(programming_language)) Ruby 由他與社群的核心提交者共同維護。 |

### 8. 宮本茂（Shigeru Miyamoto）

`shigeru-miyamoto` · 程式／遊戲設計師 · 20–21 世紀 · 男 · 東亞（日本）

**軼事**：把童年探索山林洞穴的經驗，做成遊戲（[出處](https://en.wikipedia.org/wiki/Shigeru_Miyamoto)：小時候在京都郊外探索田野與洞穴，啟發了《薩爾達》的探索感。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 主導或製作《瑪利歐》《薩爾達傳說》等多個系列。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以反覆試玩調整手感聞名；坊間「延期的遊戲終究會變好」一語常被誤傳為他所說，未採用。<br>**低信心說明**：反覆試玩的說法來自多篇訪談轉述，未找到一手來源，信心低。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 把園藝、養狗、健身等生活興趣轉成遊戲點子。<br>[2](https://en.wikipedia.org/wiki/Wii_Fit) 全家開始健身並記錄體重，成了 Wii Fit 的起點。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Shigeru_Miyamoto) 以製作人身分帶領任天堂多個開發團隊。 |

### 9. 安德魯·崔吉爾（Andrew Tridgell）

`andrew-tridgell` · 程式／軟體工程師 · 20–21 世紀 · 男 · 大洋洲（澳洲）

**軼事**：博士生時用封包監聽器分析協定，做出第一版 Samba（[出處](https://en.wikipedia.org/wiki/Samba_(software))：他在澳洲國立大學讀博士時，用封包監聽器分析協定，寫出第一版 Samba。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Samba_(software)) 1991 年 12 月到 1992 年 1 月間做出第一版 Samba，1 月上半就連發 0.1、0.5、1.0 三個版本。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Andrew_Tridgell) 寫出 Samba、rsync、rzip、ccache，並參與 ArduPilot。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Andrew_Tridgell) 從網路檔案伺服器、壓縮演算法做到無人機自動駕駛，也在大學教書。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Rsync) rsync 由他與 Paul Mackerras 合寫。<br>[2](https://en.wikipedia.org/wiki/Andrew_Tridgell) 與 CanberraUAV 團隊合作開發無人機。 |

### 10. 瑪麗·居禮（Marie Curie）

`marie-curie` · 科學／物理學家／化學家 · 19–20 世紀 · 女 · 歐洲（波蘭／法國）

**軼事**：在改裝的解剖棚屋裡，處理數噸礦石找新元素（[出處](https://en.wikipedia.org/wiki/Marie_Curie)：居禮夫婦沒有正式實驗室，研究多在 ESPCI 旁改裝的棚屋進行。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：常被引述夜裡回棚屋看鐳發光，但在 Project Gutenberg 版《Pierre Curie》（含自傳筆記）中未找到這段，只見二手轉述，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 為了提煉極微量的新元素，必須長年處理數噸礦石。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 兩度獲得諾貝爾獎，發表大量放射性研究。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 反覆分離、提煉瀝青鈾礦，才取得鐳與釙。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 橫跨物理與化學，一戰時還推動行動 X 光車。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Marie_Curie) 與丈夫 Pierre Curie 共同研究、聯名發表。 |

### 11. 吳健雄（Chien-Shiung Wu）

`chien-shiung-wu` · 科學／物理學家 · 20 世紀 · 女 · 東亞（中國／美國）

**軼事**：為了極低溫實驗，到國家標準局借設備合作（[出處](https://en.wikipedia.org/wiki/Chien-Shiung_Wu)：宇稱實驗需要低溫設備與液態氣體專長，她到國家標準局進行。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 4 | 中 | [1](https://www.scientificamerican.com/blog/guest-blog/channeling-ada-lovelace-chien-shiung-wu-courageous-hero-of-physics/) 研究生時就常在實驗室待到凌晨，這個名聲跟了她整個職涯。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 參與曼哈頓計畫，並在 β 衰變領域發表大量實驗。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 以精密實驗著稱；宇稱實驗需在極低溫下反覆校準。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 專注實驗核物理。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Chien-Shiung_Wu) 宇稱實驗與國家標準局的低溫團隊合作完成。 |

### 12. 屠呦呦（Tu Youyou）

`tu-youyou` · 科學／藥學家 · 20–21 世紀 · 女 · 東亞（中國）

**軼事**：從一部古籍的記載，改用低溫萃取青蒿（[出處](https://en.wikipedia.org/wiki/Tu_Youyou)：她說受到東晉葛洪著作的啟發，改用低溫萃取。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 主要成果集中在青蒿素與其衍生物。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 先前以熱水萃取無效，她改用低溫萃取才分離出有效成分。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 結合中醫古籍與現代藥物化學。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Tu_Youyou) 在國家「523 任務」的研究團隊中工作。<br>[2](https://www.nobelprize.org/prizes/medicine/2015/tu/facts/) 諾貝爾獎官方頁面列出她的得獎貢獻。 |

### 13. 羅莎琳·富蘭克林（Rosalind Franklin）

`rosalind-franklin` · 科學／化學家 · 20 世紀 · 女 · 歐洲（英國）

**軼事**：從煤炭、DNA 到病毒，都用 X 光繞射追根究柢（[出處](https://en.wikipedia.org/wiki/Rosalind_Franklin)：她以 X 光晶體學研究煤、DNA 與病毒的結構。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 研究依序從煤、DNA 到病毒，各自持續數年。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 37 歲過世，留下煤、DNA 與病毒結構的論文。 |
| iterate（反覆修改） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 以細緻、反覆的 X 光繞射實驗取得 Photo 51 等影像。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 研究對象跨煤炭、DNA 與菸草鑲嵌病毒。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Rosalind_Franklin) 與學生 Raymond Gosling 合作，與 Maurice Wilkins 關係緊張。 |

### 14. 凱瑟琳·強森（Katherine Johnson）

`katherine-johnson` · 科學／數學家 · 20 世紀 · 女 · 北美（美國）

**軼事**：葛倫升空前，指名要她親手驗算電腦的軌道（[出處](https://en.wikipedia.org/wiki/Katherine_Johnson)：John Glenn 要求她親自覆核電子計算機算出的軌道數字。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 計算水星、阿波羅等多次任務的軌道。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 電子計算機上線後，仍被指派親手覆核電腦算出的軌道。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 專注軌道力學計算。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Katherine_Johnson) 身為 NACA／NASA「人工計算員」團隊的一員，後參與任務簡報。 |

### 15. 愛因斯坦（Albert Einstein）

`albert-einstein` · 科學／物理學家 · 20 世紀 · 男 · 歐洲（德國／美國）

**軼事**：在專利局上班的同一年，發表四篇關鍵論文（[出處](https://en.wikipedia.org/wiki/Annus_mirabilis_papers)：1905 年他在伯恩專利局任職時寫出奇蹟年論文。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：普林斯頓時期上午走到研究院、午後回家的記載只說明白天行程，沒有晚間工作的紀錄；「每天睡十小時」來源不一。標為未知。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Annus_mirabilis_papers) 1905 年一年內發表四篇改變物理學的論文。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 一生發表數百篇論文。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 廣義相對論從 1907 年起反覆修正，到 1915 年才完成。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 以理論物理為主，兼及統計力學、量子論與科普寫作。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Albert_Einstein) 與同學 Marcel Grossmann 合作處理廣義相對論的數學。 |

### 16. 達爾文（Charles Darwin）

`charles-darwin` · 科學／博物學家 · 19 世紀 · 男 · 歐洲（英國）

**軼事**：每天沿自己闢的「沙徑」散步思考（[出處](https://en.wikipedia.org/wiki/Down_House)：沙徑（Sandwalk）被稱為達爾文的「思考小徑」。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.darwinproject.ac.uk/commentary/curious/darwin-and-working-home) 兒子 Francis 記錄：早上 8 點到 9 點半在書房工作，他認為這是最好的工作時段。 |
| burst（爆發） | 1 | 高 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 從 1838 年想到天擇，到 1859 年才出版《物種起源》。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 出版多部專書，並留下大量通信。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 《物種起源》前五版的用字都持續修訂。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 研究地質、藤壺、蘭花、蚯蚓與演化。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Charles_Darwin) 仰賴龐大的通信網絡蒐集證據。 |

### 17. 拉馬努金（Srinivasa Ramanujan）

`srinivasa-ramanujan` · 科學／數學家 · 20 世紀 · 男 · 南亞（印度）

**軼事**：筆記本寫下近 3,900 條結果，多半不附證明（[出處](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan)：他獨立整理近 3,900 個結果，主要是恆等式與方程式。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：「徹夜工作」的說法查不到可靠出處，標為未知。 |
| burst（爆發） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 短短一生在筆記本裡獨立寫下大量結果。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 一生獨立整理出近 3,900 個結果。 |
| iterate（反覆修改） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 常直接寫下結果而不附證明，許多由後人證明。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 專注於數論、級數與連分數。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Srinivasa_Ramanujan) 在劍橋與 G. H. Hardy 密切合作。 |

### 18. 瑪麗安·米爾札哈尼（Maryam Mirzakhani）

`maryam-mirzakhani` · 科學／數學家 · 20–21 世紀 · 女 · 中東（伊朗）

**軼事**：在大張紙上畫圖，再把公式寫在圖的四周（[出處](https://en.wikipedia.org/wiki/Maryam_Mirzakhani)：解題時會在紙上畫塗鴉，再把數學公式寫在圖的旁邊。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：未找到描述其產出節奏的可靠來源，標為未知。 |
| volume（產量） | — | 未知 | **未知原因**：40 歲過世，論文數量難與其他人比較，標為未知。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 自稱是「慢」的數學家，要花力氣才看得見數學的美。<br>**低信心說明**：「慢」描述的是思考方式，未直接說明是否反覆修改，信心低。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 研究集中在雙曲幾何、模空間與動力系統等相近領域。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Maryam_Mirzakhani) 與 Alex Eskin、Amir Mohammadi 合作得出「魔杖定理」。 |

### 19. 莫札特（Wolfgang Amadeus Mozart）

`wolfgang-amadeus-mozart` · 音樂／作曲家 · 18 世紀 · 男 · 歐洲（奧地利）

**軼事**：35 年的人生，寫下六百多部作品（[出處](https://en.wikipedia.org/wiki/List_of_compositions_by_Wolfgang_Amadeus_Mozart)：Köchel 目錄收錄他六百多部作品。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 3 | 中 | [1](https://meaningring.com/2015/03/30/daily-rituals-mozart-by-mason-currey) 1782 年給姊姊的信：早上 6 點起床作曲到 9 點，晚上常寫到凌晨 1 點。<br>**註**：早晚都作曲，深夜與清晨的比例相當，取 3。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 晚年短時間內寫出最後三部交響曲等大量名作。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/List_of_compositions_by_Wolfgang_Amadeus_Mozart) 35 歲過世前留下六百多部作品。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：「從不修改」屬常見誤傳；草稿存在，但修改程度難以量化，信心低。沒有可直接引用的來源，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 歌劇、交響曲、協奏曲、室內樂各類型都寫。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Wolfgang_Amadeus_Mozart) 與劇作家 Da Ponte 合作多部歌劇。 |

### 20. 貝多芬（Ludwig van Beethoven）

`ludwig-van-beethoven` · 音樂／作曲家 · 18–19 世紀 · 男 · 歐洲（德國）

**軼事**：在草稿上反覆琢磨，連耳聾都寫在草稿邊（[出處](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven)：他曾在草稿上寫下：別再把耳聾當祕密，即使在藝術裡。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 中 | [1](https://meaningring.com/2015/03/31/daily-rituals-beethoven-by-mason-currey) 黎明即起，馬上開始工作；午餐後散步度過大半個下午。<br>**註**：作息描述主要出自 Schindler，其可靠性有爭議，信心中。 |
| burst（爆發） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 作品產量隨健康與聽力起伏，有明顯的高產與低產期。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 交響曲九首，作品數量少於莫札特與巴哈。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 在草稿上反覆修改主題，留下大量手稿。<br>[2](https://en.wikipedia.org/wiki/Beethoven%27s_musical_style) 作品風格以動機發展與反覆琢磨聞名。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 專注器樂與少量聲樂作品。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Ludwig_van_Beethoven) 失聰後與人以「談話簿」溝通，多半獨自作曲。 |

### 21. 克拉拉·舒曼（Clara Schumann）

`clara-schumann` · 音樂／鋼琴家／作曲家 · 19 世紀 · 女 · 歐洲（德國）

**軼事**：演奏生涯長達 61 年，同時養育八個孩子（[出處](https://en.wikipedia.org/wiki/Clara_Schumann)：她與羅伯特·舒曼育有八名子女，演奏生涯長達 61 年。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 演奏生涯長達 61 年。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 舉辦大量巡迴演奏，也有作曲與教學作品。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 身兼鋼琴家、作曲家、教師，並編輯羅伯特·舒曼的作品。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Clara_Schumann) 與羅伯特·舒曼、布拉姆斯關係密切，共同推廣作品。 |

### 22. 坂本龍一（Ryuichi Sakamoto）

`ryuichi-sakamoto` · 音樂／作曲家 · 20–21 世紀 · 男 · 東亞（日本）

**軼事**：最後一張專輯獨自完成，每首曲名都是日期（[出處](https://en.wikipedia.org/wiki/12_(Ryuichi_Sakamoto_album))：最後一張個人專輯《12》全由他以鋼琴與合成器獨自完成，曲名都是日期。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：只找到他凌晨錄環境音的記載，不足以代表創作時段，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 個人專輯、電影配樂與合作作品眾多。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 橫跨電子音樂、電影配樂、古典鋼琴，也演出電影。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ryuichi_Sakamoto) 與 YMO 及大量藝術家合作。 |

### 23. 莉亞·莎隆加（Lea Salonga）

`lea-salonga` · 音樂／歌手／演員 · 20–21 世紀 · 女 · 東南亞（菲律賓）

**軼事**：十歲錄出第一張專輯，之後舞台、配唱、錄音並行（[出處](https://en.wikipedia.org/wiki/Lea_Salonga)：她十歲以專輯 Small Voice 出道，之後橫跨舞台、電影配唱與錄音。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：未找到描述其產出節奏的可靠來源，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 十歲發行第一張金唱片，之後持續演出舞台劇、電影並發行專輯。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改或排練習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 舞台劇、電影、動畫配唱、電視節目導師與錄音都有。 |
| collab（協作） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lea_Salonga) 主要在百老匯與西區的劇團製作中演出，並為迪士尼動畫配唱。 |

### 24. 村上春樹（Haruki Murakami）

`haruki-murakami` · 文學／小說家 · 20–21 世紀 · 男 · 東亞（日本）

**軼事**：清晨四點起床，寫五六小時，下午去跑步（[出處](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami)：寫長篇時四點起床工作五到六小時，下午跑步或游泳。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫長篇時清晨四點起床，工作五到六小時。<br>**註**：Paris Review 頁面擋自動請求，引文需人工核對。 |
| burst（爆發） | 1 | 高 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 每天重複同樣的作息，把規律當成必要條件。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 長篇、短篇、隨筆與翻譯作品眾多。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：訪談提到會改寫多次，但未查到可逐字引用的段落，信心低。沒有可直接引用的來源，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Haruki_Murakami) 除了小說也翻譯英文小說、寫非虛構與跑步隨筆。 |
| collab（協作） | 1 | 中 | [1](https://www.theparisreview.org/interviews/2/the-art-of-fiction-no-182-haruki-murakami) 寫作是獨自的工作，日常以跑步維持體力。 |

### 25. 維吉尼亞·吳爾芙（Virginia Woolf）

`virginia-woolf` · 文學／小說家 · 20 世紀 · 女 · 歐洲（英國）

**軼事**：和丈夫在家用手動印刷機印書，創辦出版社（[出處](https://en.wikipedia.org/wiki/Hogarth_Press)：夫妻 1917 年買下手動印刷機，在家手工印書。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 中 | [1](https://charlottepeacock.co.uk/2021/01/02/where-writers-write-virginia-woolfs-writing-room/) 在 Monk's House 每天早餐後就構思場景，在花園的寫作小屋寫作。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 小說、散文、評論，加上多年的日記與書信。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 從少女時期就寫日記，把片段與速寫累積成作品。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Virginia_Woolf) 小說家、評論家，也經營出版社。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Hogarth_Press) 與丈夫 Leonard 共同經營霍加斯出版社。 |

### 26. 童妮·摩里森（Toni Morrison）

`toni-morrison` · 文學／小說家 · 20–21 世紀 · 女 · 北美（美國）

**軼事**：天還沒亮就起床，看著光線出現開始寫（[出處](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison)：她說習慣在天亮前起床，迎著光寫作。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 高 | [1](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison) 習慣天亮前起床，看著光線出現時開始寫。<br>**註**：Paris Review 頁面擋自動請求，引文需人工核對。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 11 部長篇小說，另有評論與童書。 |
| iterate（反覆修改） | 5 | 中 | [1](https://www.theparisreview.org/interviews/1888/the-art-of-fiction-no-134-toni-morrison) 訪談中談到大量改寫。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 小說家、Random House 編輯與大學教授。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Toni_Morrison) 身為編輯，協助其他作家出版。 |

### 27. 卡夫卡（Franz Kafka）

`franz-kafka` · 文學／小說家 · 20 世紀 · 男 · 歐洲（奧匈帝國（布拉格））

**軼事**：一個晚上一口氣寫完〈判決〉（[出處](https://en.wikipedia.org/wiki/Franz_Kafka)：他只用一個晚上就寫完〈判決〉。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 早上 8 點到下午 6 點的工作讓他很難專心寫作；〈判決〉在一夜之間寫成。<br>[2](https://lithub.com/kafka-was-a-terrible-boyfriend/) 1912 年 9 月在一個晚上寫完〈判決〉。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 〈判決〉一夜寫成，之後進入高產期。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 生前發表的作品不多，多數長篇未完成。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 許多作品未完成，臨終要求友人燒毀手稿。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 專注於小說與短篇。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Franz_Kafka) 寫作獨自進行，靠友人 Max Brod 整理出版。 |

### 28. 巴爾扎克（Honoré de Balzac）

`honore-de-balzac` · 文學／小說家 · 19 世紀 · 男 · 歐洲（法國）

**軼事**：午夜起床，靠黑咖啡一路寫到隔天（[出處](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac)：他午夜起床寫作，靠無數杯黑咖啡撐著。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 傍晚睡到午夜，起床後寫上好幾個小時。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 常連續寫作 15 小時以上，自稱曾 48 小時只休息 3 小時。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 《人間喜劇》收錄近百部小說與故事。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 執著修改，把印刷校樣改得密密麻麻。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 以小說為主。 |
| collab（協作） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Honor%C3%A9_de_Balzac) 寫作完全獨立進行。 |

### 29. 紫式部（Murasaki Shikibu）

`murasaki-shikibu` · 文學／作家 · 11 世紀 · 女 · 東亞（日本）

**軼事**：一邊當宮中女官，一邊寫《源氏物語》（[出處](https://en.wikipedia.org/wiki/Murasaki_Shikibu)：她是平安時代宮廷的女官，以《源氏物語》聞名。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Murasaki_Shikibu) 《源氏物語》約在 1000 到 1012 年間寫成，前後十多年。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Murasaki_Shikibu) 《源氏物語》長達 54 帖，另有日記與和歌集。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Murasaki_Shikibu) 小說、日記與詩歌兼備。 |
| collab（協作） | — | 未知 | **未知原因**：宮中作品在女官間傳閱，但缺少協作的直接證據，標為未知。 |

### 30. 三毛（Sanmao）

`sanmao` · 文學／作家 · 20 世紀 · 女 · 東亞（臺灣）

**軼事**：把撒哈拉沙漠的日常生活，寫成一篇篇散文（[出處](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6))：1974 年起以撒哈拉沙漠的日常為題材發表作品。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 4 | 中 | [1](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6)) 1976–77 兩年間連續出版《撒哈拉的故事》《雨季不再來》《稻草人手記》《哭泣的駱駝》。 |
| volume（產量） | 4 | 中 | [1](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6)) 1976 年起陸續出版《撒哈拉的故事》等散文集。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://zh.wikipedia.org/wiki/%E4%B8%89%E6%AF%9B_(%E4%BD%9C%E5%AE%B6)) 散文、有聲書，也編寫電影《滾滾紅塵》劇本。 |
| collab（協作） | — | 未知 | **未知原因**：以個人散文為主，劇本有合作，屬推論。沒有可直接引用的來源，標為未知。 |

### 31. 波赫士（Jorge Luis Borges）

`jorge-luis-borges` · 文學／作家 · 20 世紀 · 男 · 拉丁美洲（阿根廷）

**軼事**：和好友共用一個筆名，合寫推理小說（[出處](https://en.wikipedia.org/wiki/Jorge_Luis_Borges)：他與 Bioy Casares 合寫多部作品，部分以筆名 H. Bustos Domecq 發表，包括戲仿推理系列。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 以短篇、詩與散文為主，篇幅精簡。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 作家、譯者、圖書館館長，也長期替雜誌撰稿。 |
| collab（協作） | 4 | 高 | [1](https://en.wikipedia.org/wiki/Jorge_Luis_Borges) 與 Adolfo Bioy Casares 長期合寫，並共用筆名。 |

### 32. 納吉布·馬哈福茲（Naguib Mahfouz）

`naguib-mahfouz` · 文學／小說家 · 20–21 世紀 · 男 · 非洲（埃及）

**軼事**：一邊當公務員直到退休，一邊寫出一部部長篇（[出處](https://en.wikipedia.org/wiki/Naguib_Mahfouz)：1934 年起在政府部門任職到 1971 年退休，同時持續寫作。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：Paris Review 訪談（第 129 號）據說提到他退休前都在夜裡寫作，但該頁擋自動請求，無法核對；其他來源說法不一，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Naguib_Mahfouz) 創作生涯約 70 年，從 1930 年代寫到 2004 年。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Naguib_Mahfouz) 出版 35 部長篇、350 多篇短篇、26 部劇本與七齣舞台劇。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Naguib_Mahfouz) 小說、短篇、電影劇本、報紙專欄與舞台劇都寫。 |
| collab（協作） | — | 未知 | **未知原因**：寫過電影劇本，但未找到描述其協作方式的可靠來源，標為未知。 |

### 33. 凱瑟琳·曼斯菲爾（Katherine Mansfield）

`katherine-mansfield` · 文學／作家 · 20 世紀 · 女 · 大洋洲（紐西蘭）

**軼事**：後來把自己的第一本小說集評為「不成熟」（[出處](https://en.wikipedia.org/wiki/Katherine_Mansfield)：她後來形容第一本小說集《在德國公寓》不成熟。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過傳記、書信與日記的公開摘錄，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：未找到描述其產出節奏的可靠來源，標為未知。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Mansfield) 寫作生涯只有 1908 到 1923 年，34 歲過世，以短篇小說為主。 |
| iterate（反覆修改） | 4 | 低 | [1](https://en.wikipedia.org/wiki/Katherine_Mansfield) 後來自評第一本小說集《在德國公寓》「不成熟」。<br>**低信心說明**：自評舊作不成熟，只間接反映對作品的修正態度，信心低。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Katherine_Mansfield) 以短篇小說與詩為主，也寫評論。 |
| collab（協作） | — | 未知 | **未知原因**：未找到描述其協作方式的可靠來源，標為未知。 |

### 34. 達文西（Leonardo da Vinci）

`leonardo-da-vinci` · 藝術／藝術家／發明家 · 15–16 世紀 · 男 · 歐洲（義大利）

**軼事**：一幅《蒙娜麗莎》，可能斷斷續續畫了十多年（[出處](https://en.wikipedia.org/wiki/Mona_Lisa)：畫作年代標為約 1503–1506，可能延續到約 1517 年。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 2 | 低 | [1](https://www.ebsco.com/research-starters/history/leonardo-da-vinci-paints-last-supper) Bandello 記述他畫《最後的晚餐》時，有時從日出畫到日落不休息。<br>**低信心說明**：只有《最後的晚餐》這件作品的白天工作紀錄，信心低。 |
| burst（爆發） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 同時進行許多計畫，留下大量未完成的作品。 |
| volume（產量） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 傳世的主要畫作不到 25 件，但筆記數量龐大。 |
| iterate（反覆修改） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Mona_Lisa) 《蒙娜麗莎》約 1503 年動筆，可能一直畫到 1517 年。 |
| breadth（跨領域） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 筆記橫跨解剖、天文、植物、地圖與工程。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Leonardo_da_Vinci) 經營工作坊，有學徒協助。 |

### 35. 梵谷（Vincent van Gogh）

`vincent-van-gogh` · 藝術／畫家 · 19 世紀 · 男 · 歐洲（荷蘭）

**軼事**：最後兩年畫出大半作品，一生約 2,100 件（[出處](https://en.wikipedia.org/wiki/Vincent_van_Gogh)：約 2,100 件作品中，大部分完成於最後兩年。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：畫過幾幅夜景（例如《隆河上的星夜》），但沒有夜間工作比例的可靠紀錄，標為未知。 |
| burst（爆發） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 大部分作品都在生命最後兩年完成。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 十年多一點創作約 2,100 件作品。 |
| iterate（反覆修改） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 同一題材常畫成系列，例如向日葵與麥田。 |
| breadth（跨領域） | 1 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 專注繪畫。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Vincent_van_Gogh) 與弟弟 Theo 長年通信，曾與高更短暫同住作畫。 |

### 36. 葛飾北齋（Katsushika Hokusai）

`katsushika-hokusai` · 藝術／浮世繪畫家 · 18–19 世紀 · 男 · 東亞（日本）

**軼事**：一生用過至少三十個畫號，畫風跟著變（[出處](https://en.wikipedia.org/wiki/Hokusai)：北齋一生至少用過三十個名號，數量冠於同時代畫家。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Hokusai) 一生作品數以萬計，包括《富嶽三十六景》。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 畫風多次轉變，每個時期都換用新的畫號。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 版畫、繪本、肉筆畫與畫譜都有涉獵。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Hokusai) 與出版商合作版畫系列，女兒應為也協助作畫。 |

### 37. 喬治亞·歐姬芙（Georgia O'Keeffe）

`georgia-okeeffe` · 藝術／畫家 · 20 世紀 · 女 · 北美（美國）

**軼事**：同一個主題，常連畫成一整個系列（[出處](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe)：她的作品常以系列呈現，例如日出系列與炭筆抽象系列。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | 1 | 中 | [1](https://meaningring.com/2015/05/11/daily-rituals-okeeffe-by-mason-currey) 1966 年受訪時說喜歡黎明起床，認為早上是最好的時間。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 創作生涯長達數十年，持續產出。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 留下大量花卉、風景與抽象作品。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 同一主題常畫成系列，例如日出系列與炭筆抽象。 |
| breadth（跨領域） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 專注繪畫。 |
| collab（協作） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Georgia_O%27Keeffe) 與攝影家 Stieglitz 合作展出，創作則獨立。 |

### 38. 草間彌生（Yayoi Kusama）

`yayoi-kusama` · 藝術／藝術家 · 20–21 世紀 · 女 · 東亞（日本）

**軼事**：自願長住醫院，每天走到附近的工作室創作（[出處](https://www.theartstory.org/artist/kusama-yayoi/)：她自願住在精神病院直到過世，每天在附近自設的工作室創作。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：二手報導說她每天上午 9 點到傍晚 6 點在工作室，但可存取的來源只說她每天創作、從早畫到晚，無法核對時段，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://www.theartstory.org/artist/kusama-yayoi/) 長住醫院期間，每天都在附近的工作室創作。 |
| volume（產量） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 作品數量龐大，涵蓋繪畫、雕塑與裝置。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 以圓點與「無限網」反覆重複的圖案聞名。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 繪畫、雕塑、裝置、行為藝術、小說與時尚都有。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Yayoi_Kusama) 與 Donald Judd、Eva Hesse 共用工作室大樓，晚年由團隊協助。 |

### 39. 朱銘（Ju Ming）

`ju-ming` · 藝術／雕塑家 · 20–21 世紀 · 男 · 東亞（臺灣）

**軼事**：為了做太極系列，先自己去練太極拳（[出處](https://en.wikipedia.org/wiki/Ju_Ming)：1976 年他依楊英風建議練太極，鍛鍊身心紀律。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 長期創作太極與人間兩大系列，並建朱銘美術館。 |
| iterate（反覆修改） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 太極、人間系列持續擴充數十年。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 從木雕轉向銅、不鏽鋼與海綿翻銅等材料。 |
| collab（協作） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ju_Ming) 已成名後仍拜楊英風為師，重新學習。 |

### 40. 林懷民（Lin Hwai-min）

`lin-hwai-min` · 藝術／編舞家 · 20–21 世紀 · 男 · 東亞（臺灣）

**軼事**：送每位舞者一本書，在排練空檔一起讀書討論（[出處](https://en.wikipedia.org/wiki/Lin_Hwai-min)：他在練習與演出之間送舞者每人一本書，並與他們討論。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | — | 未知 | **未知原因**：缺少產出節奏的直接紀錄，標為未知。 |
| volume（產量） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 長期擔任雲門駐團編舞家，作品眾多。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：缺少修改習慣的直接紀錄，標為未知。 |
| breadth（跨領域） | 4 | 中 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 先以小說〈蟬〉成名，後轉向編舞。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Lin_Hwai-min) 1973 年創辦雲門舞集並擔任藝術總監。 |

### 41. 李安（Ang Lee）

`ang-lee` · 藝術／電影導演 · 20–21 世紀 · 男 · 東亞（臺灣）

**軼事**：當了六年家庭主夫，在家寫劇本等機會（[出處](https://en.wikipedia.org/wiki/Ang_Lee)：畢業後他在家當了六年家庭主夫，直到拿到新聞局的劇本獎。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過 Currey《Daily Rituals》系列的公開摘錄、傳記與訪談，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 2 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 長片產量穩定，約數年一部。 |
| volume（產量） | 3 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 導演十多部長片。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：常被形容反覆打磨劇本，但未找到可靠的一手來源，信心低。沒有可直接引用的來源，標為未知。 |
| breadth（跨領域） | 5 | 中 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 家庭劇、武俠、西部、科幻與 3D 都拍過。 |
| collab（協作） | 5 | 高 | [1](https://en.wikipedia.org/wiki/Ang_Lee) 與製片兼編劇 James Schamus 長期合作。 |

### 42. 艾爾·安納崔（El Anatsui）

`el-anatsui` · 藝術／雕塑家 · 20–21 世紀 · 男 · 非洲（迦納）

**軼事**：最多十四雙手一起縫，一天也只完成半平方英尺（[出處](https://hoodmuseum.dartmouth.edu/node/6646)：他說忙時工作室多達十四雙手，一天大約只能完成半平方英尺。）

| 特徵 | 分數 | 信心 | 出處／說明 |
| --- | ---: | --- | --- |
| night（深夜） | — | 未知 | **未知原因**：查過訪談與展覽資料，未找到記載其工作時段的可靠來源，標為未知。 |
| burst（爆發） | 1 | 中 | [1](https://hoodmuseum.dartmouth.edu/node/6646) 他說作品製作非常費工，一天大約只能完成半平方英尺。 |
| volume（產量） | — | 未知 | **未知原因**：單件作品耗時，但未找到可比較的作品總量紀錄，標為未知。 |
| iterate（反覆修改） | — | 未知 | **未知原因**：未找到描述其修改習慣的可靠來源，標為未知。 |
| breadth（跨領域） | 3 | 中 | [1](https://en.wikipedia.org/wiki/El_Anatsui) 1970 年代以木材為主，70 年代末轉向陶土，後來用回收鋁蓋。 |
| collab（協作） | 5 | 高 | [1](https://hoodmuseum.dartmouth.edu/node/6646) 除了全職工作室人員，還有學生與附近青年協助，忙時多達十四雙手。 |

## 未收錄的候選與原因

| 候選 | 原因 |
| --- | --- |
| 唐鳳 | 曾任數位發展部部長，屬政治人物。 |
| J. K. Rowling | 近年有公共爭議。 |
| 畢卡索 | 私生活與對待伴侶的方式有爭議。 |
| Richard Feynman | 對女性的言行有爭議。 |
| 芙烈達·卡蘿 | 政治色彩鮮明（共產黨員）。 |
| 金庸 | 曾參與香港基本法起草，帶政治色彩。 |
| 李遠哲 | 曾公開參與總統選舉表態，帶政治色彩。 |
| 鄧麗君 | 公開的工作習慣資料太少，難以給分。 |
| Wangari Maathai、Wole Soyinka、Chinua Achebe | 政治色彩鮮明或曾任公職。 |
| Ali Farka Touré、Youssou N'Dour | 曾任地方或國家公職。 |
| Zaha Hadid | 曾因卡達世界盃場館工人死亡問題的發言引發爭議。 |
| José Rizal、Pramoedya Ananta Toer | 政治色彩鮮明。 |

## 研究方法與限制

- 出處以英文維基百科為主，另有 Nobel 官方頁、Knuth 個人頁、Darwin Correspondence Project、MIT Technology Review、Scientific American、Hood Museum 訪談、Mason Currey《Daily Rituals》的公開摘錄，以及 *Paris Review* 訪談。維基百科與 Currey 摘錄都是二手來源，我沒有回頭核對它們引用的原始書目。
- 檢查時排除的誤傳都沒有用在分數或軼事裡，只記在 notes。例如：莫札特「從不修改」、《唐喬望尼》序曲「首演前一夜寫成」、宮本茂「延期的遊戲終究會變好」、愛因斯坦「每天睡十小時」、居禮夫婦「夜裡回棚屋看鐳發光」。
- 軼事每句不超過 30 字（以字素計）。
- 在世者只用公開資料：維基百科、公開訪談、個人網站。

