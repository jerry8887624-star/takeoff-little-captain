# 起飛吧！小機長

在瀏覽器裡開一架商務機：從機位滑行、跟著檢查點穿過滑行道、對準跑道中線，然後準時起飛。場景使用 [Polyfork](https://polyfork.dev) 的免費低面數 **Airport** 套件。

## 怎麼玩

三個航班，一關比一關忙。

1. **晨間離場**：機坪很安靜，跟著黃色檢查點走到跑道 36。
2. **讓行地勤**：油罐車會橫切滑行道，先停下來讓它過去。
3. **趕場起飛**：時間更短，滑行道和聯絡道都有車。

分數看三件事：剩下多少時間、通過檢查點時有多貼近中心、全程有沒有受損。撞到車輛、其他飛機或建築，只有較重的撞擊（接近速度大約超過 4 公尺／秒）會算一次受損；一直貼著牆推油門不會再扣。三次就取消航班。離開鋪面會變得很慢，從草地上輕輕碰上建築只會被擋住、不會扣血（這是故意的，讓遊玩更友善）。時間歸零一樣失敗。

### 操作

| | |
| --- | --- |
| 轉彎 | A / D，或 ← →。手機用左側轉向盤。 |
| 油門 | W / ↑ 增加，S / ↓ 減少。手機用右側拉桿，放開後油門會停在那裡。 |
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
| `?level=1..3` | Start on that flight |
| `?nocollide=1` | Ignore collisions (checkpoints still count) |
| `?win=1&level=N&stars=1..3` | Jump to the flight-complete screen |
| `?final=1&stars=1..3` | Jump to the all-flights total-stars screen |
| `?lite=1` / `?lite=0` | Force / disable the low-end render path (touch devices use it by default) |
| `?bot` | Autopilot |
| `?spawn=runway` | Start lined up on runway 36, all checkpoints done, ready to take off. Skips the countdown. |
| `?spawn=cp5` | Start just before checkpoint 5 |
| `?spawn=tower` | Start on the runway about 30 m from the control tower, facing it |
| `?spawn=truck` | Start on the taxiway, just north of the QK256 / QK512 tanker crossing |

`?spawn=` works with `?level=1..3` (for the tanker, use `?level=2` or `?level=3`). The game jumps straight into play, skipping the 3-second countdown.
