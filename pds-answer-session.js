/* Controlled PAI session view; no persistence, transport, authorization or accounting. */
(function(global){
 'use strict';
 const mounted=new WeakMap(), MAX_TURNS=30,MAX_SOURCES=20,MAX_PROMPT=2000,MAX_ANSWER=60000,MAX_HISTORY=600000;
 let serial=0;
 const id=()=>global.crypto?.randomUUID?.()||('pds-session-'+Date.now()+'-'+(++serial));
 const str=(x,max)=>typeof x==='string'&&x.length<=max&&x.trim().length>0;
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 const feedbackValue=x=>x===null||x==='helpful'||x==='unhelpful';
 const source=s=>s&&str(s.id,200)&&str(s.title,500)&&str(s.version,200);
 const elem=(d,tag,cls,text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const copySource=s=>({id:s.id,title:s.title,version:s.version});
 function validate(snapshot){
  if(!snapshot||!integer(snapshot.revision)||!['allowed','limited','unavailable'].includes(snapshot.generation)||!Array.isArray(snapshot.turns)||snapshot.turns.length>MAX_TURNS||!Array.isArray(snapshot.suggestions)||snapshot.suggestions.length>8)return null;
  if(snapshot.remainingTurns!==null&&!integer(snapshot.remainingTurns))return null;
  if(snapshot.generation==='allowed'&&snapshot.remainingTurns===0)return null;
  if(![...snapshot.suggestions].every(s=>str(s,MAX_PROMPT))||new Set(snapshot.suggestions).size!==snapshot.suggestions.length)return null;
  const ids=new Set(),requests=new Set();let length=0;
  const turns=[];
  for(const t of snapshot.turns){
   if(!t||!str(t.id,200)||ids.has(t.id)||!str(t.version,200)||!str(t.prompt,MAX_PROMPT)||!str(t.answer,MAX_ANSWER)||!Array.isArray(t.sources)||!t.sources.length||t.sources.length>MAX_SOURCES||![...t.sources].every(source)||new Set(t.sources.map(s=>s.id)).size!==t.sources.length||typeof t.canFeedback!=='boolean'||!feedbackValue(t.feedback))return null;
   if(t.requestId!==undefined&&t.requestId!==null&&(!str(t.requestId,200)||requests.has(t.requestId)))return null;
   ids.add(t.id);if(t.requestId)requests.add(t.requestId);length+=t.prompt.length+t.answer.length;if(length>MAX_HISTORY)return null;
   turns.push({id:t.id,version:t.version,prompt:t.prompt,answer:t.answer,sources:t.sources.map(copySource),feedback:t.feedback,canFeedback:t.canFeedback,requestId:t.requestId||null});
  }
  return {revision:snapshot.revision,generation:snapshot.generation,remainingTurns:snapshot.remainingTurns,suggestions:[...snapshot.suggestions],turns};
 }
 function mount(host,options={}){
  if(!host||host.nodeType!==1||!global.PDSAnswer)throw new TypeError('A mount element and PDSAnswer are required');
  mounted.get(host)?.dispose();
  const d=host.ownerDocument,root=elem(d,'section','pds-answer-session');
  root.setAttribute('aria-label','文化問答會話');
  const quota=elem(d,'p','pds-session-quota');quota.setAttribute('role','status');quota.setAttribute('aria-atomic','true');
  const history=elem(d,'section','pds-session-history');history.setAttribute('aria-label','已核驗歷史回答');
  const suggestionTitle=elem(d,'h3','','建議問題'),suggestions=elem(d,'div','pds-session-suggestions');suggestions.setAttribute('role','group');suggestions.setAttribute('aria-label','建議問題');
  const feedbackStatus=elem(d,'p','pds-session-feedback-status');feedbackStatus.setAttribute('role','status');feedbackStatus.tabIndex=-1;
  const turnHost=elem(d,'div','pds-session-current');
  root.append(quota,history,feedbackStatus,suggestionTitle,suggestions,turnHost);host.append(root);
  let alive=true,transition=false,context=null,snapshot=null,pendingFeedback=null,awaitingFeedback=null,latestRequest=null,feedbackMessage='';
  const hasRequest=typeof options.onRequest==='function',hasSource=typeof options.onSource==='function',hasFeedback=typeof options.onFeedback==='function';
  const button=(title,cls='secondary')=>{const n=elem(d,'button','u-btn '+cls,title);n.type='button';return n};
  const scope=()=>context&&{scopeToken:context.token,contextId:context.id};
  const matches=token=>alive&&!transition&&context?.token===token&&!!context;
  const generation=()=>!!snapshot&&snapshot.generation==='allowed'&&hasRequest;
  const promise=(fn,arg,onError=()=>{})=>{try{Promise.resolve(fn(arg)).catch(onError)}catch{onError()}};
  function setStatus(n,text){if(n.textContent!==text)n.textContent=text}
  function cancelFeedback(){
   const previous=pendingFeedback;pendingFeedback=null;awaitingFeedback=null;
   if(previous)previous.controller.abort('scope-or-snapshot-changed');
  }
  function maybeReconcile(){
   if(!latestRequest||!snapshot)return;
   const state=answer.getState();
   if(state.phase!=='streaming'&&snapshot.turns.some(t=>t.requestId===latestRequest.id)){
    if(state.phase==='complete')answer.reset();latestRequest=null;
   }
  }
  function render(){
   if(!alive)return;
   const state=answer.getState(),running=state.phase==='streaming',waitingForHistory=state.phase==='complete'&&!!latestRequest&&!snapshot?.turns.some(t=>t.requestId===latestRequest.id);
   if(state.submissionBlocked!==waitingForHistory)answer.setSubmissionBlocked(waitingForHistory);
   const msg=!context?'尚未選取會話；不顯示任何歷史。':!snapshot?'等待應用層核驗會話與配額。':snapshot.generation==='limited'?'生成配額已受限；可使用站內搜尋。':snapshot.generation==='unavailable'?'目前生成服務不可用；可使用站內搜尋。':'會話已載入。';
   const balance=snapshot&&snapshot.remainingTurns!==null?' 剩餘提問次數：'+snapshot.remainingTurns+'。':'';
   setStatus(quota,msg+balance+(waitingForHistory?' 回答已完成，等待會話資料確認後才能繼續提問。':''));
   setStatus(feedbackStatus,feedbackMessage);
   // Preserve focus identity across authoritative refreshes, but never carry it to another context.
   const focus=d.activeElement,focusKey=root.contains(focus)?focus.dataset?.sessionFocus:null;
   const previousIds=new Set([...history.children].map(n=>n.dataset.turnId));const newTurns=[];
   history.replaceChildren();suggestions.replaceChildren();
   for(const t of snapshot?.turns||[]){
    if(running&&t.requestId&&t.requestId===latestRequest?.id)continue;
    const article=elem(d,'article','pds-session-turn');article.dataset.turnId=t.id;if(!previousIds.has(t.id))newTurns.push(article);
    const question=elem(d,'p','pds-session-question',t.prompt);question.setAttribute('aria-label','提問');
    const response=elem(d,'p','pds-session-response',t.answer);response.setAttribute('aria-label','已核驗回答');
    const list=elem(d,'ul','pds-session-sources');
    for(const s of t.sources){
     const li=elem(d,'li'),title=hasSource?button(s.title):elem(d,'span','',s.title);
     if(hasSource){
      title.dataset.sessionFocus=JSON.stringify(['source',t.id,s.id]);
      title.addEventListener('click',()=>{if(!alive||transition||!snapshot?.turns.includes(t)||!context)return;promise(options.onSource,{...scope(),turnId:t.id,turnVersion:t.version,source:copySource(s)})});
     }
     li.append(title,elem(d,'small','','版本：'+s.version));list.append(li);
    }
    const controls=elem(d,'div','pds-session-feedback');controls.setAttribute('role','group');controls.setAttribute('aria-label','回答回饋');
    for(const [value,title] of [['helpful','有幫助'],['unhelpful','需要改善']]){
     const b=button(title);b.dataset.sessionFocus=JSON.stringify(['feedback',t.id,value]);b.setAttribute('aria-pressed',String(t.feedback===value));b.disabled=!hasFeedback||!t.canFeedback||!!pendingFeedback||!!awaitingFeedback;
     b.addEventListener('click',()=>requestFeedback(t,value));controls.append(b);
    }
    controls.hidden=!hasFeedback||!t.canFeedback;
    article.append(question,response,elem(d,'h4','','來源'),list,controls);history.append(article);
   }
   history.hidden=history.children.length===0;if(previousIds.size&&newTurns.length)newTurns.at(-1).dataset.sessionEnter='true';
   for(const [i,q] of (snapshot?.suggestions||[]).entries()){
    const token=context?.token,revision=snapshot.revision,b=button(q);b.dataset.sessionFocus=JSON.stringify(['suggestion',i,q]);b.disabled=running||waitingForHistory;
    b.addEventListener('click',()=>{if(matches(token)&&snapshot?.revision===revision&&!answer.getState().requestId&&!answer.getState().submissionBlocked)answer.setDraft(q)});
    suggestions.append(b);
   }
   suggestionTitle.hidden=suggestions.hidden=suggestions.children.length===0;
   if(focusKey&&focus&&!focus.isConnected){const next=[...root.querySelectorAll('[data-session-focus]')].find(x=>x.dataset.sessionFocus===focusKey&&!x.disabled);if(next)next.focus({preventScroll:true});else if(feedbackMessage)feedbackStatus.focus({preventScroll:true})}
  }
  function requestFeedback(t,value){
   if(!alive||transition||!context||!snapshot?.turns.includes(t)||!t.canFeedback||!hasFeedback||pendingFeedback||awaitingFeedback||t.feedback===value)return false;
   const request={...scope(),requestId:id(),turnId:t.id,turnVersion:t.version,value,revision:snapshot.revision},controller=new AbortController();
   pendingFeedback={...request,controller};feedbackMessage='等待回饋服務確認。';render();
   promise(options.onFeedback,{...request,signal:controller.signal},()=>resolveFeedback({...request,ok:false}));
   return request.requestId;
  }
  function resolveFeedback(receipt){
   const p=pendingFeedback;
   if(!receipt||!p||!matches(receipt.scopeToken)||receipt.requestId!==p.requestId||receipt.turnId!==p.turnId||receipt.turnVersion!==p.turnVersion||typeof receipt.ok!=='boolean'||receipt.revision!==p.revision||snapshot?.revision!==p.revision)return false;
   pendingFeedback=null;
   if(receipt.ok){awaitingFeedback={turnId:p.turnId,value:p.value,version:p.turnVersion};feedbackMessage='已收到回覆；等待權威會話資料更新。'}
   else{feedbackMessage='未能確認回饋，請重新整理後再試。';awaitingFeedback={turnId:p.turnId,value:p.value,version:p.turnVersion}}
   render();return true;
  }
  const answer=global.PDSAnswer.mount(turnHost,{
   enabled:false,
   onRequest:r=>{
    if(!alive||transition||!context||!generation())throw Error('Session unavailable');
    latestRequest={id:r.requestId,...scope()};
    render();return options.onRequest({...r,...scope()});
   },
   onCancel:r=>{
    const previous=latestRequest;if(previous?.id!==r.requestId)return;
    // Retain immutable scope for cancellation, including a context being replaced.
    if(typeof options.onCancel==='function')promise(options.onCancel,{...r,scopeToken:previous.scopeToken,contextId:previous.contextId});
    queueMicrotask(()=>{if(alive&&!transition){maybeReconcile();render()}});
   },
   ...(typeof options.onSearch==='function'?{onSearch:q=>{if(alive&&!transition)return options.onSearch({query:q,...(scope()||{scopeToken:null,contextId:null})})}}:{}),
   ...(hasSource?{onSource:s=>{if(alive&&!transition&&context&&latestRequest&&answer.getState().phase==='complete')return options.onSource({...scope(),requestId:latestRequest.id,source:s})}}:{})
  });
  function replaceContext(next){
   if(!alive||transition)return false;
   if(next!==null&&!str(next,200))return false;
   transition=true;
   try{
    answer.setEnabled(false);if(!alive)return false;cancelFeedback();if(!alive)return false;context=next===null?null:{id:next,token:id()};snapshot=null;latestRequest=null;feedbackMessage='';
    // Explicit reset even if already disabled, to clear fallback drafts.
    answer.reset();render();return context?.token||true;
   }finally{transition=false}
  }
  function update(next){
   if(!next||!matches(next.scopeToken)||!integer(next.revision)||(snapshot&&next.revision<=snapshot.revision))return false;
   const clean=validate(next);if(!clean)return false;
   transition=true;
   try{
    cancelFeedback();
    if(!alive)return false;
    snapshot=clean;feedbackMessage='';
    if(answer.getState().enabled!==generation())answer.setEnabled(generation());
    if(!alive)return false;
    maybeReconcile();render();return true;
   }finally{transition=false}
  }
  function apply(event){
   if(!event||!matches(event.scopeToken)||!generation())return false;
   if(!answer.apply(event))return false;
   if(event.type!=='delta'){maybeReconcile();render()}
   return true;
  }
  const api={
   element:root,activate:contextId=>replaceContext(contextId),revoke:()=>replaceContext(null),update,apply,resolveFeedback,
   getState:()=>({scopeToken:context?.token||null,contextId:context?.id||null,revision:snapshot?.revision??null,generation:snapshot?.generation??null,remainingTurns:snapshot?.remainingTurns??null,historyCount:snapshot?.turns.length||0,pendingFeedback:pendingFeedback?.requestId||null,awaitingFeedback:!!awaitingFeedback,answer:answer.getState()}),
   dispose(){if(!alive)return;alive=false;transition=true;answer.dispose();cancelFeedback();context=null;snapshot=null;latestRequest=null;history.replaceChildren();suggestions.replaceChildren();root.remove();if(mounted.get(host)===api)mounted.delete(host)}
  };
  mounted.set(host,api);render();return api;
 }
 global.PDSAnswerSession=Object.freeze({mount});
})(window);
