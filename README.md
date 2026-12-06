# 卑南族 PDS 3D SVG 元件與動效擴充庫 V2.24.0 RC1

2026-12-06（Asia/Taipei）。此庫是 PDS 元件原始碼、圖冊、互動 adapter 與可重現的離線交付，不是正式產品。MAIN 已重置，舊產品整合與驗收紀錄只保留歷史參考。正式新產品從本庫 main 領用，不恢復舊產品程式。

## 最新版本與下載

- 版本：2.24.0-rc.1；190 個功能圖示改回 2D，文化與裝飾／介面立體資產維持 3D；共用受控 Tabs、Button、Input、Card、Selection 家族、原生受控 Radio Group／Select／Multi-select／Date／Date range 與統一領用索引；既有 ID 與數量不增。
- 既有圖冊 459 項：250 SVG 元件、175 UI、32 動效原型、2 播放器。另有 2 個 PAI 專項呈現 adapter；在圖冊補充入口中可操作，不混入既有 459 項統計。
- 2,105 個 SVG 檔案與原識別碼、原 Logo 保留：1,608 個功能變體及 3 個 Sprite 更新；494 個非功能 SVG 原檔不變。文化核定標記不變。
- [完整離線圖冊 ZIP](offline/PDS-3D-SVG-CDEL-V2.24.0-RC1-offline.zip)：解壓後開啟 index.html；內含單輪、多輪問答及 CMS 受控分頁的獨立互動頁。SHA256 見 [offline 收據](test-results/offline-v224-build.json)。
- [新版交付及驗證](V2.24-HANDOFF.md)；[CHANGELOG](CHANGELOG.md)；[正式領用契約](INTEGRATION.md)。

## 沿用 V2.19 視覺政策

功能圖示採 2D 輪廓或平面色，取消立體投影與漸層；文化紋樣、裝飾、頭像框、卡片角框及 UI 材質保留 3D。250 個 SVG ID 不變，其中 190 個功能 ID／60 個非功能 ID；34 個原複雜功能圖示改用簡潔輪廓描線，其餘 156 個保留原幾何及既有動效。32 個 UI 動效示範保持原件。共用 Card 與 Input 強化鍵盤焦點、媒體尺寸與高對比模式。

## 共用機制與互動圖冊

- [共用元件機制](SHARED-COMPONENTS.md)：先重用既有家族及 variant，不為業務或外觀複製同功能元件；不同語意不強行合併。
- [統一領用索引](component-registry.json)：459＋2 項，kind:id 唯一鍵，保留文化狀態，15 個 Tabs 示範同源、六個受控變體；7 個按鈕示範領用同一六變體 Button primitive（危險操作確認仍由業務層管理）；文字／搜尋／多行三個既有 ID 領用共用 Input primitive；六個既有圖文、橫向、精選、人物、媒體及活動卡片 ID 領用共用 Card primitive。
- 新版離線圖冊支援搜尋、篩選、領用方式、JSON 匯出及原互動預覽，另有共用 Tabs 六版型切換、Button 六版型及載入／停用／選取受控預覽；Input 三版型及停用／唯讀／錯誤受控預覽；Card 六版型及載入／停用預覽，保留共用對角框與立體材質。每次發行同步更新互動圖冊、離線 ZIP、領用契約與測試收據。

## 累積成果與領用方式

| 模組 | 範圍及領用 |
| --- | --- |
| 共用動效 | 60 ± 5 FPS 排程目標、離屏治理、Shadow DOM、動效密度與浮層生命週期；pds-motion-clock.js、pds-motion.js |
| 深度元件 | 深淺色、斜紋按鈕及 Tabs、文化裝飾不遮文字；pds-components.js、pds.css、styles/、themes/、skins/ |
| 播放器與族語 | 點擊波紋播放及速度控制、影片控制隱藏/喚回、預載、播放序列、錄音及回聽；media-players.js、pds-playback.js、PDSCommunication |
| 業務元件 | 地圖、社群、對話、通知、附件；PDSBusiness、PDSCommunication |
| CMS | 複合篩選、選擇器、逐筆回覆、版本安全、受控服務端分頁；PDSCMS，見 types/cms.d.ts |
| PAI V2 | 單輪 [PDSAnswer](ANSWER-INTEGRATION.md)、多輪 [PDSAnswerSession](ANSWER-SESSION-INTEGRATION.md)；權威歷史、來源、回饋、配額及降級，非新的 AI 後端 |
| 產品介接 | pds-integrate.js、src/integration.ts、types/；正式 API、RBAC、資料與權利由新 MAIN 實作 |

## 建置與測試

使用 Node 22.13+（需支援 stripTypeScriptTypes）、Python 3，型別檢查需 TypeScript，瀏覽器檢查需 Playwright 與相容 Chromium，Python 結構檢查需 lxml。

- npm run build：重建 index.html、元件片段及 adapter。
- npm run build:offline：重建完整離線 ZIP，含 SHA256SUMS.txt。
- npm run test:answer：單輪與多輪問答回歸。
- npm run test:intake：全圖冊深淺色各自掛載／卸載 smoke test（459 項＋2 個 PAI；922 次）。V2.18 歷史收據見 test-results/catalog-intake-v218.json；不代表全部互動、實際 paint FPS 或正式產品接線。
- npm run test:shared-date：受控日期、區間、閏年、上下限、外部控制、表單與離線預覽。
- npm run test:shared-multi：受控多選、拒絕操作、停用項保留、表單、鍵盤與觸控、離線預覽。
- npm run test:shared-radio：原生單選群組，鍵盤／觸控、群組隔離、受控值、停用與離線預覽。
- npm run test:shared-selection：受控 checkbox／switch、手機／桌面、鍵盤／觸控、外部狀態、離線預覽。
- npm run test:shared-card：六種立體卡片、深淺色、受控操作、媒體 slot、角框保留區、手機及卸載回歸。
- npm run test:shared-input：共用 Input 受控狀態、組字事件、手機寬度、原生輸入與離線預覽。
- npm run test:shared-button：共用 Button 受控狀態、觸控、鍵盤、隔離及卸載檢查。
- npm run test:shared-tabs：共用 Tabs 受控狀態與隔離回歸。
- npm run test:release：離線圖冊與補充頁面連結/互動檢查。
- npm run test:types、npm run check:adapter、npm test、npm run test:assets、npm run test:buttons：型別、adapter、單元與來源結構驗證。
- npm run pack:runtime：產生領用 npm tarball；不發布至 npm registry。

## 維護方式（使用者 2026-12-06 最新指示）

本庫只以 main 為有效研發與領用基準；先讀取最新 main、使用獨立工作目錄實作與測試，不建立新的遠端分支。每批成果完成必要驗證後，以非強制更新方式直接提交 main，同步更新 README、CHANGELOG、版本與實際測試收據；既有分支/PR 只供追溯，不再作平行開發。不清空歷史、不得覆蓋同時提交的變更；若 main 已移動，先重核差異與驗證。

## 驗證與權利界線

本庫包含使用者指定設計及合成示範資料，非正式資料、私有錄音、研究原圖或帳戶金鑰。使用者提供 Logo 原始位元組及權利狀態見 brand/manifest.json。文化待核定標記保留，UNLICENSED 不變。公開原始碼不等於文化核定或第三方自由重用許可。

V2.24 專項測試見 V2.24-HANDOFF.md、test-results/shared-date-v224.json 與離線建置收據。V2.23 歷史專項見 V2.23-HANDOFF.md。V2.22 專項測試見 V2.22-HANDOFF.md、test-results/shared-select-v222.json 與離線建置收據。V2.21 歷史專項測試見 V2.21-HANDOFF.md、test-results/shared-radio-v221.json 與離線建置收據。V2.20 歷史專項測試見 V2.20-HANDOFF.md、test-results/shared-selection-v220.json 與離線建置收據。V2.19 歷史專項測試以 V2.19-HANDOFF.md、test-results/flat-icons-v219.json、flat-icons-browser-v219.json、v219-unit.log 與離線建置收據為準。V2.18 及之前的收據為歷史證據，不視為 V2.19 全套互動驗收。未驗證實體 paint FPS、正式 API、MAIN 產品整合及總管獨立驗收。
