# 資料格式

Threadkeep 在瀏覽器裡存了什麼，以及匯出檔長什麼樣子。想自己寫程式處理匯出的資料，看[匯出檔](#匯出檔)就夠了；操作方式見[使用手冊](./guide.md#匯出)。

## 目錄

- [儲存位置](#儲存位置)
- [貼文](#貼文)
- [圖片與影片](#圖片與影片)
- [偏好設定](#偏好設定)
- [匯出檔](#匯出檔)
- [匯入規則](#匯入規則)
- [舊版資料](#舊版資料)

## 儲存位置

| 資料 | 位置 | key |
| :--- | :--- | :--- |
| 貼文 | `chrome.storage.local` | `post:<貼文代碼>`，例如 `post:DezKX7tE_q9` |
| 沒有貼文代碼的匯入資料 | `chrome.storage.local` | `post:id:<id>` |
| 偏好設定 | `chrome.storage.local` | 見[偏好設定](#偏好設定) |
| 圖片與影片 | IndexedDB `threadkeep-media` 的 `files` | `[postKey, position]` |

- **一篇一個 key**：存一篇只寫入那一篇，刪除只移除那個 key。`threads.com` 與 `threads.net` 的同一篇會對應到同一個 key。
- **再存一次會覆蓋整筆**，但保留內嵌檢查的結果；這次讀不到原文時，也保留原本的內文與標籤。
- **容量**：每篇文字約 3–4 KB。`unlimitedStorage` 解除了預設的 10 MB 配額，實際容量取決於磁碟空間。

## 貼文

```typescript
interface SavedArticle {
  id: string;
  postLink: string;
  embedCode: string;
  timestamp: string;
  timestampTitle: string;
  savedAt: string;
  content: string;
  author: string;
  tags: string[];
  status?: 'active' | 'expired' | '';
  expiredAt?: string;
  expiredReason?: 'redirected' | 'post-not-found' | 'fallback-summary' | 'unknown' | '';
  expiredCheckedAt?: string;
  timestampUpdatedAt?: string;
  embeddable?: boolean;
  embeddableReason?: 'geo-blocked';
  embeddableCheckedAt?: string;
}
```

所有時間都是 ISO 8601 的 UTC 時間，例如 `2026-05-29T02:00:00.000Z`。

**儲存時就有的欄位**

| 欄位 | 說明 |
| :--- | :--- |
| `id` | 唯一識別碼。在 Threads 儲存的是 `embed_…`，匯入的是 `imported_…` |
| `postLink` | 貼文網址。決定儲存 key，也是去重與更新的依據 |
| `embedCode` | Threads 官方的 `<blockquote>` 內嵌碼，帶有 `data-theme="auto"` |
| `timestamp` | 發文時間；抓不到時先填儲存當下的時間。匯入的資料沒有時間時（例如精選格式）是空字串 |
| `timestampTitle` | 給人看的發文時間，例如「2026年5月29日 上午10:00」；抓不到時是空字串 |
| `savedAt` | 存進瀏覽器的時間 |
| `content` | 作者的原文，保留換行；讀不到原文時是清洗過的畫面文字 |
| `author` | 帳號，不含 `@`；取不到時是「未知作者」 |
| `tags` | 官方標籤與內文裡的 `#標籤` |

**更新或檢查後才有的欄位**

| 欄位 | 說明 |
| :--- | :--- |
| `status` | `active` 或 `expired`。剛存下的貼文沒有這個欄位，從完整備份匯入時可能是空字串 |
| `expiredAt`、`expiredCheckedAt` | 第一次標記為失效的時間、最後一次檢查仍是失效的時間。貼文恢復後，會連同 `expiredReason` 一起移除 |
| `expiredReason` | `redirected`（網址被轉走）、`post-not-found`（貼文不存在）或 `unknown`。`fallback-summary` 只出現在 2.11.1（含）以前的紀錄 |
| `timestampUpdatedAt` | 最後一次由「更新貼文資料」成功更新的時間 |
| `embeddable` | 沒登入的訪客看不看得到內嵌卡片。還沒有結論時不存在 |
| `embeddableReason` | 只有 `geo-blocked`：沒登入的人打開貼文頁會看到 Threads 的封鎖頁 |
| `embeddableCheckedAt` | 最後一次得出 `embeddable` 結論的時間 |

- **判斷失效**：看 `status === 'expired'`，或是否有 `expiredAt`、`expiredReason`。
- **`geo-blocked` 不代表已證實是地區限制**：名稱取自 Threads 那個頁面自己的 `geoBlockPage`。貼文沒有被刪除，`status` 不會因此變成 `expired`。

## 圖片與影片

每個檔案是 `files` 裡的一筆紀錄：

| 欄位 | 型別 | 說明 |
| :--- | :--- | :--- |
| `postKey` | `string` | 所屬貼文的儲存 key |
| `position` | `number` | 排列順序，從 0 開始 |
| `slot` | `number` | 是貼文裡的第幾個媒體，從 0 開始，圖片與影片一起算；用來判斷還缺哪些 |
| `type` | `'image' \| 'video'` | 類型 |
| `blob` | `Blob` | 檔案本身 |
| `size` | `number` | 位元組數 |
| `width`、`height` | `number` | 圖片的像素尺寸；影片沒有這兩個欄位 |
| `savedAt` | `string` | 存下檔案的時間 |

`position` 通常等於 `slot`；補存時若那個位置已經有別的檔案，就往後找空位。2.11.1（含）以前的紀錄，以及頁面上看不出位置的檔案，沒有 `slot`。

## 偏好設定

| 設定 | key | 值 | 不存在時 |
| :--- | :--- | :--- | :--- |
| 外觀 | `themePreference` | `light`、`dark` | 跟隨系統 |
| 音效 | `soundEffects` | `true`、`false` | 開啟 |
| 背景音樂 | `backgroundMusic` | `true`、`false` | 關閉 |

設定不會被匯出、匯入或「清除全部」影響。外觀另外快取在各頁面的 `localStorage`，讓畫面繪出前就能套用。

## 匯出檔

檔名裡的日期是電腦的當地日期。匯出時會移除內嵌碼的 `<script>`，網頁只需要自己載入一次 Threads 的 `embed.js`。

| 格式 | 檔名 | 內容 | 可匯入 |
| :--- | :--- | :--- | :--- |
| 僅內嵌碼 | `threads-embed-codes-YYYY-MM-DD.js` | 內嵌碼字串的陣列 | 可以，但只有網址、作者與內嵌碼 |
| 精選格式 | `threads-featured-data-YYYY-MM-DD.js` | 展示用的欄位 | 可以，但沒有時間 |
| 完整備份 | `threads-full-data-YYYY-MM-DD.js` | 全部欄位（除了下面說明的例外） | 可以 |
| JSON | `threads-full-data-YYYY-MM-DD.json` | 和完整備份相同，但沒有 `const posts =` | 可以 |
| Markdown | `threads-posts-YYYY-MM-DD.md` | 每篇一個二級標題 | 不行 |
| CSV 試算表 | `threads-posts-YYYY-MM-DD.csv` | 一篇一列 | 不行 |
| 含圖片和影片 | `Threadkeep-YYYYMMDD-HHMMSS/` | `posts.json` 與 `media/` | `posts.json` 可以，只有文字 |

### 僅內嵌碼

```javascript
const posts = [
    '<blockquote data-theme="auto" class="text-post-media" data-text-post-permalink="https://www.threads.com/@user/post/abc123xyz">...</blockquote>'
];
```

### 精選格式

```javascript
const posts = [
    {
        "embedCode": "<blockquote data-theme=\"auto\" class=\"text-post-media\" ...>...</blockquote>",
        "postLink": "https://www.threads.com/@user/post/abc123xyz",
        "author": "user",
        "content": "分享一段實用的 JavaScript 技巧：...",
        "tags": ["JavaScript", "Frontend"],
        "embeddable": true,
        "embeddableCheckedAt": "2026-05-29T02:10:03.000Z"
    }
];
```

檢查過能不能內嵌的貼文才有 `embeddable` 與 `embeddableCheckedAt`；沒登入看不到的貼文再多一個 `embeddableReason`。

`embeddable` 是 `false`，只代表沒登入的訪客看不到；已登入 Threads、瀏覽器又允許第三方 Cookie 的訪客仍可能看得到。所以網站應照常載入卡片，載入失敗時再改放連結或存下的內容，並說明原因。

### 完整備份與 JSON

```javascript
const posts = [
    {
        "embedCode": "<blockquote data-theme=\"auto\" class=\"text-post-media\" ...>...</blockquote>",
        "postLink": "https://www.threads.com/@user/post/abc123xyz",
        "author": "user",
        "content": "完整貼文內容...",
        "timestamp": "2026-05-29T02:00:00.000Z",
        "timestampTitle": "2026年5月29日 上午10:00",
        "savedAt": "2026-05-29T02:10:00.000Z",
        "tags": ["JavaScript", "WebDev"],
        "status": "active",
        "expiredAt": "",
        "expiredReason": "",
        "expiredCheckedAt": ""
    }
];
```

檢查過能不能內嵌的貼文，同樣會多出 `embeddable` 等欄位。不含 `id` 與 `timestampUpdatedAt`。

### Markdown 與 CSV

給人閱讀的格式，時間換成電腦的當地時間。

- **Markdown**：標題是作者與發文時間，接著是內文、標籤與貼文連結。內文裡的 `*`、`#`、`[`、`~` 等符號會跳脫，不會變成格式。
- **CSV**：欄位是作者、內文、發文時間、儲存時間、標籤、狀態、貼文網址。檔案帶 BOM，Excel 開啟時中文不會變成亂碼；開頭是 `=`、`+`、`-`、`@` 的內容前面會加上 `'`，避免被當成公式執行。

### 含圖片和影片

```text
Threadkeep-20261227-154617/
├── posts.json
└── media/
    ├── user_abc123xyz_1.jpg
    └── user_abc123xyz_2.mp4
```

`posts.json` 是 JSON 陣列，欄位和完整備份相同，另外以 `media` 列出每篇對應的檔案：

```json
"media": ["media/user_abc123xyz_1.jpg", "media/user_abc123xyz_2.mp4"]
```

檔名是「作者\_貼文代碼\_順序」。更新舊資料夾時，同一個位置的檔案大小不同就另存成 `user_abc123xyz_1-3000.jpg` 這種檔名（後面是位元組數），舊檔照樣留著。

## 匯入規則

選檔案和貼上文字走同一套流程，看內容、不看副檔名：

```mermaid
flowchart TD
    A["檔案或貼上的文字"] --> B{"開頭是 [ 或 { ？"}
    B -->|"是"| C["當成 JSON 解析"]
    B -->|"否"| D["解析 const posts = [...]"]
    D -->|"不是標準 JSON"| E["抽出每段內嵌碼<br/>（僅內嵌碼格式）"]
    C --> F{"逐筆檢查"}
    D --> F
    E --> F
    F -->|"有一筆不合格"| G["整份不匯入<br/>說明第幾筆的哪個欄位"]
    F -->|"全部合格"| H["合併資料，或完全覆寫"]
```

| 檢查 | 規則 |
| :--- | :--- |
| JSON 的外層 | 貼文陣列，或 `{ "savedArticles": [...] }` |
| 文字欄位 | 必須是字串 |
| `tags` | 必須是字串陣列 |
| `embeddable` | 必須是 `true` 或 `false` |
| `postLink` | 必須是 `https://` 開頭的 Threads 網址，不能含空白或換行 |
| `embedCode` | 有這個欄位就必須有 `postLink` |

- **不認得的欄位會丟掉**，例如 `posts.json` 的 `media`。
- **內嵌碼一律重新產生**：用 `postLink` 產生，不採用檔案裡的 HTML，所以被改過的內容不會存進來。
- **編號重新產生**：避免檔案裡的重複編號讓刪除一篇連帶刪掉另一篇。只有網址裡沒有貼文代碼的紀錄沿用原本的 `id`。
- **合併資料**以儲存 key 判斷重複，已經有的略過；**完全覆寫**以檔案內容取代全部貼文。

不使用 `eval` 解析 JavaScript 寫法，擴充功能頁面的安全政策也禁止這麼做。

## 舊版資料

升級時會自動處理，不需要手動轉換。

| 來自 | 差異 | 怎麼處理 |
| :--- | :--- | :--- |
| 2.11.1（含）以前 | 圖片和影片沒有 `slot` | 以檔案數量判斷缺不缺。數量不夠時重新下載來比對大小，相同的補上 `slot`；數量足夠的不處理，維持沒有 `slot` |
| 2.8.0（含）以前 | 內嵌碼是「白色」主題 | 開啟 Popup 或控制面板時重新產生 |
| 2.2.1（含）以前 | 所有貼文存在 `savedArticles` 這一個 key | 第一次開啟或儲存時拆成一篇一個 key，確認全部寫入後才刪除舊資料 |
| 2.0.5（含）以前 | 有 `codeBlocks`、`codeCount` 欄位 | 不再使用。已存的紀錄原樣留著，匯出與匯入時都不保留 |

> [!WARNING]
> 從 2.2.1（含）以前的版本升級後，再裝回舊版會讀不到資料。需要降版時，請先匯出完整備份。
