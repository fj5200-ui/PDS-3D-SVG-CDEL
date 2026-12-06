# V2.13.0 RC1｜CMS 受控伺服器分頁

承接 V2.12，新增最新請求識別、權威筆數、搜尋/篩選/排序、單頁選取防誤操作、重試及版本安全。103/103 新增 Chromium 檢查，離線展示及交接見 V2.13-HANDOFF.md。未 MAIN 整合/部署。

# V2.12.0 RC1｜CMS 逐筆回覆與審核版本安全

批次部分成功、失敗重試、版本衝突防止重送、審核理由與資料版本同步。延續 V2.11 候選，詳見 `V2.12-HANDOFF.md`；`npm run test:cms-receipts`，完整離線展示見 `offline/`。尚未 MAIN 整合或部署。

# V2.11.0 RC1｜動畫密度與離線交付

動畫目標獨立可見性管理、同影格掃描合併、畫面外暫停。120組動畫壓力測試15/15，完整離線展示可由 `offline/` 下載。詳見 `V2.11-HANDOFF.md`。

# V2.10.2 RC1｜巢狀浮層與生命週期

明確 dialog 目標、原生 Escape/Tab、父子層清理、焦點回復、動效中斷及快速重開。詳見 `V2.10.2-HANDOFF.md`；`npm run test:overlay-stack`。獨立候選，尚未整合。

# V2.10.1 RC1｜表單選擇安全與無障礙

延續 V2.10 RC1，修復停用群組、過時選項、重複值及動態單選／多選切換；保留全部既有 SVG。詳見 `V2.10.1-HANDOFF.md`，執行 `npm run test:picker-safety`。獨立候選，未整合或部署。

# V2.10.0 RC1｜CMS 複合篩選與離線展示

本輪延續 V2.9.1 RC1，459 展示項、2,105 SVG 原件保持。CMS 名稱／狀態複合篩選、篩選外選取提示、版本變更重新選取、受控批次確認及每頁 DOM 清理。詳見 `V2.10-HANDOFF.md`；`npm run build` 重建完整離線 HTML。

# V2.9.1 RC1｜3D 元件及浮層互動精修

承接 V2.9.0 RC1；固定原 459 項展示及 2,105 SVG／品牌素材。改善裝飾動畫所有權、狹窄長標籤、跨 Shadow DOM 動態設定、開啟中的 picker 主題同步、焦點與卸載。詳細驗證及限制見 `V2.9.1-HANDOFF.md`。本版本為獨立候選，尚未由 MAIN 整合或正式發布。

# V2.9.0 RC1｜共用動效生命週期與資源治理

本候選由 V2.8.1 RC1 疊加，保留 459 項展示、2,105 個 SVG 及原有文化核定標記。`V2.9-HANDOFF.md` 記載本輪實際驗證、領用方式及限制；舊版 QA/DELIVERY 僅為歷史證據。

# V2.8.1 RC1｜HTTP 預載與播放生命週期深化

本分支為候選修正，尚未由 MAIN 整合。詳見 `V2.8.1-HANDOFF.md`；`QA.json`、`DELIVERY.json` 與以下 V2.8 說明保留原始歷史證據，不代表本候選版已通過全部回歸。

# 卑南族 PDS 3D SVG 元件與動效擴充庫 V2.8

2026-12-06（Asia/Taipei）。獨立設計系統與前端元件庫；非正式產品或部署。維持 459 項（250 SVG、175 UI、32 動效、2 播放器）、2,105 個既有 SVG 檔。原始 Logo 由使用者提供，PNG 不重繪、不計入向量資產。其來源與 SHA256 見 `brand/manifest.json`。

## V2.8 新增

原地升級 `recording`（跟讀／錄音與音文同步）、`conversation-list`、`attachment-preview`、`chat`、`notification-center`。原生 MediaRecorder 搭配本機音訊波形、音段跳轉與回聽；取消／卸載釋放串流；60 秒、5 MB 錄音上限。附件最多 3 件合計 10 MB，SVG 不直接預覽；私訊語音必須明確加入附件。私訊、通知由呼叫端回填正式結果，不自動連網、傳送、儲存伺服器資料；維持深淺色、按下／選取斜紋（無菱形）、60 ± 5 FPS 目標及降低動態。

## 使用方式

- 直接開啟 `index.html`，在搜尋列搜尋上述元件名稱，或用「平台業務元件」分類。
- `npm run build` 重建 HTML、元件片段與 adapter。需 Node 22.13+（或支援 stripTypeScriptTypes 的更新版本）、Python 3；`npm run test:types` 需 TypeScript。
- `npm run test:communication` 需 Python Playwright 與 Chromium；原生錄音管線以本機合成 WebAudio 測試串流驗證，並非實體麥克風／真實權限授權測試。`QA.json` 與 `test-results/communication-browser.json` 為本輪證據。
- `PDSCommunication` 提供受控掛載，詳細契約見 `INTEGRATION.md`、`types/communication.d.ts`。`demo` 預設 false；正式模式授權、資料傳輸、內容權利、版本／冪等及回覆順序由既有 MAIN API Client 實作，並非新增後端或正式 API 版本。
- 私有設計視圖索引 `page-index.csv` 為可選本機輸入，不納入公開 GitHub 原始碼交付；省略時仍可使用全部 459 個元件展示。

## 文化與權利

本庫設計 SVG 依原資產的 `status`、`note` 保存待文化核定狀態。使用者提供的品牌 Logo 保持原始位元組；此版包含使用者指定交付的設計元件、合成華語測試音訊與文化圖形測試影片，不包含私有真人／族語錄音、未公開研究原圖、正式資料、憑證或金鑰。公開原始碼交付不代表文化定稿、正式產品發布或授權第三方任意再利用。原套件 `UNLICENSED` 保留，沒有新增開源授權。

## 驗收

本輪 Chromium 新增 60/60 項檢查通過；實際原生 MediaRecorder 處理合成音訊、音紋、回聽、草稿保留、權威回覆及資源清理。5 秒排程約 60.00 FPS、P95 16.7 ms，並非實體繪製 FPS。2,105 SVG 雜湊保留、TypeScript Strict、資產結構檢查通過。未接正式 API、未完成實體麥克風權限及實體裝置、跨瀏覽器驗收。未部署正式網站。

### 受控串流回答呈現元件（V2.13 基線擴充候選）

領用及契約見 [ANSWER-INTEGRATION.md](ANSWER-INTEGRATION.md)，本機互動預覽見 [examples/controlled-answer.html](examples/controlled-answer.html)。不建立 AI API，不計入既有 459 項 catalog，正式整合另驗。

### 多輪問答會話呈現（V2.14 第二批候選）

[領用契約](ANSWER-SESSION-INTEGRATION.md) · [本機互動預覽](examples/controlled-answer-session.html)。沿用 PDSAnswer，權威會話、回饋、來源與配額由應用層提供；不是正式 API 或新增帳務系統。
