# 技術說明

給想了解內部運作或參與開發的人：先看整體架構，再看各部分的做法。儲存欄位與檔案格式在[資料格式](./data-format.md)，開發規範與測試清單在[貢獻指南](../.github/CONTRIBUTING.md)。

## 目錄

- [技術規格](#技術規格)
- [專案結構](#專案結構)
- [系統架構](#系統架構)
- [儲存貼文](#儲存貼文)
- [讀取原文](#讀取原文)
- [從畫面擷取內文](#從畫面擷取內文)
- [內嵌碼](#內嵌碼)
- [標籤](#標籤)
- [圖片與影片](#圖片與影片)
- [更新佇列](#更新佇列)
- [即時預覽](#即時預覽)
- [清單與介面](#清單與介面)
- [聲音](#聲音)
- [安全與權限](#安全與權限)

## 技術規格

| 項目 | 內容 |
| :--- | :--- |
| 規範 | Chrome Extensions Manifest V3 |
| 語言 | 原生 JavaScript、HTML、CSS |
| 依賴套件 | 無；介面字型由 Google Fonts 載入 |
| 建置 | 不需要，直接載入資料夾就能執行 |
| 儲存 | 文字在 `chrome.storage.local`，圖片和影片在 IndexedDB |
| 使用的瀏覽器功能 | CSS `light-dark()`、Popover API、CSS Grid、Web Audio API、File System Access API（匯出資料夾） |
| 最低版本 | Chrome 123（`light-dark()` 的需求，寫在 `minimum_chrome_version`） |

## 專案結構

```text
Threadkeep/
├── manifest.json        擴充功能設定：權限、腳本注入規則、CSP
├── src/
│   ├── background/      背景程式（service worker）
│   ├── content/         在 Threads 網頁上執行
│   ├── dashboard/       控制面板
│   ├── popup/           工具列的彈出視窗
│   └── shared/          各介面共用
├── icons/ images/       擴充功能圖示、吉祥物
├── sounds/              音效與背景音樂（Ogg Opus）
├── tests/               自動測試（bun test tests/）
├── docs/                介紹頁（GitHub Pages）與說明文件
└── .github/             自動測試與發布流程、Issue 與 PR 範本、社群文件
```

| 檔案 | 職責 |
| :--- | :--- |
| [`background/background.js`](../src/background/background.js) | 從 Threads 頁面讀出原文與圖片、影片網址；下載媒體並寫入；瀏覽器啟動時清理沒有對應貼文的檔案 |
| [`background/mp4-merge.js`](../src/background/mp4-merge.js) | 把分開的畫面檔與聲音檔合併成一個 mp4，不重新壓縮 |
| [`content/content.js`](../src/content/content.js) | 加上儲存按鈕、偵測內嵌對話框、擷取與清洗內文、寫入貼文；在預覽框架裡回報卡片高度 |
| [`content/styles.css`](../src/content/styles.css) | Threads 頁面上的按鈕與通知樣式 |
| [`dashboard/dashboard.js`](../src/dashboard/dashboard.js) | 篩選導覽、瀑布流、預覽抽屜、更新佇列、批次操作、匯出資料夾 |
| [`popup/popup.js`](../src/popup/popup.js) | 搜尋、篩選、單篇操作、匯入與匯出選單 |
| [`shared/article-store.js`](../src/shared/article-store.js) | 貼文的讀寫與刪除、儲存 key、舊資料搬移、內嵌碼產生、內嵌檢查、標籤合併 |
| [`shared/article-list.js`](../src/shared/article-list.js) | 搜尋、篩選、排序、勾選、時間格式、六種文字匯出、匯入解析 |
| [`shared/media-store.js`](../src/shared/media-store.js) | 圖片與影片的 IndexedDB 讀寫、用量統計與清理 |
| [`shared/ui.js`](../src/shared/ui.js)、[`ui.css`](../src/shared/ui.css) | 設計系統與共用行為：選單、對話框、提示、復原、焦點管理 |
| [`shared/theme.js`](../src/shared/theme.js) | 外觀設定；在畫面繪出前套用，避免閃爍 |
| [`shared/sound.js`](../src/shared/sound.js) | 音效與背景音樂 |

## 系統架構

```mermaid
flowchart LR
    subgraph Threads["Threads 頁面"]
        CS["content.js<br/>按鈕、擷取、清洗"]
    end
    subgraph Worker["背景程式"]
        BG["background.js<br/>讀原文、下載媒體"]
    end
    subgraph Local["瀏覽器本機"]
        ST[("chrome.storage.local<br/>貼文與設定")]
        DB[("IndexedDB<br/>圖片與影片")]
    end
    subgraph Pages["擴充功能頁面"]
        PO["Popup"]
        DA["控制面板"]
    end
    CS -->|"請求原文、通知抓媒體"| BG
    CS -->|"寫入一篇"| ST
    BG -->|"寫入檔案"| DB
    ST <-->|"讀取、刪除、匯入"| PO
    ST <-->|"讀取、更新、刪除、匯入"| DA
    DB -->|"媒體分頁、匯出資料夾"| DA
    DA -->|"更新時開背景分頁"| Threads
```

- **沒有伺服器**：所有元件都在瀏覽器裡，靠擴充功能訊息與儲存區溝通。
- **文字和媒體分開放**：Popup 與控制面板開啟時會一次讀完 `chrome.storage.local`，把圖片和影片放進去會拖慢開啟速度。
- **畫面自動同步**：Popup 與控制面板監聽 `chrome.storage.onChanged`，只套用有變動的那幾篇；內容和畫面相同的變動（例如自己剛寫入的）會略過。

## 儲存貼文

```mermaid
sequenceDiagram
    autonumber
    actor User as 使用者
    participant CS as content.js
    participant BG as background.js
    participant ST as chrome.storage.local
    participant DB as IndexedDB

    User->>CS: 點 Threadkeep 按鈕，或打開「內嵌程式碼」
    CS->>BG: read-original-text（貼文網址）
    BG-->>CS: 作者的原文，讀不到時為 null
    CS->>CS: 讀不到才改用畫面上的文字並清洗
    CS->>ST: 寫入這一篇
    CS-->>User: 顯示「貼文已存進 Threadkeep」
    CS->>BG: save-media（貼文網址）
    BG->>DB: 只下載並寫入缺少的檔案
    CS->>ST: 補上能不能內嵌的檢查結果
```

- **儲存按鈕**：`addSaveButtons` 把按鈕放在每篇貼文操作列的最後。操作列以「同一列至少有 3 顆圖示按鈕」辨識，不依賴 Threads 的 class 名稱或介面語言。門檻不要調高：限時貼文的按鈕比較少，設成 4 顆時不會出現儲存按鈕。貼文網址取自發文時間上的連結，所以引用別人貼文時存的是外層那篇。
- **內嵌對話框**：在 `document` 以捕獲階段監聽點擊。點到「內嵌程式碼」後，每 250 毫秒檢查一次內嵌碼是否出現，最多 8 秒。`MutationObserver` 每個畫面影格最多檢查一次有沒有新的對話框和還沒加按鈕的貼文。
- **擴充功能重新載入時**：舊分頁裡的腳本會失去連線。`saveArticle` 寫入前先檢查 `isExtensionAlive`，失效時提示重新載入頁面，不會顯示成已儲存。`safeStorageGet`、`safeStorageSet` 在失效時只回傳空結果或略過寫入，不提示也不丟錯，所以呼叫前要自己檢查。

## 讀取原文

儲存、對話框自動存檔與「更新貼文資料」都先呼叫 `readOriginalText`，由背景程式在 Threads 分頁以 `world: 'MAIN'` 執行 `readPostFromPage`，從頁面自己的資料找出貼文代碼相同的那一筆：先找頁面已載入的資料，還沒有時讀網頁原始碼裡的 JSON（`script[type="application/json"]`）。

| 結果 | 怎麼處理 |
| :--- | :--- |
| 文字 | 直接採用 |
| 空字串 | 這篇確定沒有文字，以前存錯的內文與標籤一併清掉 |
| `null`（約 3 秒內讀不到） | 已存過內文就保留原本的；還沒有內文才從畫面擷取 |

`readPostFromPage` 會注入到頁面執行，不能使用函式外的變數。

## 從畫面擷取內文

讀不到原文時的備援，分成三步。

**1. 找出內文容器**：`extractPostContent` 選取主內容的文字容器，排除以下部分：

- 時間、作者標頭、主題與熱門話題、連結預覽卡，也就是整塊都在連結裡的文字（連到這篇貼文自己的除外）
- 被引用貼文的整張卡片
- 含圖片或影片的容器；內文裡 `aria-hidden="true"` 的貼圖不算
- 「回覆＋帳號＋…」回覆框之後的所有內容

**2. 只留最外層**：避免同一段文字從內外兩層各讀一次。

```javascript
const topContainers = beforeReply.filter(el =>
  !beforeReply.some(other => other !== el && other.contains(el))
);
```

讀出文字前先移除翻譯按鈕，並把以「…」截短的連結換回完整網址。

**3. 過濾介面文字**：共 44 條規則，涵蓋繁體中文與英文介面。

| 階段 | 函式 | 範圍 |
| :--- | :--- | :--- |
| 逐行 | `cleanExtractedPostContent` | 只移除不會是作者寫的整行文字，例如瀏覽次數與翻譯按鈕（`THREADS_LINE_PATTERNS`），並整理空白與空行 |
| 整塊 | `isLikelyThreadsFallbackDescription` | 用全部規則比對，命中就整塊丟掉。日期、「2天」「讚」這類短詞只在這裡比對，而且不套用在作者的段落 |

「更新貼文資料」注入的 `extractPostInfoFromPage` 不另外保留擷取邏輯，直接呼叫頁面上 `content.js` 的同一組函式。畫面上也抓不到內文時，才改用伺服器提供的 `og:description`；儲存時不用它，因為在 Threads 站內切換頁面後，摘要可能還是上一頁的。

## 內嵌碼

存下的內嵌碼一律由 `buildThreadsEmbedCode` 用貼文網址產生，帶有 `data-theme="auto"`，和 Threads 對話框的「自動」主題相同。它會先確認是 Threads 的網址，並跳脫特殊字元。

從對話框取得時，頁面上可能同時有純連結與完整內嵌碼。`extractEmbedCodeFromDialog` 替每個欄位評分，分數最高的才用來取出貼文網址：

```javascript
let score = value.length;
if (/data-text-post-permalink=/i.test(value)) {
  score += 1000;
}
if (/<blockquote/i.test(value)) {
  score += 500;
}
if (/threads\.com/i.test(value)) {
  score += 100;
}
```

**能不能公開內嵌**由 `checkEmbeddable` 檢查：以不帶 Cookie 的請求讀 `/embed`，也就是沒登入的訪客會看到的結果。

| Threads 的回應 | `embeddable` |
| :--- | :--- |
| HTTP 200，而且有貼文卡片（`.Embed`） | `true` |
| 錯誤頁（`.EmbedError`，或 HTTP 500） | `false` |
| 逾時、限流或其他回應 | 不寫入，保留上次的結果 |

結果是 `false` 時，再以同樣方式讀一次貼文頁；若是 Threads 的封鎖頁，另外記下 `embeddableReason: 'geo-blocked'`，卡片標示「未登入看不到」。檢查必須在 Threads 分頁裡進行，擴充功能頁面跨站請求只會拿到一般的頁面外殼。

## 標籤

`extractTags` 合併兩個來源，統一成 NFC 後不分大小寫去重，保留第一次出現的寫法：

1. **官方標籤連結**：取網址的 `q` 參數，取不到才用連結文字。被引用貼文裡的略過。
2. **內文的 `#標籤`**：`#` 或 `＃` 開頭，由任何語言的文字、數字或底線組成，而且至少含一個文字。

```javascript
/(?<![\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{M}_&\/])[#＃](?![\uFE0F\u20E3])([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu
```

| 會變成標籤 | 不會 |
| :--- | :--- |
| `#台南美食`、`#ラーメン`、`#café`、`#2024台南燈會`、「去吃#台南美食」 | `#1`、`#2024`、`C#12`、`example.com/docs#install`、`&#39;`、`#️⃣` |

## 圖片與影片

`save-media` 訊息由背景程式處理：用同一個 `readPostFromPage` 讀出這篇的圖片與影片網址，再下載缺少的檔案。

1. **挑最好的版本**：圖片取 `srcset` 裡最寬的；影片取播放清單（DASH）裡像素最多的畫面，加上聲音檔，由 `mergeMp4Tracks` 合併。
2. **等檔案出現**：儲存時最多等約 3 秒，更新時最多約 15 秒；檔案都已存下就不等。
3. **備援**：最高畫質抓不到時，改用內嵌頁的 mp4。這篇可能已經存過同一部影片時，不另存低畫質版本。
4. **判斷缺哪些**：每個檔案記下在貼文裡的位置（`slot`）。沒有位置的舊紀錄以檔案數量判斷，並比對大小，相同的只補上 `slot`，不會存成兩份。
5. **寫入前再確認一次**：下載途中貼文被刪除就停止。

只接受 `https`，而且主機是 `cdninstagram.com` 或 `fbcdn.net` 的網址；同一篇的下載依序進行。

> [!NOTE]
> Threads 的檔案網址幾天後就會失效，所以要在儲存當下就下載，不能只記網址。

## 更新佇列

控制面板的「更新資料」重複使用**同一個背景分頁**，一篇一篇處理，避免多開分頁造成卡頓或觸發流量限制。

```mermaid
sequenceDiagram
    autonumber
    participant UI as 控制面板
    participant Tab as 背景分頁
    participant ST as chrome.storage.local

    loop 依序處理每一篇
        UI->>Tab: 載入貼文網址
        Tab-->>UI: 發文時間、內文、標籤與內嵌檢查
        alt 網址被轉走，或貼文不存在
            UI->>UI: 標記失效並記下原因
        else 讀到內容
            UI->>UI: 更新欄位並解除失效
            UI->>UI: 請背景程式補抓缺少的圖片和影片
        else 需要登入才看得到
            UI->>UI: 保留原本的內容並解除失效，計入失敗
        else 60 秒內沒有結果
            UI->>UI: 不改動這一篇，計入失敗
        end
        opt 累積 20 篇，或按下暫停
            UI->>ST: 寫回這幾篇
        end
    end
    UI->>Tab: 關閉分頁
    UI->>ST: 寫回剩餘的結果
```

- **只寫回更新到的欄位**：`mergeArticleUpdates` 先讀取這幾篇目前的紀錄，只覆蓋 `ARTICLE_UPDATE_FIELDS` 裡的欄位。途中被刪除的貼文不會寫回來，途中重新儲存的也不會被舊結果蓋掉。
- **暫停與停止**：暫停時先把完成的部分寫回。這批貼文都已經不在清單裡時（例如清除全部）會自動停止。
- **逾時不算失效**：載入加解析最多 60 秒（`POST_FETCH_TIMEOUT_MS`）。頁面解析以 `MutationObserver` 觸發，不受背景分頁的計時器節流影響。
- **站外轉址不算失效**：擴充功能沒有 `tabs` 權限，讀不到 Threads 以外的網址，所以被轉到其他網域時只記為失敗。

## 即時預覽

預覽是一個載入 Threads 官方 `/embed` 頁面的 iframe。`content.js` 透過 `all_frames: true` 也會注入這個框架，負責回報卡片高度；Threads 自己送出的高度只是一個沒有標明用途的數字，無法和其他訊息區分。

```mermaid
sequenceDiagram
    autonumber
    participant UI as 控制面板
    participant FR as 預覽 iframe（threads.com/…/embed）
    participant CS as 框架裡的 content.js

    UI->>FR: 設定網址，開始 10 秒計時
    alt 有貼文卡片
        FR-->>UI: 載入完成（load 事件）
        UI->>UI: 取消計時，顯示卡片
        CS->>CS: 量測 .Embed 的高度
        CS->>UI: THREADS_EMBED_RESIZE（height）
        UI->>FR: 調整高度
    else Threads 回錯誤頁
        CS->>UI: THREADS_EMBED_ERROR（path）
        UI->>UI: 顯示中文說明，隱藏錯誤頁
    else 超過 10 秒
        UI->>UI: 顯示「重新載入」；之後才載入完成時自動顯示卡片
    end
```

兩邊都會確認對方是誰：

- **框架送出前**：`content.js` 會進到所有網站嵌入的 Threads 框架，所以先用 `getExtensionParentOrigin()` 確認父視窗是本擴充功能，而且只送給那個來源，不用 `'*'`。其他網站看不出你裝了 Threadkeep。
- **控制面板收到時**：只處理目前這個預覽框架送來、而且來源是 `threads.com` 或 `threads.net` 的訊息。錯誤訊息還要和正在預覽的貼文相符；高度只接受 100 到 5000 px 之間的值。

## 清單與介面

- **瀑布流**：清單是列高 4px 的 CSS Grid，由 `ResizeObserver` 依每張卡片的實際高度設定跨幾列。畫面位置改變，但 DOM 與 `Tab` 順序仍照排序由左到右。
- **分批顯示**：控制面板一次建立 60 張卡片，Popup 30 張，捲到接近底部才載入下一批。
- **搜尋與排序**：每篇的搜尋文字第一次用到時建立並快取，輸入停頓 180 毫秒後才搜尋；排序先算好每篇的比較值。
- **標籤合併**：`getTagGroups` 不分大小寫合併計數，以最常見的寫法顯示。
- **選單與對話框**：選單使用瀏覽器原生的 Popover；對話框是頁內元件，不使用 `confirm()`、`alert()`、`prompt()`。Popup 失去焦點就會關閉，原生對話框會連帶回傳預設值，容易誤觸刪除。
- **Popup 的刪除**：Popup 隨時可能關閉，所以先從畫面移除，等「復原」提示消失後才真的刪除。
- **視覺**：象牙白、墨黑與香檳金，紅色只留給刪除、停止、失效與錯誤。Popup 與控制面板的顏色在 `ui.css` 的 `:root` 以 `light-dark()` 定義；Threads 頁面上的按鈕與通知另外寫在 `content/styles.css`，換色時兩邊都要改。系統要求減少動態時，背景柔光停住不動，游標光斑與卡片高光不顯示。

設計規範（字級、對比、焦點樣式）寫在[貢獻指南的架構規範](../.github/CONTRIBUTING.md#架構規範)。

## 聲音

| 時機 | 檔案 | 長度 |
| :--- | :--- | ---: |
| 在 Threads 儲存或更新貼文 | `save.ogg` | 0.46 秒 |
| 複製內嵌碼 | `copy.ogg` | 0.17 秒 |
| 刪除、批次刪除、清除全部 | `delete.ogg` | 0.32 秒 |
| 復原成功 | `undo.ogg` | 0.34 秒 |
| 匯入、匯出或更新完成 | `complete.ogg` | 0.78 秒 |
| 出現錯誤提示、儲存失敗 | `error.ogg` | 0.34 秒 |
| 背景音樂（循環） | `background-music.ogg` | 2 分鐘 |

- **播放**：短音效以 Web Audio API 解碼一次後重複使用；背景音樂用 `<audio>` 串流，不必整首解碼到記憶體，切到別的分頁會暫停。
- **只在真的成功或失敗時播放**，使用者取消不播。
- **音源**：音符由 XSXB-Band（小寶樂隊）以 CC0 授權的真實樂器錄音編曲，觸感聲由 shouzhuo-sfx（守拙音效，MIT 授權）以程式合成。沒有使用音樂生成模型。

## 安全與權限

| 宣告 | 用途 |
| :--- | :--- |
| `storage` | 讀寫 `chrome.storage.local` |
| `unlimitedStorage` | 解除 10 MB 配額，也讓 IndexedDB 不受一般配額限制。安裝時不會多一個警告 |
| `scripting` | 在 Threads 分頁執行擷取腳本：讀原文、讀媒體網址、更新貼文 |
| `threads.com`、`threads.net`（含 `www`） | 注入腳本與讀取貼文。`threads.net` 供以前存下的網址使用 |
| `web_accessible_resources` | 只對 Threads 網域開放 `save.ogg` 與 `error.ogg`，讓頁面上能播放音效 |

背景分頁用 `chrome.tabs` 建立與關閉，不需要 `tabs` 權限。下載圖片和影片也不需要額外的主機權限，因為 Threads 的媒體主機允許跨站讀取。

**內容安全政策**：

```json
"content_security_policy": {
  "extension_pages": "script-src 'self'; object-src 'self'; frame-src https://www.threads.com https://www.threads.net https://*.threads.com https://*.threads.net;"
}
```

- **只執行自帶的腳本**：沒有外部腳本，也禁止 `eval`。唯一的外部資源是 Google Fonts 樣式表，在第一個畫面繪出後才載入，連不上時改用系統字型。
- **預覽框架只允許 Threads 網域**。
- **網頁來的文字不當成 HTML**：內文、作者與標籤以 `textContent` 或 `escapeHtml` 輸出，連結與框架網址經過 `sanitizeUrl`。
- **匯入的內嵌碼不照存**：一律用貼文網址重新產生，檔案裡被改過的 HTML 進不了儲存區。

發現安全問題請依[安全政策](../.github/SECURITY.md)私下回報。
