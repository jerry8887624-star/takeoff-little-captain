# 起飛吧！小機長

在瀏覽器裡開一架商務機：從機位滑行、跟著檢查點穿過滑行道、對準跑道中線，然後準時起飛。場景使用 [Polyfork](https://polyfork.dev) 的免費低面數 **Airport** 套件。

## 怎麼玩

給小朋友的短關卡。先學會滑行，再起飛，最後才在天上飛。每一關大約一分鐘。進度、星星、飛機顏色和貼紙存在這台裝置的瀏覽器裡，不用登入。

1. **慢慢滑**：跟著地面箭頭，滑到跑道口就好。
2. **撿星星**：同一條路，順手撿起星星。
3. **起飛囉**：滑到跑道，油門推滿，飛起來。
4. **讓巴士走**：巴士會慢慢開過聯絡道。停一下讓它先走，再起飛。
5. **飛過雲圈**：從跑道起飛，飛進金色圈圈。
6. **天上氣球**：圈圈再遠一點，還要碰到氣球。
7. **輕輕落地**：繞一小圈，遊戲會幫忙對準跑道，輕輕落地。

時間不會讓你失敗，畫面上的時鐘只是這關飛了多久。輕輕碰到飛機或建築會彈開一點，愛心會少一顆，但不會出現可怕的結束畫面。按住煞車久一點，飛機會慢慢往後滑。沒有碰撞、有把星星或氣球撿起來，就可以拿到三顆星。讓巴士走這一關不一樣：停下來，等巴士開過去，不要撞到，就有第三顆星。飛完一關就打開下一關。

星星夠了，可以在「飛機顏色」換成天空、香蕉、草莓或草地，也可以貼上星星、愛心或雲朵。

### 操作

左邊是轉彎，右邊是油門。畫面上的大箭頭指向下一個目標。天上和地面用同一套左右：按左邊，飛機就往畫面左邊轉。

| | |
| --- | --- |
| 轉彎 | A / D，或 ← →。手機用左側轉向盤。 |
| 油門 | W / ↑ 增加，S / ↓ 減少。手機用右側拉桿，放開後油門會停在那裡。起飛後，油門會讓飛機高一點或低一點，圈圈仍會把你輕輕帶過去。 |
| 煞車 | 空白鍵，或紅色「煞車」按鈕。 |
| 暫停 | Esc，或畫面上的「暫停」。 |
| 音效 | M，或標題畫面、抬頭顯示上的音效按鈕。 |

## 在本機執行

需要 Node.js 18 以上。

```bash
npm install
npm run dev
```

開啟 [http://127.0.0.1:47321](http://127.0.0.1:47321)。

正式靜態檔：

```bash
npm run build
npm run preview
```

`dist/` 是單一資料夾的靜態網站。資源路徑是相對的（`base: './'`），Polyfork 的 GLB 已經打包在 `dist/models/`，執行時不必再連到 Polyfork。放在網域根目錄或任一子路徑都可以。

## 公開架站

不需要後端，也不需要環境變數。`vite.config.js` 的 `base` 是 `'./'`，GitHub Pages 專案站（`https://<帳號>.github.io/<repo>/`）和其他子路徑都能載到腳本、字型與 `models/`。

### GitHub Pages

`.github/workflows/pages.yml` 會在推上 `main` 時執行 `npm ci` 與 `npm run build`，再把 `dist/` 部署到 GitHub Pages。Pages 的來源要設成 **GitHub Actions**。

在已登入 GitHub 的電腦上：

```bash
gh auth login
gh repo create takeoff-little-captain --public --source=. --remote=github --push
gh api --method POST /repos/<你的帳號>/takeoff-little-captain/pages -f build_type=workflow
```

網站會在 `https://<你的帳號>.github.io/takeoff-little-captain/`。權杖若用手建，需要能建立公開倉庫，並包含 `workflow`（才能推這個 Actions 檔）以及管理 Pages 的權限。

### 其他靜態主機

- **Vercel**：Framework 選 Vite，Build command 用 `npm run build`，Output directory 用 `dist`。
- **Netlify / Cloudflare Pages**：同樣的 build 指令與 `dist` 輸出。
- **任何靜態空間**：把 `dist/` 整份上傳，包含 `models/`。

## 素材與授權

飛機、建築、鋪面、燈光與地勤車輛都來自 Polyfork Airport 套件（`airport-43b137`）的低面數 GLB。套件頁：<https://polyfork.dev/kit/airport-43b137>。

網格檔為 **CC BY 4.0**：可以在遊戲裡使用，散布時需要註明出處。本專案沒有附上 `.mjs` 原始程式。遊戲迴圈、操縱、鏡頭、碰撞與介面是這個專案自己寫的，Polyfork 不提供那些。

完整檔名對照在 `src/load.js` 的 `ASSETS`。玩家駕駛的是 Business Jet（`business-jet-684611`）。

## Test shortcuts (URL parameters)

| Parameter | Effect |
| --- | --- |
| `?level=1..7` | Start on that flight |
| `?nocollide=1` | Ignore collisions (checkpoints and rings still count) |
| `?win=1&level=N&stars=1..3` | Jump to the flight-complete screen |
| `?final=1&stars=1..3` | Jump to the all-flights total-stars screen |
| `?lite=1` / `?lite=0` | Force / disable the low-end render path (touch devices use it by default) |
| `?bot` | Autopilot through the unlocked progression |
| `?spawn=runway` | Start lined up on runway 36, checkpoints done, ready to take off. Skips the countdown. |
| `?spawn=cp5` | Start just before checkpoint 5 |
| `?spawn=tower` | Start on the runway about 30 m from the control tower, facing it |
| `?spawn=truck` | Start on the taxiway, beside the service road |
| `?spawn=bump` | Face the parked airliner. The plane stays still until the throttle is pushed, then one hit. Does not save |
| `?spawn=busbump` | Use with `?level=4` (level 4 is chosen if `?level=` is omitted). The bus waits across the nose. Throttle hits it at once, then the bus drives away. One heart, a push back, no third star. Does not save |
| `?spawn=sky` | Start airborne, aimed at the first cloud ring (`?level=5` or `6`) |
| `?spawn=land` | Start on short final for the landing flight (`?level=7`) |

`?spawn=` works with `?level=1..7`. The game jumps straight into play, skipping the countdown. `?level=`, `?spawn=`, `?bot`, `?win=` and `?final=` do not write stars or unlock levels.
