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

領用 JSON 以 kind:id 為唯一鍵。Android 既有 Web 樣式只作設計契約參考，不假稱 Compose 已實作。後續優先整理 Card、Input、Overlay、DataTable 等家族；先核對既有實作，不能僅新增名稱或 metadata。

## 已實作：共用 Button primitive（V2.16）

六變體 primary、secondary、outline、ghost、danger、square（圖示僅內建 search／plus／check）。共用既有 buttonMarkup() 與 u-btn 樣式及狀態斜紋。7 個圖冊 ID 提供領用方式；danger 只提供按鈕 primitive，原示範的確認流程不等同正式授權或刪除。長按、分割及浮動選單不混入普通 action。

載入 pds.css、pds-components.js；應用層持有 label、busy、disabled，以及可選 pressed。只在真正操作事件送出意圖，不使用 demo 的 timeout、自動成功、假 API 或自動切換選取。原生 type=button，非表單提交控制。icon 不接受外部 HTML/SVG。文字以純文字呈現。busy 或 disabled 使用原生 disabled；busy 有可見省略號及 aria-busy。若初始提供 pressed 布林值，按鈕成為 toggle；不提供即一般 action，掛載期間不可改變語意。

```js
const h = PDSComponents.mountButton(host, {
  label: '儲存變更', variant: 'primary',
  onAction() { requestSave(); } // 由應用層做權限、驗證及真實請求
});
h.setState({ busy: true }); // 等待真實結果
h.setState({ busy: false }); // 依真實結果更新
// route unmount:
h.dispose();
```

不替危險動作執行確認或 RBAC。variant/icon 固定於掛載時；調整先 dispose，再以原狀態重掛。types/shared-tabs.d.ts 維持舊匯入路徑相容，新增 Button 型別。正式資料契約不變。

## 共用 Input primitive（V2.17）
三種既有 ID（input-text、search-box、textarea）共用 native u-input 3D skin、可辨識搜尋圖示、label、hint、error、required、disabled、readOnly。既有 ID 與 demo recipe 保留，不把 OTP、密碼顯示、標籤、數字加減、自動完成或搜尋結果合併成同一語意。應用層持有正式值與驗證，並在 onChange 當次同步接受值（API 搜尋可另行 debounce；勿延後文字值的接受）。拒絕意圖會復原到已接受值。組字期間保留原生 IME 輸入，compositionend 提出值；不另發網路請求。單行值不含換行；多行以 LF 表示，CR/CRLF 須由業務層轉換。組字期間外部提示與錯誤不會中斷組字。maxLength 為原生 UTF-16 code unit 限制；族語字素計數或正規化須由應用層處理，元件不改寫文化字串。

    const h = PDSComponents.mountInput(host, {
      label: '族語搜尋', variant: 'search', value: '', maxLength: 120,
      onChange(next) { h.setState({value:next}); requestSearch(next); }
    });
    h.setState({error:'', hint:'輸入中文或族語'});
    // route unmount: h.dispose()

固定 variant、name、autocomplete、maxLength 變更時以原值卸載重掛；不提供假 API、模擬驗證成功或自動提交。

## 共用 Card primitive（V2.18）

六個既有圖冊 ID（card-image、card-horizontal、card-feature、card-person、card-media、card-event）共用 cardFrame() 與既有 edgeCorner()；不增展示 ID、不改 SVG 或文化核定標記。variant 分別為 image、horizontal、feature、person、media、event。卡片為 article，標題以 aria-labelledby 關聯；標題與描述永遠以純文字渲染，不接受 HTML。立體底緣、高光、陰影、對角框與動效由共用 CSS 控制；對角框與文字保留安全間距，觸控及 reduced/off 動效不抬升。

    const h = PDSComponents.mountCard(host, {
      variant: 'horizontal', title: '文化資料', description: '已授權內容',
      actionLabel: '查看內容',
      onAction() { openVerifiedRecord(); }
    });
    h.media.append(approvedImageElement);
    h.setState({busy:true});
    h.setState({busy:false});
    // route unmount: h.dispose()

media slot 由應用層放入經授權且可信的 DOM（圖片 alt 等由應用層提供），不得直接注入未清理 HTML；slot 主要用於展示媒體，不預設整卡可點擊。純展示卡省略 onAction 及 actionLabel/busy/disabled，action 欄位只在可操作卡有效。由應用層自行持有授權、導航、權威資料、非同步結果；元件不自動切換 busy、不假造 API 成功。variant 或有無 action 固定於掛載時，改變時保存資料後 dispose/remount。卸載前由應用層先回收自行掛入的複雜子元件。型別見 types/shared-tabs.d.ts。

## 共用 Selection primitive（V2.20）

既有 checkbox、switch 兩項共用布林狀態與原生 checkbox 事件；switch 明確使用 role=switch，沿用 u-switch 立體滑塊。標籤純文字、44px 觸控區、鍵盤 Space、深淺色、強制色與減少動態。應用層於 onChange 同步接受或拒絕意圖，外部 setState 不回送事件；不自動送出表單、儲存或請求 API。

    const h = PDSComponents.mountSelection(host, {
      label:'接收通知', variant:'switch', checked:false,
      onChange(checked) { h.setState({checked}); }
    });
    h.setState({disabled:true});
    // route unmount: h.dispose()

variant 固定；變更時卸載後重掛。僅支援二元布林值，不把 radio group、混合勾選或批量選取的不同語意假稱為同一正式契約。需要非同步儲存時，應用層自行持有待處理與已儲存狀態、失敗復原及權限。未變更正式 API 契約。

## 共用 Radio group（V2.21）

沿用既有 radio ID，獨立於布林 Selection。原生 fieldset/legend 及 radio 提供群組名稱、方向鍵、Space、觸控及停用；同一畫面多個群組使用不同內部 name。支援 selectedId 為合法 ID 或 null，選項 disabled 為固定設定，群組 disabled 可受控更新。選取意圖僅在 onChange 回呼當次同步接受，拒絕立即復原；外部 setState 不觸發回呼。標籤採純文字。選項列表改變時卸載重掛；內部 name 用於瀏覽器分組，業務表單應以 state.selectedId 為資料來源，不依賴自動產生的表單欄名。無 API、儲存或權限驗證副作用。

    const h = PDSComponents.mountRadioGroup(host, {
      label:'顯示範圍',
      items:[{id:'all',label:'全部'},{id:'public',label:'公開'}],
      selectedId:'all',
      onChange(id) { h.setState({selectedId:id}); }
    });
    h.setState({disabled:true});
    // route unmount: h.dispose()

API 契約不變；權威選項、權限與儲存仍由 MAIN 提供。

## 共用 Select primitive（V2.22）
沿用既有 select ID 與 u-input 立體樣式；原生單選、關聯 label、hint/error、必填與空值。selectedId 為合法 ID 或 null；必填時空值為原生 invalid。選項固定，disabled 選項不接受操作；應用層可顯示既有但已停用的選取值。選項或 name 改變需卸載重掛。應用層在 onChange 當次同步接受意圖；拒絕則復原，不觸發 API 或自動儲存。外部 setState 不回送事件，form reset 保留最近受控值。非同步驗證、權限與儲存由 MAIN 處理；不混入多選、部落遠端查詢、章節階層等不同語意。
```js
const h = PDSComponents.mountSelect(host, {
  label:'顯示範圍', items:[{id:'all',label:'全部'},{id:'public',label:'公開'}],
  selectedId:null, required:true,
  onChange(id) { h.setState({selectedId:id}); }
});
h.setState({error:'',hint:'請選擇範圍'});
// route unmount: h.dispose()
```

## V2.23 — 受控多選選單
`PDSComponents.mountMultiSelect(host, { label, items, selectedIds, onChange, name?, disabled?, hint?, error? })`
使用原生 details/summary 與 fieldset/checkbox，Enter/Space 展開及操作、Tab 導覽；不模擬複雜 ARIA listbox。items 為掛載時固定、唯一非空 ID 與文字標籤，可停用；資料集變更時 dispose 後重掛。selectedIds 為擁有者已接受的陣列，依 items 順序正規化，拒絕未知或重複 ID，回傳防禦性副本。onChange 同步提出意圖，呼叫 setState({selectedIds}) 接受，否則恢復；外部更新不回送事件。清除僅移除可選項目，停用的既選項須由擁有者明確更新。name 可供原生表單，停用欄位不提交；表單 reset 保留最新已接受值。群組 disabled 時仍可展開查閱，不可修改。hint/error 由應用層提供；不將任一核取方塊偽裝為群組必填。遠端查詢、權限、必選數量、非同步儲存及正式資料由 MAIN 持有。dispose 停止事件並卸載。

## 已實作：受控民用日期家族（V2.24）

既有 date、date-range ID 領用同一個 PDSComponents.mountDateField；單日 variant='single'，區間 variant='range'。原有自訂 PDS 月曆與 date/time/datetime 示範保留，本入口使用原生 date 控制項與 PDS 表面，避免隱藏必填欄位造成無法聚焦的原生表單問題。不要在其外層二次套用自訂選擇器；enhance 已識別 data-pds-native。

```js
let selected = {start:'2026-12-06',end:'2026-12-10'};
const date = PDSComponents.mountDateField(host, {
  variant:'range',label:'活動日期',...selected,
  min:'2026-01-01',max:'2027-12-31',
  startName:'from',endName:'to',hint:'選擇活動起訖日期',
  onChange(next) {
    // 應用層接受後才回填；正式查詢、驗證與授權仍由既有 API 處理。
    selected = next;
    date.setState(selected);
  }
});
// 路由卸載：date.dispose();
```

值、上下限均為四位年 YYYY-MM-DD 或空字串；不以 Date／UTC 轉換。公曆閏年、實際月份天數、min/max 及起日不晚於迄日均驗證；單日 end 固定空字串。允許暫時只有一端（開放式篩選或未完成編輯）；required 由原生欄位阻止空值表單提交。onChange 僅回報有效日期意圖，若拒絕則恢復應用層值；setState 原子驗證且不觸發 onChange，無效 patch 丟出 TypeError。disabled、readOnly、hint、error、label 與起迄標籤可更新。日期區間上下限會隨另一端調整，原生欄位以 defaultValue 保留外部控制值供 form.reset 使用。完整業務日期規則、時區／時間戳的 API 轉換、查詢、防重及儲存由 MAIN 負責。原生系統月曆的外觀依裝置與瀏覽器而異；未將其標成全平台同一自訂介面。型別見 types/shared-tabs.d.ts。
