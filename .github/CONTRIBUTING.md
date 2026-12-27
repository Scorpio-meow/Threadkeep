# 貢獻指南

感謝你願意協助改進 Threadkeep！這份文件說明如何回報問題、提出建議，以及送出 Pull Request 前需要知道的事。

參與本專案即表示你同意遵守[貢獻者行為準則](./CODE_OF_CONDUCT.md)。

## 目錄

- [回報問題](#回報問題)
- [提出功能建議](#提出功能建議)
- [開發環境](#開發環境)
- [架構規範](#架構規範)
- [測試](#測試)
- [文件同步](#文件同步)
- [Commit 訊息](#commit-訊息)
- [送出 Pull Request](#送出-pull-request)
- [發布新版本](#發布新版本)
- [授權](#授權)

## 回報問題

請到 [Issues](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose) 選擇對應的範本：

| 範本 | 適用情境 |
| :--- | :--- |
| 擷取結果不正確 | 沒有出現儲存提示、內文混進按鈕文字、換行不見、時間或作者抓錯、被誤判為失效。通常是 Threads 改版造成 |
| 功能異常 | Popup、控制面板、即時預覽、更新、匯入匯出等操作出錯 |
| 無障礙問題 | 無法用鍵盤或輔助技術操作、對比不足、焦點遺失，詳見[無障礙聲明](../ACCESSIBILITY.md) |
| 功能建議 | 新功能或既有功能的改善 |

回報前請注意：

- **安全漏洞不要開公開 Issue**，請依[安全政策](./SECURITY.md)私下回報。
- 先搜尋是否已有相同的 Issue，並確認使用的是[最新版本](https://github.com/Scorpio-meow/Threadkeep/releases/latest)。
- 只附上**公開貼文**的網址。完整備份檔含有你收藏的所有貼文，請只貼出與問題相關的那一筆。
- 擷取問題請附上 Threads 的介面語言與頁面類型（動態牆、貼文頁、個人檔案頁）。

## 提出功能建議

本專案刻意維持零依賴、不需要建置、資料只存在瀏覽器本機的設計。較大的功能（新增權限、新的對外連線、改變儲存格式）請先開 Issue 討論，確認方向後再動手，以免做了白工。

## 開發環境

只需要 Chrome 或 Edge 123 以上（或其他 Chromium 瀏覽器）。執行自動測試另外需要 [Bun](https://bun.sh/)。

1. Fork 並複製專案：

   ```bash
   git clone https://github.com/<你的帳號>/Threadkeep.git
   ```

2. 開啟 `chrome://extensions/`（Edge 是 `edge://extensions/`），打開「開發人員模式」。
3. 點「載入未封裝項目」，選擇專案根目錄（有 `manifest.json` 的那一層）。

修改後要這樣才會生效：

| 修改的檔案（`src/`） | 重新載入擴充功能 | 重新整理 Threads 分頁 | 重新打開 Popup 與控制面板 |
| :--- | :---: | :---: | :---: |
| `content/` | 要 | 要 | |
| `background/` | 要 | | |
| `shared/article-store.js`、`shared/sound.js`、`sounds/` | 要 | 要 | 要 |
| `shared/media-store.js` | 要 | | 要 |
| `shared/` 其他檔案 | | | 要 |
| `popup/`、`dashboard/` | | | 要 |
| `manifest.json` | 要 | 要 | 要 |

**看訊息的地方**：

- `content.js`：Threads 分頁的主控台
- `background.js`：擴充功能頁面的「Service Worker」連結
- Popup：在面板上按右鍵選「檢查」
- 控制面板：直接按 `F12`

## 架構規範

系統架構與各部分的做法見[技術說明](../docs/architecture.md)。

### 基本原則

- **零外部依賴**：不引入 npm 執行期套件、外部 CDN 腳本或框架。
- **嚴格 CSP**：HTML 禁止 `style="..."` 與 `onclick="..."`，事件一律用 `addEventListener` 綁定。由程式決定的數值用 JS 設定 CSS 變數或單一屬性。
- **不使用原生對話框**：`confirm()`、`alert()`、`prompt()` 一律改用頁內對話框。Popup 失焦時原生對話框會一起關閉並回傳預設值，容易誤觸刪除。
- **權限最小化**：新增 `permissions` 或 `host_permissions` 前，請先在 Issue 說明理由。

### 安全

- 內文、作者、標籤等來自網頁的字串，以 `textContent` 或 `escapeHtml` 輸出；連結與 iframe 來源經過 `sanitizeUrl`。
- 接收 `postMessage` 時必須驗證來源視窗與網域。
- 從 `content.js` 對父視窗送訊息前，先用 `getExtensionParentOrigin()` 確認父視窗是本擴充功能，並把回傳的來源當成目標，不要用 `'*'`。訊息不要放使用者資料，名稱沿用 `THREADS_EMBED_` 前綴。
- 產生內嵌碼一律呼叫 `buildThreadsEmbedCode`，不要自己拼 HTML，也不要沿用頁面或匯入檔裡的版本。

### 無障礙

- 新的對話框要有 `role="dialog"`、`aria-modal="true"`、焦點鎖定與焦點還原。對話框裡的元件不要用 `transition: all`，否則開啟時的聚焦會失敗。
- 可點擊的元素用 `button`，點擊區域至少 24×24px；停用用 `disabled`，不要只靠 `pointer-events: none`。
- 卡片上重複出現的控制項，`aria-label` 用 `getArticleLabel` 帶上是哪一篇。
- 重畫清單或卡片時，用 `captureCardFocus`／`restoreCardFocus` 保留焦點。
- 只改變畫面的結果（搜尋、篩選）用 `announce()` 念出來。

### 介面

先找 `ui.css` 現成的元件（`.btn`、`.field`、`.select`、`.check`、`.switch`、`.menu`、`.modal-*`、`.toast`、`.tag-chip`、`.badge`）。需要新樣式時：

| 項目 | 規則 |
| :--- | :--- |
| 顏色 | 定義在 `:root`，用 `light-dark()` 同時給淺色與深色值，文字對比兩者都至少 4.5:1 |
| 顏色的角色 | `--primary`（墨黑）給主要按鈕、勾選框、開關與選中的標籤；`--accent`（香檳金）給選中的卡片、分頁底線、焦點與進度條；`--danger` 只給刪除、停止、失效與錯誤訊息 |
| 字級 | 只用 12、14、16、20px（`--fs-meta`、`--fs-ui`、`--fs-read`、`--fs-title`） |
| 字重 | 用 `--fw-regular` 到 `--fw-semibold`，深色模式會自動減輕 |
| 線條與圓角 | 線條 0.5px；圓角只用 6px（按鈕、欄位）與 10px（卡片、浮層） |
| 焦點 | `outline: 2px solid var(--focus)`，在提示這類反色底上改用 `--on-ink`；確認沒有被 `overflow` 裁切 |
| 高對比模式 | 只靠背景色區分的狀態，在 `@media (forced-colors: active)` 補上系統顏色的外框 |
| 動態 | 在 `prefers-reduced-motion: reduce` 下關閉 |

### 聲音

- 把 Ogg Opus 檔放進 `sounds/`，登記到 `sound.js` 的 `SOUND_EFFECT_FILES`。要在 Threads 頁面播放，還得加進 `manifest.json` 的 `web_accessible_resources`。
- 只在真的成功或失敗時呼叫 `playSound`，使用者取消不播。畫面與朗讀仍要傳達同樣的結果。
- 音源必須有明確的 CC0 或相容授權。

### 修改擷取邏輯

- 擷取邏輯只有 `content.js` 一份。控制面板的 `extractPostInfoFromPage` 會直接呼叫頁面上的 `findPostElementFromPostLink`、`readOriginalText`、`extractPostContent` 與 `extractTags`；改名或改參數時要一併修改。
- `background.js` 的 `readPostFromPage` 注入頁面執行，不能使用函式外的變數。
- [介紹頁](https://scorpio-meow.github.io/Threadkeep/)的互動示範會從 `main` 分支載入 `content.js`，呼叫 `cleanExtractedPostContent` 與 `isLikelyThreadsFallbackDescription`；改名或移除時要一併修改 `docs/assets/js/cleaner-worker.js`。

## 測試

### 自動測試

```bash
bun test tests/
```

涵蓋內文擷取與清洗、儲存按鈕、圖片與影片、匯入匯出、刪除與復原、更新寫回、舊資料搬移、預覽訊息驗證，以及各文件的版本號是否一致。送出 PR 後 GitHub Actions 也會自動執行。

### 手動測試清單

自動測試不會開啟真正的 Threads 頁面，送出 PR 前請依改動範圍手動驗證。

**儲存**

- [ ] 在動態牆、貼文頁與個人檔案頁，各用一次 Threadkeep 按鈕與「分享」→「內嵌程式碼」儲存；`/post/` 與 `/t/` 兩種網址都要能存。
- [ ] 每篇貼文只有一顆按鈕，往下捲新載入的也有；存過的打勾，在控制面板刪除後變回未儲存；點按鈕不會打開貼文。
- [ ] 內文保留換行，沒有混進按鈕文字。引用貼文存到外層那篇，自動翻譯的貼文存下原文。

**圖片與影片**

- [ ] 單圖、多圖輪播、有聲影片、圖片加影片、引用貼文：「媒體」分頁的數量與順序正確，影片有聲音，沒有混進被引用貼文的圖片。
- [ ] 只有配樂的貼文不會多出一支影片。
- [ ] 刪除所有圖片後執行「更新資料」，圖片補回來。
- [ ] 刪除貼文後按「復原」，媒體還在；提示消失後用量減少。

**Popup 與控制面板**

- [ ] 6 種篩選、6 種排序、標籤與作者的展開、搜尋。
- [ ] 不同視窗寬度與「展開全文」後，瀑布流沒有重疊。
- [ ] 批次勾選與半選、批次刪除與復原、匯出選單的範圍標題。
- [ ] 預覽抽屜：開關與焦點、左右方向鍵、逾時與重新載入、不能內嵌的貼文顯示中文說明。

**更新**

- [ ] 暫停、繼續、停止；勾選與未勾選時的範圍；失效標記與恢復。
- [ ] 更新後匯出完整備份：只開放登入者觀看的貼文是 `"embeddable": false`，一般貼文是 `true`。

**匯入匯出**

- [ ] 三種 `.js` 與 JSON 匯出檔能再匯入，也能在 Popup 貼上匯入；合併與完全覆寫（含二次確認）。
- [ ] Markdown 與 CSV 用筆記軟體和 Excel 打開，換行與中文正常。
- [ ] 「含圖片和影片」的檔案打得開；再選同一個資料夾會顯示「已更新」，沒有變動的不重寫；取消選擇顯示「已取消匯出」。

**外觀、鍵盤與聲音**

- [ ] 只用鍵盤完成上述操作，焦點不會跳回頁首。
- [ ] 淺色、深色、跟隨系統，以及 Windows 高對比模式。
- [ ] 系統開啟「減少動態效果」時，動畫都停用。
- [ ] 儲存、複製、刪除、復原、完成與錯誤各有對應的音效，取消時沒有聲音，關掉後三處都不出聲。

**升級**（改到儲存格式時）

- [ ] 用 2.8.0（含）以前的版本存一篇，再換成新版並打開控制面板，內嵌碼變成 `data-theme="auto"`，內文、標籤與時間不變；第二次開啟時主控台不再出現「已修正 N 篇」。

## 文件同步

使用者看得到的行為改變，請一併更新對應的文件：

| 改了什麼 | 要更新 |
| :--- | :--- |
| 操作方式或介面文字 | [使用手冊](../docs/guide.md)；README 或介紹頁（`docs/index.html`）有提到的話也要改 |
| 儲存欄位、匯出格式、匯入規則 | [資料格式](../docs/data-format.md)、[llms.txt](../llms.txt)（英文）與匯入匯出模組；介紹頁也有三種 `.js` 匯出檔的範例 |
| 內部做法、檔案位置、權限 | [技術說明](../docs/architecture.md)、llms.txt；權限另外寫在 README 和介紹頁 |
| 過濾規則的數量（目前 44 條） | 技術說明、llms.txt |
| 無障礙行為 | [無障礙聲明](../ACCESSIBILITY.md) |

同一件事只寫在一份文件裡，其他地方放連結。版本號與[更新紀錄](../CHANGELOG.md)由維護者在發布時整理，PR 不需要修改，但請在說明中寫出對使用者的影響。

## Commit 訊息

沿用 [Conventional Commits](https://www.conventionalcommits.org/zh-hant/v1.0.0/) 格式，說明以繁體中文撰寫：

```text
<type>(<scope>): <說明>
```

- 常用 type：`feat`（新功能）、`fix`（修正）、`refactor`（重構）、`docs`（文件）、`test`（測試）、`chore`（雜項）。
- scope 可省略，常見的有 `extractor`、`dashboard`、`ui`、`security`、`embed`。
- 例：`fix(extractor): 修復貼文內含翻譯按鈕時無法正常提取內文的問題`

## 送出 Pull Request

1. 從 `main` 建立分支，一個 PR 只處理一件事。
2. 依上方清單測試，並更新相關文件。
3. 送出 PR 時填寫範本，介面變更請附上修改前後的截圖。
4. 確認 PR 頁面上的「測試與打包」通過。打包好的安裝檔可以在該次執行的 Artifacts 下載試用。
5. 維護者審查後可能會請你調整，合併方式由維護者決定。

## 發布新版本

以下步驟由維護者執行：

1. 更新 `manifest.json` 的 `version`，把[更新紀錄](../CHANGELOG.md)的「未發布」改成 `## [版本號] - 日期`，並同步 README（徽章與「目前版本」）、llms.txt、SECURITY.md 與 ACCESSIBILITY.md。漏改任何一處，自動測試都會失敗並指出是哪個檔案。
2. 提交並推送到 `main`，等 CI 通過。
3. 建立並推送與版本號相同的標籤：

   ```bash
   git tag v<版本號>
   git push origin v<版本號>
   ```

4. GitHub Actions 會重新測試、打包，並用更新紀錄中這一版的內容建立 Release，附上 `Threadkeep-版本號.zip`。

標籤與 `manifest.json` 的版本不同，或更新紀錄沒有這一版時會停止，不會發布。標籤已經有 Release 時，會更新它的說明和安裝檔。

Dependabot 每月檢查一次流程用到的 GitHub Actions，有新版時會開一個 PR，確認「測試與打包」通過後再合併。Bun 不在檢查範圍內，要更新時修改 `.github/workflows/ci.yml` 的 `bun-version`。

## 授權

送出貢獻即表示你同意該貢獻以本專案的 [MIT 授權條款](../LICENSE)釋出。
