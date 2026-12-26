<div align="center">

# 沙漏城 Hourglass City

**城市住在沙漏裡。每天傍晚，都要翻一次。**

[**▶ 線上試玩**](https://leeabc.github.io/hourglass-city/)

[![Deploy](https://github.com/leeabc/hourglass-city/actions/workflows/deploy.yml/badge.svg)](https://github.com/leeabc/hourglass-city/actions/workflows/deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![WebGPU + WebGL2](https://img.shields.io/badge/WebGPU_+_WebGL2-手寫引擎-990000)
![Runtime dependencies](https://img.shields.io/badge/執行期依賴-0-2ea44f)

![白天的沙漏城](docs/day.jpg)

</div>

> **English** — A roguelike city builder inside an hourglass. Build by day; at dusk the glass turns over and everything falls. The further a building falls the brighter it shines, and too far smashes it. Hand-written renderer for WebGPU and WebGL2, kept as a package of its own, procedurally built models, synthesised sound, no runtime dependencies, one self-contained HTML file. The interface is in Traditional Chinese.

## 目錄

- [玩法](#玩法)
- [操作](#操作)
- [特色](#特色)
- [技術架構](#技術架構)
- [開發](#開發)
- [部署](#部署)
- [授權](#授權)

## 玩法

撐過十二天，每天只有三步：

1. **蓋**：每天有 7 份沙，可以蓋 7 棟。同種、同級的建築，三棟相連就合併升級，最高第 5 級。
2. **翻**：傍晚把沙漏翻過來，整座城往另一頭掉。每掉 1 格，那棟的光就多一倍；但每掉滿 3 格，最前面就會碎一棟。
3. **亮**：晚上的光達到目標就能迎接天亮，並選一條新法則或一種新建築。不夠亮，玻璃會裂；裂三次，沙漏就碎了。

翻轉造成的合併，光是平常的 3 倍。把城市蓋成「翻過去剛好會連鎖」的樣子，就是這個遊戲的核心。

第一次玩，會有人陪你過完第一天：六步，每步只做一件事，隨時可以跳過。之後想複習，按標題的「怎麼玩」。

### 翻沙賭局

撐得夠久，第 18 天天亮時，瓶頸會升起一座小小的金沙漏，邀你賭一把。之後每三天來一次，不想賭，點一下就走。

1. **下注**：小賭輸了，今天少蓋 3 棟；中賭輸了，碎掉最亮的一棟；豪賭輸了，玻璃多一道裂痕。會讓沙漏碎掉的賭，不會讓你下。
2. **翻**：每次翻之前都看得到會贏的機會。贏了就往上爬一階，獎更大，下一次也更難，最多五階。
3. **收手，或再翻一次**：收手，獎就變成天上的一顆星，這一局的光從此都乘上它。翻輸了，這次的獎和賭注都沒了；已經在天上的星，誰也拿不走。

星光會一直疊上去，沒有上限。敢賭又懂得收手的城，能走到從沒有人到過的日子。

### 八種建築

| 建築 | 規則 | 第 1 級 → 第 5 級 |
| --- | --- | --- |
| 民居 | 旁邊每有一種別的建築，光 +50% | 沙磚小屋 → 萬家燈火 |
| 鐘樓 | 掉落的加成是別人的兩倍 | 掛鈴亭 → 大時鐘 |
| 花園 | 每站穩一天，光 +50%（最多 6 天）；一掉就重長 | 盆栽 → 世界樹 |
| 燈塔 | 自己不發光，旁邊每棟都多一份它的光 | 路燈 → 人造太陽 |
| 錨塔 | 釘在蓋的地方，還抓住左右兩棟 | 鐵釘屋 → 定海神針 |
| 鏡屋 | 合併時，可以當成任何一種建築 | 鏡亭 → 無相殿 |
| 石碑 | 每碎一棟，光 +50%（最多 6 棟） | 墓碑 → 永恆碑 |
| 風車 | 四周每有一個空格，光 +100% | 風向雞 → 風暴之眼 |

### 一晚的光有多亮

| 達到目標的 | 1 倍 | 2 倍 | 4 倍 | 8 倍 | 16 倍 |
| --- | --- | --- | --- | --- | --- |
| 稱號 | 夠亮了 | 燦爛 | 輝煌 | 璀璨 | 神蹟 |

每跨過一檔，天空、法陣、數字和計分條都會換一種樣子。

![夜晚跨檔](docs/night.jpg)

## 操作

| 動作 | 滑鼠／觸控 | 鍵盤 |
| --- | --- | --- |
| 選藍圖 | 點卡片，或直接拖到城裡 | <kbd>1</kbd>～<kbd>4</kbd> |
| 選位置、蓋下去 | 滑鼠點一格；觸控先點一次預覽，再點一次蓋下去 | 方向鍵，<kbd>Enter</kbd> 或 <kbd>空白鍵</kbd> |
| 偷看今晚 | 按住「偷看今晚」 | 按住 <kbd>P</kbd> |
| 翻轉 | 「翻轉」 | <kbd>F</kbd> |
| 賭局：選賭注 | 點賭注 | <kbd>1</kbd>～<kbd>3</kbd> |
| 賭局：翻 | 「翻！」「再翻一次」 | <kbd>F</kbd> |
| 賭局：不賭、收手 | 「不賭」「收手」 | <kbd>Enter</kbd> |
| 取消、設定 | 右上角選單 | <kbd>Esc</kbd> |

進度會存在瀏覽器裡，隨時可以離開。

## 特色

- **八種建築、五個等級**：40 個程式生成的模型，越高級外框越華麗，第 5 級各有專屬的完工演出。
- **27 條法則、16 個祕密、最高 8 級難度**，還有每天所有人都相同的「今日挑戰」。
- **翻沙賭局**：第 18 天起，用沙、用房子、用玻璃去賭永遠的星光。贏來的星會留在天上，一局玩得越久，天空越滿。
- **六種異象**：枯沙、地鳴、濃霧、連翻、嫉妒、空心，各自改變規則、天空與場景。
- **會生活的居民**：麵包師、園丁、衛兵、巫師、吟遊詩人、孩子、行商，以及貓、狗、兔子。他們聊天、歡呼、害怕、難過，翻轉時撐傘飄到另一頭。點一下會打招呼。
- **手機與桌機都能玩**，直式與橫式版面各自排過。

| 第 1～5 級的變化 | 滿級合成 |
| --- | --- |
| ![各級建築](docs/levels.jpg) | ![滿級合成](docs/fusion.jpg) |
| **六種異象** | **街上的居民** |
| ![六種異象](docs/omens.jpg) | ![居民](docs/folk.jpg) |

## 技術架構

執行期零依賴、零外部請求。模型、材質、天空與聲音都由程式碼產生，唯一的素材是三套只留用到字元的字型；全部打包進一個約 1.3 MB 的 `index.html`，直接用瀏覽器開檔案也能玩。

```mermaid
flowchart LR
  rules[rules.ts 純規則] -->|事件| director[director.ts 導演]
  main[main.ts 輸入與流程] -->|動作| rules
  director --> stage[view/ 場景、居民、特效]
  director --> hud[view/hud.ts 介面]
  director --> audio[audio.ts 合成音效與配樂]
  stage --> gfx[gfx/ 天空、玻璃、沙、居民的畫法]
  gfx --> engine[packages/engine 渲染引擎]
  worker[gfx/worker.ts 建模執行緒] --> engine
  engine --> webgpu[WebGPU]
  engine --> webgl[WebGL2]
```

| 路徑 | 內容 |
| --- | --- |
| `src/rules.ts` | 整個遊戲的規則，不碰畫面。`step` 改變狀態並回報發生了什麼；遊玩、預測、平衡機器人與測試共用同一份程式 |
| `src/content.ts` | 建築、法則、異象、祕密，以及所有決定手感的數字 |
| `src/director.ts` | 把規則回報的事件排成演出 |
| `src/view/` | 場景、居民、粒子與魔法、碎片、介面 |
| `src/gfx/` | 沙漏城專屬的畫法與著色器，以及所有模型 |
| `packages/engine/` | [`@leeabc/engine`](packages/engine/README.md)：不認識沙漏城的渲染引擎，可以拿去做別的遊戲 |
| `src/audio.ts` | Web Audio 即時合成的音效與配樂 |

每一格畫面依序經過：陰影圖 → MSAA 場景 → 環境光遮蔽與體積霧 → 玻璃折射 → 景深 → 粒子 → 泛光 → 調色。靜止時，陰影、遮蔽、霧與泛光輪流更新；解析度與特效量會依裝置的 GPU 自動調整。桌機以每秒 60 格為優先；手機固定每秒 30 格，省下的時間拿去畫得更清楚，最高到螢幕的 3 倍解析度。

手機另外省下看不見的工作：模型在建模時就只蓋到螢幕上看得出來的細節（圖鑑特寫仍用完整模型）。開場先量裝置畫得多快，再決定從哪一階畫質開始；玩到一半變慢（例如發熱）會在幾秒內降階，先減特效、再減解析度，之後量到有餘裕才升回來。

沙粒與火花由顯示卡自己產生、移動與繪製，最多同時 262,144 顆（手機 65,536 顆）。用 WebGPU 時，每一顆都會撞上玻璃、落在屋頂上彈開。

**瀏覽器需求**：WebGPU，或 WebGL2 加 `EXT_color_buffer_float`。Chrome 用 WebGPU；Safari 的 WebGPU 目前比較慢，所以用 WebGL2；WebGPU 不能用時會自動換成 WebGL2。網址加上 `?gpu=webgl2` 或 `?gpu=webgpu` 可以指定。已在 Chrome 與 WebKit（Safari 的核心）上測試。

## 開發

需要 [Bun](https://bun.sh) 1.2 以上。

```bash
git clone https://github.com/leeabc/hourglass-city.git
cd hourglass-city
bun install
bun run build        # 產生 dist/index.html
open dist/index.html # macOS；其他系統直接用瀏覽器開啟
```

| 指令 | 用途 |
| --- | --- |
| `bun run build` | 打包成單一檔案 `dist/index.html` |
| `bun run check` | 型別檢查 |
| `bun test` | 規則、模型與著色器的測試 |
| `bun run sim` | 讓不同實力的機器人各玩數千局，用來校準難度；`bun run sim 120 wager` 比較不同賭法能走多遠 |
| `bun run shaders` | 改過著色器後，由 WGSL 重新產生 WebGL2 用的 GLSL（需要 `cargo install naga-cli`） |
| `bun run example` | 打包只用引擎的範例場景 `dist/example.html` |
| `scripts/fonts.sh` | 新增文字後，重新產生只含用到字元的字型（需要 Python 3 與網路） |

## 部署

推送到 `main` 後，[GitHub Actions](.github/workflows/deploy.yml) 會依序執行型別檢查、測試與打包，全部通過才發佈到 GitHub Pages。

## 授權

- 程式碼：[MIT License](LICENSE)。
- 字型：[Noto Serif TC](https://fonts.google.com/noto/specimen/Noto+Serif+TC)、[Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC)、[Cinzel](https://fonts.google.com/specimen/Cinzel)，採 SIL Open Font License 1.1，全文見 [`assets/`](assets/)。
