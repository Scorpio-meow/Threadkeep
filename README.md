<div align="center">

<img src="./images/mascot-320.webp" alt="Threadkeep 的吉祥物天蠍貓" width="120">

# Threadkeep

**自動擷取、清理、管理與匯出 Threads 貼文的內嵌碼與中繼資料**

[介紹頁](https://scorpio-meow.github.io/Threadkeep/) · [Threadfolio 範例網站](https://scorpio-meow.github.io/Threadfolio-Example/) · [回報問題](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose) · [版本紀錄](./CHANGELOG.md)

[![Website](https://img.shields.io/badge/Website-GitHub_Pages-D12F35?style=for-the-badge&logo=githubpages&logoColor=white)](https://scorpio-meow.github.io/Threadkeep/)
[![Version](https://img.shields.io/badge/version-2.12.0-blue?style=for-the-badge)](./manifest.json)
[![Manifest](https://img.shields.io/badge/Manifest-V3-brightgreen?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License](https://img.shields.io/badge/license-MIT-yellow?style=for-the-badge)](./LICENSE)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success?style=for-the-badge)](#技術規格)
[![Platform](https://img.shields.io/badge/platform-Chromium-orange?style=for-the-badge&logo=googlechrome&logoColor=white)](#環境需求)
[![Build](https://img.shields.io/badge/build-zero--build--step-informational?style=for-the-badge)](#技術規格)
[![Example Site](https://img.shields.io/badge/Example_Site-Threadfolio-8A2BE2?style=for-the-badge&logo=githubpages&logoColor=white)](https://scorpio-meow.github.io/Threadfolio-Example/)

</div>

---

## 目錄

第一次使用請從[快速開始](#快速開始)讀起；想了解內部運作或參與開發，可以直接跳到[技術說明](#技術說明)與[參與開發](#參與開發)。

- [簡介](#簡介)
  - [核心特色](#核心特色)
  - [搭配 Threadfolio](#搭配-threadfolio)
- [快速開始](#快速開始)
  - [環境需求](#環境需求)
  - [安裝擴充功能](#安裝擴充功能)
  - [儲存第一篇貼文](#儲存第一篇貼文)
- [功能](#功能)
  - [功能一覽](#功能一覽)
  - [自動擷取與儲存](#自動擷取與儲存)
  - [圖片與影片](#圖片與影片)
  - [內文清洗與欄位擷取](#內文清洗與欄位擷取)
  - [Popup 與控制面板](#popup-與控制面板)
  - [篩選、排序與標籤雲](#篩選排序與標籤雲)
  - [即時預覽](#即時預覽)
  - [更新貼文資料與失效偵測](#更新貼文資料與失效偵測)
  - [匯出與匯入](#匯出與匯入)
  - [無障礙與可復原操作](#無障礙與可復原操作)
  - [音效、背景音樂與視覺](#音效背景音樂與視覺)
- [使用指南](#使用指南)
  - [控制面板常用操作](#控制面板常用操作)
  - [預覽抽屜快捷鍵](#預覽抽屜快捷鍵)
  - [匯出格式](#匯出格式)
  - [匯出檔案範例](#匯出檔案範例)
  - [匯入流程](#匯入流程)
- [設定與權限](#設定與權限)
  - [偏好設定](#偏好設定)
  - [權限](#權限)
  - [內容安全政策 (CSP)](#內容安全政策-csp)
- [常見問題](#常見問題)
- [技術說明](#技術說明)
  - [技術規格](#技術規格)
  - [專案結構](#專案結構)
  - [檔案職責](#檔案職責)
  - [系統架構](#系統架構)
  - [核心演算法](#核心演算法)
  - [資料模型與儲存 Schema](#資料模型與儲存-schema)
- [參與開發](#參與開發)
  - [開發流程](#開發流程)
  - [開發注意事項與架構規範](#開發注意事項與架構規範)
- [文件索引](#文件索引)
- [授權與免責聲明](#授權與免責聲明)

---

## 簡介

Threads 內建的「儲存」只能在 Threads 裡回頭翻看。想把喜歡的貼文嵌進自己的網站、整理成清單或留一份備份，就得一篇篇打開「分享」→「內嵌程式碼」複製，再自己記下內文、作者與發文時間。Threadkeep 就是為了省下這些步驟而做的。

Threadkeep 是基於 Google Chrome Manifest V3 的輕量瀏覽器擴充功能，純前端、零外部依賴。所有資料都存在瀏覽器本機：文字在 `chrome.storage.local`，圖片和影片在擴充功能自己的 IndexedDB，不需要後端伺服器、外部資料庫或第三方 API 金鑰。

> [!NOTE]
> 舊名「Threads 程式碼儲存器」（Threads Code Saver），2.7.0 起改名為 Threadkeep；repo 也從 `threads-embedded-code` 改名為 `Threadkeep`。

### 核心特色

| 特色 | 說明 |
| :--- | :--- |
| **一鍵儲存** | 每篇貼文的書籤旁邊會多一顆 Threadkeep 按鈕（收納盒圖示），點一下，內嵌碼、內文、作者、發文時間與標籤就自動存下，不必另外複製；存過的貼文，按鈕會變成香檳金色並打勾。內嵌碼使用「自動」主題，嵌進網頁後會跟著讀者的淺色／深色設定切換。 |
| **留下圖片與影片** | 儲存貼文時一併存下 Threads 提供的最大尺寸圖片與最高畫質影片，不縮圖、不重新壓縮。原貼文刪除後，仍能在控制面板查看、播放與下載。 |
| **原始排版保真** | 採用頂層文字容器分析演算法，完整保留段落與換行，不會把多行內文壓成一行。 |
| **只留作者寫的字** | 內文讀取 Threads 頁面資料裡的原文，不會混進按鈕、時間，也不會存成自動翻譯的譯文；讀不到時才改讀畫面上的文字，並以 44 條規則去掉介面文字。 |
| **本機隱私安全** | 資料 100% 留存於瀏覽器本機儲存區，不會上傳到任何伺服器；對外連線僅限 Threads 官方網域（即時預覽、背景更新，以及儲存後檢查能否內嵌）、Threads 存放圖片與影片的主機（`cdninstagram.com`、`fbcdn.net`）及介面字型所用的 Google Fonts，音效與背景音樂隨擴充功能打包，無追蹤、無遙測。 |
| **靈活跨端複用** | 提供七種匯出。三種是內容為 `const posts = [...]` 的 `.js` 檔：「僅內嵌碼」只含內嵌碼（`threads-embed-codes-*.js`），可直接貼進網頁；「精選格式」附上連結、作者、內文與標籤（`threads-featured-data-*.js`），給 Threadfolio 當資料來源；「完整備份」保留發文時間、失效狀態等全部欄位（`threads-full-data-*.js`），用於備份與還原。另有 JSON、Markdown、CSV，以及把圖片和影片一起存成資料夾的「含圖片和影片」。 |

### 搭配 Threadfolio

Threadkeep 負責「資料擷取與本機管理」，前端展示網站 **[Threadfolio](https://scorpio-meow.github.io/Threadfolio-Example/)** 負責「公開展示」，兩者構成完整的 Threads 內容收藏與展示流程：

| 專案 | 定位與職責 | 連結 |
| :--- | :--- | :--- |
| **Threadkeep**（本專案） | 瀏覽器擴充功能：Threads 貼文擷取、DOM 雜訊清洗、本機儲存、即時預覽與多格式匯出 | [GitHub 專案庫](https://github.com/Scorpio-meow/Threadkeep) |
| **Threadfolio**（關聯專案） | 前端展示網站：讀取本擴充功能匯出的精選貼文資料（`threads-featured-data-*.js`），提供響應式卡片流與展示介面 | [範例網站](https://scorpio-meow.github.io/Threadfolio-Example/)、[範例專案庫](https://github.com/Scorpio-meow/Threadfolio-Example) |

```mermaid
flowchart LR
    A["在 Threads 瀏覽貼文"] -->|"分享 → 內嵌程式碼"| B["Threadkeep 擴充功能"]
    B -->|"匯出「精選格式」"| C["threads-featured-data-*.js"]
    C -->|"作為資料來源"| D["Threadfolio 精選貼文網站"]
```

1. 在 Threads 看到想留下的貼文時，點書籤旁的 Threadkeep 按鈕（收納盒圖示），就會存進瀏覽器。
2. 在控制面板側欄「資料」的「匯出」選單選「**精選格式**」，擴充功能會自動去除作者帳號的 `@` 前綴並輸出成前端可直接讀取的物件陣列。
3. 把匯出的檔案交給 [Threadfolio](https://github.com/Scorpio-meow/Threadfolio-Example) 當資料來源，即可更新個人精選貼文網站。

---

## 快速開始

### 環境需求

- 支援 Manifest V3 的 Chromium 核心瀏覽器：
  - Google Chrome 123 以上（`manifest.json` 的 `minimum_chrome_version`；介面配色使用 CSS `light-dark()`）
  - Microsoft Edge 123 以上
  - Brave Browser
  - Opera／Opera GX
  - Arc Browser
- 不需要安裝任何編譯環境、執行環境或打包工具。

### 安裝擴充功能

1. 取得 Threadkeep，兩種方式擇一：
   - **下載安裝檔**：到 [Releases](https://github.com/Scorpio-meow/Threadkeep/releases/latest) 下載 `Threadkeep-版本號.zip`，解壓縮到一個會長期保留的資料夾。
   - **用 Git 取得原始碼**：

     ```bash
     git clone https://github.com/Scorpio-meow/Threadkeep.git
     ```

2. 開啟瀏覽器的擴充功能管理頁面：
   - Google Chrome：在網址列輸入 `chrome://extensions/`
   - Microsoft Edge：在網址列輸入 `edge://extensions/`
3. 開啟頁面右上角的「**開發人員模式**」（Developer mode）。
4. 點左上角的「**載入未封裝項目**」（Load unpacked）。
5. 選取解壓縮後的資料夾，或專案的根目錄（包含 [manifest.json](./manifest.json) 的那一層）。
6. 在瀏覽器工具列的擴充功能清單中，把「Threadkeep」釘選到工具列。

> [!IMPORTANT]
> 更新版本時，把新檔案覆蓋到**原本的資料夾**，再到擴充功能頁面按「重新載入」。瀏覽器用資料夾路徑辨識未封裝的擴充功能，載入另一個資料夾會被當成新的擴充功能，看不到原本的收藏；原本的那個也不要移除，移除會刪掉收藏。

### 儲存第一篇貼文

1. 在 Threads 貼文下方，點書籤旁的 Threadkeep 按鈕（收納盒圖示）。
2. 擴充功能擷取內嵌碼、內文、作者、發文時間與標籤並存進瀏覽器，頁面右上角出現「貼文已存進 Threadkeep」通知，按鈕變成香檳金色並打勾。點「分享」，再點對話框底部的「內嵌程式碼」，也一樣會存下。
3. 點瀏覽器工具列的 Threadkeep 圖示開啟 Popup，可以搜尋、篩選、排序、複製或刪除貼文，並從「更多」選單匯出或匯入。
4. 需要完整管理時，在 Popup 點「開啟控制面板」：以瀑布流卡片瀏覽、用側欄分類與標籤雲篩選、在預覽抽屜檢視官方內嵌卡片，或勾選多篇做批次處理。

> [!TIP]
> 想先看功能導覽、互動清洗示範與安裝教學，可以到 [介紹頁](https://scorpio-meow.github.io/Threadkeep/)。

---

## 功能

### 功能一覽

| 功能 | 重點 | 詳細說明 |
| :--- | :--- | :--- |
| 自動擷取 | 點貼文下方的 Threadkeep 按鈕，或「分享」→「內嵌程式碼」就存下內嵌碼與中繼資料，內嵌碼為「自動」主題 | [自動擷取與儲存](#自動擷取與儲存) |
| 圖片與影片 | 存下最大尺寸圖片與最高畫質影片，可查看、播放、下載，並顯示佔用空間 | [圖片與影片](#圖片與影片) |
| 內文清洗 | 存作者的原文並保留換行；讀不到原文時改讀畫面文字，以 44 條規則剔除介面文字 | [內文清洗與欄位擷取](#內文清洗與欄位擷取) |
| 兩種介面 | 480×600px 的 Popup 快速檢索，全螢幕控制面板做完整管理 | [Popup 與控制面板](#popup-與控制面板) |
| 篩選與排序 | 6 種篩選、6 種排序，加上標籤雲與作者雲 | [篩選、排序與標籤雲](#篩選排序與標籤雲) |
| 即時預覽 | 從右側滑出的抽屜載入官方內嵌卡片，也能看已存下的圖片和影片 | [即時預覽](#即時預覽) |
| 更新貼文資料 | 用同一個背景分頁循序更新，補抓圖片和影片，自動標記與恢復失效貼文 | [更新貼文資料與失效偵測](#更新貼文資料與失效偵測) |
| 匯出與匯入 | 七種匯出格式（含圖片和影片），合併或完全覆寫兩種匯入方式 | [匯出與匯入](#匯出與匯入) |
| 無障礙 | 鍵盤操作、live region、深色與高對比模式、可復原的刪除 | [無障礙與可復原操作](#無障礙與可復原操作) |
| 音效與視覺 | 六種短音效與可選的背景音樂，象牙白、墨黑、香檳金的視覺系統 | [音效、背景音樂與視覺](#音效背景音樂與視覺) |

### 自動擷取與儲存

- **貼文下方的 Threadkeep 按鈕**：`addSaveButtons` 在每篇貼文的操作列（讚、回覆、轉發、分享、書籤）最後加上一顆按鈕。限時貼文的操作列按鈕較少，一樣會加上。點擊後 `savePost` 直接從該篇貼文擷取內容，內嵌碼由 `buildThreadsEmbedCode` 用貼文網址產生，不需要打開內嵌對話框。貼文網址取自發文時間上的連結，所以引用別人貼文時存的是外層這一篇。操作列以「同一列至少有 4 顆圖示按鈕」辨識，不依賴 Threads 的 class 名稱或介面語言。
- **看得出哪些存過**：存過的貼文，按鈕會變成香檳金色並打勾，再點一次會更新資料。在 Popup 或控制面板刪除後，按鈕會跟著變回未儲存。Threads 自己的書籤不受影響，兩邊的收藏各自獨立。
- **點擊委派與對話框偵測**：在 `document` 以捕獲階段掛一個點擊監聽，只有點到「內嵌程式碼」時才擷取貼文內容；`MutationObserver` 只負責在 DOM 變動後（每個畫面影格最多一次）檢查是否出現內嵌對話框，並替還沒有按鈕的貼文加上 Threadkeep 按鈕。只有在點擊之後，才會每 250ms（`EMBED_DIALOG_POLL_MS`）檢查一次內嵌碼是否出現，最多等 8 秒（`EMBED_DIALOG_TIMEOUT_MS`）。
- **主動式偵測機制**：透過 `processOpenEmbedDialogs` 函式，即使對話框由非擴充功能按鈕開啟，也能自動解析對話框中的唯讀輸入框並儲存。
- **「自動」主題內嵌碼**：存下的內嵌碼一律用貼文網址產生，並帶有 `data-theme="auto"`，結果與對話框裡「自動」主題的程式碼相同（對話框一打開預設是「白色」）；嵌進網頁後會依讀者系統的淺色／深色設定切換。2.8.0（含）以前存的貼文，會在下次開啟 Popup 或控制面板時自動轉換（細節見[內嵌碼「自動」主題](#3-內嵌碼自動主題)）。
- **存檔後檢查內嵌可用性**：在 Threads 儲存貼文後，`content.js` 會在背景以不帶 Cookie 的請求檢查一次 Threads 是否提供這篇的內嵌卡片，結果寫入 `embeddable`、`embeddableReason` 與 `embeddableCheckedAt`。
- **上下文保護封裝**：內建 `safeStorageGet` 與 `safeStorageSet`，自動檢查擴充功能執行環境的生命週期（`isExtensionAlive`），避免擴充功能更新或重載時拋出未捕獲的 `Extension context invalidated` 例外。

### 圖片與影片

文字存好並顯示提示後，背景程式接著下載這篇貼文的圖片和影片，不影響你繼續瀏覽。

| 項目 | 存下的版本 |
| :--- | :--- |
| 圖片 | Threads 提供的最大尺寸，原檔直接存入，不縮圖、不轉檔 |
| 影片 | Threads 播放清單裡畫質最高的版本（多半是 1080p）。畫面與聲音是兩個檔案，存入前合併成一個 `.mp4`，不重新壓縮 |
| 影片（備援） | 未登入時的頁面沒有播放清單，改用頁面上的 mp4；最高畫質抓不到時，改用官方內嵌頁的 mp4（最高約 720p） |

- **只存這一篇的內容**：引用別人貼文時，不會存到被引用那篇的圖片；只有配樂、沒有畫面的音訊與外部連結的縮圖也不存。
- **沒有畫出來的影片也會存**：Podcast 片段在 Threads 上只顯示逐字稿，影片改從頁面資料讀取。
- **沒抓到會提示**：部分檔案下載失敗時，Threads 頁面右上角會說明有幾個沒存到，文字與其他檔案照常保留。再點一次 Threadkeep 按鈕就會重試。
- **重存不會弄丟舊檔**：再存一次只補缺少的檔案，已經存下的不會被取代或刪除，所以原貼文的圖片已經不見時，之前存的還在。以備援版本存下的影片也不會自動換成更高畫質，要換的話請先在控制面板刪除貼文，等「復原」提示消失後再存一次。
- **以前存的貼文**：在控制面板執行「更新貼文資料」會補抓，但原貼文必須還在 Threads 上。
- **管理空間**：控制面板右上角「設定」會列出圖片和影片各佔多少空間，可以只刪圖片或只刪影片，貼文文字會保留。
- **跟著貼文刪除**：刪除貼文時，圖片和影片在「復原」提示消失後才一起刪除；按「復原」就全部保留。

> [!IMPORTANT]
> 移除擴充功能、清除瀏覽器資料或換電腦時，圖片和影片會消失；要留下來請先在控制面板用「含圖片和影片」匯出，或在預覽抽屜的「媒體」分頁單獨下載。其他匯出格式都只有文字。匯出的圖片和影片不能再匯入 Threadkeep。圖片和影片的著作權屬於原作者，公開使用前請先取得同意。

### 內文清洗與欄位擷取

- **存的是作者的原文**：內文優先讀取 Threads 頁面自己的資料，換行照作者寫的保留。Threads 自動翻譯的貼文存的是原文，不是譯文。這份資料確認貼文沒有文字時（例如純圖片貼文），內文就是空的。
- **已存的原文不會被畫面文字蓋掉**：再存一次或更新時，只有讀到原文才會換掉存下的內文。
- **讀不到原文時改讀畫面文字**：這時才用頂層文字容器的 `innerText`，保留段落換行（`\n`），同行的 `@提及` 與 `#標籤` 維持連貫，畫面上以「…」截短的連結換回完整網址。以下幾點都是這個備援的規則。
- **介面文字過濾**：目前共 44 條規則，涵蓋繁體中文與英文介面，去掉粉絲與串文數、瀏覽次數、翻譯按鈕與平台提示。日期、相對時間（如「2天」「剛剛」）、計數、「讚」「作者」這類短詞，只在自成一塊、而且不是作者的段落時才移除；作者寫在內文裡的整行會保留。
- **排除標頭與連結卡**：`time` 標籤，以及整塊都在連結裡的文字會排除，例如貼文永久連結、作者主頁、主題與熱門話題（如「超夯：…」）、連結預覽卡的網域與標題。連到這篇貼文自己的內文不在此限。被引用的貼文整張略過。
- **行內貼圖不影響內文**：內文中夾帶的 GIF 貼圖或表情圖片（`aria-hidden="true"` 的 `img`）不會被視為媒體，整段文字照常擷取；只有含影片、`picture`、`canvas` 或一般圖片的容器才會排除。
- **回覆框之後不讀**：在動態牆或個人首頁擷取時，遇到「回覆＋帳號＋刪節號」的回覆框就停止，只取發文者的主內容。

每篇貼文會被整理成以下結構化欄位（完整定義見[資料模型與儲存 Schema](#資料模型與儲存-schema)）：

| 欄位 | 類型 | 說明 |
| :--- | :--- | :--- |
| **貼文內文** | `string` | 作者的原文；讀不到時是去除介面文字後的畫面文字。都保留段落換行 |
| **發文作者** | `string` | 發文者帳號（不含 `@`），取自貼文網址；網址沒有帳號時改用貼文標頭的作者連結文字，仍取不到則為「未知作者」 |
| **發文時間** | `string` | 標準 ISO 8601 時間字串與格式化的標題文字；擷取不到時先以存檔當下的時間代替 |
| **標籤清單** | `string[]` | 結合官方 Hashtag 連結與內文 `#hashtag` 的標籤陣列 |
| **內嵌代碼** | `string` | Threads 官方的 `<blockquote>` 內嵌碼，帶有 `data-theme="auto"` |
| **貼文狀態** | `'active' \| 'expired'` | 正常或已失效；由「更新貼文資料」寫入，剛存下的貼文還沒有這個欄位 |

### Popup 與控制面板

- **Popup 快速面板**（480×600px）：頁首右側是「開啟控制面板」與「更多」，「更多」選單收納六種文字匯出（各附一行說明）、匯入與清除全部；下方是搜尋、篩選與排序，以及單欄貼文卡片（內文最多 3 行，按鈕依序為在 Threads 查看原文、複製內嵌碼、刪除）。
- **控制面板**：全螢幕桌面工作區。左側欄由上而下是歡迎卡片、2×2 分類格、標籤雲、作者雲與資料按鈕格；中間是瀑布流卡片，依視窗寬度自動分欄（每欄至少 280px，窄螢幕一欄），卡片高度隨內文長短排列、不留空隙；預覽是點了才出現的右側抽屜。
- **瀑布流排版**：瀏覽器還沒有原生的 CSS 瀑布流，所以清單是 4px 列高的 CSS Grid，由 `ResizeObserver` 依每張卡片的實際高度設定 `grid-row-end: span N`；展開全文或視窗變寬時卡片會自動重排。DOM 與鍵盤順序仍照排序由左到右，不會像 `columns` 那樣先跑完一欄。
- **分批渲染長清單**：清單一次只建立 60 張卡片（Popup 為 30 張），捲到接近底部或按「顯示更多」才載入下一批；卡片上的按鈕事件統一由清單容器委派。
- **跨介面同步**：Popup 與控制面板監聽 `chrome.storage.onChanged`，在 Threads 新存或在另一個介面刪除的貼文會即時反映到清單。事件只帶來有變動的那幾篇；內容和畫面上相同的變動（例如自己寫入引起的事件）會略過，不重複重繪。
- **搜尋範圍**：比對內文、作者、標籤與貼文連結的路徑（`postLink` 去掉網域後的 `/@作者/post/貼文代碼`），可用帳號或貼文代碼找貼文。每篇的搜尋字串在第一次搜尋時建立並快取，排序也先算好每篇的比較值再排序。
- **批次勾選管理**：Popup 與控制面板的「全選」都會勾選目前篩選結果的全部貼文，包含尚未載入的卡片，並支援半選（Indeterminate）狀態顯示；沒有結果時全選停用。控制面板勾選任何貼文後，列表頭會換成批次列：「更新資料」「複製內嵌碼」「刪除」與「取消選取」，沒有勾選時批次列不顯示；Popup 則顯示「已選取 N 篇」與「取消選取」。
- **頁內確認 Modal**：破壞性操作（清除全部、覆寫匯入，以及控制面板的單篇與批次刪除）全面改用頁內 Modal 二次確認；Popup 沒有批次刪除，單篇刪除不另外確認，改以「復原」提示補救。兩個介面都完全不使用原生 `confirm()`、`alert()` 與 `prompt()`；這對 Popup 尤其關鍵，原生對話框會在 Popup 失焦時連同 Popup 一併關閉並回傳預設值。

### 篩選、排序與標籤雲

Popup 與控制面板都提供 6 種篩選與 6 種排序。

**篩選**

| 篩選值 | 名稱 | 條件與操作方式 |
| :--- | :--- | :--- |
| `all` | 全部貼文 | 顯示資料庫中所有貼文。 |
| `author` | 依作者 | 控制面板在側欄作者雲點選；Popup 以二級下拉選單列出所有作者。 |
| `tag` | 依標籤 | 控制面板在側欄標籤雲或卡片上的標籤點選；Popup 以二級下拉選單列出所有標籤。 |
| `noContent` | 無內文 | `content` 為空的貼文（例如純圖片或未成功擷取內文者），便於集中維護。 |
| `noTimestamp` | 無發文時間 | 沒有 `timestamp`，或沒有 `timestampTitle` 且 `timestamp` 與 `savedAt` 相差不到 1 分鐘（也就是存檔時擷取不到發文時間、以當下時間代替的貼文）。 |
| `expired` | 失效貼文 | 被原作者刪除、私密化或轉導的貼文（`status` 為 `expired`，或有 `expiredAt`／`expiredReason`）。 |

- **控制面板的分類格**：全部、失效、無內文、無發文時間做成側欄頂端的 2×2 分類格，直接顯示各自的篇數，有失效貼文時篇數變紅；選中的分類會成為列表標題（例如「失效貼文」「#台南」），旁邊顯示篇數。再點一次已選的標籤或作者即回到全部貼文。

**排序**

| 排序值 | 控制面板顯示 | Popup 顯示 |
| :--- | :--- | :--- |
| `savedAt-desc` | 儲存時間（新到舊） | 最新儲存 |
| `savedAt-asc` | 儲存時間（舊到新） | 最早儲存 |
| `timestamp-desc` | 發文時間（新到舊） | 最新發文 |
| `timestamp-asc` | 發文時間（舊到新） | 最早發文 |
| `author-asc` | 作者（A-Z） | 作者 A–Z |
| `author-desc` | 作者（Z-A） | 作者 Z–A |

- **卡片時間跟著排序**：控制面板卡片右上角依目前排序顯示「儲存」或「發文」時間（依作者排序時顯示發文時間），滑鼠停留可看完整日期時間。

**標籤雲與作者雲**

- **即時頻次計算**：側欄的標籤雲與作者雲依篇數排序，預設顯示前 15 個，超過時最後有「全部 N 個標籤／位作者」可展開、「收合」收回；目前選中的項目即使不在前 15 名也會顯示。篇數越多字越粗（相對最多的一項達 60% 以上為粗體、30% 以上為中粗）。標籤不分大小寫合併計數（`React`、`react` 算同一個），以最常見的寫法顯示，Popup 的篩選選單與側欄的標籤總數也依同樣規則合併。
- **點擊即時篩選**：點擊標籤雲或作者雲中的任一項，即可切換控制面板清單的篩選條件，選中的項目以墨黑底標示；再次點擊即可取消篩選。卡片上的標籤是香檳色小膠囊，點擊效果相同。

### 即時預覽

- **點了才滑出的預覽抽屜**：平常不佔版面；點卡片上的作者名稱或卡片空白處（拖曳選取文字時不觸發），抽屜從右側滑出、背景變暗。抽屜是對話框（`role="dialog"`、`aria-modal="true"`），開啟時焦點移到關閉鈕並鎖在抽屜內；標題列顯示作者與「第 N / M 篇」。
- **三個分頁**：
  - **內嵌預覽**（Official Embed）：遵循 Chrome Manifest V3 與 Threads 官方嵌入規範，透過安全 Frame 直接載入官方即時卡片，呈現完整的互動按鈕與動態樣式。
  - **媒體**：查看已存下的圖片、播放影片，並列出尺寸與檔案大小，每個檔案都能單獨下載。檔案切到這個分頁才讀取，不拖慢清單。
  - **原始碼與中繼資料**（Embed Code & Metadata）：檢視完整內文、乾淨的 `<blockquote>` 代碼與貼文中繼屬性對照表格。
- **寬度與高度自適應**：抽屜最寬 560px（窄螢幕時等於視窗寬），內嵌卡片隨抽屜寬度縮放；高度由注入至 iframe 的 Content Script 量測 `.Embed` 容器後回報，長短貼文皆精準貼合，不留多餘空白或捲軸。
- **實際載入狀態回饋**：區分「載入中」「載入逾時（10 秒）」與「載入失敗」三種狀態，逾時或失敗時顯示錯誤說明與「重新載入」按鈕，逾時後卡片若晚到仍會自動顯示；若該貼文沒有可用連結，則直接提示改看「媒體」或「原始碼與中繼資料」分頁。Threads 不提供內嵌的貼文會顯示中文說明，不會出現 Meta 的錯誤頁。
- **帶著登入狀態預覽**：預覽從 `www.threads.com` 載入，會沿用瀏覽器的 Threads 登入狀態；只開放登入者觀看的貼文（例如被列為敏感內容），登入 Threads 後也能預覽。這類貼文的內嵌碼放到網站上時，只有已登入 Threads、且瀏覽器允許第三方 Cookie 的訪客看得到。
- **快捷鍵與導覽**：支援 `ESC`、點背景或關閉鈕關閉，左／右方向鍵切換上一篇／下一篇貼文（背後對應的卡片會捲到可見範圍並加上外框），一鍵複製內嵌碼及直接開啟原文；關閉後焦點回到正在預覽的那張卡片。載入中顯示吉祥物動畫。

### 更新貼文資料與失效偵測

- **循序非同步更新**：點「更新貼文資料」時，系統會依照當前篩選與排序後的結果建立佇列（若已勾選貼文，則僅更新目前篩選結果中被勾選的項目；勾選後又被篩掉的貼文不會更新），並重複使用**同一個背景工作分頁**循序載入，避免多開分頁造成卡頓或觸發平台流量限制。
- **寬鬆的安全上限**：每篇的分頁載入與頁面解析合計最多等 60 秒，超過只記為「失敗」、不標記失效，網路較慢的正常貼文不會被誤判；注入腳本以 `MutationObserver` 在頁面渲染時立即檢查（兩次檢查至少間隔 80ms），不受背景分頁的計時器節流影響。
- **分批寫回**：每處理 20 篇、按下暫停或佇列結束時才寫回一次，而且只寫這幾篇各自的紀錄：先讀取它們目前的內容，只覆蓋發文時間、內文、標籤與失效狀態等欄位，期間被刪除的貼文不會被寫回來，在 Threads 新存的貼文也不受影響。進行中只重繪該篇卡片與分類篇數，佇列結束後才更新清單篩選與標籤雲、作者雲。
- **補抓圖片和影片**：每篇更新成功後，檢查圖片和影片是否已存齊，沒有存齊才下載。有檔案抓不到時，完成提示會寫出是幾篇。
- **進度與中斷控制**：側欄「資料」下方即時顯示「更新中 (X/Y)」與進度條，右上角頂欄也會顯示「更新中 X/Y」；提供「**暫停／繼續**」與「**停止**」按鈕，暫停時進度條轉為琥珀色。
- **失效標記與自動恢復**：
  - 若貼文被刪除、轉為私密或發生轉導（`redirected`），系統將自動標記為 `expired` 並記錄原因。
  - 若頁面文字或標題出現不存在或已移除的訊息（例如「此頁面無法使用」「此串文已被移除」「Page Not Found」），將記錄為 `post-not-found`；只是找不到貼文元素時會等到 60 秒上限後記為失敗，不標記失效。
  - 若下次更新時貼文恢復可存取狀態，系統會自動清除失效標記並恢復為 `active`。
- **內嵌可用性檢查**：讀到貼文後，在背景分頁裡以同源、不帶 Cookie 的請求打一次 `/embed`，結果寫入 `embeddable` 與 `embeddableCheckedAt`。回 200 且含 `.Embed` 記為 `true`；回錯誤頁（200 且含 `.EmbedError`，或 HTTP 500）記為 `false`；逾時、限流或其他回應不寫入，保留上次的結論。記為 `false` 時會再以不帶 Cookie 的請求讀一次貼文頁，若是 Threads 的封鎖頁（`geoBlockPage`），`embeddableReason` 記為 `geo-blocked`，卡片標示「未登入看不到」，不會標成失效。必須在 threads.com 的分頁裡檢查，因為擴充功能頁面跨站請求 `/embed` 只會拿到 Threads 的一般頁面殼。在 Threads 儲存新貼文時，`content.js` 也會在背景檢查一次。

### 匯出與匯入

- **七種匯出格式**：僅內嵌碼（貼進網頁用的 `.js` 檔）、精選格式（Threadfolio 精選貼文用）、完整備份（含時間、作者與內文）、JSON（給其他程式讀取）、Markdown（放進筆記軟體）、CSV（用試算表開啟），以及只在控制面板提供的「含圖片和影片」（存成資料夾）。全部都會在有勾選項目時**僅匯出勾選的貼文**，未勾選時則匯出目前的篩選結果。控制面板在側欄「資料」的「匯出」選單，選單標題會寫出這次的範圍（「匯出已選取的 3 篇」或「匯出目前列表的 11 篇」）；Popup 在頁首「更多」選單，有勾選時選單的匯出標題會改為「匯出已選取的 N 篇」。
- **雙來源匯入**：Popup 在「更多」選單點「匯入…」後可選擇「選擇檔案」讀取 `.js`／`.json` 備份，或以「貼上內容」直接貼上匯出檔文字；控制面板則在側欄「資料」點「匯入」以檔案選擇器匯入。
- **兩種匯入方式**：
  - **合併資料**（Merge）：重新讀取已儲存的貼文，以貼文代碼（儲存 key）比對，略過已存在的貼文，匯入檔內的重複項目也只保留一筆；新貼文依儲存時間（`savedAt`）排入清單。
  - **完全覆寫**（Overwrite）：清空現有資料庫，以匯入檔案內容完全取代；此模式必須再通過一次「確認完全覆寫」對話框才會執行。
- **兩階段解析**：先以 `JSON.parse` 解析 `const posts = [...]`，失敗時改用正規表達式抽出每段內嵌碼，相容三種 `.js` 匯出與標準 JSON。Markdown 和 CSV 只供閱讀，不能匯入。

各格式的檔名、欄位與範例見[匯出格式](#匯出格式)，解析流程見[匯入流程](#匯入流程)。

### 無障礙與可復原操作

- **完整 Modal 無障礙語意**：所有對話框均具備 `role="dialog"`、`aria-modal="true"` 與標題關聯，確認與匯入方式對話框另有描述關聯；開啟時自動聚焦、`Tab` 焦點鎖定於對話框內、`ESC` 可關閉，關閉後焦點自動回到觸發按鈕。
- **可復原的刪除與清除**：單篇刪除、批次刪除與清除全部資料後，會顯示帶有「復原」按鈕的提示（預設 8 秒）；滑鼠移到提示上或鍵盤焦點停在「復原」按鈕時暫停倒數。同一時間僅保留一則復原提示，避免舊快照回捲較新的變更。Popup 一失去焦點就會被瀏覽器關閉，所以 Popup 的單篇刪除與「清除全部」都只先從畫面移除，等復原提示消失（或被下一則復原提示取代）才真的刪除；提示消失前關閉 Popup，資料會原封不動。刪除時若寫入失敗，貼文會留著並顯示錯誤。在控制面板復原時若寫入失敗，貼文還沒回到清單，會再次顯示「復原」按鈕，要在提示消失前再按一次。
- **即時語音回饋**：Popup、控制面板的 Toast 容器與注入 Threads 頁面的通知皆為 live region。Popup 與控制面板的 Toast 一律為 `role="status"`（錯誤只改變外觀），Threads 頁面上的錯誤通知才改用 `role="alert"`。一般訊息至少顯示 4 秒、錯誤至少 6 秒，較長的訊息依字數延長（每字約 0.12 秒），滑鼠移到提示上時暫停倒數。
- **清楚的焦點外框**：按鈕、連結與輸入框的鍵盤焦點一律以 2px 實線外框標示，顏色是香檳金（淺色 `#83632a`、深色 `#d9bc7a`），與底色的對比至少 5:1；高對比模式下改回系統顏色外框。
- **深色與高對比模式**：控制面板右上角「設定」選單的「外觀」可選跟隨系統、淺色或深色，Popup 與 Threads 頁面上的通知一併套用（見[偏好設定](#偏好設定)）；顏色集中定義在 `ui.css` 的 `:root`，以 `light-dark()` 同時給出淺色與深色值，淺色與深色的文字對比都至少 4.5:1；Windows 高對比模式（`forced-colors`）下，焦點外框、勾選框、選取狀態與進度條改用系統顏色標示。
- **可操作的分類、標籤與作者**：側欄分類格、標籤雲與作者雲的每一項都是 `button` 並標註 `aria-pressed`，可用鍵盤聚焦並切換篩選狀態；卡片上的標籤也是可切換的按鈕。
- **螢幕閱讀器結構**：貼文卡片是清單項目、作者名稱是標題，標題裡的按鈕會開啟預覽；卡片的勾選框與操作按鈕名稱帶上作者與發文時間（例如「刪除：user174 於 18 小時前發布的貼文」），相對時間另附完整日期時間。搜尋、篩選與勾選後會朗讀結果數量（「找到 5 篇貼文」「已選取 3 篇」）。
- **焦點不遺失**：點分類或標籤篩選、刪除、復原或背景更新重畫卡片後，焦點留在原控制項，或移到同一位置的下一篇、還原的那篇，不會跳回頁首；關閉預覽抽屜後焦點回到該卡片的作者名稱。
- **視覺與動態友善**：字級只用 12、14、16、20px，下限 12px；偏小的按鈕點擊目標放大至 24×24px 以上（勾選框例外，見 [ACCESSIBILITY.md](./ACCESSIBILITY.md) 的已知限制）。所有樣式表都支援 `prefers-reduced-motion: reduce`：系統要求減少動態時停用轉場、卡片淡入、背景流動與游標光斑。
- **聲音只是輔助**：每個音效對應的結果都有畫面上的提示或狀態變化，也會由 live region 朗讀，關掉音效不會漏掉資訊；音效與背景音樂都能在「設定」關閉，背景音樂預設關閉、不會自動響起。
- **輸入防抖**：兩個介面的搜尋框皆加入 180ms debounce，資料量大時輸入不再卡頓。

> [!NOTE]
> 無障礙目標、已知限制（例如即時預覽的卡片由 Meta 決定）與障礙回報方式，請見 [ACCESSIBILITY.md](./ACCESSIBILITY.md)。

### 音效、背景音樂與視覺

- **六種短音效**：每個都是兩層疊起來的。一層是按壓、滑過這類觸感聲，讓人聽得出是哪個動作；另一層是馬林巴與弦樂撥奏的短音符，和背景音樂同調（C 大調／A 小調）。

  | 時機 | 檔案 | 聲音 | 長度 |
  | :--- | :--- | :--- | :--- |
  | 在 Threads 儲存或更新貼文 | `sounds/save.ogg` | 滑入後蓋上，馬林巴 E–G–C 上行 | 0.46 秒 |
  | 複製內嵌碼（單篇、批次、預覽抽屜） | `sounds/copy.ogg` | 兩下輕點，第二下帶馬林巴高音 C | 0.17 秒 |
  | 刪除、批次刪除、清除全部（確認後） | `sounds/delete.ogg` | 抽走再輕輕落下，撥奏 G→C 下行 | 0.32 秒 |
  | 按「復原」還原成功 | `sounds/undo.ogg` | 倒著吸回再歸位，撥奏 C→G 上行 | 0.34 秒 |
  | 匯入、匯出成功，批次更新貼文資料完成 | `sounds/complete.ogg` | 馬林巴 C–E–G 琶音，接 C 大三和弦與一聲確認 | 0.78 秒 |
  | 顯示錯誤提示、Threads 頁面儲存失敗 | `sounds/error.ogg` | 兩下悶按，大提琴低音撥奏往下半音 | 0.34 秒 |

  使用者取消操作、批次更新被停止或寫回失敗時不播完成音效。音效預設開啟，可在控制面板右上角「設定」關閉，Popup 與 Threads 頁面共用同一個設定（`soundEffects`）；開啟時會先播一次儲存音效試聽。
- **背景音樂**：`sounds/background-music.ogg`，2 分鐘可無縫循環的輕爵士「貓步」（A 小調／C 大調、96 BPM、48 小節：馬林巴主題配半音下行的低音、撥奏加入、轉到 C 大調、只剩撥奏與顫音琴的安靜段、主題再現後接回開頭）。只在控制面板播放，預設關閉（`backgroundMusic`）；開啟時 1.8 秒淡入，切到別的分頁會暫停、回來從暫停處淡入；瀏覽器尚未允許自動播放時，會在第一次點擊或按鍵後開始。
- **播放方式**：`sound.js` 以 Web Audio API 解碼並播放音效，每個檔案只下載與解碼一次；背景音樂用 `<audio>` 元素串流並循環播放，再接進 Web Audio 做淡入淡出，不必把整首解碼成 PCM 放在記憶體裡。Threads 頁面的 content script 只會取用 `save.ogg` 與 `error.ogg`，`manifest.json` 只對 Threads 網域開放這兩個檔案（`web_accessible_resources`）。
- **音源來源與授權**：背景音樂與音效裡的音符，由小寶樂隊（XSXB-Band）本機編曲工作室以 CC0 授權的實錄採樣（馬林巴、小提琴組、大提琴組、低音提琴、顫音琴、鼓邊、沙鈴）編曲並渲染；音效的觸感聲由守拙音效（shouzhuo-sfx，MIT 授權）以程式合成，沒有使用錄音。混音後轉成 48kHz Ogg Opus（音效單聲道約 56 kbps、配樂立體聲約 96 kbps）；沒有使用音樂生成模型。
- **視覺系統**：象牙白、墨黑、香檳金。主要按鈕、勾選框、開關與選中的分類用墨黑，選中的卡片、焦點外框、分頁底線、進度條與重點數字用香檳金，紅色只留給刪除、清除全部與失效標記；線條是 0.5px 髮絲線，圓角只用在按鈕、欄位（6px）與卡片、浮層（10px）。內文字型是 Geist 與 Noto Sans TC，程式碼是 Geist Mono，品牌名、標題與分類數字是 Playfair Display 與 Noto Serif TC（數字設為等高）。
- **動態質感**：背景有緩慢流動的香檳金柔光（約 28 秒一個來回）；游標移動時有一圈柔光跟著走，滑過貼文卡片時卡片內也會亮起局部高光，卡片微微浮起；切換分類或搜尋時卡片依序淡入。光層在文字與卡片底下，不影響文字對比也不擋點擊，觸控操作不會觸發；系統要求減少動態時全部關閉。
- **歡迎卡片**：控制面板側欄頂端依時段顯示「早安、午安、晚安、夜深了」，以及收藏總數與最近 7 天新增的篇數。

---

## 使用指南

### 控制面板常用操作

| 操作目標 | 操作方式 |
| :--- | :--- |
| **開啟即時預覽** | 點卡片上的作者名稱或卡片空白處，預覽抽屜從右側滑出。 |
| **切換預覽分頁** | 在抽屜上方點「內嵌預覽」「媒體」或「原始碼與中繼資料」；內嵌卡片隨抽屜寬度縮放（最寬 560px），高度自動貼合貼文內容。 |
| **下載圖片或影片** | 在抽屜的「媒體」分頁，點檔案下方的「下載」。 |
| **釋出空間** | 點右上角的「設定」，在「圖片和影片佔用的空間」刪除所有圖片或所有影片；貼文文字會保留，此動作無法復原。 |
| **批次操作** | 勾選卡片左上角的核取方塊，或點列表頭的「全選」勾選目前篩選結果的全部貼文（包含尚未載入的卡片）；勾選後列表頭換成批次列，可使用「更新資料」「複製內嵌碼」「刪除」與「取消選取」。 |
| **分類與篩選** | 點側欄頂端的分類格（全部、失效、無內文、無發文時間），或標籤雲、作者雲、卡片上的標籤；再點一次已選的標籤或作者即取消。標籤或作者超過 15 個時，點「全部 N 個…」展開。 |
| **排序** | 在列表頭右側的排序選單切換 6 種排序規則；卡片上的時間會跟著顯示「儲存」或「發文」時間。 |
| **背景同步更新** | 側欄「資料」的「更新資料」與批次列的「更新資料」行為相同：有勾選時只更新目前篩選結果中被勾選的貼文，沒有勾選時更新整個篩選結果。執行中側欄會出現進度條，可隨時「暫停／繼續」或「停止」。 |
| **自選範圍匯出** | 先勾選欲匯出的貼文，再從側欄「資料」的「匯出」選單選格式，即只匯出勾選項目；未勾選時匯出目前篩選結果。選單標題會寫出這次的範圍。 |
| **外觀與聲音** | 點右上角的「設定」：外觀可選跟隨系統、淺色或深色；音效與背景音樂各有一個開關。 |
| **復原誤刪** | 單篇刪除、批次刪除與清除全部後，畫面下方中央的提示會出現「復原」按鈕，預設 8 秒內點擊即可還原；滑鼠移到提示上或焦點停在按鈕上時暫停倒數。 |
| **匯入資料** | Popup 在「更多」選單點「匯入…」後可選擇讀取檔案或直接貼上內容；控制面板在側欄「資料」點「匯入」選擇備份檔，接著選擇合併或覆寫。 |

### 預覽抽屜快捷鍵

| 按鍵 | 動作 |
| :--- | :--- |
| `ESC` | 關閉預覽抽屜，焦點回到該卡片的作者名稱 |
| `←`（左方向鍵） | 切換至上一篇貼文 |
| `→`（右方向鍵） | 切換至下一篇貼文 |
| `Tab` | 在抽屜內循環移動焦點，不會跑到背後的頁面 |
| 點擊背景 | 關閉預覽抽屜 |

### 匯出格式

所有匯出都以「目前的選取狀態」決定範圍：**有勾選貼文時僅匯出勾選項目**，未勾選時則匯出當前篩選與排序後的清單。匯出時會移除內嵌碼裡的 `<script>` 標籤，匯入時再補回 Threads 的 `embed.js`。

| 格式 | 檔名 | 結構 | 適用情境與特點 |
| :--- | :--- | :--- | :--- |
| **僅內嵌碼**（Embed Only） | `threads-embed-codes-YYYY-MM-DD.js` | `const posts = ['<blockquote>...</blockquote>', ...];` | 給靜態網頁直接引用。每段內嵌碼以單引號字串輸出，反斜線與單引號都已跳脫。 |
| **精選格式**（Featured Data） | `threads-featured-data-YYYY-MM-DD.js` | `const posts = [{ embedCode, postLink, author, content, tags, embeddable?, embeddableReason?, embeddableCheckedAt? }, ...];` | 給關聯專案 [Threadfolio](https://github.com/Scorpio-meow/Threadfolio-Example) 使用，`author` 會去除 `@` 前綴以便當作 key 或展示標籤。檢查過內嵌可用性的貼文才帶 `embeddable` 與 `embeddableCheckedAt`，未登入看不到的貼文再帶 `embeddableReason`；網站只在 `embeddable === false` 且 iframe 載入失敗時改顯示「只限登入者觀看」的說明。 |
| **完整備份**（Full Data） | `threads-full-data-YYYY-MM-DD.js` | `const posts = [{ embedCode, postLink, author, content, timestamp, timestampTitle, savedAt, tags, status, ... }, ...];` | 包含內文、時間、標籤、失效狀態與內嵌可用性（檢查過才有）等欄位，適用於跨裝置備份、資料遷移與災難還原。不含 `id`，匯入時會重新產生。 |
| **JSON** | `threads-full-data-YYYY-MM-DD.json` | `[{ embedCode, postLink, author, content, ... }, ...]` | 欄位與完整備份相同，但不是 `.js` 檔，其他程式可以直接讀取，也能再匯入或貼上到 Popup。 |
| **Markdown** | `threads-posts-YYYY-MM-DD.md` | 每篇一個二級標題（作者與發文時間），接著內文、標籤與貼文連結 | 適合 Obsidian、Notion 之類的筆記軟體。內文裡的 `*`、`#`、`[`、`~` 等符號會跳脫，網址寫成 `<https://…>`，不會變成格式。不能匯入。 |
| **CSV 試算表** | `threads-posts-YYYY-MM-DD.csv` | 一篇一列：作者、內文、發文時間、儲存時間、標籤、狀態、貼文網址 | 帶 BOM，Excel 開啟時中文不會變成亂碼。開頭是 `=`、`+`、`-`、`@` 的內容會加上 `'`，避免被試算表當成公式。不能匯入。 |
| **含圖片和影片** | `Threadkeep-YYYYMMDD-HHMMSS/` | 資料夾，內有 `posts.json` 與 `media/` | 只在控制面板提供。先選一個位置，就在裡面建立新資料夾；選的若是以前匯出的 `Threadkeep-YYYYMMDD-HHMMSS`，則改為[更新那個資料夾](#更新以前匯出的資料夾)。`posts.json` 的欄位與完整備份相同，另以 `media` 列出每篇對應的檔案；圖片和影片是可以直接打開的一般檔案，檔名為「作者\_貼文代碼\_順序」，順序是檔案在貼文裡的位置。`posts.json` 可以匯入，但只會匯入文字。 |

Markdown 與 CSV 的時間是電腦的當地時間，其他格式保留 UTC 標準時間。「含圖片和影片」需要瀏覽器支援寫入資料夾（File System Access API）；Brave 預設關閉這項功能，會顯示提示。匯出途中請不要關閉控制面板，中途關閉時資料夾裡會只有一部分檔案；再匯出一次並選那個資料夾，就會補齊。某個檔案讀不到或寫不進去時會跳過，其他照常匯出，完成提示會寫出有幾個沒有匯出。

#### 更新以前匯出的資料夾

「含圖片和影片」選到以前匯出的資料夾時，只寫入有變動的部分，不必整包重來：

- **怎麼判斷**：資料夾名稱剛好是 `Threadkeep-YYYYMMDD-HHMMSS` 才會更新。改過名字的會被當成一般位置，在裡面建立新資料夾。
- **圖片和影片**：檔名與大小都相同的跳過，只寫入缺少的。同一個位置有大小不同的檔案時（例如重新存到更高畫質的影片），新檔的檔名後面會加上大小，例如 `作者_貼文代碼_1-3000.mp4`，舊檔照樣留著。
- **`posts.json`**：這次匯出的貼文換成新內容；只存在資料夾裡的貼文保留，排在後面。
- **不刪除任何檔案**：在 Threadkeep 刪掉的影片仍留在資料夾，也仍列在 `media`。
- **`posts.json` 讀不出貼文時停止**：會顯示提示，不寫入任何檔案。檔案不存在或是空的則照常更新。

### 匯出檔案範例

**僅內嵌碼**（`threads-embed-codes-YYYY-MM-DD.js`）

```javascript
const posts = [
    '<blockquote data-theme="auto" class="text-post-media" data-text-post-permalink="https://www.threads.com/@user/post/abc123xyz">...</blockquote>',
    '<blockquote data-theme="auto" class="text-post-media" data-text-post-permalink="https://www.threads.com/@developer/post/def456uvw">...</blockquote>'
];
```

**精選格式**（`threads-featured-data-YYYY-MM-DD.js`）

```javascript
const posts = [
    {
        "embedCode": "<blockquote data-theme=\"auto\" class=\"text-post-media\" data-text-post-permalink=\"https://www.threads.com/@user/post/abc123xyz\">...</blockquote>",
        "postLink": "https://www.threads.com/@user/post/abc123xyz",
        "author": "user",
        "content": "分享一段實用的 JavaScript 技巧：...",
        "tags": ["JavaScript", "Frontend"]
    }
];
```

**完整備份**（`threads-full-data-YYYY-MM-DD.js`）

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

### 匯入流程

匯入模組採兩階段解析：

```mermaid
flowchart TD
    A["選擇檔案（.js / .json）"] --> C
    B["在 Popup 貼上匯出檔內容"] --> C
    C["階段一：JSON.parse 解析 const posts = [...] 陣列"] -->|"成功"| V
    C -->|"失敗，例如單引號字串或未加引號的鍵"| D["階段二：正規表達式抽出內嵌碼"]
    D --> V["逐筆檢查欄位型別、貼文網址與內嵌碼"]
    V -->|"有一筆不合格"| X["整份不匯入，提示第幾筆的哪個欄位"]
    V -->|"全部合格"| E["選擇匯入方式：合併資料或完全覆寫"]
    E -->|"合併資料"| F["加入尚未存在的貼文"]
    E -->|"完全覆寫"| G["二次確認：確認完全覆寫或取消"]
```

> [!NOTE]
> 選檔案和貼上文字的規則相同，看內容、不看副檔名：開頭是 `[` 或 `{` 就直接以 `JSON.parse` 解析（支援純陣列或 `{ "savedArticles": [...] }` 包裝），其他走上述兩階段管線。三種 `.js` 匯出中，「精選格式」與「完整備份」是標準 JSON，會在階段一解析；「僅內嵌碼」是單引號字串陣列，由階段二抽出每段帶有 `data-text-post-permalink` 的內嵌碼。擴充功能頁面的 CSP 禁止 `eval` 與 `new Function`，因此不以動態求值解析 JavaScript 物件寫法。匯入的內嵌碼在寫入前就會用貼文網址重新產生，一律是「自動」主題。
>
> 寫入前會逐筆檢查：文字欄位必須是字串，`tags` 必須是字串陣列，`embeddable` 必須是 `true` 或 `false`；`postLink` 必須是 `https://` 開頭的 threads.com 或 threads.net 網址，而且不能含有空白或換行；有 `embedCode` 就必須有 `postLink`。檔案裡的 `embedCode` 不會照存，一律用 `postLink` 重新產生 Threads 官方內嵌碼，所以檔案裡被改過的 HTML 不會跟著存進來或隨匯出貼到網站上。只要有一筆不合格，整份檔案都不匯入，並提示是第幾筆的哪個欄位，避免格式錯誤的資料存進去後讓 Popup 與控制面板打不開。

> [!IMPORTANT]
> - **合併資料**（Merge）：以貼文代碼（儲存 key）判斷重複，threads.com 與 threads.net 的同一篇視為同一筆。已存在的貼文會略過，現有資料完全保留。
> - **完全覆寫**（Overwrite）：清空現有的本機資料，完全以匯入檔案中的內容取代。此模式必須再通過一次「確認完全覆寫」對話框；直接關閉或按 `ESC` 一律視為取消，不會誤觸覆寫。

---

## 設定與權限

### 偏好設定

所有偏好都在控制面板右上角的「設定」選單調整，Popup 與 Threads 頁面上的通知沿用同一組設定。設定和貼文分開存在 `chrome.storage.local`，不會被匯出、匯入或「清除全部」影響。

| 設定 | 儲存 key | 值 | 預設 |
| :--- | :--- | :--- | :--- |
| 外觀 | `themePreference` | `light` 或 `dark`；選「跟隨系統」時不存這個 key | 跟隨系統 |
| 音效 | `soundEffects` | `false` 表示關閉；不存在時視為開啟 | 開啟 |
| 背景音樂 | `backgroundMusic` | `true` 表示開啟；不存在時視為關閉 | 關閉 |

外觀設定另外會快取在各頁面的 `localStorage`，讓 `theme.js` 在畫面繪出前就套用 `data-theme`，避免載入時閃爍。

### 權限

本擴充功能遵循最小權限原則，只宣告達成功能所需的權限：

| 權限項目 | 類型 | 用途與安全說明 |
| :--- | :--- | :--- |
| `storage` | API 權限 | 讀取與寫入本機 `chrome.storage.local` 資料庫。 |
| `unlimitedStorage` | API 權限 | 解除 `chrome.storage.local` 的 10MB 配額，也讓 IndexedDB 裡的圖片和影片不受瀏覽器配額限制，收藏數千篇貼文時不會寫入失敗；Chrome 安裝時不會因此顯示額外的權限警告。 |
| `scripting` | API 權限 | 向背景載入的 Threads 分頁動態注入資訊擷取腳本，並在儲存貼文時從該分頁讀出貼文原文，以及圖片和影片的網址。背景分頁本身用 `chrome.tabs` 建立與關閉，這不需要 `tabs` 權限；讀回分頁網址靠下方的 Threads 主機權限，所以只看得到 Threads 網域的網址。 |
| `https://www.threads.com/*` | 主機權限 | 在標準 Threads 網域注入 Content Script 並讀取貼文內容。 |
| `https://threads.com/*` | 主機權限 | 在非 www 前綴的 Threads 網域執行相同操作。 |
| `https://www.threads.net/*` | 主機權限 | 在 threads.net 網址上執行相同操作，供以前存下的 threads.net 貼文使用。即時預覽一律從 `www.threads.com` 載入。 |
| `https://threads.net/*` | 主機權限 | 支援非 www 的 threads.net 網域。 |
| `web_accessible_resources` | 資源開放 | 只把 `sounds/save.ogg` 與 `sounds/error.ogg` 開放給上述四個 Threads 網域，讓 Threads 頁面上的 content script 能播放儲存與錯誤音效；其他網站讀不到這兩個檔案。 |
| `minimum_chrome_version: 123` | 相容性 | 介面配色使用 CSS `light-dark()`，需要 Chrome 123 以上；較舊的瀏覽器不會安裝這個版本。 |

### 內容安全政策 (CSP)

```json
"content_security_policy": {
  "extension_pages": "script-src 'self'; object-src 'self'; frame-src https://www.threads.com https://www.threads.net https://*.threads.com https://*.threads.net;"
}
```

- **禁止外部腳本**：所有頁面僅載入本機自帶的腳本（`script-src 'self'`），不載入任何外部 CDN 腳本或遠端代碼；唯一的外部資源是 `theme.js` 等第一個畫面繪出後才插入的 Google Fonts 字型樣式表（Playfair Display、Noto Serif TC、Geist、Geist Mono、Noto Sans TC），它不會擋住畫面，連不上 Google Fonts 時介面直接改用系統字型；音效與背景音樂隨擴充功能打包，不從網路載入。
- **安全 Frame 來源**：只允許嵌入來自 Threads 官方網域（`threads.com` 與 `threads.net`）的 iframe 預覽。

---

## 常見問題

### 看不到 Threadkeep 按鈕，或點了之後沒有出現儲存提示？

- 剛安裝或更新擴充功能時，已經開著的 Threads 分頁要重新整理才會生效。
- 如果 Threads 改版後按鈕不見了，仍可改用「分享」→「內嵌程式碼」儲存。
- 請確認瀏覽器已登入 Threads 帳號。未登入時，Threads 官方對話框可能無法正確產生內嵌代碼。
- 確認目前頁面網址是標準的 `threads.com` 或 `www.threads.com` 網域。
- 若瀏覽器開發者主控台出現 `Extension context invalidated` 警告，這是 Chrome 重新載入擴充功能後的常見安全機制，重新整理對應的 Threads 網頁即可恢復運作。
- 若 Threads 顯示「發生錯誤。這可能是技術錯誤所導致，我們正努力修復。」，代表 Threads 這次沒有產生內嵌程式碼，擴充功能會提示「Threads 回報錯誤，請稍後再試」。這是 Threads 端的暫時錯誤，稍等一下再點一次「內嵌程式碼」即可。

### 為什麼有些貼文在背景更新後被標記為「失效貼文」？

- 這代表貼文可能已被原作者刪除、帳號被設為私密，或原作者封鎖了匿名存取。
- 背景分頁若確認頁面不存在（例如 404 或已刪除），也會判定為失效。
- 若貼文隨後恢復正常，下一次更新時系統偵測到內容，就會自動把它回復為 `active`。
- 只開放登入者觀看的貼文，在已登入 Threads 的瀏覽器裡更新時會正常載入，不會被標成失效。未登入時，若 Threads 顯示封鎖頁，會保留存下的內容並提示登入後才能更新；若被導回 Threads 首頁，則記為 `redirected`。

### 即時預覽顯示「Threads 不提供這篇貼文的內嵌卡片」？

- Threads 對這篇的 `/embed` 回了錯誤頁。可能是貼文已刪除、不公開，或只開放登入的使用者觀看。
- 若是只開放登入者觀看，在這個瀏覽器登入 threads.com 後按「重新載入」即可預覽。這類貼文的內嵌碼放到網站上時，只有已登入 Threads、且瀏覽器允許第三方 Cookie 的訪客看得到，其他訪客只能點連結到 Threads 觀看。
- 開發者工具裡的 `Error with Permissions-Policy header: Unrecognized feature: 'attribution-reporting'`（以及 `shared-storage`、`shared-storage-select-url`）是 Meta 回應標頭宣告了瀏覽器不認得的功能，正常的貼文也會出現，與載入失敗無關。

### Threads 官方改版後，擴充功能無法正常擷取？

- 本工具依賴 Threads 網頁裡的貼文資料格式與畫面結構；讀不到貼文資料時，才用特定的 class 類別從畫面擷取文字。
- 若 Threads 官方進行了重大的結構或樣式修改，擷取演算法可能失效。請用「擷取結果不正確」範本[提交 Issue](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose)，維護者會更新 `background.js` 或 `content.js` 裡對應的擷取規則。

### 本機儲存空間有限制嗎？

- `chrome.storage.local` 在多數 Chromium 瀏覽器中預設有 **10MB** 的配額；本擴充功能宣告 `unlimitedStorage` 權限解除這個上限，實際容量取決於磁碟空間。
- 圖片和影片另外存在 IndexedDB，佔用的空間多得多：實測每張圖平均約 1 MB、每支影片約 3.5 MB，1000 篇大約 4 到 5 GB，實際依收藏內容而定。目前用量可在控制面板的「設定」查看，並可只刪圖片或只刪影片。
- 若寫入仍然失敗，擴充功能會提示你。建議定期以「完整備份」格式匯出，並清除不需要的舊貼文。

### 提示「圖片或影片沒有存到」怎麼辦？

- 文字已經存好，只是有檔案下載失敗，通常是網路中斷。回到同一篇貼文，再點一次 Threadkeep 按鈕就會重試。
- 貼文還在載入就按儲存時，會等圖片和影片出現，最多約 3 秒。仍沒等到就會出現這個提示，等影片顯示後再存一次，或在控制面板執行「更新貼文資料」。
- 有很多張圖片或影片的貼文，後面幾張要滑到才會載入。提示有幾個沒有存到時，請先在貼文上滑到最後一張，再存一次；只會補上缺少的檔案。

### 不小心刪錯貼文或按到「清除全部」怎麼辦？

- 刪除、批次刪除與清除全部皆為可復原操作，畫面下方中央的提示列會顯示「復原」按鈕，預設 8 秒內點擊即可完整還原；滑鼠移到提示上或焦點停在按鈕上時倒數會暫停。
- 在 Popup 刪除貼文或按「清除全部」後，提示消失前關閉 Popup 不會刪除任何資料；提示消失後才真的刪除。
- 提示消失後即無法復原，因此執行清除前仍建議先以「完整備份」格式匯出。
- 匯入時若選擇「完全覆寫」，必須再通過一次確認對話框；關閉視窗或按 `ESC` 一律視為取消。

---

## 技術說明

這一節給想了解內部運作或參與開發的人，由整體規格、檔案結構、架構流程，一路到演算法與資料模型。

### 技術規格

| 項目 | 內容 |
| :--- | :--- |
| 規範標準 | Chrome Extensions Manifest V3 |
| 核心語言 | 原生 JavaScript (ES6+)、HTML5、CSS 自訂屬性 |
| 依賴套件 | 無 npm 套件；介面字型由 Google Fonts 載入 |
| 介面樣式 | CSS `light-dark()` 色彩變數、Popover API、以 CSS Grid 實作的瀑布流 |
| 音訊播放 | Web Audio API（`AudioContext`），音檔為 Ogg Opus |
| 資料儲存 | 文字在瀏覽器本機的 `chrome.storage.local`，圖片和影片在 IndexedDB；以 `unlimitedStorage` 解除配額 |
| 安全規範 | 嚴格 CSP（Content Security Policy），沒有行內事件處理器 |
| 相容平台 | Chrome、Edge 123 以上，以及 Brave、Opera、Arc 等 Chromium 瀏覽器 |
| 建置流程 | 零編譯步驟，直接載入資料夾即可使用 |

### 專案結構

```text
Threadkeep/
├── manifest.json             # 擴充功能設定檔 (Manifest V3 權限與腳本規則)
├── src/
│   ├── background/           # 背景程式
│   │   ├── background.js     # 背景程式 (讀出貼文原文與圖片、影片網址，下載後交給 media-store.js 寫入)
│   │   └── mp4-merge.js      # 把畫面檔與聲音檔合併成一個 mp4 (不重新壓縮)
│   ├── content/              # 在 Threads 網頁上執行
│   │   ├── content.js        # Content Script (DOM 監聽、對話框攔截、文本清洗、資料提取)
│   │   └── styles.css        # 注入至 Threads 網頁的儲存按鈕與通知提示樣式
│   ├── dashboard/            # 控制面板
│   │   ├── dashboard.html    # 控制面板 HTML (側欄、瀑布流清單、預覽抽屜、設定與匯出選單)
│   │   ├── dashboard.css     # 控制面板版面 (側欄分類格與標籤雲、瀑布流卡片、預覽抽屜、響應式)
│   │   └── dashboard.js      # 控制面板控制邏輯 (篩選導覽、瀑布流排版、預覽抽屜、循序佇列、批次處理、復原機制)
│   ├── popup/                # 工具列彈出視窗
│   │   ├── popup.html        # 瀏覽器工具列彈出視窗 HTML
│   │   ├── popup.css         # 彈出視窗版面 (頁首、工具列、單欄卡片)
│   │   └── popup.js          # 彈出視窗控制邏輯 (搜尋、排序、篩選、更多選單、頁內 Modal、匯出、匯入)
│   └── shared/               # 各介面共用
│       ├── article-store.js  # 共用儲存層 (每篇一個 key、舊資料搬移、內嵌碼產生、跨介面同步、標籤合併)
│       ├── article-list.js   # Popup 與控制面板共用的清單邏輯 (搜尋、篩選、排序、選取、時間格式、匯出、匯入解析)
│       ├── media-store.js    # 圖片與影片的 IndexedDB 存取 (讀寫、用量、刪除、清理)
│       ├── sound.js          # 音效與背景音樂播放 (Web Audio、偏好設定、分頁切換時停播)
│       ├── theme.js          # 外觀設定 (跟隨系統／淺色／深色，Popup 與控制面板共用)
│       ├── ui.css            # 共用設計系統 (色彩與字型變數、按鈕、欄位、勾選框、開關、選單、對話框、提示、標籤、背景光)
│       └── ui.js             # 共用介面行為 (Popover 選單定位、游標光斑追蹤、提示與復原提示、焦點管理、對話框鍵盤操作)
├── icons/                    # 擴充功能圖示 (16、32、48、128 px)
├── images/                   # 吉祥物圖 (mascot-320.webp，空狀態、歡迎卡片與預覽載入中)
├── sounds/                   # 音效與背景音樂 (Ogg Opus：save、copy、delete、undo、complete、error、background-music)
├── tests/                    # 單元測試 (node:test 格式，以 bun test tests/ 執行)
├── docs/                     # GitHub Pages 介紹頁 (index.html、互動清洗示範、介面截圖與 assets/video/ 操作示範影片)
├── .github/                  # 自動測試與發布流程 (workflows/)、Dependabot 設定、Issue 範本 (ISSUE_TEMPLATE/) 與 Pull Request 範本
│   ├── CONTRIBUTING.md       # 貢獻指南
│   ├── CODE_OF_CONDUCT.md    # 貢獻者行為準則
│   └── SECURITY.md           # 安全政策與漏洞回報方式
├── README.md                 # 專案說明文件 (本檔案)
├── CHANGELOG.md              # 版本更新紀錄 (Keep a Changelog 格式)
├── ACCESSIBILITY.md          # 無障礙聲明
├── llms.txt                  # 給 AI 代理與 RAG 檢索的結構化摘要
└── LICENSE                   # MIT 授權條款
```

### 檔案職責

| 檔案 | 層級 | 主要職責與實作內容 |
| :--- | :--- | :--- |
| `manifest.json` | 設定層 | 聲明 Manifest V3 規格、最低 Chrome 版本（123）、儲存與腳本注入權限、主機比對規則、CSP 配置，以及只對 Threads 網域開放的兩個音效檔。 |
| `src/shared/article-store.js` | 儲存層 | 由 content script、背景程式、Popup 與控制面板共用：決定每篇貼文的儲存 key、搬移舊版 `savedArticles` 陣列、逐篇讀寫與刪除、合併批次更新欄位、把 `chrome.storage.onChanged` 的逐篇變動套用到清單，以及不分大小寫合併標籤統計（`getTagGroups`）。另外存放外觀與聲音設定的儲存 key（`THEME_PREFERENCE_KEY`、`SOUND_EFFECTS_KEY`、`BACKGROUND_MUSIC_KEY`），內嵌可用性檢查的共用函式（`getThreadsEmbedPath`、`checkEmbeddable`、`applyEmbeddableResult`、`pickEmbeddableFields`），以及只接受 Threads 網址的 `isThreadsPostLink`、用貼文網址產生「自動」主題內嵌碼的 `buildThreadsEmbedCode`（網址先經 `escapeHtml` 跳脫）、把內嵌碼裡的網址還原的 `unescapeHtml`，與開啟時修正已存網址和內嵌碼的 `rebuildStoredEmbedCodes`。 |
| `src/background/background.js` | 背景層 | Service worker，處理兩種訊息。`read-original-text` 以 `chrome.scripting.executeScript`（`world: 'MAIN'`）在 Threads 分頁執行 `readPostFromPage`，從頁面自己的資料讀出貼文原文。`save-media` 用同一個函式讀出圖片與影片網址，再由背景下載還沒存下的檔案。資料或檔案還沒出現時會等：讀原文最多約 3 秒；讀圖片與影片網址在點按鈕儲存時最多約 3 秒，控制面板更新時最多約 15 秒，檔案都已存下時不等。只接受 `https` 且主機為 `cdninstagram.com` 或 `fbcdn.net` 的網址；同一篇的下載依序進行；下載途中貼文被刪除就停止寫入。瀏覽器啟動時清理沒有對應貼文的檔案。 |
| `src/shared/media-store.js` | 媒體儲存層 | 由背景程式、Popup 與控制面板共用：IndexedDB `threadkeep-media` 的讀寫、逐篇刪除、依類型刪除、用量統計，以及清理沒有對應貼文的檔案（`discardOrphanMedia`）。 |
| `src/background/mp4-merge.js` | 媒體處理層 | `mergeMp4Tracks` 把 Threads 分開提供的畫面與聲音（fragmented MP4）合併成一個檔案：重建 `moov`、依時間交錯排列片段並重新編號，影音資料原封不動。 |
| `src/shared/theme.js` | 外觀層 | 由 Popup 與控制面板在 `<head>` 載入：先以 `localStorage` 的快取立即套用 `data-theme`，避免載入時閃爍，再讀取 `chrome.storage.local` 的 `themePreference` 並同步各頁面；控制面板「設定」選單裡的「外觀」也由它處理。介面字型的樣式表也由它在第一個畫面繪出後才以 `<link>` 插入：放在 `ui.css` 的 `@import`，或在 `<head>` 解析期間就插入，都會擋住第一次繪製，連不上字型主機時 Popup 會空白十幾秒。字型下載完成後才換上，在那之前先用系統字型。 |
| `src/shared/ui.css` | 設計系統層 | Popup 與控制面板共用：以 `light-dark()` 定義的色彩、字型、字級、圓角與動態變數，按鈕、欄位、勾選框、開關、Popover 選單、對話框、提示、標籤與空狀態等元件，背景流動光與游標光斑，以及減少動態與高對比模式的降級。 |
| `src/shared/ui.js` | 共用介面行為 | `setupMenus` 依觸發按鈕位置擺放 Popover 選單（下方放不下就翻到上方）、點選項目後關閉、視窗縮放時收合；`setupAmbientLight` 以 `requestAnimationFrame` 節流追蹤游標，只在 `.pointer-glow` 光斑元素與滑過的卡片上更新位置，不讓整頁重算樣式。另外提供兩頁共用的提示（`showToast`）、可復原提示（`showUndoToast`，支援逾時才執行的 `onExpire`）、螢幕報讀播報、卡片焦點保存與還原，以及對話框的 Esc 與 Tab 循環。 |
| `src/shared/article-list.js` | 清單邏輯層 | 由 Popup 與控制面板共用：搜尋文字快取與篩選（`filterArticles`）、排序（`sortArticleList`）、相對與完整時間格式、卡片的無障礙標籤、勾選與全選、六種文字匯出格式與按鈕、`.js`／`.json` 匯入解析與合併去重。 |
| `src/shared/sound.js` | 聲音層 | 由 Popup、控制面板與 content script 共用：讀取 `soundEffects`／`backgroundMusic` 設定並跟著 `chrome.storage.onChanged` 同步，以 Web Audio API 解碼與播放 `sounds/` 裡的音檔（`playSound`），控制面板的背景音樂開關、淡入淡出與分頁切換時停播（`setupBackgroundMusic`、`setupSoundSwitches`）。 |
| `sounds/` | 音訊資源層 | 六個短音效與一段 2 分鐘背景音樂（Ogg Opus），以 CC0 採樣編曲，音效另疊程式合成的觸感聲。 |
| `src/content/content.js` | 注入腳本層 | 監聽 Threads DOM 變化、在貼文下方加上儲存按鈕、攔截內嵌對話框、請背景程式讀取貼文原文（讀不到時改用頂層排版提取與正規表達式清洗），儲存後再通知背景程式抓圖片和影片，並在 Threads 頁面顯示儲存結果通知與播放儲存／錯誤音效、儲存後於背景檢查內嵌可用性；在預覽用的 `/embed` iframe 裡則改為回報卡片高度與載入錯誤給控制面板。 |
| `src/content/styles.css` | 注入樣式層 | 定義 Threads 貼文下方的儲存按鈕（未儲存／已儲存、淺色／深色），以及儲存成功／失敗浮動通知外觀（墨黑底加香檳金細框）、進場動畫、`prefers-reduced-motion` 降級，以及深色與高對比模式樣式。 |
| `src/popup/popup.html`／`src/popup/popup.js` | 快速檢視層 | 480×600px 的工具列快速面板，支援即時關鍵字查詢、6 種分類、6 種排序、單篇維護、「更多」選單匯出匯入、頁內確認／匯入 Modal 與音效。 |
| `src/dashboard/dashboard.html`／`src/dashboard/dashboard.js` | 完整管理層 | 全螢幕控制面板，提供側欄分類格與標籤／作者雲、瀑布流卡片、預覽抽屜、批次管理、背景更新佇列、可復原的刪除操作、設定選單與背景音樂。 |
| `llms.txt` | 規範說明層 | 給 AI 代理與 RAG 檢索系統快速索引的結構化摘要（英文）。 |
| `README.md` | 完整文檔層 | 專案主要說明文件，包含使用說明、系統架構、演算法剖析、資料 Schema 與常見問題。 |
| `CHANGELOG.md` | 完整文檔層 | 各版本的新增、改善、修正與移除項目，格式遵循 Keep a Changelog。 |
| `docs/` | 介紹頁層 | GitHub Pages 介紹頁，不隨擴充功能載入。互動清洗示範由 `assets/js/cleaner-worker.js` 在 Web Worker 中從 `main` 分支載入 `content.js`，直接呼叫 `cleanExtractedPostContent` 與 `isLikelyThreadsFallbackDescription`；更名或移除這兩個函式會讓示範失效。頁面上的版本資訊同樣從 `main` 分支的 `manifest.json` 讀取。 |

### 系統架構

#### 整體架構

```mermaid
flowchart TD
    subgraph ClientThreadsPage["Threads 網頁前端 (Content Script Scope)"]
        A["Threads 貼文 DOM 結構"] -->|"使用者點擊「分享」→「內嵌程式碼」"| B["官方嵌入對話框 (Role Dialog)"]
        A -->|"使用者點擊 Threadkeep 按鈕"| SP["savePost"]
        SP -->|"buildThreadsEmbedCode (貼文網址)"| D2
        C["MutationObserver 監聽器"] -->|"自動捕獲對話框開啟"| B
        B -->|"提取 input/textarea 內容"| D["嵌入碼權重計分演算法 (Embed Scorer)"]
        D -->|"取出貼文網址，buildThreadsEmbedCode"| D2["「自動」主題內嵌碼 (data-theme=auto)"]
        A -->|"readOriginalText"| OT["頁面資料裡的原文"]
        OT --> F["內文與中繼資料"]
        A -->|"讀不到原文時"| E["頂層文字容器排版擷取器"]
        E -->|"過濾介面文字 (44 條 Regex)"| F
        D2 & F -->|"buildArticleData 組合資料物件"| G["saveArticle"]
    end

    subgraph LocalDatabase["本機安全儲存 (Storage Scope)"]
        G -->|"safeStorageSet (防例外寫入)"| H[("chrome.storage.local<br/>post:貼文代碼，每篇一筆")]
        MS[("IndexedDB threadkeep-media<br/>圖片與影片，每個檔案一筆")]
    end

    subgraph MediaWorker["背景程式 (background.js)"]
        G -->|"save-media 訊息"| MW["readPostFromPage 讀出網址"]
        MW -->|"只補缺少的"| MD["下載原圖與最高畫質影片"]
        MD -->|"mergeMp4Tracks 合併影音"| MS
    end

    subgraph PopupView["Popup 彈出面板 (480×600px)"]
        H -->|"loadArticleRecords (讀取並修正舊網址與內嵌碼)"| I["popup.js 渲染引擎"]
        I --> J["全文搜尋 / 6種排序 / 6種篩選"]
        I --> K["單篇卡片維護 / 「更多」選單匯出匯入"]
    end

    subgraph DashboardView["控制面板"]
        H -->|"loadArticleRecords (讀取並修正舊網址與內嵌碼)"| L["dashboard.js 核心引擎"]
        L --> M["側欄：分類格 / 標籤雲 / 作者雲 / 資料按鈕"]
        L --> N["瀑布流卡片清單與批次列"]
        L --> O["預覽抽屜 (Live Preview Drawer)"]
        O --> P["官方 Frame 預覽 / 媒體 / 原始碼與中繼資料"]
        MS -->|"getPostMedia"| P
    end

    subgraph BackgroundQueue["背景循序更新佇列"]
        L -->|"觸發「更新貼文資料」"| Q["Sequential Update Queue"]
        Q -->|"重用單一靜默分頁"| R["chrome.tabs.update (active: false)"]
        R -->|"注入提取腳本"| S["chrome.scripting.executeScript"]
        S -->|"檢查轉導 / 404 / DOM 資訊"| T{"存活狀態判定"}
        T -->|"正常 (Active)"| U["更新發文時間與內容"]
        T -->|"異常 (Expired)"| V["標記失效狀態與原因"]
        U & V -->|"回寫儲存"| H
        U -->|"save-media 訊息"| MW
        T -->|"佇列結束或發生錯誤"| W["chrome.tabs.remove (關閉工作分頁)"]
    end
```

#### 背景更新與失效恢復流程

```mermaid
sequenceDiagram
    autonumber
    participant UI as 控制面板 (dashboard.js)
    participant Queue as 更新佇列控制器
    participant Tab as 背景靜默分頁 (chrome.tabs)
    participant Page as Threads 貼文伺服器
    participant Storage as chrome.storage.local

    UI->>Queue: 啟動更新佇列 (依勾選項目或當前篩選清單)
    loop 依序處理每一篇貼文
        Queue->>Tab: 重用單一隱藏分頁載入 postLink
        Tab->>Page: 發送 HTTP 請求
        Page-->>Tab: 回傳 HTML 與動態內容
        Queue->>Tab: 等待分頁載入與解析 (載入加解析合計最多 60 秒)
        alt 貼文網址變更 (Redirected)
            Queue->>Queue: 標記 status='expired', reason='redirected'
        else 頁面不存在或已被移除
            Queue->>Queue: 標記 status='expired', reason='post-not-found'
        else 成功讀取發布時間與最新內容
            Queue->>Queue: 更新 timestampTitle, 清除失效狀態 status='active'
        end
        opt 累積 20 篇或按下暫停
            Queue->>Storage: 只寫回這批貼文各自的紀錄 (合併更新欄位)
        end
        Queue->>UI: 更新進度條與該篇卡片 (X/Y)
    end
    Queue->>Tab: 佇列結束後關閉工作分頁 (chrome.tabs.remove)
    Queue->>Storage: 寫回剩餘的更新
    Queue->>UI: 更新完畢通知
```

#### 即時預覽通訊流程

```mermaid
sequenceDiagram
    autonumber
    participant User as 使用者操作
    participant Modal as 預覽抽屜控制器 (dashboard.js)
    participant Iframe as 安全預覽框架 (iframe, 最寬 560px)
    participant Content as iframe 內的 content.js (all_frames)
    participant ThreadsEmbed as Threads 原生內嵌伺服器

    User->>Modal: 點作者名稱或卡片空白處，或在抽屜裡按方向鍵
    Modal->>Modal: 解析貼文 postLink 產生標準 Embed URL
    Modal->>Iframe: 設定 iframe.src = https://www.threads.com/.../embed
    Modal->>Modal: 顯示吉祥物載入動畫並啟動 10 秒逾時計時器
    Iframe->>ThreadsEmbed: 載入原生卡片資源
    ThreadsEmbed-->>Iframe: 渲染互動卡片
    Content->>Content: ResizeObserver / MutationObserver 量測 .Embed 容器高度
    Content->>Modal: window.postMessage ({ type: 'THREADS_EMBED_RESIZE', height })
    Modal->>Modal: 驗證 event.source 是預覽 iframe，origin 是 threads.net / threads.com
    Modal->>Iframe: 動態調整 iframe.style.height = targetHeight (100~5000px)
    alt 載入完成
        Modal->>Modal: 清除計時器，隱藏載入動畫，呈現貼合的原生預覽
    else Threads 不提供內嵌（錯誤頁）
        Content->>Modal: window.postMessage ({ type: 'THREADS_EMBED_ERROR', path })
        Modal->>User: 顯示中文說明，隱藏 Meta 錯誤頁
    else 逾時或載入失敗
        Modal->>User: 顯示錯誤說明與「重新載入」按鈕
    end
```

### 核心演算法

#### 1. 讀取原文與頂層文字容器擷取

按下儲存、內嵌對話框自動存檔與「更新貼文資料」都先呼叫 `content.js` 的 `readOriginalText`：它請背景程式在 Threads 分頁執行 `readPostFromPage`，從頁面自己的資料找出貼文代碼相同的那一筆，取得作者的原文。先找頁面已載入的資料，還沒有時改讀網頁原始碼裡的 JSON（`script[type="application/json"]`），所以頁面剛打開就能讀到。

- **回傳文字**：直接採用。空字串代表這篇確定沒有文字，以前存錯的內文與標籤會一併清掉。
- **回傳 `null`**：等了約 3 秒仍讀不到（更新時也一樣）。這篇已經存過內文時，保留原本的內文與標籤；還沒有內文時，才改用下面從畫面擷取的文字。

從畫面擷取時，為避免換行被過度壓平，採用頂層文字容器鎖定策略：

1. **定位候選容器**：選取 `span[class*="xo1l8bm"][dir="auto"]`、`span[class*="xi7mnp6"][dir="auto"]` 與 `div[class*="x1iorvi4"][dir="auto"]` 等主內容區塊。
2. **嚴格過濾時間與標頭節點**：
   - 排除 `time` 標籤本身及其父容器（`closest('time') || querySelector('time')`）。
   - 排除整塊都在連結裡的文字，例如貼文永久連結、作者標頭、主題與熱門話題、連結預覽卡；連到這篇貼文自己的連結除外。
   - 排除被引用貼文的整張卡片。
   - 排除含媒體的容器，但內文裡 `aria-hidden="true"` 的行內貼圖與表情圖片不算媒體。
   - 排除 Meta AI 引導文案與輪播指示器。
   - 單篇貼文頁的 `threads_post_page_0` 只在有文字時才當作搜尋範圍；Threads 目前把它渲染成空的佔位元素，目標貼文改由永久連結定位。
3. **頂層去重**（Top-level Deduplication）：僅保留未被其他候選容器包含的最頂層容器，防止子節點文字重複提取。
4. **原生排版輸出**：沒有可用的 `threads_post_page_0` 範圍時（目前一律如此），以第一個「回覆＋帳號＋刪節號」的容器為界，只保留它之前的候選容器。每個頂層容器先複製一份，移除翻譯、「查看原文」與雜訊按鈕，把以「…」截短的連結換回完整網址，再讀出文字；換行來自文字裡的 `\n`。各段經 `cleanExtractedPostContent` 清洗後，丟掉整段都是介面文字的內容（作者的段落不套用這一步），以 `\n\n` 拼接。

```javascript
const beforeReply = replyBoundary
  ? candidateContainers.filter(el =>
    el.compareDocumentPosition(replyBoundary) & Node.DOCUMENT_POSITION_FOLLOWING
  )
  : candidateContainers;
const topContainers = beforeReply.filter(el =>
  !beforeReply.some(other => other !== el && other.contains(el))
);
const candidates = topContainers
  .map(el => {
    const clone = el.cloneNode(true);
    const childButtons = clone.querySelectorAll('button, [role="button"]');
    for (const btn of childButtons) {
      const btnText = (btn.innerText || btn.textContent || '').trim();
      if (
        isLikelyThreadsFallbackDescription(btnText) ||
        /^(?:查看|隱藏)?翻譯$/i.test(btnText) ||
        /^(?:See|Hide)?\s*translation$/i.test(btnText) ||
        /^查看原文$/i.test(btnText)
      ) {
        btn.remove();
      }
    }
    for (const link of clone.querySelectorAll('a[href]')) {
      if (link.textContent.trim().endsWith('…')) link.textContent = getFullLinkUrl(link);
    }
    const text = cleanExtractedPostContent((clone.innerText || clone.textContent || '').trim());
    return isAuthorParagraph(el) || !isLikelyThreadsFallbackDescription(text) ? text : '';
  })
  .filter(Boolean);
return candidates.join('\n\n');
```

#### 2. 內嵌碼對話框評分

Threads 彈出內嵌對話框時，頁面可能有多個唯讀欄位（例如純連結或短網址）。`extractEmbedCodeFromDialog` 對所有輸入框評分：

```javascript
let score = value.length;
if (/data-text-post-permalink=/i.test(value)) score += 1000;
if (/<blockquote/i.test(value)) score += 500;
if (/threads\.com/i.test(value)) score += 100;
```

最後挑選分數最高的內容作為 `embedCode`，確保取得包含完整 `blockquote` 的標準內嵌碼。

#### 3. 內嵌碼「自動」主題

對話框一打開預設是「白色」主題。存下的內嵌碼不沿用對話框的版本，一律由 `article-store.js` 的 `buildThreadsEmbedCode` 用貼文網址產生，範本本身就帶 `data-theme="auto"`，結果與對話框裡「自動」主題的程式碼相同。

已經存下的資料由 `rebuildStoredEmbedCodes` 修正。Popup 與控制面板每次讀取貼文時（`loadArticleRecords`），先把貼文網址裡的 `&amp;` 還原成 `&`，再把有 `embedCode` 的貼文用網址重新產生內嵌碼；`id` 缺少或和別篇重複的貼文，改用儲存 key 當 `id`，避免刪除或更新時動到別篇。有變動才寫回；網址不是 threads.com 或 threads.net 的貼文，`embedCode` 清空。寫回失敗時記錄警告、列表照常顯示修正後的內容，下次開啟再試。

嵌入網頁後，卡片會依讀者系統的淺色／深色設定切換。

#### 4. 標籤擷取與正規化

`extractTags` 由兩個來源合併標籤，最後統一正規化並去重：

1. **官方 Hashtag 連結**：掃描貼文容器中的 `a[href*="serp_type=tags"]` 與 `a[href*="tag_id="]`，優先取網址中的 `q` 查詢參數，取不到時才退回連結文字，並去除開頭的 `#`。被引用貼文裡的標籤連結略過。
2. **內文 Hashtag**：以 `#` 或全形 `＃` 開頭、由任何語言的文字、數字或底線組成，而且至少含一個文字的詞，例如 `#台南美食`、`#ラーメン`、`#라면`、`#café`、`#2024台南燈會`。掃描前會先移除 `http://`、`https://` 與 `www.` 開頭的網址，遇到全形標點就停，所以「網址，#台南美食」仍抓得到標籤。規則如下：

   ```javascript
   /(?<![\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{M}_&\/])[#＃](?![\uFE0F\u20E3])([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu
   ```

   `#` 前面緊接拉丁、希臘或西里爾字母、數字、底線、`&` 或 `/` 時不算，因此 `example.com/docs#install`、`C#12`、`&#39;` 都不會變成標籤；純數字的 `#1`、`#2024` 與鍵帽表情符號 `#️⃣` 也不算。`#` 前面是中日韓字元時（例如「去吃#台南美食」）照樣算。

內文沒有 `#` 的詞不會變成標籤。2.7.0 起移除了原本的技術關鍵字映射，它會依內文補上 JavaScript、Python 等 12 個標籤，詳見 [CHANGELOG.md](./CHANGELOG.md)。

最後以 `String.prototype.normalize('NFC')` 統一 Unicode 表示法，再不分大小寫去重並保留第一次出現的寫法，避免同一個中文標籤因組合字元差異而重複計數，也避免官方連結的 `JavaScript` 和內文的 `#javascript` 同時出現。

> [!NOTE]
> 背景更新佇列注入的 `extractPostInfoFromPage` 不另外保留擷取邏輯，而是直接呼叫 Threads 頁面上 `content.js` 的 `findPostElementFromPostLink`、`readOriginalText`、`extractPostContent` 與 `extractTags`，因此「更新貼文資料」抓到的內文與標籤和存檔時一致。讀不到原文、畫面上也抓不到內文，但找得到發文時間時，改用伺服器提供的 `og:description`；背景分頁一定是重新載入整頁，這段摘要一定是這篇貼文的。摘要是平台佔位文字或只有 `▓`（純圖片貼文）時視為沒有內文。Threads 在摘要裡把 @提及的「@」換成私用字元 U+F000，取用時換回「@」。摘要只有主文，貼文的文字附件不在裡面，所以改走備援時救不回附件。存檔時不用這個備援，因為在 Threads 站內切換頁面後，摘要可能還是上一頁的。

#### 5. 44 條 UI 雜訊與時間過濾規則

從畫面擷取的文字才需要過濾，分成兩步，避免誤刪作者寫的字：

1. **逐行**：`cleanExtractedPostContent` 正規化空白、壓縮多餘空行，並移除整行都符合 `THREADS_LINE_PATTERNS` 的介面文字，例如瀏覽次數與翻譯按鈕。
2. **整塊**：`isLikelyThreadsFallbackDescription` 以全部 44 條規則比對整塊文字，命中就整塊丟掉。日期、計數、「讚」這類作者也可能寫的短詞只在這一步比對，而且不套用在作者的段落。

```javascript
const ORIGINAL_LANGUAGE_PATTERN = /^(?:原文[：:]\s*[\u4e00-\u9fa5]+[文語]|[·•])$/;
const THREADS_LINE_PATTERNS = [
  /^\d[\d,.]*\s*(?:萬|千)?\s*次瀏覽$/i,
  /^(?:查看翻譯|隱藏翻譯|查看原文)$/,
  /^(?:See|Hide)\s*translation$/i,
  /^\d[\d,.]*\s*位粉絲\s*•\s*\d[\d,.]*\s*則串文$/i,
  /^\d[\d,.]*\s*followers\s*•\s*\d[\d,.]*\s*threads$/i,
  /^查看\s*@[\w.]+\s*參與的最新對話[。.]?$/i,
  /^See\s*what\s*@[\w.]+\s*is\s*saying\s*on\s*Threads\.?$/i,
  /^在貼文中提及\s*@meta\.ai\s*，即可在這裡獲得解答[。.]?$/i
];
function matchesThreadsText(text, patterns) {
  const normalizedText = String(text).replace(/\s+/g, ' ').trim();
  return patterns.some(pattern => pattern.test(normalizedText));
}
function isLikelyThreadsFallbackDescription(text) {
  return matchesThreadsText(text, [
    ...THREADS_LINE_PATTERNS,
    ORIGINAL_LANGUAGE_PATTERN,
    /^回覆\s*@?[\w.]+[…\.]{1,3}$/i,
    /^尚無回覆$/i,
    /^查看動態$/i,
    /^更多$/i,
    /^返回$/i,
    /^直欄標題$/i,
    /^附加影音內容$/i,
    /^新增 GIF$/i,
    /^展開撰寫工具$/i,
    /^分享$/i,
    /^轉發$/i,
    /^讚$/i,
    /^為你推薦$/,
    /^新串文$/,
    /^搜尋$/,
    /^動態$/,
    /^個人檔案$/,
    /^聯邦宇宙$/,
    /^洞察報告$/,
    /^已儲存$/,
    /^追蹤中$/,
    /^追蹤$/,
    /^已追蹤$/,
    /^(?:已釘選|Pinned)$/i,
    /^(?:作者|Author)$/i,
    /^(?:翻譯|translation)$/i,
    /^附帶原始貼文的回覆內容$/,
    /^\d+\s*(?:秒|分|分鐘|小時|天|週|年|s|m|h|d|w|y)(?:前)?$/i,
    /^\d{1,2}\s*月\s*\d{1,2}\s*日$/i,
    /^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日$/i,
    /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}(?:,\s*\d{4})?$/i,
    /^(?:剛剛|昨天|前天|yesterday|just now)$/i,
    /^\d+\s*[\/／]\s*\d+(?:\s*[•·]\s*(?:作者|Author))?$/i,
    /^\d+\s*(?:of|之)\s*\d+$/i,
    /^(?:圖片|相片|photo|image)\s*\d+\s*[\/／,，共of\s]+\d+(?:\s*張)?$/i
  ]);
}
```

#### 6. 循序更新佇列與工作分頁

`dashboard.js` 的「更新貼文資料」採用**單一可重用工作分頁**的循序迴圈。以下是省略進度顯示、補抓圖片和影片與錯誤處理後的主迴圈：

```javascript
const queuedIds = new Set(articlesNeedingUpdate.map(a => a.id));
for (const article of articlesNeedingUpdate) {
  if (cancelUpdateRequested) break;
  if (isUpdatePaused) await flushPendingUpdates();
  while (isUpdatePaused && !cancelUpdateRequested) {
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  if (!allArticles.some(a => queuedIds.has(a.id))) cancelUpdateRequested = true;
  if (cancelUpdateRequested) break;
  const tabId = await getOrCreateWorkerTab();
  const postInfo = await fetchPostInfoWithReusableTab(tabId, article.postLink);
  if (postInfo) {
    const embedCheck = await checkEmbeddableInTab(tabId, article.postLink);
    const applyResult = (target) => {
      applyEmbeddableResult(target, embedCheck);
      if (postInfo.status === 'expired') {
        markArticleAsExpired(target, postInfo.reason);
      } else if (postInfo.status === 'login-needed') {
        clearArticleExpiredStatus(target);
      } else {
        applyActivePostInfo(target, postInfo);
      }
    };
    pendingResults.set(article.id, applyResult);
    applyResult(allArticles.find(a => a.id === article.id) ?? article);
  } else {
    await closeWorkerTab();
  }
  if (pendingResults.size >= UPDATE_PERSIST_BATCH_SIZE) await flushPendingUpdates();
}
```

1. **取消與暫停**：每一輪開頭先檢查「停止」；按下暫停時先把已完成的部分寫回，再每 150ms 檢查一次是否繼續。這批貼文已經全部不在清單裡時（例如在 Popup 清除全部），也會停止。
2. **重用工作分頁**：`getOrCreateWorkerTab` 回傳同一個背景分頁，`fetchPostInfoWithReusableTab` 在其中載入貼文並解析；同一個分頁也用來檢查內嵌可用性。
3. **失效判定**：回傳 `expired` 時記錄原因（`redirected`、`post-not-found`）；回傳 `login-needed`（這個瀏覽器沒登入，只看得到封鎖頁）時清除失效標記、保留原本的內容，並計入失敗；成功時由 `applyActivePostInfo` 清除失效標記，並寫回 `timestamp`、`timestampTitle`、`content` 與 `tags`；這次讀不到原文、但這篇原本已有內文時，保留原本的 `content` 與 `tags`（確認貼文沒有文字時則清空）；回傳 `null` 時記為失敗、不寫回，並關閉工作分頁。擴充功能沒有 `tabs` 權限，只讀得到 Threads 網域的分頁網址，所以被導到 Threads 以外網域的貼文會記為失敗，不會被標成 `redirected` 失效；導回 Threads 首頁等站內轉址仍會標成失效。
4. **分批寫回與重繪**：每累積 20 篇（`UPDATE_PERSIST_BATCH_SIZE`）寫回一次，只重繪這一張卡片；佇列結束後在 `finally` 關閉工作分頁、寫回剩餘的更新，再整體重繪清單與標籤雲、作者雲。

- **分批合併寫回**：`flushPendingUpdates` 先把每篇讀到的結果重新套在清單目前的那份貼文上，期間重新儲存（`id` 不同）或刪除的貼文略過，再呼叫 `mergeArticleUpdates`。它只讀取這批貼文各自的 key，把 `ARTICLE_UPDATE_FIELDS`（`timestamp`、`timestampTitle`、`content`、`tags`、失效狀態、`timestampUpdatedAt`、`embeddable`、`embeddableReason`、`embeddableCheckedAt`）以記憶體中的值套到目前儲存的紀錄上再寫回，記憶體中沒有的欄位會從紀錄刪除；已不存在的 key 代表貼文在佇列期間被刪除，會直接略過。中途關閉頁面最多遺失最後未寫回的 19 篇更新結果，重新執行即可補上。
- **分頁生命週期**：工作分頁僅在擷取失敗、整個佇列結束（`finally`）或更新途中關閉控制面板（`pagehide`）時關閉，其餘時間重複使用，避免反覆開關分頁的成本。
- **安全上限**：`fetchPostInfoWithReusableTab` 以 60 秒（`POST_FETCH_TIMEOUT_MS`）為上限，涵蓋分頁載入與頁面解析；逾時回傳 `null`，記為失敗並關閉工作分頁，不會標記為失效。注入頁面的解析器以 `MutationObserver` 觸發檢查，兩次檢查至少間隔 80ms（`POST_INFO_CHECK_INTERVAL_MS`）。

#### 7. 即時預覽高度自適應

Threads 官方 `/embed` 頁面只會對父視窗送出一個不帶型別的數字字串，無法和其他訊息區分，因此本擴充功能透過 `manifest.json` 的 `all_frames: true` 將 `content.js` 一併注入預覽 iframe。當腳本偵測到自己位於 `/embed` 或非頂層框架時，改走 `handleEmbedFrameResize()` 分支：以 `ResizeObserver` 觀測 `.Embed` 容器與 `body` 的第一個子元素，容器被替換時由只看節點增減的 `MutationObserver` 重新掛上觀測。量測合併到每個畫面影格最多一次，高度有變化才將量得的高度回傳父視窗：

```javascript
window.parent.postMessage({ type: 'THREADS_EMBED_RESIZE', height: h }, parentOrigin);
```

Threads 不提供內嵌的貼文（已刪除、不公開，或只開放登入的使用者觀看，例如被列為敏感內容），`/embed` 會回 Meta 的錯誤頁（目前是 HTTP 200 加 `.EmbedError`，以前是 HTTP 500）；這類貼文的內嵌碼放到網站上，未登入 Threads 或封鎖第三方 Cookie 的訪客同樣顯示不出來。預覽從 `www.threads.com` 載入，會帶著瀏覽器的 Threads 登入狀態，所以只開放登入者觀看的貼文在已登入時可以正常預覽。iframe 一樣會觸發 `load`，所以 `content.js` 在 `/embed` 頁找不到 `.Embed` 容器時改送 `{ type: 'THREADS_EMBED_ERROR', path: location.pathname }`。控制面板確認訊息來自目前的預覽 iframe，而且貼文代碼和正在預覽的這篇相同後，顯示自己的錯誤提示並隱藏錯誤頁，之後的 `load` 事件也不會再把狀態改回「已載入」。

`content.js` 會注入所有 threads.com 框架，包括其他網站嵌入的 Threads iframe，但只有在直接父視窗是本擴充功能的頁面時才送訊息：以 `location.ancestorOrigins[0]` 的 host 比對 `chrome.runtime.id`，相符才送出，而且 `postMessage` 只指定該來源，不用 `'*'`。其他網站嵌入的 Threads iframe 不會收到 `THREADS_EMBED_RESIZE` 或 `THREADS_EMBED_ERROR`，也就看不出瀏覽器裝了本擴充功能。

控制面板端只處理 `event.source` 是目前預覽 iframe、且來源網域是 threads.com 或 threads.net 的訊息，其他視窗送來的高度或錯誤一律忽略。高度依序取 `THREADS_EMBED_RESIZE` 的 `height`、官方 `MEASURE` 等格式的 `details.height`（字串會先解析成 JSON），再退回 `height` 或 `scrollHeight`，只套用 100–5000px 之間的值：

```javascript
function isAllowedEmbedOrigin(origin) {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    const hostname = url.hostname.toLowerCase();
    const allowedDomains = ['threads.net', 'threads.com'];
    return allowedDomains.some(domain => hostname === domain || hostname.endsWith('.' + domain));
  } catch (_) {
    return false;
  }
}

window.addEventListener('message', (event) => {
  const iframe = document.getElementById('previewIframe');
  if (!iframe || event.source !== iframe.contentWindow || !isAllowedEmbedOrigin(event.origin)) return;
  let data = event.data;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch (_) { }
  }
  if (data && data.type === 'THREADS_EMBED_ERROR') {
    if (!currentPreviewArticle || !isSameThreadsPostLink(currentPreviewArticle.postLink, data.path)) return;
    clearTimeout(previewLoadTimer);
    iframe.onload = null;
    setPreviewState('error', '…');
    return;
  }
  if (!data || typeof data !== 'object') return;

  let details = data.details;
  if (typeof details === 'string') {
    try { details = JSON.parse(details); } catch (_) { }
  }
  let targetHeight = 0;
  if (data.type === 'THREADS_EMBED_RESIZE' && data.height) {
    targetHeight = Number(data.height);
  } else if (details && details.height) {
    targetHeight = Number(details.height);
  } else if (data.height) {
    targetHeight = Number(data.height);
  } else if (data.scrollHeight) {
    targetHeight = Number(data.scrollHeight);
  }
  if (targetHeight > 100 && targetHeight < 5000) {
    iframe.style.height = `${targetHeight}px`;
  }
});
```

### 資料模型與儲存 Schema

每篇貼文是一個 `SavedArticle` 物件，各自存在 `chrome.storage.local` 的一個 key 底下。key 為 `post:` 加上貼文網址中的貼文代碼（例如 `post:DezKX7tE_q9`）；沒有可辨識連結的匯入資料改用 `post:id:<id>`。同一篇貼文（包括 threads.com 與 threads.net 的網址）會對應到同一個 key，再存一次會覆蓋整筆紀錄，但保留先前的 `embeddable`／`embeddableReason`／`embeddableCheckedAt`，並在背景重新檢查一次；這次讀不到原文時，也保留原本的內文與標籤。各介面讀取後依 `savedAt` 由新到舊排列。

#### SavedArticle 介面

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

| 欄位 | 型別 | 說明 |
| :--- | :--- | :--- |
| `id` | `string` | 唯一識別碼。新儲存為 `embed_<時間戳>_<隨機字串>`；匯入資料為 `imported_<時間戳>_<隨機字串>`；只有網址裡沒有貼文代碼的紀錄才沿用來源檔的 `id`。 |
| `postLink` | `string` | 貼文原始網址，用來決定儲存 key，也是去重與更新的依據。 |
| `embedCode` | `string` | Threads 官方的 `<blockquote>` 內嵌碼，2.9.0 起帶有 `data-theme="auto"`。 |
| `timestamp` | `string` | 發文時間（ISO 8601）；存檔時擷取不到就先填入當下時間。 |
| `timestampTitle` | `string` | 格式化的發文時間，例如「2026年5月29日 上午10:00」；擷取不到時為空字串。 |
| `savedAt` | `string` | 存進本機的時間（ISO 8601）。 |
| `content` | `string` | 作者的原文，保留段落換行；讀不到原文時是清除介面文字後的畫面文字。 |
| `author` | `string` | 發文者帳號（不含 `@`，例如 `username`），取自貼文網址；網址沒有帳號時用貼文標頭的作者連結文字，否則為「未知作者」。 |
| `tags` | `string[]` | 官方 Hashtag 連結與內文 `#hashtag`。 |
| `status` | `'active' \| 'expired' \| ''` | 存活狀態。在 Threads 剛存下的貼文沒有這個欄位，第一次「更新貼文資料」後才寫入；從完整備份匯入時可能是空字串。判斷失效時看 `status === 'expired'` 或是否有 `expiredAt`／`expiredReason`。 |
| `expiredAt` | `string` | 標記為失效的時間（ISO 8601）。 |
| `expiredReason` | `string` | 失效原因：`redirected`、`post-not-found` 或 `unknown`；`fallback-summary` 只會出現在 2.11.1（含）以前更新的紀錄；從完整備份匯入時可能是空字串。 |
| `expiredCheckedAt` | `string` | 最後一次標記失效的檢查時間（ISO 8601）。 |
| `timestampUpdatedAt` | `string` | 最後一次由「更新貼文資料」成功更新的時間（ISO 8601）。 |
| `embeddable` | `boolean` | 不帶 Cookie 時 Threads 是否提供內嵌卡片：`/embed` 回 200 且含 `.Embed` 為 `true`，回錯誤頁（含 `.EmbedError`，或 HTTP 500）為 `false`；從未得出結論時不存在，之後的檢查沒有結論時保留上次的值。 |
| `embeddableReason` | `'geo-blocked'` | 只在 `embeddable` 為 `false`，而且沒登入的人打開貼文頁會看到 Threads 的封鎖頁時存在。名稱取自該頁的 `geoBlockPage`，不代表已證實是地區限制：同一地點登入後可能看得到。貼文沒有被刪除，`status` 不會因此變成 `expired`。 |
| `embeddableCheckedAt` | `string` | 最後一次得出 `embeddable` 結論的時間（ISO 8601）。 |

#### 圖片與影片

每個檔案是 IndexedDB 資料庫 `threadkeep-media` 裡 `files` 的一筆紀錄，主鍵是 `[postKey, position]`：

| 欄位 | 型別 | 說明 |
| :--- | :--- | :--- |
| `postKey` | `string` | 所屬貼文的儲存 key，例如 `post:DezKX7tE_q9`。 |
| `position` | `number` | 排列順序，從 0 開始，通常等於 `slot`；補存時若那個位置已有別的檔案，就往後找第一個空位。 |
| `slot` | `number` | 是貼文裡的第幾個媒體，從 0 開始，圖片與影片一起計算，用來判斷還缺哪些檔案。2.11.1（含）以前存的紀錄，以及頁面上看不出位置時沒有這個欄位，改以檔案數量判斷；數量不夠時會重新下載來比對大小，相同的只補上 `slot`，不會存成兩份。 |
| `type` | `'image' \| 'video'` | 檔案類型。 |
| `blob` | `Blob` | 檔案本身。 |
| `size` | `number` | 位元組數，用於統計用量。 |
| `width`、`height` | `number` | 圖片的像素尺寸；影片沒有這兩個欄位，播放時才讀取。 |
| `savedAt` | `string` | 存下檔案的時間（ISO 8601）。 |

圖片和影片不放進 `chrome.storage.local`，因為 Popup 與控制面板開啟時會一次讀取裡面的全部資料。

#### 版本相容與舊資料

> [!NOTE]
> **2.2.1（含）以前的儲存格式**：舊版把所有貼文存成 `savedArticles` 鍵裡的一個陣列。新版第一次開啟 Popup、控制面板或在 Threads 存檔時，會把舊陣列拆成逐篇紀錄：只寫入尚未存在的 key（不覆蓋較新的紀錄），同一篇的重複紀錄保留陣列中較前面（較新）的那筆，讀回確認全部寫入後才刪除 `savedArticles`。搬移後改裝舊版會讀不到資料，若需要降版，請先匯出完整備份再匯入。

> [!NOTE]
> **2.8.0（含）以前的內嵌碼主題**：舊版存的是「白色」主題的內嵌碼。Popup 與控制面板每次讀取貼文時，會用貼文網址重新產生 `embedCode`，一律帶 `data-theme="auto"`，有變動的才寫回；寫回失敗時列表照常顯示新的內容，下次開啟再試。匯入的資料在寫入前就會重新產生。

> [!NOTE]
> **已移除的欄位**：自 2.1.0 起，`codeBlocks` 與 `codeCount` 欄位已移除。相關抽取邏輯在舊版儲存流程被嵌入對話框攔截取代後即未再接線，新資料一律為空陣列；匯入舊備份時也不會再保留這兩個欄位，程式碼內容亦不再納入搜尋範圍。自 2.2.1 起，搜尋比對 `content`、`author`、`tags` 與 `postLink` 的路徑部分（不含網域）；先前比對的 `embedCode` 大多是固定的官方樣板（SVG 與行內樣式），搜尋「threads」之類的字會命中所有貼文。

#### 儲存空間管理

- **儲存配額**：Chromium `chrome.storage.local` 預設配額為 **10MB**，每篇貼文含官方內嵌碼約 3–4 KB，約兩、三千篇就會用完。本擴充功能宣告 `unlimitedStorage` 權限解除這個上限，實際容量取決於磁碟空間。
- **逐篇寫入**：在 Threads 存一篇只寫入那一篇（約 3–4 KB），刪除只移除對應的 key，不必讀寫全部資料；開啟 Popup 或控制面板時仍會一次讀取全部貼文。
- **寫入失敗提示**：若儲存時仍發生錯誤，系統會自動彈出提示。建議定期以「完整備份」格式匯出，並清理不必要的舊資料。
- **偏好設定**：與貼文分開存放，不會被匯出、匯入或「清除全部」影響，見[偏好設定](#偏好設定)。

---

## 參與開發

歡迎協助改進本專案！有任何建議或發現 Bug，請提交 Issue 或 Pull Request。回報問題、手動測試清單、Commit 與 PR 流程請見 [CONTRIBUTING.md](./.github/CONTRIBUTING.md)。

### 開發流程

本專案為純原生前端的瀏覽器擴充功能，零外部相依、沒有編譯打包步驟，也不需要啟動本機伺服器：

```bash
git clone https://github.com/Scorpio-meow/Threadkeep.git
```

複製後在擴充功能頁面以「載入未封裝項目」載入專案根目錄，即可開始偵錯與開發（步驟同[安裝擴充功能](#安裝擴充功能)）。修改各檔案後的生效方式見 [CONTRIBUTING.md 的開發環境](./.github/CONTRIBUTING.md#開發環境)。

送出 Pull Request 或推送到 `main` 時，GitHub Actions 會自動執行測試並打包安裝檔；推送版本標籤（例如 `v2.11.0`）時會再建立 Release。步驟見 [CONTRIBUTING.md 的發布新版本](./.github/CONTRIBUTING.md#發布新版本)。

### 開發注意事項與架構規範

- **零外部依賴原則**：專案保持原生輕量化設計，請勿引入任何 npm 執行期依賴或外部 CDN 框架。
- **嚴格 CSP 相容**：HTML 中**禁止使用 `style` 屬性與行內事件監聽器**（例如 `onclick="..."`），必須使用 `addEventListener` 進行事件綁定；需要由程式決定的數值（例如瀑布流的跨列數、游標光斑位置、卡片淡入順序）一律由 JS 設定 CSS 變數或單一屬性。
- **共用設計系統**：顏色、字型、字級與圓角一律使用 `ui.css` 的變數，新元件先找 `ui.css` 裡現成的 `.btn`、`.field`、`.check`、`.switch`、`.menu`、`.tag-chip` 等類別；字級只用 12、14、16、20px。新增顏色時要同時給出淺色與深色值，並確認文字對比至少 4.5:1。
- **欄位擴展規範**：若在 `content.js` 中新增或修改了儲存欄位，請同步更新本 README 的[資料模型與儲存 Schema](#資料模型與儲存-schema)、[llms.txt](./llms.txt) 與匯出／匯入模組。
- **內嵌碼主題**：新的寫入路徑一律用 `buildThreadsEmbedCode` 產生內嵌碼，讓存下的都是 `data-theme="auto"`。
- **禁用原生對話框**：`confirm()`、`alert()` 與 `prompt()` 一律以頁內 Modal 取代。Popup 失焦時原生對話框會連同 Popup 一併關閉並回傳預設值，極易造成誤觸破壞性操作。
- **聲音**：新增音效時把檔案放進 `sounds/` 並登記到 `sound.js` 的 `SOUND_EFFECT_FILES`，在真的成功或失敗時才呼叫 `playSound`；若要在 Threads 頁面播放，還要加進 `manifest.json` 的 `web_accessible_resources`。音效只能補充，畫面與 live region 仍要傳達同樣的結果。
- **無障礙基本要求**：新增的 Modal 需具備 `role="dialog"`、`aria-modal="true"`、焦點鎖定與焦點還原；可點擊元素請使用 `button` 並維持 24×24px 以上的點擊區域；停用狀態請使用 `disabled` 而非僅靠 `pointer-events: none`。卡片上重複出現的按鈕要在名稱帶上是哪一篇；重畫清單時保留焦點；對話框內的元件不要用 `transition: all`。

---

## 文件索引

| 文件 | 內容 |
| :--- | :--- |
| [CHANGELOG.md](./CHANGELOG.md) | 各版本的新增、改善、修正與移除項目，格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.0.0/) |
| [CONTRIBUTING.md](./.github/CONTRIBUTING.md) | 回報問題、開發環境、手動測試清單、Commit 與 PR 流程 |
| [CODE_OF_CONDUCT.md](./.github/CODE_OF_CONDUCT.md) | 社群行為準則與檢舉方式 |
| [SECURITY.md](./.github/SECURITY.md) | 支援版本、私密漏洞回報管道與回報範圍 |
| [ACCESSIBILITY.md](./ACCESSIBILITY.md) | 無障礙目標、已知限制與障礙回報方式 |
| [llms.txt](./llms.txt) | 給 AI 代理、LLM 檢索工具與 RAG 索引系統的結構化摘要（英文），包含核心模組路徑、資料模型、核心演算法與關聯專案資訊 |
| [介紹頁](https://scorpio-meow.github.io/Threadkeep/) | 功能導覽、互動清洗示範與安裝教學 |

目前版本是 **2.12.0**：內文改為直接讀取作者的原文，再存一次只補缺少的圖片和影片，不會弄丟已存的檔案；匯出圖片和影片時可以直接更新以前匯出的資料夾；另外修正引用貼文、更新、匯入與匯出的多個問題。2.11.1 起，沒登入就看不到的貼文會標示「未登入看不到」。2.11.0 起，Threads 每篇貼文旁多一顆 Threadkeep 按鈕，點一下就存；儲存時一併存下原圖和最高畫質影片，可在控制面板的「媒體」分頁查看；匯出多了「含圖片和影片」、JSON、Markdown 與 CSV；短音效與背景音樂全部重做。完整內容見 [CHANGELOG.md](./CHANGELOG.md#2120---2026-12-27)。

---

## 授權與免責聲明

**授權條款**：本專案採用 [MIT 授權條款](./LICENSE) 開源釋出，可自由使用、修改、分發與整合於個人或商業專案中。

**免責聲明**：本擴充功能為第三方獨立開發的開源工具，與 Meta 或 Threads 官方無任何關聯、授權或隸屬關係。Threads 平台的網頁結構、API 與使用規範可能隨時變更，若因官方平台改版導致擷取功能暫時失效，需等待維護者更新選擇器規則。使用者須自行承擔使用本工具的相關風險。

---

<div align="center">

**Threadkeep**（舊名 Threads 程式碼儲存器）<br>
由 [Scorpio-meow](https://github.com/Scorpio-meow) 開發與維護

</div>
