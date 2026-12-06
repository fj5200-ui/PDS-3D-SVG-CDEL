## V2.22 共用受控下拉選擇

領用 PDSComponents.mountSelect；見 SHARED-COMPONENTS.md 與 types/shared-tabs.d.ts。正式 API 契約不變。

## V2.21 共用受控單選群組

既有 radio ID 以 PDSComponents.mountRadioGroup(host, { label, items, selectedId, onChange }) 領用；selectedId 為 ID 或 null，應用層同步接受操作，群組停用受控。選項列表改變時卸載重掛。詳見 SHARED-COMPONENTS.md 與 types/shared-tabs.d.ts。正式 API 契約不變。

## V2.20 共用受控布林選擇

以 `PDSComponents.mountSelection(host, {label, checked, variant, onChange})` 領用 checkbox 或 switch；應用層持有已接受狀態、權限及真實儲存結果。契約與卸載見 SHARED-COMPONENTS.md；不改正式 API。

## V2.19 領用政策（2026-12-06）

使用 manifest.json 或 component-registry.json 的 visualStyle 識別 flat-2d 功能 SVG 與 cultural-or-ui-depth 非功能 SVG。既有 ID、檔案路徑、mountSVG、主題與觸發契約保持相容。文化、裝飾、UI 立體素材保留其原始幾何與文化狀態。34 個原複雜功能圖示動畫改為平面描線，保留時間與觸發設定，不宣稱維持舊 3D 動作。正式產品請重新驗證真實畫面與資料。

# PDS 3D SVG V2.8 整合說明

**完整原始碼 ZIP** 包含展示 HTML、examples、scripts、tests，可重建及測試；**runtime TGZ** 僅供網站整合，包含執行程式、TypeScript adapter、型別及元件資產，不含完整展示、建置腳本及測試，也不保留原始碼開發用 npm scripts。本文展示、重建及測試命令適用完整原始碼 ZIP。

## 1. 開啟展示

直接開啟 `index.html` 可檢視全部 459 個展示項目。各 SVG 可以播放、調速、拖曳時間軸、下載目前主題的 SVG。UI 詳情可以下載包含共用 clock 的獨立 HTML。

頁首可切換深淺主題與動效模式。「效能量測」區在按下按鈕後才採樣 5 秒；每次產出真實當次 callback／scheduler 數據與環境資訊，不附虛構裝置 FPS。

`examples/integration.html` 展示單獨掛載、深淺並列、播放／暫停與卸載重掛。`tests/media-browser.html` 是內嵌測試媒體的獨立播放器驗證頁。

## 2. 掛載既有 UI

本套件保留 PDS V3.1 元件 ID。純 JavaScript 使用如下：

```html
<link rel="stylesheet" href="/pds/pds.css">
<div id="button-mount"></div>
<div id="tabs-mount"></div>
<script src="/pds/pds-motion-clock.js"></script>
<script src="/pds/media-players.js"></script>
<script src="/pds/pds-playback.js"></script>
<script src="/pds/pds-components.js"></script>
<script src="/pds/pds-motion.js"></script>
<script src="/pds/pds-integrate.js"></script>
<script>
  const button = PDSIntegrate.mountComponent(
    document.querySelector('#button-mount'), 'button-primary',
    { theme: 'light', motionMode: 'system' }
  );
  const tabs = PDSIntegrate.mountComponent(
    document.querySelector('#tabs-mount'), 'tabs-underline',
    { theme: 'dark', motionMode: 'system' }
  );
  // Route/component cleanup:
  // button.dispose(); tabs.dispose();
</script>
```

主站已有 PDS 共用樣式時，可先評估增量層，載入順序為「既有 PDS base → `styles/pds-diagonal-buttons.css` → `styles/pds-runtime.css`」。完整的 `pds.css` 已包含這兩層，只需載入一次；它另包含完整展示頁樣式及原全站基本規則，整合前應對照主站樣式入口。元件模板的登入、CMS、平台資料仍使用原本本機示範行為，正式事件與資料由主開發專案接入。

重建套件需要 支援 stripTypeScriptTypes 的 Node（本輪 22.16.0） 與 Python 3；瀏覽器執行預編譯檔不需要 Node。

TypeScript 原始碼在 `src/integration.ts`，可在專案既有建置流程匯入。型別宣告分成 `types/integration.d.ts`、`types/motion-clock.d.ts`、`types/media-players.d.ts`。本輪 TypeScript adapter 已通過 tsc --noEmit --strict（ES2021、DOM、DOM.Iterable）。

## 2A. 共用元件領用（V2.15）

正式頁籤優先使用 [共用受控 Tabs 家族](SHARED-COMPONENTS.md) 的 PDSComponents.mountTabs；不為不同頁面複製選取、鍵盤及動效機制。圖冊 ID 仍相容。component-registry.json 提供 kind:id 唯一鍵及正式/示範 recipe。真正路由、分頁與原生 Android 不因外觀相似而混用語意。

## 2B. 斜紋狀態契約（V2.2）

直接按壓由 `:active` 表達；鍵盤按住由元件的事件生命週期管理。持續選取必須來自實際頁面或控制狀態，不由滑鼠停留或 click 歷史推測。

```html
<button class="u-btn primary" type="button">儲存</button>
<button class="u-btn ghost" type="button" aria-current="page">文化探索</button>
<button class="u-btn ghost" type="button" aria-current="false">影音典藏</button>
<div class="u-tabs" role="tablist" aria-label="分類">
  <button type="button" role="tab" aria-selected="true" tabindex="0">全部</button>
  <button type="button" role="tab" aria-selected="false" tabindex="-1">收藏</button>
</div>
```

上面只示範狀態標記，正式頁面的 Tabs 仍須接上 tabpanel、正確 ID 與鍵盤導覽。每次頁面或 Tabs 切換，同一組必須清掉舊項目的 `aria-current`／`aria-selected`。切換型按鈕使用 `aria-pressed=true`；普通按鈕不要為了顯色而偽裝成 toggle。`aria-disabled=true` 必須由應用層阻止動作，並非只靠樣式。忙碌或停用時不顯紋。

獨立 SVG 按鈕底板預設為乾淨狀態；inline SVG 可設定 `data-pds-state="pressed"` 或 `"selected"`。外部 img 與 CSS background 不可從父頁操控 SVG 內部狀態，請改用 `skins/primary-light-pressed.svg` 等對應變體，或 `themes/light/states/*-pressed.svg`（深色路徑相同）。Sprite 的按下態使用 `#py-05-12-button-frame-pressed` 或 `#pds3d-button-press-pressed`；復原使用原 ID。Tabs SVG 的選取滑塊本身代表已選取狀態，不需要對整組背景添加斜紋。

## 3. SVG 與動效

```js
const motion = PDSIntegrate.mountMotion(
  document.querySelector('#motion-mount'), 'flip',
  { theme: 'dark', motionMode: 'system', autoplay: false }
);
motion.play(1);
motion.pause();
motion.seek(300);   // 毫秒；整組共用時間，保留各軌道 delay
motion.resume();
// motion.dispose();

// svgText 必須是套件中的 SVG 文字；adapter 不接受網址來自動下載。
const svg = PDSIntegrate.mountSVG(
  document.querySelector('#svg-mount'), svgText,
  { theme: 'light', animated: true }
);
```

SVG 掛載會隔離 ID、片段引用及 keyframes，限制元素與樣式，移除外部引用、script、事件屬性、image、foreignObject 與 SMIL。本輪 Python Playwright Chromium 的原生 DOMParser／CSSOM 回歸測試通過（包含外部請求攔截檢查）；請以本套件資產作為輸入，不把它當成任意外來 SVG 的完整安全審查服務。

獨立 `animated/*.svg` 本身使用瀏覽器原生 CSS 動畫；若以 `<img>` 載入，父頁無法接管它的內部 timeline。需要本套件的 60 Hz 更新控制時，請使用 inline SVG 搭配 adapter／clock。固定淺色與深色檔案分別在 `themes/light`、`themes/dark`。

## 3A. V2.3 同步時間軸與實例隔離

`MotionHandle` 新增 `durationMs`、`currentTimeMs`、`state`、`setSpeed(speed)`。在使用共用時脈的掛載實例上調速，不需重新呼叫 play()。同組深淺色使用同一絕對毫秒位置。

```js
const light = PDSIntegrate.mountSVG(lightHost, svgText, {theme:'light', animated:false});
const dark = PDSIntegrate.mountSVG(darkHost, svgText, {theme:'dark', animated:false});
for (const handle of [light,dark]) { handle.play(); handle.pause(); handle.seek(350); handle.setSpeed(1.5); }
for (const handle of [light,dark]) handle.resume();
// 關閉詳情或路由卸載：兩個實例分別 dispose()
```

`PDSMotionClock.suspend(coveredRoot)` 回傳 release 函式；彈窗關閉時呼叫一次，巢狀覆蓋相互獨立。這不取代使用者自己的暫停。adapter 亦會在已掛載的 host 從文件移除後清理；仍建議框架明確呼叫 dispose()。

### V2.9 RC1 動效生命週期

`PDSMotionClock` 2.6.0 延續原有呼叫方式。對已掛載的元素使用 `suspend(scope)`，返回的 release 可重複安全呼叫；被移除的 scope 會自動清除，舊 release 不會解除新世代鎖。`cleanup(host)` 涵蓋可辨認的 composed descendants，包括傳入元素參照的巢狀 closed ShadowRoot。普通插槽重新分派會更新覆蓋關係；外部無法取得的 closed shadow 插槽分派不宣稱通用支援。

`getStats().lifecycleRoots` 為目前共用的 DOM 生命週期 observer root 數。純文字更新不造成拓撲重掃；有元素移動、刪除或插槽異動時重新核對。有 owner 的頁面必須在框架卸載時仍明確呼叫 dispose()/cancel()/stop()，不能只依賴自動清理。

### V2.9.1 RC1 3D 裝飾與 portal 範圍

Integration adapter 2.9.1 保留 mountComponent/mountMotion/mountSVG 及 handle 呼叫介面，祖先的 off/reduced 不可被內層 full 放寬。已知掛載元素的 physical/composed ancestry 納入監聽，卸載後清理；直接呼叫低階 `PDSComponents.bind` 仍應明確呼叫 dispose。ShadowRoot 內由宿主採用既有 PDS CSS（樣式不會自動穿透 shadow boundary）。

卡片的 hover/focus 裝飾不搶占執行中或已暫停的手動預覽；明確預覽先取消舊裝飾 owner。中心頭像不動畫。portal picker 開啟後同步原控制項的 theme/motion scope，正常關閉還原觸發器焦點；移除掛載時同步清理，避免已移除控制項被聚焦。開啟中跨根移動、多 portal 疊加及 closed shadow 外部無參照的 slot 尚未全面驗證。

增量整合可視需求載入 `styles/pds-theme-comparison.css`（完整 `pds.css` 已含）；詳情的並列展示由 catalog 提供，不會將其自動接入正式路由。

## 4. 共用動效 clock

```js
PDSMotionClock.setMode('system'); // system | full | reduced | off

const stop = PDSMotionClock.subscribe(frame => {
  // frame.deltaMs 是實際經過時間；不要假設每次一定是 16.67ms。
  updateNecessaryState();
  if (frame.effectiveMode === 'full') updateDecoration();
}, { element: host, maxFps: 60, essential: true });

// Element/route unmount:
stop();

const group = PDSMotionClock.trackAnimations(animations, { element: host });
group.pause();
group.seek(250);
group.resume();
group.cancel();
```

畫面外與隱藏分頁暫停可見更新；恢復時以新時間基準繼續，不追趕一長串過期幀。音訊／影片播放仍由原生媒體元素進行。被接管的 `Animation.playState` 內部通常是 paused，這是手動更新 timeline 的需要；請以 `group.state` 和 group 方法控制。

`trackAnimations(root)` 只捕捉呼叫當時的動畫；後續動畫需重新捕捉。只接管以毫秒為時間單位的動畫，不接管 ScrollTimeline／ViewTimeline 百分比時間軸。`dispose()` 保留當前停格；`cancel()` 清除動畫樣式回到基礎狀態。

## 5. 音訊與影片

```html
<script src="/pds/media-players.js"></script>
<pds-audio-player src="/media/recording.wav" label="語音標題" theme="light"></pds-audio-player>
<pds-video-player src="/media/archive.mp4" label="影片標題" theme="dark"></pds-video-player>
```

```js
player.setMedia(fileOrBlobOrURL, '媒體標題');
player.play();
player.pause();
player.jump(10);
player.setCaptions(vttFileOrURL, '字幕');
player.addEventListener('pds-media-state', event => console.log(event.detail));
player.addEventListener('pds-media-error', event => console.log(event.detail));
```

音訊波紋可直接播放／暫停，原生按鈕提供 Enter／Space 鍵盤操作；左右方向鍵跳轉。即時波形取自真實音訊，降動效改為靜止訊號但保留播放。32 MiB 以上的來源不進行整檔波形概覽解碼；原生播放及可用的即時分析仍保留。

影片播放中閒置約 1.6 秒隱藏控制列，滑鼠離開約 120ms 收起；移入、移動、觸控或鍵盤焦點會喚回。隱藏時首次觸控只顯示控制列。焦點在操作區內、暫停、結束、緩衝或錯誤時保持顯示。全螢幕與 PiP 依瀏覽器能力啟用。

跨來源音訊分析與字幕需要來源允許 CORS。內建 WAV 是合成華語測試音，並非卑南族語料；影片是抽象測試動畫。

## 6. 測試與效能驗收（測試命令限完整原始碼 ZIP）

```bash
node --test tests/*.test.cjs
python3 tests/test_assets.py
python3 tests/test_buttons.py

# 在已安裝 Playwright 及可執行 Chromium 的隔離測試機：
python3 tests/browser_regression.py
python3 tests/test_buttons.py --browser
python3 tests/media-players.test.py
python3 tests/svg-integration-browser.py
python3 tests/comparison-browser.py
npm run test:types
```

可用 `PDS_CHROMIUM` 指向測試機既有 Chromium。套件測試不會自行下載瀏覽器、修改主專案或部署網站。Python 結構測試需要 lxml；瀏覽器測試需要 Playwright。

```js
const sample = await PDSMotionClock.measure(5000);
// sample.rafCallbackFps         瀏覽器 rAF 回呼頻率
// sample.schedulerUpdateFps     共用排程更新頻率
// sample.p95UpdateIntervalMs    排程更新間隔 p95
// sample.schedulerCost.p95Ms    排程及訂閱回呼成本 p95
// sample.longTasks             支援時才有資料
```

**55–65 FPS 是目標區間，尚未取得此版本的真實繪製 FPS。** JavaScript 回呼頻率、排程更新頻率、影片編碼 FPS、螢幕呈現幀率是不同指標。頁內量測前請播放待測元件，並記錄場景、裝置、主題、視窗尺寸及降動效狀態；實際繪製及 jank 另以瀏覽器 Performance trace／實機驗收。

最低驗收矩陣：light/dark × 320/360/390/768/1024/1440px；鍵盤焦點、200% 文字縮放、觸控喚回控制、降低動效、背景恢復與長時間卸載重掛。本輪 108 組版面檢查與選定鍵盤、觸控模擬、降動效、重掛案例已通過；200% 文字、報讀軟體、實體裝置及跨瀏覽器仍待驗收。

## 7. 版本及交付邊界

元件庫包含 250 個 SVG、175 個 UI、32 款動效、2 個播放器，共 459 個獨立展示項目。主題／動畫／單色變體不重複算成新增元件。3D 表現沿用 SVG 2.5D 的向量圖層、漸層與側面陰影；服飾類不納入，文化素材維持待驗收。

歷史 V2.3 以 V2.2 為基線；本次 V2.6 以 V2.5 為基線，在隔離目錄修改，未使用 VPS、變更正式服務或提交遠端程式 PR。

## API 依據

- [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [MDN Animation.currentTime](https://developer.mozilla.org/en-US/docs/Web/API/Animation/currentTime)
- [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)

## V2.4 共用 UI 升級

保留 `mountComponent()`、`mountMotion()`、`mountSVG()` 契約。卡片 SVG 局部圖層由共用模板輸出；無文件全域 ID、內嵌點陣或文字遮罩。浮層採原生 dialog 語意、共用時脈動畫及退出保底清理，確認值在操作時寫入，視窗退出後恢復焦點。卸載應仍呼叫 `dispose()`。不需另掛載第二套播放器或動效管理。


## V2.5 媒體業務元件

載入 `pds.css`，依序載入 `pds-motion-clock.js`、`media-players.js`、`pds-playback.js`；如需其他通用 UI，再載入 `pds-components.js`、`pds-motion.js`、`pds-integrate.js`。不用載入展示資料，也不用新建播放引擎。

```js
// authorizedEntries 為 MAIN 已依權限／公開狀態取得的資料；不得傳入未授權錄音。
// 每筆格式：{ id, title, subtitle, src: URL 或 Blob, start: 秒數（影片章節） }
const sequence = window.PDSPlayback.mount(host, authorizedEntries, {
  layout: 'sentence', title: '逐句學習', continuous: false, preloadNext: false
});
// 使用者選取列後直接點擊音紋；應用層可用 select 控制選取。
// await sequence.select(authorizedEntries[0].id);
// host 應穩定存在於 app shell，才可跨頁延續同一播放節點。
// 離開不再需要的區域：sequence.remove();
```

`layout` 可為 `sentence`、`word`、`tracks`、`queue`、`album`、`mini`、`chapters`；`chapters` 使用影片播放器及 `start` 跳轉。`setItems()` 會重置目前選取與媒體；`move(id, -1 | 1)` 不會重置目前播放。`setContinuous` 與 `setRepeat` 互斥，`setExpanded` 控制迷你播放器，`reload()` 重新載入目前項目但不自動播放。卸載請移除元件；如呼叫 `dispose()`，亦應將已處置的節點移除後再重新掛載。事件 `pds-sequence-selection`、`pds-sequence-state`、`pds-sequence-order` 可供應用層同步畫面狀態。型別見 `types/playback.d.ts`。

預載必須明確 `preloadNext: true`，只在連播及播放時取同源 HTTP(S) 的下一個音訊、最多 2 MiB，省流量、慢速網路與背景不執行；暫停、切換或卸載取消。V2.8.1 RC1 已以本機 HTTP + Chromium 合成音訊驗證：只接受完整 HTTP 200 音訊型別（audio/*、application/ogg），不追隨轉址、不預載 no-store、部分回應或超限資料；10 秒取消、原始 URL 回退。預載暫存只在目前選取版本內有效；正式 API/CDN 尚未驗收。跨域 CDN、授權 URL 更新、Range/串流、斷線恢復與真實 API 由正式整合測試補驗。資料 `src: null` 不可播放。示範使用合成華語與抽象影片，禁止當正式語料。實際跨路由及應用層資料未接入。

## V2.6 地圖／社群受控介面

依序載入既有 `pds.css`、`pds-motion-clock.js`、`pds-components.js`（全庫整合仍使用原載入順序）。`PDSBusiness` 是新增的獨立介面掛載入口；型別宣告見 `types/business.d.ts`。獨立使用時應以既有主題 scope 包覆；不要為此建立第二套地圖、社群後端或 API Client。

```js
// points / clusters 由既有地圖引擎投影取得；x/y 為畫面百分比，非經緯度。
const map = PDSBusiness.mountMap(host, {
  state: { points: authorizedProjectedPoints, clusters: projectedClusters, selectedId: null },
  onAction: action => dispatchMapAction(action)
});
// 應用層決定真正選取、聚合或地圖狀態，再回填。
map.update({ points: projectedPointsAfterMove, clusters: projectedClustersAfterMove, selectedId });
// 依既有應用層處理請求與授權，未成功不更新正式回應數。
const reactions = PDSBusiness.mountReaction(reactionHost, {
  state: {selected: null, counts: {}}, onAction: dispatchReactionAction
});
const comments = PDSBusiness.mountComment(commentHost, {onAction: dispatchCommentAction});
// 成功或失敗須以既有 API 結果呼叫 update；失敗不要 clearDraft。
// comments.update({entries: authorizedComments, pending: false, clearDraft: true});
// comments.update({pending: false, message: '送出失敗，可重試'});
const story = PDSBusiness.mountStory(storyHost, {stories: authorizedTextStories, onAction: dispatchStoryAction});
// 路由／元件卸載：map.dispose(); reactions.dispose(); comments.dispose(); story.dispose();
```

以上識別名稱為應用層提供的變數與回呼，不是額外服務或已接線的正式 API。`demo:true` 僅供本機圖鑑操作。真實地圖的投影、圖層識別映射、視窗同步、圖磚、定位權限、聚合及地理座標精度由 MAIN 既有地圖服務處理。真實貼文、身份、權限、資料回填、圖片／影片限時動態及錯誤回復須使用既有業務契約。本輪未測試正式 API、報讀軟體或實體裝置。

測試：`npm run test:business`（完整原始碼 ZIP；需要本機 Chromium 與 Playwright）。

## V2.7 接線契約（獨立元件庫內部契約，非正式 OpenAPI）

依既有載入順序載入 `pds-motion-clock.js`、`pds-components.js` 及 `pds.css`。在已連接 DOM 的 host 使用：

```js
const ui = PDSCMS.mountTable(host, {rows, pageSize: 20, onAction(request) {
  // MAIN 以既有 API Client 發送 request.action 與 records (id, revision)。
  // 由呼叫端處理成功、錯誤、逾時及取消，並以原 requestId 回覆。
}});
ui.resolve({requestId, ok: true, rows: authoritativeRows});
ui.update({rows: refreshedRows, message: '已重新整理'});
ui.dispose();
```

`mountReview(host,{rows,layout:'review'|'flow',onAction})` 共用 request/resolve 契約。正式模式 `demo` 預設 false；資料須由呼叫端提供，每筆 `allowedActions` 未提供即不授權任何寫入。操作包含 `submit`, `approve`, `return`, `publish`, `archive`。示範只有本機資料，沒有網路寫入。`requestId` 為 UI 實例協調標記，不是伺服器冪等鍵；應用層須依正式契約產生冪等鍵、驗證版本、角色、文化審核與發布權限。請求期間保留原資料；只接受匹配目前請求的回覆，獨立 `update` 新資料後舊回覆不覆寫；失敗保留選取及理由。呼叫端須明確回覆失敗以解除 pending。列表的搜尋、排序、分頁及跨頁選取限呼叫端提供的資料集，並非全資料庫搜尋或全量批次操作。部分成功須由 MAIN 按實際逐筆結果更新；目前套件僅有整批 ok 與權威資料替換介面。

### V2.10 RC1 CMS 複合篩選

`mountTable` 新增可選 `statusFilter`（all 或 CMSStatus）。`getState()` 增加 statusFilter、filteredCount、hiddenSelected、sortKey、sortDirection；原 CMSAction requestId/action/records/reason 與 resolve 介面不變。名稱與狀態篩選僅限呼叫端提供的 rows，非伺服器全量搜尋。跨頁選取保留，但篩選外選取存在時不可封存，必須清除篩選外選取或恢復篩選；資料的版本、狀態、名稱、數值、可用動作變更時重新選取。受控模式無有效 revision 不送出動作。確認預覽最多列五筆名稱及其餘數量，呼叫端仍須驗證全部 ID/版本、RBAC、冪等及權威回覆。DOM 僅保存目前頁面，不表示完整資料虛擬化。

`PDSCMS.mountState(host,{state:{status:'loading'|'empty'|'error'|'data'},onAction})`；重試／查看內容事件為 `state-retry`／`state-explore`，呼叫端以 `update` 寫入新狀態。無權威結果時不自行改成 data。型別見 `types/cms.d.ts`。所有 mount 均可 `dispose()`。

此套件沒有正式帳號、RBAC 寫入、審核後端、資料庫或真實發布接線。正式規劃尚需模組篩選、伺服器分頁、審核分權、文化／授權治理、版本管理及批次逐筆結果，不能以本機狀態流代替正式驗收。

## V2.8 通訊與跟讀 adapter

載入既有 `pds-motion-clock.js`、`media-players.js`、`pds-playback.js`、`pds-components.js`、`pds.css`，於已連接 DOM 的 host 呼叫 `PDSCommunication.mountPractice(host,{reference:{src,cues}})`；`cues` 是由應用層核實的秒數區間及文字。`getRecording()` 只取本機 Blob；`clear()` 與 `dispose()` 負責清除。安全來源由應用層指定；正式版須在 HTTPS 安全環境驗證麥克風授權。沒有 STT 或語音自動上傳。

`mountConversation(host,{state,onAction})` 發出 conversation-select，呼叫端回填 selectedId。`mountAttachment(host)` 提供 File[] 及 clear。`mountChat(host,{conversationId,canSend,state,onAction})` 發出 message-send（requestId、conversationId、body、files）；`resolve({requestId,ok,rows,message})` 僅匹配當前請求。應用層新推送資料優先；失敗保留草稿、附件。切換有草稿的會話需先明確 discardDraft。`mountNotifications(host,{canMark,state,onAction})` 發出 notification-read；以同一 requestId 與權威 rows 確認，失敗不改已讀。未給寫入權限預設拒絕。每個實例使用 `dispose()`。本契約僅獨立前端 adapter，不等於正式 API／RBAC；MAIN 負責 API 冪等、授權、附件掃描與大小驗證、串流傳輸及資料保存。

## V2.12 逐筆回覆（候選 UI 契約）

既有 `mountTable` 可接收以下完整批次收據（範例為呼叫端已確認的結果，不代表任何真實服務）：

```js
table.resolve({
  requestId: request.requestId,
  ok: false,
  outcomes: [
    {id: 'a', revision: 'v1', status: 'succeeded'},
    {id: 'b', revision: 'v2', status: 'failed', message: '暫時失敗'},
    {id: 'c', revision: 'v3', status: 'conflict', message: '請重新讀取'}
  ],
  rows: authoritativeRows
});
```

每筆必須對應原請求 ID 及版本且恰好一次，否則回傳 false 並維持 pending。成功/衝突原版本不可重送；新權威版本允許重新選取；失敗且資料未變者維持選取。既有 `{requestId,ok,rows,message}` 舊式回覆保留。提供 outcomes 時，逐筆結果優先於 ok；不得提供推測結果。若呼叫端在請求期間已更新資料，較晚的回覆 rows 不覆蓋最新資料。逐筆結果僅適用 table，review 繼續使用單筆回覆。請依正式 MAIN 契約完成 API 介接、權限與伺服器分頁，詳見 V2.12-HANDOFF.md。

## V2.13 RC1：CMS 受控伺服器分頁

原本 `PDSCMS.mountTable(host, {rows})` 仍相容；只有提供 `onPageRequest` 時才啟用遠端模式。應用層負責實際網路和查詢取消，元件不執行 fetch。

```ts
let handle: CMSPagedHandle;
let controller: AbortController | undefined;
handle = PDSCMS.mountTable(host, {
  pageSize: 20,
  onPageRequest: async request => {
    controller?.abort();
    const current = controller = new AbortController();
    try {
      // 以 MAIN 已核准 API Client 實作，此處不是正式端點。
      const { rows, total } = await readAuthoritativePage(request, current.signal);
      handle.resolvePage({ requestId: request.requestId, ok: true, rows, total });
    } catch {
      if (!current.signal.aborted) handle.resolvePage({
        requestId: request.requestId, ok: false, message: '載入失敗，請再試一次'
      });
    }
  },
  onAction: request => submitThroughExistingCMS(request)
});
// 卸載時 controller?.abort(); handle.dispose();
```

`readAuthoritativePage` 與 `submitThroughExistingCMS` 為應用層示意名稱，非元件庫已實作的 API。正式結果必須由應用層依既有版本及 RBAC 取得。頁碼從 0 開始、`total` 為整個篩選結果，`rows` 必須完整符合該頁。成功收據後呼叫 `handle.requestPage()` 重新查詢；純失敗可依收據重試。沒有可驗證結果時不使用預設筆數。詳見 V2.13-HANDOFF.md。

### V2.18 共用內容卡片

使用 PDSComponents.mountCard(host, options) 領用六種受控卡片外觀。共享 cardFrame()、edgeCorner()、pds.css 與既有生命週期；應用層提供 media slot 的已授權 DOM、真實資料、操作與權限。正式路由不應綁整卡假動作，也不以示範配色判定文化身分。完整受控契約與卸載方式見 [SHARED-COMPONENTS.md](SHARED-COMPONENTS.md)，索引依 kind:id 領用。

### V2.23 受控多選
沿用既有 multi-select ID；新產品領用 `PDSComponents.mountMultiSelect`，參考 SHARED-COMPONENTS.md、types/shared-tabs.d.ts 及 component-registry.json。正式 API 與 RBAC 契約不變。

### V2.24 受控民用日期與區間
沿用 date/date-range ID；領用 PDSComponents.mountDateField，原 PDS 月曆示範保留。見 SHARED-COMPONENTS.md、types/shared-tabs.d.ts、component-registry.json。正式 API 不變。
