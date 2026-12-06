# PDS controlled answer presenter — V2.13 基線擴充候選

這是獨立、受控的單輪回答呈現元件，並非新的聊天系統或 AI API。多輪會話、歷史、登入、SSE 解析、權利檢查、配額、重試冪等與伺服器取消均由產品應用層及既有後端負責。未取得授權的資料不得傳入此元件。

## 領用

載入既有 pds.css、styles/pds-answer.css 與 pds-answer.js。以 window.PDSAnswer.mount(host, options) 取得 handle，型別見 types/answer.d.ts。enabled 預設 false；未傳 onRequest 時不得生成。onSearch 是非 AI 站內搜尋回呼。mount 不自行呼叫 API、不載入外部資源、不保存歷史。examples/controlled-answer.html 是本機合成 fixture。

- onRequest 取得 requestId、prompt、retryOf、signal。requestId 僅是 UI 請求識別，並非正式 API 冪等鍵。呼叫端必須自行處理 API 契約映射、停止傳輸及服務端取消。
- 以 apply({requestId,seq,type:'delta',text}) 傳入已由呼叫端判定可顯示的暫定文字，序號從 1 連續遞增。錯序、重複、其他請求或超限事件回傳 false，不改寫資料；呼叫端負責依契約重送或以正確下一序號終止。
- complete 必須提供核驗後的完整 text 及 sources[{id,title,version}]。不能以客戶端欄位證明來源權利；必須由伺服器驗證並在顯示與來源導覽時重查權利。最終全文取代草稿；空來源轉為不可回答，清除草稿。
- error/unavailable、停止、權限關閉、reset 或 dispose 皆不保留暫定回答。停止只表示本機不再接收；伺服器是否取消、費用是否核銷須由應用層獨立處理。
- onSource 不提供任意 URL，自行使用 id/version 導向既有內容詳情並重查撤權。會話切換、登出、權限撤銷及路由離開時分別使用 reset/setEnabled(false)/dispose；getState 的暫定文字不得當成正式歷史。
- 文字純 textContent，無 HTML 或 Markdown 執行；不提供任意模型連結。輸入上限 2,000 UTF-16 units，回答 60,000，來源 20；超限由應用層處理，不截斷回答冒充完整。
- 使用現有 PDS tokens、3D 深度表面、斜紋按鈕、短位移與透明度動效。rAF 合併串流 DOM 更新，不持續循環；輸出區不逐字播報，狀態以 role=status 宣告；支援系統及 PDS 減少動態。

## 驗證與邊界

npm 執行測試：npm run test:answer（需相容 Playwright 與 Chromium）。參閱 test-results/answer-stream.json、test-results/answer-preview.json。本 fixture 不代表正式文化資料、API、身份、引用權利、成本、實體渲染 FPS 或產品整合驗收。回復：不載入這三個新增 runtime/style/type 檔案，沿用既有 V2.13 產品程式。
