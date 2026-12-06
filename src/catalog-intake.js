/* Offline interactive intake index; no fetch, no product API. */
function initialiseIntake(){
  const root=$('intake-panel'), search=$('intake-search'), kind=$('intake-kind'), state=$('intake-status'), list=$('intake-list'), selected=$('intake-selected'), status=$('intake-result');
  if(!root)return;
  const labels={svg:'SVG',ui:'UI',motion:'動效',media:'播放器',pai:'PAI'};
  const statusLabels={'concept-needs-cultural-review':'文化待核定','website-design-concept':'網站設計概念','design-concept':'設計概念','local-ui-example':'本機 UI 示範','local-motion-example':'動效原型','local-player-example':'播放器示範','controlled-presentation-adapter':'受控呈現 adapter'};
  let page=0, current=null, filtered=[], pageSize=12;
  for(const value of Object.keys(labels)){const o=new Option(labels[value],value);kind.add(o);}
  for(const value of new Set(registry.entries.map(e=>e.status))){state.add(new Option(statusLabels[value]||value,value));}
  function render(){
    const q=search.value.trim().toLocaleLowerCase();
    filtered=registry.entries.filter(e=>(!kind.value||e.kind===kind.value)&&(!state.value||e.status===state.value)&&(!q||[e.id,e.name,e.term,e.category,e.status,statusLabels[e.status]].join(' ').toLocaleLowerCase().includes(q)));
    const total=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,total-1);
    if(current&&!filtered.includes(current)){current=null;selected.hidden=true;}
    status.textContent=filtered.length+' 項 · 第 '+(page+1)+' / '+total+' 頁';
    $('intake-prev').disabled=page===0;$('intake-next').disabled=page+1>=total;
    $('intake-export').disabled=filtered.length===0;
    list.replaceChildren();
    for(const e of filtered.slice(page*pageSize,(page+1)*pageSize)){
      const b=document.createElement('button');b.type='button';b.className='intake-row';b.dataset.intakeId=e.id;b.dataset.intakeKey=e.key;
      b.setAttribute('aria-pressed',String(current===e));
      const title=document.createElement('strong');title.textContent=e.name;
      const meta=document.createElement('small');meta.textContent=labels[e.kind]+' · '+e.id+' · '+(statusLabels[e.status]||e.status);
      b.append(title,meta);b.onclick=()=>{current=e;show();for(const row of list.children)row.setAttribute('aria-pressed',String(row.dataset.intakeKey===e.key));};
      list.append(b);
    }
    if(!filtered.length){const p=document.createElement('p');p.textContent='沒有符合的元件。';list.append(p);}
  }
  function show(){
    if(!current)return;
    selected.hidden=false;
    $('intake-name').textContent=current.name+' · '+current.id;
    $('intake-note').textContent=(statusLabels[current.status]||current.status)+'｜'+current.note+(current.reuse?'｜共用 '+current.reuse.family+' 家族：'+current.reuse.variant+' / '+(current.reuse.entrypoint||'共用示範模板；正式語意需另核對'):'');
    $('intake-recipe').textContent=current.recipe;
    $('intake-paths').textContent=Object.entries(current.paths).map(([key,value])=>key+': '+value).join('\n');
  }
  const resetPage=()=>{page=0;render();};
  search.addEventListener('input',resetPage);kind.addEventListener('change',resetPage);state.addEventListener('change',resetPage);
  $('intake-prev').onclick=()=>{page--;render();};$('intake-next').onclick=()=>{page++;render();};
  $('intake-reset').onclick=()=>{search.value='';kind.value='';state.value='';current=null;selected.hidden=true;resetPage();search.focus();};
  $('intake-copy').onclick=()=>current&&copy(current.recipe);
  $('intake-export').onclick=()=>dl(JSON.stringify({...registry,exportScope:"filtered",entries:filtered,filteredCount:filtered.length},null,2),'PDS-CDEL-'+catalogVersion+'-intake.json','application/json');
  $('intake-preview').onclick=()=>{
    if(!current)return;
    const e=current;
    if(e.kind==='pai'){location.href=e.paths.preview;return;}
    if(e.kind==='media'){selectSection('media');$('media').scrollIntoView({block:'start',behavior:'instant'});return;}
    detail(e.id,e.kind);
  };
  render();
}

function initialiseSharedTabs(){
  const section=$('shared-tabs-preview'),host=$('shared-tabs-host'),variant=$('shared-tabs-variant');
  if(!section)return;
  const entries=[{id:'culture',label:'文化'},{id:'language',label:'語言'},{id:'archive',label:'影音'},{id:'disabled',label:'停用',disabled:true}];
  let selectedId='culture',handle=null;
  const renderContent=()=>{if(!handle)return;handle.panel.textContent='目前由應用層提供內容：'+entries.find(x=>x.id===selectedId).label;$('shared-tabs-state').textContent='selectedId: '+selectedId;};
  const select=id=>{if(!handle?.setSelected(id))return;selectedId=id;renderContent();};
  const mount=()=>{handle?.dispose();handle=PDSComponents.mountTabs(host,{items:entries,selectedId,variant:variant.value,onSelect:select});renderContent();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{handle?.dispose();handle=null;}});
  variant.addEventListener('change',()=>{if(section.open)mount();});
  $('shared-tabs-external').onclick=()=>select('language');
  addEventListener('pagehide',()=>{handle?.dispose();handle=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedButtons(){
  const section=$('shared-button-preview'),host=$('shared-button-host');
  if(!section)return;
  const variant=$('shared-button-variant'),busy=$('shared-button-busy'),disabled=$('shared-button-disabled'),toggle=$('shared-button-pressed'),status=$('shared-button-state');
  let h=null,count=0;
  const update=()=>{if(h)h.setState({busy:busy.checked,disabled:disabled.checked,pressed:toggle.checked});};
  const mount=()=>{h?.dispose();h=PDSComponents.mountButton(host,{label:variant.value==='square'?'搜尋':'執行示範操作',variant:variant.value,...(variant.value==='square'?{icon:'search'}:{}),busy:busy.checked,disabled:disabled.checked,pressed:toggle.checked,onAction:()=>{count++;status.textContent='操作意圖 '+count+' 次（未執行正式寫入）';}});};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  variant.addEventListener('change',()=>{if(section.open)mount();});
  for(const input of [busy,disabled,toggle])input.addEventListener('change',update);
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedInputs(){
  const section=$('shared-input-preview'),host=$('shared-input-host');
  if(!section)return;
  const variant=$('shared-input-variant'),disabled=$('shared-input-disabled'),readOnly=$('shared-input-readonly'),error=$('shared-input-error'),status=$('shared-input-state');
  let h=null,value='';
  const report=()=>{status.textContent='目前字數：'+value.length;};
  const update=()=>h?.setState({disabled:disabled.checked,readOnly:readOnly.checked,error:error.checked?'示範驗證錯誤，請檢查內容':''});
  const mount=()=>{
    h?.dispose();
    if(variant.value!=='textarea')value=value.replace(/[\r\n]/g,' ');
    h=PDSComponents.mountInput(host,{label:'示範欄位',variant:variant.value,value,maxLength:120,hint:'上限 120 個 UTF-16 字元',placeholder:'輸入文字或卑南語',onChange(next){value=next;h.setState({value});report();}});
    update();report();
  };
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  variant.addEventListener('change',()=>{if(section.open)mount();});
  for(const x of [disabled,readOnly,error])x.addEventListener('change',update);
  $('shared-input-clear').onclick=()=>{value='';h?.setState({value});report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedCards(){
  const section=$('shared-card-preview'),host=$('shared-card-host');
  if(!section)return;
  const variant=$('shared-card-variant'),busy=$('shared-card-busy'),disabled=$('shared-card-disabled'),status=$('shared-card-state');
  let h=null,count=0;
  const update=()=>h?.setState({busy:busy.checked,disabled:disabled.checked});
  const mount=()=>{
    h?.dispose();h=PDSComponents.mountCard(host,{variant:variant.value,title:'文化平台 · 示範卡片',description:'資料、授權與導航由應用層控制。',actionLabel:'查看內容',busy:busy.checked,disabled:disabled.checked,onAction(){status.textContent='操作意圖 '+(++count)+' 次（本機）';}});
    const caption=document.createElement('span');caption.textContent='PDS · '+variant.value;h.media.append(caption);
  };
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  variant.addEventListener('change',()=>{if(section.open)mount();});
  for(const x of [busy,disabled])x.addEventListener('change',update);
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedSelections(){
  const section=$('shared-selection-preview'),host=$('shared-selection-host');
  if(!section)return;
  const variant=$('shared-selection-variant'),disabled=$('shared-selection-disabled'),reject=$('shared-selection-reject'),status=$('shared-selection-state');
  let h=null,checked=false;
  const report=()=>{status.textContent='目前：'+(checked?'已啟用':'未啟用');};
  const mount=()=>{h?.dispose();h=PDSComponents.mountSelection(host,{label:'示範通知設定',variant:variant.value,checked,disabled:disabled.checked,onChange(next){if(!reject.checked){checked=next;h.setState({checked});report();}}});report();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  variant.addEventListener('change',()=>{if(section.open)mount();});
  disabled.addEventListener('change',()=>h?.setState({disabled:disabled.checked}));
  $('shared-selection-reset').onclick=()=>{checked=false;h?.setState({checked});report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedRadio(){
  const section=$('shared-radio-preview'),host=$('shared-radio-host');
  if(!section)return;
  const disabled=$('shared-radio-disabled'),reject=$('shared-radio-reject'),status=$('shared-radio-state');
  const items=[{id:'all',label:'全部'},{id:'public',label:'公開'},{id:'favorites',label:'已收藏'},{id:'unavailable',label:'無權限',disabled:true}];
  let h=null,selectedId='all';
  const report=()=>{status.textContent='目前：'+(items.find(x=>x.id===selectedId)?.label??'未選取');};
  const mount=()=>{h?.dispose();h=PDSComponents.mountRadioGroup(host,{label:'顯示範圍',items,selectedId,disabled:disabled.checked,onChange(id){if(!reject.checked){selectedId=id;h.setState({selectedId});report();}}});report();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  disabled.addEventListener('change',()=>h?.setState({disabled:disabled.checked}));
  $('shared-radio-reset').onclick=()=>{selectedId='all';h?.setState({selectedId});report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedSelect(){
  const section=$('shared-select-preview'),host=$('shared-select-host');
  if(!section)return;
  const disabled=$('shared-select-disabled'),reject=$('shared-select-reject'),required=$('shared-select-required'),status=$('shared-select-state');
  const items=[{id:'all',label:'全部'},{id:'public',label:'公開'},{id:'unavailable',label:'無權限',disabled:true}];
  let h=null,selectedId=null;
  const report=()=>{status.textContent='目前：'+(items.find(x=>x.id===selectedId)?.label??'未選取');};
  const mount=()=>{h?.dispose();h=PDSComponents.mountSelect(host,{label:'顯示範圍',items,selectedId,disabled:disabled.checked,required:required.checked,onChange(id){if(!reject.checked){selectedId=id;h.setState({selectedId});report();}}});report();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  disabled.addEventListener('change',()=>h?.setState({disabled:disabled.checked}));
  required.addEventListener('change',()=>h?.setState({required:required.checked}));
  $('shared-select-reset').onclick=()=>{selectedId=null;h?.setState({selectedId});report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedMultiSelect(){
  const section=$('shared-multi-preview'),host=$('shared-multi-host');
  if(!section)return;
  const disabled=$('shared-multi-disabled'),reject=$('shared-multi-reject'),status=$('shared-multi-state');
  const items=[{id:'culture',label:'文化'},{id:'media',label:'影音'},{id:'locked',label:'無權限',disabled:true}];
  let h=null,selectedIds=[];
  const report=()=>{status.textContent='目前：'+(items.filter(x=>selectedIds.includes(x.id)).map(x=>x.label).join('、')||'未選取');};
  const mount=()=>{h?.dispose();h=PDSComponents.mountMultiSelect(host,{label:'分類',items,selectedIds,disabled:disabled.checked,onChange(ids){if(!reject.checked){selectedIds=ids;h.setState({selectedIds});report();}}});report();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  disabled.addEventListener('change',()=>h?.setState({disabled:disabled.checked}));
  $('shared-multi-reset').onclick=()=>{selectedIds=[];h?.setState({selectedIds});report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}

function initialiseSharedDate(){
  const section=$('shared-date-preview'),host=$('shared-date-host');
  if(!section)return;
  let h=null,value={start:'2026-12-06',end:'2026-12-10'};
  const report=()=>{$('shared-date-state').textContent='目前：'+(value.start||'未設定')+' 至 '+(value.end||'未設定');};
  const mount=()=>{h?.dispose();h=PDSComponents.mountDateField(host,{variant:'range',label:'活動日期',...value,min:'2026-01-01',max:'2027-12-31',disabled:$('shared-date-disabled').checked,onChange(next){if(!$('shared-date-reject').checked){value=next;h.setState(value);report();}}});report();};
  section.addEventListener('toggle',()=>{if(section.open)mount();else{h?.dispose();h=null;}});
  $('shared-date-disabled').addEventListener('change',()=>h?.setState({disabled:$('shared-date-disabled').checked}));
  $('shared-date-reset').onclick=()=>{value={start:'',end:''};h?.setState(value);report();};
  addEventListener('pagehide',()=>{h?.dispose();h=null;});
  addEventListener('pageshow',e=>{if(e.persisted&&section.open)mount();});
}
