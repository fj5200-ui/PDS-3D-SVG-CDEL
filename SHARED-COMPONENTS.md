# PDS 共用元件機制與新增限制

2026-12-06｜W1

- 優先使用現有家族、variant、props、state、slot、共用 token 與動效。不得僅因頁名、業務、色彩或內容不同，就複製同功能元件。
- 圖冊展示 ID 與獨立 runtime 實作數量分開統計。保留相容 ID；同功能的核心事件、狀態、樣式及生命週期由一個家族維護。不同語意（例如正式路由、分頁與頁籤）不強行合併。
- 業務 adapter 只負責真實契約差異。正式 API、權限、資料與狀態由 MAIN 接線；不另建後端。
- 每次版本交付同步更新可操作的互動式圖冊、離線 ZIP、領用契約與實測收據。新家族須能操作變體、狀態、深淺色與動效，不能只給靜態圖。
- 保留文化核定標記、按鈕斜紋、Tabs 文字安全、鍵盤、觸控、減少動態、60 ± 5 FPS 排程目標。排程不等於實體 paint FPS。

## 已實作：受控 Tabs 家族

既有 tabs()、applyTabSelection、tabClick、tabKey、wireTabGeometry 與 tabMotion 同源。15 個直接使用 tabs() 的舊圖冊展示標記為 tabs 家族；其中六個正式可領用受控變體，不增加新展示 ID。其餘九項只是共用示範模板，不能視為正式語意等價。固定圖示的 icon 範例尚未提供正式可配置圖示介面。

載入 pds.css、pds-motion-clock.js、pds-components.js。宿主須連接文件。應用層持有 selectedId；onSelect 為選取意圖，核准後 setSelected(id)，由應用層更新 panel。固定選項在一次掛載中不變；更改選項或版型時 dispose 後重掛，傳回應用層原狀態。不執行面板內示範動作。深淺色繼承宿主。路由卸載須 dispose。型別見 types/shared-tabs.d.ts。

```js
let selectedId = 'culture';
const items = [
  { id: 'culture', label: '文化' },
  { id: 'language', label: '族語' },
  { id: 'archive', label: '影音', disabled: true }
];
const handle = PDSComponents.mountTabs(host, {
  items, selectedId, variant: 'underline',
  onSelect(id) {
    if (handle.setSelected(id)) {
      selectedId = id;
      renderProductPanel(handle.panel, selectedId);
    }
  }
});
renderProductPanel(handle.panel, selectedId);
// route unmount: handle.dispose()
```

variant: underline | pill | cardtabs | scrolltabs | vertical | segmented。

領用 JSON 以 kind:id 為唯一鍵。Android 既有 Web 樣式只作設計契約參考，不假稱 Compose 已實作。後續優先整理 Button、Card、Input、Overlay、DataTable 等家族；先核對既有實作，不能僅新增名稱或 metadata。
