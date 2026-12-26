# @leeabc/engine

[沙漏城](../../README.md)的渲染引擎，獨立成一個不認識任何遊戲的套件。零執行期依賴，同一份程式可以跑在 WebGPU 與 WebGL2 上。

適合這樣的遊戲：一個可以整個放進鏡頭的立體場景，模型由程式碼產生，重視光影與特效。沒有物理引擎、骨架動畫、模型檔匯入，也不支援開放世界。

## 從範例開始

[`example/`](example) 是最小的完整場景：會轉的零件、日光、天空、噴泉與穩定的幀率，約 100 行。

```bash
bun run example        # 在專案根目錄執行，產生 dist/example.html
```

| 檔案 | 做什麼 |
| --- | --- |
| `models.ts` | 用 `Kit` 描述模型：材質、會動的零件、怎麼蓋 |
| `worker.ts` | 一行 `serve(MODELS)`，在背景執行緒建模，不卡畫面 |
| `shaders.ts` | 這個遊戲自己的著色器，用引擎的積木（`FRAME`、`SKY`、`LIGHT`…）拼出來 |
| `main.ts` | 繼承 `Renderer`，每一格交出一個 `Scene` |

## 內容

| 模組 | 內容 |
| --- | --- |
| `gpu/` | 仿 WebGPU 的一層薄介面，`open(canvas, GLSL)` 會挑合適的底層：WebGPU，或 WebGL2 |
| `Renderer` | 陰影、多重取樣、環境光遮蔽、體積霧、景深、泛光、調色。遊戲覆寫 `sums`、`shadows`、`solids`、`haze`、`panes`、`air` 加入自己的東西 |
| `Swarm` | 大量粒子。`emit({ at, n, life, … })` 只說在哪裡噴多少，其餘由顯示卡負責 |
| `Pace` | 維持穩定的步調，桌機每秒 60 格、手機 30 格：`tune()` 開場量出適合的畫質，玩到一半變慢就降階；在停頓處呼叫 `adapt()`，量到有餘裕才升階 |
| `Kit` | 建模工具，含 16 種材質、倒角、烘焙的環境光遮蔽與距離簡化 |

## 小螢幕

建構 `Renderer` 時給 `sight`，就是為手機而畫：

```ts
super(gpu, worker, MODELS, { least: 0.0077, lean: 0.32 }); // 看得見的最小長度，以及視線偏離 z 軸的最大角度（弧度）
```

- 建模時略過比 `least` 還小的零件、倒角與圓弧，以及從正面 `lean` 角度內看不到的面。鏡頭會繞到背後的遊戲不能用。
- 每秒只畫 30 格，但最高畫到螢幕的 3 倍解析度（桌機最高 2 倍）。
- 陰影圖縮小，環境光遮蔽、霧、景深與泛光也畫得更小。
- 一個模型要放大到填滿畫面時，用 `closeup(name)` 取得完整模型的名字。同時只會保留一個。

## 著色器

只寫 WGSL。WebGL2 用的 GLSL 由 `scripts/translate.ts` 透過 [naga](https://github.com/gfx-rs/wgpu/tree/trunk/naga) 產生，並存進版本庫：

```bash
bun packages/engine/scripts/translate.ts <匯出 SHADERS 的模組> <輸出.ts>
```

轉換時會多做兩件事，因為少了任何一件，WebGL2 的每格時間都會明顯變長：

- **迴圈還原成有上限的 `for`**。naga 一律輸出 `while (true)`，瀏覽器會為這種迴圈加上防護，顯示卡因此無法展開它。
- **uniform block 拆成個別的 uniform**。在 Mac 上，Chrome 每畫一次就要轉換一次整個緩衝區。

## 限制

- WebGPU 的多重取樣固定 4 倍；WebGL2 在高解析度螢幕上用 2 倍。
- uniform block 裡的陣列只能是 `vec4f` 或 `mat4x4f`。
- `Swarm` 在 WebGL2 上沒有碰撞，粒子會穿過物體；少於 80 顆的一次噴發會略過。
- Safari 有 WebGPU，但編譯大型著色器的結果慢很多（同一格 13.5 ms，WebGL2 是 5.5 ms），所以預設用 WebGL2。
