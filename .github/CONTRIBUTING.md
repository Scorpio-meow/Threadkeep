# 貢獻指南

感謝你願意協助改進「Threadkeep」！這份文件說明如何回報問題、提出建議，以及送出 Pull Request 前需要知道的事。

參與本專案即表示你同意遵守[貢獻者行為準則](./CODE_OF_CONDUCT.md)。

## 目錄

- [回報問題](#回報問題)
- [提出功能建議](#提出功能建議)
- [開發環境](#開發環境)
- [架構規範](#架構規範)
- [手動測試清單](#手動測試清單)
- [文件同步](#文件同步)
- [Commit 訊息](#commit-訊息)
- [送出 Pull Request](#送出-pull-request)
- [發布新版本](#發布新版本)
- [授權](#授權)

## 回報問題

請到 [Issues](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose) 選擇對應的範本：

| 範本 | 適用情境 |
| :--- | :--- |
| 擷取結果不正確 | 沒有出現儲存提示、內文夾雜 UI 雜訊、換行被壓平、發文時間或作者抓錯、被誤判為失效貼文。通常是 Threads 改版造成。 |
| 功能異常 | Popup、控制面板、即時預覽、更新佇列、匯入匯出等介面操作出錯。 |
| 無障礙問題 | 無法用鍵盤或輔助技術操作、對比不足、焦點遺失等，詳見[無障礙聲明](../ACCESSIBILITY.md)。 |
| 功能建議 | 新功能或既有功能的改善。 |

回報前請注意：

- **安全漏洞不要開公開 Issue**，請依[安全政策](./SECURITY.md)私下回報。
- 先搜尋是否已有相同的 Issue，並確認使用的是 `main` 分支的最新版本（版本號見 `chrome://extensions/` 或 [manifest.json](../manifest.json)）。
- 只附上**公開貼文**的網址。完整備份檔含有你收藏的所有貼文，請只貼出與問題相關的那一筆，並移除不想公開的內容。
- 擷取問題請盡量附上 Threads 的介面語言與頁面類型（動態牆、貼文頁、個人檔案頁），過濾規則會因語言而不同。

## 提出功能建議

本專案刻意維持零依賴、零建置、資料只存在瀏覽器本機的設計。較大的功能（新增權限、新的對外連線、改變儲存格式）請先開 Issue 討論，確認方向後再動手，以免做了白工。

## 開發環境

不需要安裝 Node.js、套件或任何建置工具，只要一個支援 Manifest V3 的 Chromium 瀏覽器（Chrome、Edge 123 以上，或 Brave 等；`manifest.json` 設了 `minimum_chrome_version`）。

1. Fork 並複製專案：
   ```bash
   git clone https://github.com/<你的帳號>/Threadkeep.git
   ```
2. 開啟 `chrome://extensions/`（Edge 為 `edge://extensions/`），打開右上角的「開發人員模式」。
3. 點「載入未封裝項目」，選擇專案根目錄（包含 `manifest.json` 的資料夾）。

修改後要讓變更生效：

| 修改的檔案 | 生效方式 |
| :--- | :--- |
| `manifest.json` | 在擴充功能頁按「重新載入」 |
| `content.js`、`styles.css` | 在擴充功能頁按「重新載入」，**再重新整理 Threads 分頁**，否則舊的腳本仍在執行 |
| `sound.js`、`sounds/` | 在擴充功能頁按「重新載入」、重新整理 Threads 分頁，並重新開啟 Popup 與控制面板（三處都會載入 `sound.js`） |
| `article-store.js` | 在擴充功能頁按「重新載入」、重新整理 Threads 分頁，並重新開啟 Popup 與控制面板（三處都會載入它） |
| `background.js`、`mp4-merge.js` | 在擴充功能頁按「重新載入」 |
| `media-store.js` | 在擴充功能頁按「重新載入」，並重新開啟 Popup 與控制面板（背景程式也會載入它） |
| `theme.js`、`ui.css`、`ui.js`、`article-list.js` | 重新開啟 Popup，並重新整理控制面板分頁 |
| `popup.*` | 關閉後重新開啟 Popup |
| `dashboard.*` | 重新整理控制面板分頁 |

偵錯時：Popup 可在面板上按右鍵選「檢查」開啟開發者工具；`content.js` 的訊息出現在 Threads 分頁的主控台；`background.js` 的訊息從擴充功能頁的「Service Worker」連結查看；控制面板直接在該分頁按 `F12`。

## 架構規範

完整說明見 README 的[開發注意事項與架構規範](../README.md#開發注意事項與架構規範)，系統架構、核心演算法與資料模型見 README 的[技術說明](../README.md#技術說明)。重點如下：

- **零外部依賴**：不引入 npm 執行期套件、外部 CDN 腳本或框架。
- **嚴格 CSP**：HTML 禁止 `style` 屬性（`style="..."`）與行內事件（`onclick="..."`），事件一律用 `addEventListener` 綁定；需要由程式決定的數值（瀑布流跨列數、游標光斑位置、淡入順序等）由 JS 設定 CSS 變數或單一屬性。
- **不使用原生對話框**：`confirm()`、`alert()`、`prompt()` 一律改用頁內 Modal。Popup 失焦時原生對話框會連同 Popup 一起關閉並回傳預設值，容易誤觸破壞性操作。
- **安全渲染**：貼文內文、作者、標籤等來自網頁的字串一律以 `textContent` 或 `escapeHtml` 輸出，連結與 iframe 來源經過 `sanitizeUrl`；`postMessage` 必須驗證來源網域。
- **無障礙**：新 Modal 需有 `role="dialog"`、`aria-modal="true"`、焦點鎖定與焦點還原；可點擊元素用 `button`，點擊區域至少 24×24px（現有勾選框尚未達到，見 ACCESSIBILITY.md 的已知限制）；停用狀態用 `disabled` 屬性，不要只靠 `pointer-events: none`。
- **螢幕閱讀器與焦點**：卡片上重複出現的控制項（勾選框、刪除等），`aria-label` 要用 `getArticleLabel` 帶上是哪一篇；重畫清單或卡片時，用 `captureCardFocus`／`restoreCardFocus` 保留焦點，不要讓焦點掉回 `body`；搜尋、篩選這類只改變畫面的結果，用 `announce()` 寫進 `#liveStatus`。對話框內會出現的元件不要用 `transition: all`：遮罩切換 `visibility` 時，子元素若也轉場 `visibility`，開啟後的第一個畫面仍是隱藏狀態，初始聚焦會失敗。
- **顏色與焦點樣式**：顏色一律定義在 `ui.css` 的 `:root`，用 `light-dark(淺色值, 深色值)` 同時給出兩種模式（`data-theme` 會改 `color-scheme`，所以手動選淺色或深色也會生效），文字對比兩種模式都至少 4.5:1。角色分工：墨黑 `--primary` 給主要按鈕、勾選框、開關與按下的分類；香檳金 `--accent` 給選中的卡片、焦點、分頁底線、進度條與重點數字；`--danger` 只給刪除、清除與失效。只靠背景色區分的狀態（例如選取、目前的分頁），要在 `@media (forced-colors: active)` 區塊用系統顏色補上外框。按鈕、連結、勾選框與輸入框的焦點一律是 `outline: 2px solid var(--focus)`（輸入框 `outline-offset: 0`），要確認沒有被 `overflow` 裁切。
- **版面與字型**：先用 `ui.css` 現成的元件（`.btn` 各變體、`.field`、`.select`、`.check`、`.switch`、`.menu`、`.modal-*`、`.toast`、`.tag-chip`、`.badge`）。底色分 `--paper`、`--sheet`、`--raised`、`--wash` 幾階，線條用 0.5px 的 `--hairline`，圓角只用 6px（按鈕、欄位）與 10px（卡片、浮層），陰影只給浮層與滑過的卡片。字級只用 12、14、16、20px（`--fs-meta`、`--fs-ui`、`--fs-read`、`--fs-title`）；字重寫 `var(--fw-regular)` 到 `var(--fw-semibold)`，深色模式會自動減 40。內文字型是 Geist 與 Noto Sans TC，程式碼 Geist Mono，標題與數字用 `--font-display`（Playfair Display、Noto Serif TC），數字請加 `.num` 取得等高等寬數字。新的動態效果要在 `prefers-reduced-motion: reduce` 下關閉。
- **聲音**：新增音效時把 Ogg Opus 檔放進 `sounds/`、登記到 `sound.js` 的 `SOUND_EFFECT_FILES`，只在真的成功或失敗時呼叫 `playSound`（使用者取消不播）；要在 Threads 頁面播放還得加進 `manifest.json` 的 `web_accessible_resources`。音效只能補充，畫面與 `#liveStatus` 仍要傳達同樣的結果。音源必須有明確的 CC0 或相容授權。
- **內嵌碼主題**：存下的內嵌碼一律是 `data-theme="auto"`。產生內嵌碼時一律呼叫 `article-store.js` 的 `buildThreadsEmbedCode`，不要自己拼 HTML，也不要沿用頁面或匯入檔裡的版本；它會先確認是 Threads 網址並跳脫字元。讀取時 `loadArticleRecords` 會以 `rebuildStoredEmbedCodes` 用貼文網址重新產生已存的內嵌碼。
- **權限最小化**：新增 `permissions` 或 `host_permissions` 前請先在 Issue 說明理由。

修改 `content.js` 的清洗函式（`cleanExtractedPostContent`、`isLikelyThreadsFallbackDescription`）時另外注意：

- 擷取邏輯只有 `content.js` 一份。`dashboard.js` 的 `extractPostInfoFromPage` 注入背景分頁後，直接呼叫該分頁上 `content.js` 的 `findPostElementFromPostLink`、`readOriginalText`、`extractPostContent` 與 `extractTags`；重新命名或改變這些函式的參數時，要一併修改 `extractPostInfoFromPage`。`extractPostInfoFromPage` 唯一自己的擷取規則是讀不到原文、畫面上也沒有內文時改用 `og:description`，由 `tests/post-info.test.js` 測試；同一份測試也涵蓋 `applyActivePostInfo` 寫回時保留原有內文。
- 內文優先由背景程式的 `readPostFromPage` 從 Threads 頁面自己的資料讀取，清洗函式只處理讀不到時的畫面文字。`readPostFromPage` 以 `world: 'MAIN'` 注入頁面執行，不能使用函式外的變數。
- `content.js` 會注入所有 threads.com 框架，包括其他網站上的 Threads 內嵌 iframe。對父視窗送訊息一律先用 `getExtensionParentOrigin()` 確認父視窗是本擴充功能，並把它回傳的來源當成 `postMessage` 的目標，不要用 `'*'`；訊息只放型別、高度與內嵌頁自己的路徑，不要放使用者資料，新訊息沿用 `THREADS_EMBED_` 前綴。
- [GitHub Pages 介紹頁](https://scorpio-meow.github.io/Threadkeep/)的互動示範會直接從 `main` 分支載入 `content.js` 並呼叫這兩個函式。重新命名或移除會讓示範失效，請一併修改 `docs/assets/js/cleaner-worker.js`。

## 手動測試清單

`tests/` 的自動測試涵蓋內文擷取與清洗、儲存按鈕、圖片影片儲存、匯入匯出（含更新匯出資料夾）、刪除與復原、更新寫回、舊資料搬移、預覽訊息驗證與版本號一致性，送出 PR 後 GitHub Actions 會自動執行。想先在本機執行，安裝 [Bun](https://bun.sh/) 後在專案根目錄輸入 `bun test tests/`。

自動測試不會開啟真正的 Threads 頁面，送出 PR 前仍請依改動範圍手動驗證：

- **擷取**：在動態牆、貼文頁與個人檔案頁各點一次 Threadkeep 按鈕與「分享」→「內嵌程式碼」，確認出現儲存提示，內文保留換行且不含 UI 雜訊；`/post/` 與 `/t/` 兩種網址都要能存。引用別人貼文的貼文要存到外層那一篇。Threads 自動翻譯的貼文要存下原文。每篇貼文只能有一顆按鈕，往下捲新載入的貼文也要有；存過的顯示打勾，在控制面板刪除後要變回未儲存；點按鈕不會打開貼文。
- **圖片與影片**：分別儲存單圖、多圖輪播、有聲影片、圖片加影片，以及引用別人貼文的貼文，在預覽抽屜的「媒體」分頁確認數量與順序正確、影片有聲音、引用貼文的圖片沒有混進來。只有配樂的貼文不能多出一支影片。在「設定」刪除所有圖片後執行「更新貼文資料」，圖片要補回來。刪除貼文後按「復原」，媒體要還在；提示消失後用量要減少。
- **內嵌主題**：存下的內嵌碼開頭要是 `<blockquote data-theme="auto"`。用 2.8.0（含）以前的版本各存一篇（或匯入一份含白色與深色內嵌碼的備份），升級後打開控制面板，兩篇都要變成 `data-theme="auto"`，內文、標籤與時間不變；再打開一次，主控台不能再出現「已修正 N 篇貼文的網址或內嵌程式碼」。匯入後立刻匯出，檔案裡也要是 `data-theme="auto"`。
- **Popup**：搜尋、6 種篩選、6 種排序、單篇刪除與復原、複製內嵌碼、「更多」選單的匯入（選檔與貼上）與六種匯出，以及「取消選取」後焦點回到「全選」。
- **控制面板**：分類格與篇數、標籤雲與作者雲篩選（含「全部 N 個…」展開）、瀑布流在不同視窗寬度與「展開全文」後沒有重疊、批次勾選與半選狀態、批次列的刪除與復原、匯出選單的範圍標題、預覽抽屜（點作者名稱與卡片空白處開啟、`ESC`／點背景／關閉鈕關閉後焦點回到卡片、左右方向鍵、載入逾時與重新載入，以及 Threads 不提供內嵌的貼文會顯示中文錯誤提示而不是 Meta 的錯誤頁）。
- **更新貼文資料**：暫停、繼續、停止；勾選與未勾選時的更新範圍；失效貼文的標記與恢復；更新後匯出完整備份，只開放登入者觀看的貼文應有 `"embeddable": false`，一般貼文為 `true`。
- **匯入匯出**：合併與完全覆寫（含二次確認），三種 `.js` 與 JSON 匯出檔能再次匯入，JSON 也能貼上匯入。Markdown 與 CSV 用筆記軟體和 Excel 打開，確認換行與中文正常。控制面板的「含圖片和影片」要確認 `media/` 裡的檔案打得開、數量與「媒體」分頁相同，取消選擇資料夾時顯示「已取消匯出」。再匯出一次並選剛才的 `Threadkeep-日期-時間` 資料夾，要顯示「已更新」，沒有變動的檔案不重寫。
- **鍵盤與動態**：只用鍵盤完成上述操作，並在系統開啟「減少動態效果」時確認轉場、卡片淡入、背景流動與游標光斑都停用。點分類或標籤、刪除、按「復原」之後，焦點要留在附近的控制項，不會跳回頁首。
- **外觀模式**：在控制面板右上角「設定」的「外觀」分別選跟隨系統、淺色、深色，並切換作業系統的淺色／深色設定，確認 Popup、控制面板與 Threads 頁面的通知都跟著改變；在 Windows 開啟高對比模式，確認焦點外框、勾選框與選取狀態看得到。
- **提示**：滑鼠移到提示上時倒數暫停；用鍵盤把焦點移到「復原」按鈕時，提示不會消失。複製內嵌碼後，按鈕原地換成打勾（文字按鈕顯示「已複製」），2.5 秒後淡回。
- **聲音**：在 Threads 儲存一篇、複製、刪除、復原、匯入或匯出、批次更新完成與出錯時各聽到對應的音效，取消操作時沒有聲音；在「設定」關掉音效後三處都不再出聲。開啟背景音樂後會淡入，切到別的分頁會停止，回來再淡入。

## 文件同步

- 新增或修改儲存欄位時，同步更新 README 的[資料模型與儲存 Schema](../README.md#資料模型與儲存-schema)、[llms.txt](../llms.txt)（英文）與匯入匯出模組。
- 使用者看得到的行為改變，請同步更新 README 對應段落；若介紹頁（`docs/index.html`）有提到，也一併修改。README 的章節由使用者往開發者排列：操作與介面的改變寫在「功能」「使用指南」或「設定與權限」，內部實作寫在「技術說明」。
- 過濾規則的數量（目前為 44 條）寫在 README 與 llms.txt 裡，增減規則時請一起更新。
- 版本號與 [CHANGELOG.md](../CHANGELOG.md) 由維護者在發版時整理，PR 不需要修改 `manifest.json` 的 `version`，但請在 PR 說明中寫出這次變更對使用者的影響。

## Commit 訊息

沿用 [Conventional Commits](https://www.conventionalcommits.org/zh-hant/v1.0.0/) 格式，說明以繁體中文撰寫：

```text
<type>(<scope>): <說明>
```

- 常用 type：`feat`（新功能）、`fix`（修正）、`refactor`（重構）、`docs`（文件）、`chore`（雜項）。
- scope 可省略，常見的有 `extractor`、`dashboard`、`ui`、`css`、`security`、`filter`、`embed`。
- 例：`fix(extractor): 修復貼文內含翻譯按鈕時無法正常提取內文的問題`

## 送出 Pull Request

1. 從 `main` 建立分支，一個 PR 只處理一件事。
2. 依上方清單手動測試，並更新相關文件。
3. 送出 PR 時填寫範本，介面變更請附上修改前後的截圖。
4. 確認 PR 頁面上的「測試與打包」通過。打包好的安裝檔可以在該次執行的 Artifacts 下載試用。
5. 維護者審查後可能會請你調整，合併方式由維護者決定。

## 發布新版本

以下步驟由維護者執行：

1. 更新 `manifest.json` 的 `version`，把 [CHANGELOG.md](../CHANGELOG.md) 的「未發布」改成 `## [版本號] - 日期`，並同步 README（徽章與「目前版本」）、llms.txt、SECURITY.md 與 ACCESSIBILITY.md。漏改任何一處，`bun test tests/` 都會失敗並指出是哪個檔案。
2. 提交並推送到 `main`，等 CI 通過。
3. 建立並推送與版本號相同的標籤：
   ```bash
   git tag v2.11.0
   git push origin v2.11.0
   ```
4. GitHub Actions 會重新測試、打包，並用 CHANGELOG 中這一版的內容建立 Release，附上 `Threadkeep-版本號.zip`。標籤與 `manifest.json` 的版本不同，或 CHANGELOG 沒有這一版時會停止，不會發布。這個標籤已經有 Release 時，會更新它的說明和安裝檔。

Dependabot 每月檢查一次流程用到的 GitHub Actions，有新版時會開一個 PR，確認「測試與打包」通過後再合併。Bun 不在檢查範圍內，要更新時修改 `.github/workflows/ci.yml` 的 `bun-version`。

## 授權

送出貢獻即表示你同意該貢獻以本專案的 [MIT 授權條款](../LICENSE)釋出。
