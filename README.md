<div align="center">

<img src="./images/mascot-320.webp" alt="Threadkeep 的吉祥物天蠍貓" width="112">

# Threadkeep

**在 Threads 點一下，貼文、圖片和影片就存進你自己的瀏覽器**

[![Version](https://img.shields.io/badge/version-2.12.1-blue?style=flat-square)](./CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/Scorpio-meow/Threadkeep/ci.yml?branch=main&style=flat-square&label=tests)](https://github.com/Scorpio-meow/Threadkeep/actions/workflows/ci.yml)
[![Chrome](https://img.shields.io/badge/Chrome%20%2F%20Edge-123%2B-orange?style=flat-square&logo=googlechrome&logoColor=white)](#環境需求)
[![Manifest](https://img.shields.io/badge/Manifest-V3-brightgreen?style=flat-square)](./manifest.json)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success?style=flat-square)](./docs/architecture.md#技術規格)
[![License](https://img.shields.io/badge/license-MIT-yellow?style=flat-square)](./LICENSE)

[下載](https://github.com/Scorpio-meow/Threadkeep/releases/latest) ·
[介紹頁](https://scorpio-meow.github.io/Threadkeep/) ·
[使用手冊](./docs/guide.md) ·
[技術說明](./docs/architecture.md) ·
[更新紀錄](./CHANGELOG.md) ·
[回報問題](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/img/shot-dashboard-1600-dark.webp">
  <img src="./docs/assets/img/shot-dashboard-1600.webp" alt="Threadkeep 控制面板：左側是分類、標籤與作者，中間是瀑布流貼文卡片" width="880">
</picture>

<sub>控制面板。畫面中的貼文與帳號都是示意資料。</sub>

</div>

## 簡介

Threads 內建的「儲存」只能在 Threads 裡回頭翻看。想把喜歡的貼文嵌進自己的網站、整理成清單或留一份備份，就得一篇篇打開「分享」→「內嵌程式碼」複製，再自己記下內文、作者與發文時間。Threadkeep 把這些步驟變成點一下。

- **整篇存下**：內嵌碼、作者的原文、發文時間、標籤，加上最大尺寸的圖片與最高畫質的影片。原貼文刪除後，你存的那份還在。
- **資料留在本機**：全部存在瀏覽器裡，沒有伺服器、帳號或追蹤。
- **帶得走**：七種匯出格式，可以貼進網站、放進筆記軟體、用試算表打開，或連同圖片和影片存成資料夾。

> [!NOTE]
> 舊名「Threads 程式碼儲存器」（Threads Code Saver），2.7.0 起改名為 Threadkeep，repo 也從 `threads-embedded-code` 改名。

## 目錄

- [快速開始](#快速開始)
- [功能](#功能)
- [搭配 Threadfolio](#搭配-threadfolio)
- [隱私與權限](#隱私與權限)
- [常見問題](#常見問題)
- [技術說明](#技術說明)
- [參與開發](#參與開發)
- [文件索引](#文件索引)
- [授權與免責聲明](#授權與免責聲明)

## 快速開始

### 環境需求

Google Chrome 或 Microsoft Edge 123 以上，或 Brave、Opera、Opera GX、Arc 等 Chromium 瀏覽器。不需要安裝其他東西。

### 安裝

1. 到 [Releases](https://github.com/Scorpio-meow/Threadkeep/releases/latest) 下載 `Threadkeep-版本號.zip`，解壓縮到一個會長期保留的資料夾。
2. 在網址列輸入 `chrome://extensions/`（Edge 是 `edge://extensions/`），打開「**開發人員模式**」。
3. 點「**載入未封裝項目**」，選剛才解壓縮的資料夾（裡面有 `manifest.json` 的那一層）。
4. 把 Threadkeep 釘選到工具列，並重新整理已經開著的 Threads 分頁。

想用 Git 取得原始碼，把第 1 步換成：

```bash
git clone https://github.com/Scorpio-meow/Threadkeep.git
```

> [!IMPORTANT]
> **更新版本時，把新檔案覆蓋到原本的資料夾**，再到擴充功能頁面按「重新載入」。瀏覽器用資料夾路徑辨識未封裝的擴充功能，換一個資料夾會被當成新的擴充功能，看不到原本的收藏。也不要移除原本的那個，移除會刪掉所有收藏。

### 儲存第一篇貼文

1. 在 Threads 貼文下方，點書籤旁的 **Threadkeep 按鈕**（收納盒圖示）。
2. 右上角出現「貼文已存進 Threadkeep」，按鈕變成香檳金色並打勾，就存好了。圖片和影片會接著在背景下載。
3. 點工具列的 Threadkeep 圖示快速查找，或從那裡打開**控制面板**瀏覽、整理與匯出。

## 功能

| 功能 | 說明 | 詳細操作 |
| :--- | :--- | :--- |
| **一鍵儲存** | 每篇貼文旁都有按鈕，存過的會打勾；用「分享」→「內嵌程式碼」也會自動存下 | [儲存貼文](./docs/guide.md#儲存貼文) |
| **圖片與影片** | 存下最大尺寸的圖片與最高畫質的影片，不縮圖、不重新壓縮 | [圖片與影片](./docs/guide.md#圖片與影片) |
| **作者的原文** | 讀取 Threads 頁面資料裡的原文並保留換行，不混進按鈕文字，也不是自動翻譯的譯文 | [存下哪些內容](./docs/guide.md#存下哪些內容) |
| **搜尋與整理** | 6 種篩選、6 種排序，加上標籤與作者排行；可以勾選多篇一起處理 | [控制面板](./docs/guide.md#控制面板) |
| **即時預覽** | 側邊抽屜載入 Threads 官方卡片，也能看已存下的圖片、影片與內嵌碼 | [預覽抽屜](./docs/guide.md#預覽抽屜) |
| **更新貼文資料** | 在背景逐篇更新，補抓圖片和影片，標出已刪除或看不到的貼文 | [更新貼文資料](./docs/guide.md#更新貼文資料) |
| **匯出與匯入** | 七種匯出格式；可以合併匯入，或完全覆寫 | [匯出](./docs/guide.md#匯出)、[匯入](./docs/guide.md#匯入) |
| **可以反悔** | 刪除、批次刪除與清除全部之後，8 秒內都能復原 | [刪除與復原](./docs/guide.md#刪除與復原) |
| **看得清楚、用得順手** | 鍵盤操作、螢幕閱讀器、深色與高對比模式、可關閉的音效 | [無障礙聲明](./ACCESSIBILITY.md) |

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/img/shot-preview-dark.webp">
        <img src="./docs/assets/img/shot-preview.webp" alt="預覽抽屜：從右側滑出，顯示 Threads 官方的貼文卡片">
      </picture>
      <br><sub><b>預覽抽屜</b>：點卡片就滑出，左右方向鍵換篇</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/img/shot-popup-960-dark.webp">
        <img src="./docs/assets/img/shot-popup-960.webp" alt="工具列的 Popup：搜尋、篩選、排序與單欄貼文卡片">
      </picture>
      <br><sub><b>Popup</b>：從工具列快速查找與複製</sub>
    </td>
  </tr>
</table>

### 七種匯出格式

有勾選就只匯出勾選的貼文，沒有勾選就匯出目前的篩選結果。

| 想做的事 | 選這個 | 可以再匯入 |
| :--- | :--- | :---: |
| 備份或換電腦，**連圖片和影片一起** | 含圖片和影片（只在控制面板） | 只有文字 |
| 備份或換電腦，只要文字 | 完整備份 | 可以 |
| 給其他程式讀取 | JSON | 可以 |
| 做精選貼文網站 | 精選格式（給 Threadfolio） | 不含時間 |
| 直接貼進網頁 | 僅內嵌碼 | 只有連結 |
| 放進 Obsidian、Notion 之類的筆記軟體 | Markdown | 不行 |
| 用 Excel 或 Google 試算表打開 | CSV 試算表 | 不行 |

每種格式的檔名與欄位見[資料格式](./docs/data-format.md#匯出檔)。

## 搭配 Threadfolio

Threadkeep 負責收藏與整理，**[Threadfolio](https://scorpio-meow.github.io/Threadfolio-Example/)** 負責公開展示，兩者合起來就是一個精選貼文網站：

```mermaid
flowchart LR
    A["在 Threads 瀏覽貼文"] -->|"點 Threadkeep 按鈕"| B["Threadkeep"]
    B -->|"匯出「精選格式」"| C["threads-featured-data-*.js"]
    C -->|"作為資料來源"| D["Threadfolio 精選貼文網站"]
```

在控制面板選好要公開的貼文，匯出「精選格式」，再把檔案交給 [Threadfolio](https://github.com/Scorpio-meow/Threadfolio-Example) 當資料來源就完成了。圖片、影片與貼文的著作權屬於原作者，公開使用前請先取得同意。

## 隱私與權限

你存下的貼文、圖片和影片只寫進瀏覽器，不會上傳到任何地方。擴充功能只會連到：

- **Threads**：即時預覽、更新貼文，以及儲存後檢查能不能內嵌。
- **Threads 存放圖片與影片的主機**（`cdninstagram.com`、`fbcdn.net`）：下載圖片和影片。
- **Google Fonts**：介面字型。連不上時改用系統字型。

| 要求的權限 | 用途 |
| :--- | :--- |
| `storage` | 把貼文存在瀏覽器本機 |
| `unlimitedStorage` | 解除 10 MB 的上限，讓圖片和影片有足夠空間 |
| `scripting` | 讀出 Threads 頁面裡的原文與圖片、影片網址，並在背景更新貼文 |
| `threads.com`、`threads.net`（含 `www`） | 在 Threads 頁面加上儲存按鈕並讀取貼文 |

權限的技術細節與內容安全政策見[安全與權限](./docs/architecture.md#安全與權限)。

> [!IMPORTANT]
> 資料只有一份，存在這個瀏覽器裡。移除擴充功能、清除瀏覽器資料或換電腦之前，請先用「含圖片和影片」匯出。

## 常見問題

<details>
<summary><b>看不到 Threadkeep 按鈕，或點了沒有出現儲存提示？</b></summary>

- 剛安裝或更新擴充功能時，已經開著的 Threads 分頁要重新整理才會生效。開發者主控台出現 `Extension context invalidated` 也是同一個原因。
- 確認網址是 `threads.com`。
- Threads 改版後按鈕不見了，可以先改用「分享」→「內嵌程式碼」儲存。這個方式最好先登入 Threads，未登入時對話框可能產生不了內嵌碼。
- 出現「Threads 回報錯誤，請稍後再試」，代表 Threads 這次沒有產生內嵌碼，稍等一下再點一次。

</details>

<details>
<summary><b>提示「圖片或影片沒有存到」怎麼辦？</b></summary>

文字已經存好，只是有檔案沒下載到。回到同一篇貼文再點一次 Threadkeep 按鈕，只會補上缺少的檔案。

- 有很多張圖片或影片的貼文，後面幾張要滑到才會載入。請先滑到最後一張，再存一次。
- 影片還沒顯示就按儲存時，等它出現後再存一次。
- 也可以在控制面板側欄的「資料」點「更新資料」補抓。

</details>

<details>
<summary><b>為什麼有些貼文被標成「失效」？</b></summary>

更新時發現貼文已刪除、轉為私密，或網址被轉走，就會標成失效並記下原因。你存下的內容都還在。貼文恢復後，下次更新會自動解除。

只有登入才看得到的貼文，請先在同一個瀏覽器登入 Threads 再更新。更新太久沒有結果只算這次失敗，不會標成失效。

</details>

<details>
<summary><b>即時預覽顯示「Threads 不提供這篇貼文的內嵌卡片」？</b></summary>

貼文可能已刪除、不公開，或只開放登入的人觀看。若是最後一種，在這個瀏覽器登入 Threads 後按「重新載入」就能預覽。

這類貼文的內嵌碼放到網站上時，只有已登入 Threads、而且瀏覽器允許第三方 Cookie 的訪客看得到。卡片會標示「未登入看不到」。

開發者工具裡關於 `Permissions-Policy` 的警告來自 Meta，正常的貼文也會出現，和這個錯誤無關。

</details>

<details>
<summary><b>可以存多少篇？會佔多少空間？</b></summary>

篇數沒有上限，取決於磁碟空間。文字很小，每篇約 3–4 KB。圖片和影片佔得多：實測每張圖平均約 1 MB、每支影片約 3.5 MB，1000 篇大約 4 到 5 GB。

控制面板的「設定」會列出目前用量，也可以只刪圖片或只刪影片，文字會保留。

</details>

<details>
<summary><b>不小心刪錯，或按到「清除全部」怎麼辦？</b></summary>

8 秒內按畫面下方提示裡的「復原」就會還原；滑鼠停在提示上時會暫停倒數。提示消失後就無法復原，所以清除前建議先匯出。

在 Popup 刪除時，提示消失前關掉 Popup，不會刪除任何資料。

</details>

<details>
<summary><b>Threads 改版後抓不到內容怎麼辦？</b></summary>

擷取依賴 Threads 網頁的資料與畫面結構，官方大改版時可能暫時失效。請用「擷取結果不正確」範本[回報](https://github.com/Scorpio-meow/Threadkeep/issues/new/choose)，附上公開貼文的網址。

</details>

## 技術說明

原生 JavaScript、HTML 與 CSS 寫成的 Manifest V3 擴充功能，沒有 npm 套件，也不需要編譯。載入資料夾就能執行，改完重新載入就能看到結果。

- **[技術說明](./docs/architecture.md)**：專案結構、架構圖、擷取與更新的做法、安全設計。
- **[資料格式](./docs/data-format.md)**：儲存欄位、七種匯出檔、匯入規則與舊版相容。
- **[llms.txt](./llms.txt)**：給 AI 工具讀的英文摘要。

## 參與開發

歡迎提交 Issue 或 Pull Request。開發環境、架構規範、測試清單與發布步驟都在[貢獻指南](./.github/CONTRIBUTING.md)。

自動測試只需要 [Bun](https://bun.sh/)：

```bash
bun test tests/
```

## 文件索引

| 文件 | 適合誰 | 內容 |
| :--- | :--- | :--- |
| [使用手冊](./docs/guide.md) | 使用者 | 每個功能的操作方式、快捷鍵與設定 |
| [無障礙聲明](./ACCESSIBILITY.md) | 使用者 | 支援範圍、已知限制與障礙回報方式 |
| [更新紀錄](./CHANGELOG.md) | 使用者 | 各版本的新增、修正與改善 |
| [技術說明](./docs/architecture.md) | 開發者 | 專案結構、架構圖、核心做法與安全設計 |
| [資料格式](./docs/data-format.md) | 開發者 | 儲存欄位、匯出檔格式與匯入規則 |
| [貢獻指南](./.github/CONTRIBUTING.md) | 開發者 | 開發環境、規範、測試、Commit 與發布 |
| [安全政策](./.github/SECURITY.md) | 所有人 | 支援版本與私下回報漏洞的管道 |
| [行為準則](./.github/CODE_OF_CONDUCT.md) | 所有人 | 社群互動規範與檢舉方式 |
| [llms.txt](./llms.txt) | AI 工具 | 結構化的英文技術摘要 |

目前版本是 **2.12.1**：「完全覆寫」匯入前會說明圖片和影片也會刪除，並改善鍵盤焦點、對比與螢幕閱讀器的支援。完整內容見[更新紀錄](./CHANGELOG.md#2121---2026-12-27)。

## 授權與免責聲明

本專案採用 [MIT 授權條款](./LICENSE)，可自由使用、修改與散布。

Threadkeep 是第三方獨立開發的開源工具，與 Meta 或 Threads 官方沒有任何關聯、授權或隸屬關係。Threads 的網頁結構與使用規範可能隨時變更，使用者須自行承擔使用本工具的風險。

<div align="center">
<br>
<sub>由 <a href="https://github.com/Scorpio-meow">Scorpio-meow</a> 開發與維護</sub>
</div>
