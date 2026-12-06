## V2.24.0 RC1 — 2026-12-06
- 既有 date、date-range 共用受控 native civil-date，閏年、區間上下限、外部狀態與拒絕恢復。
- 原 PDS 自訂月曆保留；更新型別、領用索引、離線互動圖冊與實測收據；不改 SVG、Logo、文化狀態、正式 API。

## V2.22.0 RC1

## V2.23.0 RC1 — 2026-12-06
- 既有 multi-select ID 改為受控 native checkbox disclosure；保留原展示。
- 應用層接受或拒絕選取、停用項保留、外部清除、原生表單與錯誤描述；新增離線互動預覽、型別及測試。
- 不增圖冊 ID，不改 SVG、Logo、文化狀態及正式 API。

- 既有 select ID 新增受控原生單選、必填、空值、hint/error、無障礙與離線操作入口。
- 保留 459 展示及 SVG 資產；不變更正式 API。

## V2.21.0 RC1

- 既有 radio ID 新增受控原生單選群組、型別、領用契約及離線互動預覽。
- 保留全部 459 項、2,105 SVG、Logo 及文化狀態；API 契約不變。
- W1 Chromium 專項 55/55、離線 ZIP 55/55，未驗證正式產品及實體 paint FPS。

## V2.20.0 RC1

- 共用受控 checkbox／switch，保留既有展示 ID、SVG、文化核定狀態；互動圖冊與領用契約同步。

# V2.19.0 RC1 — 2026-12-06

- 依最新設計決策：190 個功能圖示 ID 改為 2D，去除立體濾鏡與漸層。34 個原複雜功能圖示採 2D 描線，156 個保留原幾何；三個 Sprite 同步。60 個非功能 SVG ID 與文化／裝飾／UI 立體材質不變。
- 保留 459＋2 項領用索引、2,105 SVG 檔案數、原 Logo、文化核定標記及 API；Card／Input 焦點、卡片媒體及高對比模式強化。
- 781/781 Chromium 專項、共用元件 628/628、離線 ZIP 51/51、38/38 Node、嚴格型別與 adapter 檢查通過。來源基準與限制見 V2.19-HANDOFF.md。

# V2.18.0 RC1 — 2026-12-06

- 六個既有內容 Card ID 共用 cardFrame() 與受控 mountCard()；獨立媒體 slot、純文字資料、可選原生 action 與載入/停用、卸載管理。保留示範 ID、文化標記、原 Logo 與全部 2,105 SVG。
- 強化立體層次：實體底緣、內嵌高光、環境陰影、雙對角框保留區；六變體、深淺色、觸控及降低動效。正式資料及業務行為由 MAIN 提供。
- Chromium 201 Card、51 ZIP、427 Tabs/Button/Input、922 圖冊掛卸載、38 Node 測試通過；strict TypeScript、adapter、離線建置通過。未量測實體 FPS 或正式產品接線，詳見 V2.18-HANDOFF.md。

# V2.17.0 RC1 — 2026-12-06

- 共用受控 Input primitive：原生 text/search/textarea、標籤、提示、錯誤、IME 組字事件、唯讀/停用及生命週期。3 個既有 ID 提供領用方式，不新增展示。
- 離線圖冊新增三版型受控操作；保留原文化標記、既有 459＋2 項、2,105 SVG 與 Logo；不變更正式 API 或產品。
- 實測見 V2.17-HANDOFF.md 與 test-results/。

# V2.16.0 RC1 — 2026-12-06

- 共用原生受控 Button primitive：六變體、受控 busy/disabled/pressed、鍵盤斜紋與卸載；7 個既有展示 ID 提供領用方式，不新增展示。
- 離線互動圖冊可操作 Button 六變體與三種狀態，保留原 Tabs、PAI、CMS 及完整 459 項。
- 196 Button、134 Tabs、51 離線發行、38 Node 測試通過；strict TypeScript、adapter 一致性及建置通過。SVG/Logo 原件無差異；正式接線及實體 paint FPS 未驗收。

# V2.15.0 RC1 — 2026-12-06

- Shared controlled Tabs implementation: six variants, application-owned state, common keyboard and indicator geometry.
- Preserve 15 shared-template examples; distinguish demo reuse from production semantics.
- Interactive offline catalogue adds qualified kind:id registry, search/filter/pagination, live preview, copy/export and shared variant comparison.
- Retain 459 catalogue entries + 2 PAI adapters, original SVG and cultural flags; see V2.15-HANDOFF.md.

# V2.14.0 RC1 — 2026-12-06

- Post-RC1 quality evidence: full catalog intake smoke test, 922/922 mounts and disposals in Chromium, and a fresh 105/105 depth-interaction regression. No runtime code or release ZIP changes.

- Consolidate cumulative source branches and preserve historical offline V2.10 archive; main is the sole maintained source.
- Add controlled single-turn and multi-turn PAI views with versioned citations, authoritative feedback/history, quota fallback and scope isolation.
- Add supplemental catalog entry, deterministic offline bundle, current README and release checks. 459 original catalog entries + 2 independent PAI adapters; 2,105 SVGs preserved.
- No MAIN product integration or production deployment; see V2.14-HANDOFF.md.

# V2.13.0 RC1 — 2026-12-06

- Optional controlled CMS server pagination; only latest authoritative receipt applies.
- Clear page-local selection and require fresh results after mutation; retain legacy local mode.
- IME, async error recovery, fixture preview, regression evidence.

## V2.12.0 RC1 — 2026-12-06

- CMS 批次逐筆結果與重送防護、審核版本切換清除過時理由、取消確認焦點復原。
- Chromium 58/58 新增、75/75 CMS/離線回歸，詳見 V2.12-HANDOFF.md。

## 2.11.0-rc.1 (2026-12-06)

- Track captured CSS animations by individual target and coalesce scan bursts.
- Preserve initial microtask capture, existing controls and SVG assets.
- Ship verified full offline catalog; see V2.11-HANDOFF.md.

## 2.10.2-rc.1 (2026-12-06)

- Fix scoped dialog targeting, stacked overlay teardown, focus restoration, reopen races and motion interruption.
- Chromium overlay stack 53/53; see V2.10.2-HANDOFF.md.

## 2.10.1-rc.1 (2026-12-06)

- Fix picker disabled optgroups, stale option selection, duplicate values, native multi/list fields and dynamic lifecycle.
- Chromium picker safety 33/33; see V2.10.1-HANDOFF.md.

# V2.10.0 RC1 · 2026-12-06

- CMS 名稱與狀態複合篩選、篩選外選取防誤封存、批次名稱確認、權威版本及權限變更重新選取。
- 受控審核與封存缺少版本時不發送；每頁最多 50 列 DOM，選取與資料不依賴 DOM 物件。
- 44px checkbox 操作區、深淺色、320/390/1024px、鍵盤與觸控。
- 完整離線 HTML 與單元件匯出 file:// 驗證，無 HTTP 請求；75/75 CMS 與離線檢查、105/105 既有互動重驗。

# V2.9.1 RC1 · 2026-12-06

- 卡片對角框預留 44px 文字安全區、獨立圖層及內框焦點；觸控及降低動態不做懸停位移。
- 共用 frame preview 接管舊裝飾群組，滑入／焦點不搶走手動預覽或暫停；頭像中心不參與裝飾動效。
- Integration adapter 2.9.1：祖先 off/reduced 優先，跨 ShadowRoot 追蹤掛載與卸載；只清理裝飾，不中止必要媒體訂閱。
- 日期／選單 portal 同步原控制項主題與動態設定、保留選取、關閉恢復焦點、卸載清理。
- 同一 Chromium 105 項測試舊版 98/105、新版 105/105；另通過原 Node 38、動效18、HTTP預載16及結構測試。

# V2.9.0 RC1 · 2026-12-06

- 共用時脈 2.6.0：支援巢狀 Shadow DOM 與插槽的動效暫停、恢復及卸載；舊暫停釋放函式不影響新鎖。
- 依實際相關 DOM root 共用生命週期 observer；純文字更新不觸發拓撲重新掃描，無工作時停止 rAF。
- 保留使用者暫停、系統/降低/關閉動態模式、55–65 Hz 排程目標；新增 lifecycleRoots 診斷。
- 展示標題、品牌副標、效能報告與建置版本由 package.json 統一產生；資產測試仍核對完整版本、原有所有 SVG/UI 條件。
- Chromium 18 項新檢查（包含 48 動效組＋48 文字訂閱壓力情境）、16 項預載回歸、38 項 Node 測試；未量測實體繪製 FPS 或正式 API。

# V2.8.1 RC1 · 2026-12-06

- 同源 HTTP 預載拒絕 HTML、非完整回應、no-store、轉址及超限資料；保留原始 URL 播放。
- 預載加入 10 秒取消、來源及選取版本隔離、暫停/卸載清理、過期 ended 防護。
- 本機 Chromium 新增 16 項檢查；正式 API、CDN、實體繪製 FPS 未驗收。

# V2.8.0 · 2026-12-06

- 保留原始品牌 Logo；原地升級五個族語／通訊 UI。
- 受控錄音、音文同步、私訊語音附件、草稿及權威回覆、通知篩選。
- 60/60 新增 Chromium 檢查通過；本輪真實麥克風、正式 API 尚未驗收。

# V2.7.0 · 2026-12-06

- 原地升級 7 個 CMS／狀態模板；新增 PDSCMS 受控介面。
- 排序位移、跨頁選取、確認、防重送、舊回覆隔離、失敗保留及焦點回復。
- 骨架屏、空狀態及重試採實際應用層狀態。
- 保留 2,105 原有 SVG，89 項新增 Chromium 操作檢查通過。

# V2.6.0 · 2026-12-06

- 原地升級七個地圖與社群 UI 模板；新增受控介面、實際限時動態時脈及安全留言狀態。
- 既有 2,105 SVG 與 459 展示項目保持；不另建正式地圖或社群後端。
- Chromium 95 項新增操作檢查及全庫掛載／播放器／按鈕回歸通過。

# V2.5.0 · 2026-12-06

- 原地升級七個語音與影音業務元件，實際共用媒體核心、單一發聲、連播、循環、排序、章節及卸載。
- 同一播放節點支援迷你收展；增加有界同源下一筆預載選項（網路驗收未完成）。
- 全部 2,105 份 SVG 與 459 項展示數量維持原樣。

# V2.4.0 · 2026-12-06

- 功能卡片與頭像框實際整合。
- 浮層方向動效、退出、焦點與卸載修正。
- 日期時間選擇器方向轉場與選取值驗證。
- 保留 459 展示項目，原有 2,105 份 SVG 不改寫。

# PDS 3D SVG V2.3.0

- 修正 CSSOM animation/transition 簡寫、SVG 幾何動畫及惰性文件清理順序；250 SVG × 2 主題完整保留原 640 軌道／主題。
- 詳情雙主題同步時間軸、倍速、獨立狀態、唯一 SVG ID、背景暫停及卸載清理。
- Tabs 無障礙語意與鍵盤方向，保留按下／選取才顯紋規則。
- 459 展示項目及 2105 SVG 資產保持不變；測試詳見 QA.json。

---

# PDS 3D SVG V2.2.0

- 按鈕只在按下或真實目前頁面顯示底緣 45° 斜紋；hover 不顯紋。
- 六款 Tabs、分段切換、底部導覽、日期時間頁籤、工具列及元件庫導覽同步狀態式斜紋；修正快速切換與尺寸重排。
- 保留 250 個 SVG ID，新增 14 個固定狀態 SVG 檔，三份 Sprite 各增加 2 個 pressed symbol；不重複計入 459 個展示項目。
- 斜紋頁籤動效原本 ID `diamond` 保持相容，視覺及說明更新為斜紋。
- 修正音訊暫停立即清除即時音紋、影片 320px 獨立容器溢出及播放器控制按鈕斜紋狀態。
- 實測 QA 見 QA.json。歷史紀錄如下，並非本輪驗證結果。

---

# PDS 3D SVG V2.1.0

日期：2026-12-06（Asia/Taipei）

## 本次需求

接續 PDS 3D SVG V2.0 元件與動效庫。動效目標由 120 FPS 調整為 **60 ± 5 FPS（55–65）**；按鈕改為斜紋。保留 PDS V3.1 的元件 ID、分類、文化造型、深淺主題與既有示範。此版本是 W1 隔離元件套件。

## 改動

- 新增共用 `pds-motion-clock.js`：單一 rAF、最高 60 Hz 更新、使用實際時間差、無補跑迴圈、可見性與卸載清理。
- 新增 system/full/reduced/off 模式；必要媒體播放不會因關閉裝飾動效而停止。
- 32 款動效與 UI 的程式動畫接入共用 clock；原生 Animation 保留，時間控制透過 handle。
- 修正多軌時間軸使用共同時間、整組速度倍率包含 delay、快速重播取消前一組。
- 10 種按鈕示範、工具按鈕與 FAB 改為底緣單向斜紋；主／次／外框／危險 SVG skins 同步。Tabs 保留線性指示器。
- 更新 12 個 button SVG 檔、8 個 button skins、3 套 sprite 中的 6 個 button symbol。
- 語音播放器改成直接點擊波紋與本體內速度控制；CSS 設計高度 103px，尚未完成此版實際排版驗收。
- 影片控制列播放中自動隱藏，滑鼠／觸控／鍵盤焦點喚回；控制列內有焦點時保持顯示。
- 補齊媒體來源更換、Blob URL、AudioContext、監聽、計時器及重新掛載生命週期。
- 新增 TypeScript adapter、型別宣告、獨立深淺主題掛載與卸載範例。
- 新增頁內 5 秒 callback／scheduler 量測與 JSON 匯出，沒有預填 FPS。
- 重建可編輯的 catalogue template、建置腳本及 175 個 HTML fragments。
- 測試影片重新編碼為 60 FPS、4 秒、240 frames。此編碼資料與 UI 渲染 FPS 是兩種不同數據。

## 相容性

- 保留 250 個 SVG ID、175 個 UI ID、32 個 motion ID、`pds-audio-player`、`pds-video-player`。
- `PDSMotion.play()` 仍回傳 Animation 陣列，增加 `array.pdsHandle`。接管後請透過 handle 暫停／繼續／跳時，不再直接呼叫原生 `animation.play()`。
- 音訊內部 DOM 的播放控制由 `#play` 改為 `#waveButton`；外部應使用 `play()`、`pause()`、`toggle()`，不要依賴 Shadow DOM 選取器。
- 單檔 HTML 可離線開啟。正式整合採套件原始碼及自身媒體來源；此版本不包含伺服器業務接線。

## 尚待驗證

新版實際瀏覽器渲染、55–65 FPS 實機量測、Safari／Firefox、觸控實機、200% 文字縮放與完整人工無障礙驗收。文化素材維持待文化驗收。完整測試狀態在 `QA.json`；V2.0 的截圖及通過結果沒有當作 V2.1 新測試。
