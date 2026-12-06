# PDS Answer Session｜V2.14 第二批候選

基線 PR #7 / commit 3fbe0bced82f937c030b71cf685fe1a029fd20df。這是 PDSAnswer 上層的受控會話呈現 adapter，不另建聊天系統、SSE client、資料庫、模型、帳本或權限服務。不儲存 localStorage/sessionStorage、不發 HTTP。不替代 MAIN 的正式 API Client/RBAC/知識與權利契約。

## 載入與 API

依序載入 pds.css、styles/pds-answer.css、styles/pds-answer-session.css、pds-answer.js、pds-answer-session.js；型別見 types/answer-session.d.ts。使用 window.PDSAnswerSession.mount(host, options)，並以 activate(contextId) 取得本機 scopeToken。contextId 是應用層的不透明識別，不是授權憑證。

- 每次切換會話（含相同 ID 重新登入）、登出、撤權都必須在接收其他資料前 activate 或 revoke；路由離開時 dispose。activate 先清除舊草稿、串流、歷史、回饋及取消事件，再建立新 token。舊 token 的所有快照與回覆拒絕。不要將同一 token 跨帳戶重用。
- update({scopeToken,revision,generation,remainingTurns,turns,suggestions}) 接收完整、已核驗快照；revision 為此 scope 內嚴格遞增的安全整數，應由應用層依權威資料版本/請求順序映射，而非把任意晚到回覆加上新序號。空歷史允許；每個已完成 turn 必須具有 id、version、prompt、answer、非空 sources、canFeedback 與 feedback(null/helpful/unhelpful)，requestId 可選。禁止傳入私有或已撤權內容。
- generation 為 allowed/limited/unavailable；remainingTurns 是服務端核定次數或 null（未知），不從 token、成本或本機提問推算。allowed 搭配 0 次拒絕；受限時中止目前生成、保留仍具閱讀權利的已核驗歷史。若閱讀權撤銷，必須 revoke 或 activate，不能只更新 generation。
- onRequest 將既有單輪 request 追加 scopeToken/contextId；onCancel 攜帶原本的 scope。apply(event) 必須帶 scopeToken，保留原 requestId/seq 的連續驗證。正式取消、冪等、費用、歷史與權限由應用層處理。
- 建議問題只填入 draft 並聚焦，不自動提交。來源卡片用 literal text，onSource 傳 scope、turnId/turnVersion 或當前 requestId、source.id/title/version；應用層重查權利並導覽既有詳情，不接收任意外部 URL。
- 當目前 complete 尚無持久化確認時，保留回答並禁止下一輪送出；應用層必須在完整快照的相應 turn 填入 UI requestId。匹配後才由權威歷史接手，清除單輪顯示。若快照先於完整串流事件，先不重複顯示匹配歷史，終止後接手。沒有 matching requestId 時不能假造歷史；若正式服務無法取得持久化確認，應用層需處理重新讀取或明確重新啟用會話，不提供本機繞過。
- onFeedback 提供 scopeToken/contextId、requestId、turnId、turnVersion、revision、value、AbortSignal；resolveFeedback 只接受完整匹配回覆，成功與失敗均等待下一份權威快照，不樂觀改寫選取或自動重試。較新快照/切換 scope 取消本機舊回饋請求並拒絕遲到 receipt。應用層仍須自行處理伺服器冪等、更新後讀回及取消結果。
- 每次快照最多 30 則、合計 600,000 UTF-16 units、每答 60,000、每問 2,000、每則來源最多 20、建議最多 8。不截斷、不能推定更舊歷史已不存在；歷史分頁由應用層處理。非 JSON 的稀疏陣列亦拒絕。
- 延用 PDS 深度、斜紋按鈕、既有深淺色 tokens；新歷史只為最新新增一列做 180ms 透明度與位移進場，不連續循環，支援系統減少動態及 PDS off/reduced。無實體 paint/compositor FPS 宣稱。
- PDSAnswer 向後相容新增 setDraft(prompt)、setSubmissionBlocked(boolean) 及 state.submissionBlocked；後者只封鎖下一輪輸入/提交，不是假權限控制，reset 恢復預設。

## 自驗與交接

examples/controlled-answer-session.html 為合成資料 file:// 互動預覽。npm run test:answer 涵蓋單輪、多輪及離線 fixture；test-results/answer-session.json、answer-session-preview.json、answer-stream.json、answer-preview.json 為實際瀏覽器收據。回復方式：不載入新增 session JS/CSS/types；如需完全回復，回到 PR #7 exact commit，不混搭型別。

此候選尚未納入 459 項目錄、未發布版本、未驗證正式 API、來源授權、實際身份/帳務、實體裝置/paint FPS、MAIN 整合或正式測試站部署。由 MAIN 核對最新正式契約及領用範圍。
