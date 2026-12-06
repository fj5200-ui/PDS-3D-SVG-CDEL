/* PDS controlled answer presenter. Transport, authentication and rights checks belong to the host application. */
(function (global) {
 'use strict';
 const mounted=new WeakMap(), MAX_PROMPT=2000, MAX_TEXT=60000, MAX_SOURCES=20;
 let serial=0;
 const node=(d,tag,cls,text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const isText=(x,max)=>typeof x==='string'&&x.length<=max;
 const nonempty=(x,max)=>isText(x,max)&&x.trim().length>0;
 const validSource=s=>s&&nonempty(s.id,200)&&nonempty(s.title,500)&&nonempty(s.version,200);
 function mount(host,options={}){
  if(!host||host.nodeType!==1)throw new TypeError('A mount element is required');
  mounted.get(host)?.dispose();
  const d=host.ownerDocument,w=d.defaultView,root=node(d,'section','pds-answer'),heading=node(d,'h2','','文化問答'),notice=node(d,'p','pds-answer-note','回答以核驗來源為依據；串流內容為未完成草稿。');
  root.setAttribute('aria-label','文化問答回覆');
  const form=node(d,'form','pds-answer-compose'),label=node(d,'label','','提問'),input=node(d,'textarea','u-input');input.rows=3;input.maxLength=MAX_PROMPT;label.append(input);
  const actions=node(d,'div','pds-answer-actions');
  const button=(title,cls='secondary')=>{const b=node(d,'button','u-btn '+cls,title);b.type='button';return b};
  const send=button('送出','primary'),stop=button('停止'),retry=button('重試'),search=button('改用站內搜尋');send.type='submit';
  actions.append(send,stop,retry,search);form.append(label,actions);
  const status=node(d,'p','pds-answer-status');status.setAttribute('role','status');status.setAttribute('aria-atomic','true');
  const output=node(d,'article','pds-answer-output');output.setAttribute('aria-label','回答');output.setAttribute('aria-live','off');output.tabIndex=0;
  const body=node(d,'p','pds-answer-text'),sourceHeading=node(d,'h3','','來源'),sources=node(d,'ul','pds-answer-sources');output.append(body,sourceHeading,sources);
  root.append(heading,notice,form,status,output);host.append(root);
  let alive=true, enabled=options.enabled===true&&typeof options.onRequest==='function',phase='idle',active=null,submissionBlocked=false,closing=false,last=null,text='',refs=[],message='',frame=null;
  const listeners=new AbortController();
  const listen=(target,name,fn)=>target.addEventListener(name,fn,{signal:listeners.signal});
  const hasSearch=typeof options.onSearch==='function',hasSource=typeof options.onSource==='function';
  function paint(){frame=null;if(!alive)return;const follow=output.scrollHeight-output.scrollTop-output.clientHeight<24;body.textContent=text;if(follow)output.scrollTop=output.scrollHeight}
  function flush(){if(frame!==null)w.cancelAnimationFrame(frame);frame=null;paint()}
  function schedule(){if(frame===null)frame=w.requestAnimationFrame(paint)}
  function renderSources(){
   sources.replaceChildren();
   for(const s of refs){const li=node(d,'li');const title=hasSource?button(s.title):node(d,'span','',s.title);if(hasSource){title.classList.add('pds-answer-source');title.addEventListener('click',()=>{if(!alive||!enabled||phase!=='complete'||!refs.includes(s))return;try{Promise.resolve(options.onSource({...s})).catch(()=>{})}catch{}})}li.append(title,node(d,'small','','版本：'+s.version));sources.append(li)}
   sourceHeading.hidden=sources.hidden=refs.length===0;
  }
  function render(){
   const running=!!active;root.dataset.phase=phase;output.setAttribute('aria-busy',String(running));
   if(status.textContent!==message)status.textContent=message;input.disabled=running||submissionBlocked;send.disabled=running||submissionBlocked||!enabled||!input.value.trim()||input.value.length>MAX_PROMPT;
   stop.hidden=!running;retry.hidden=!enabled||running||submissionBlocked||!last||!['failed','cancelled','unavailable'].includes(phase);
   search.hidden=!hasSearch;search.disabled=running||!(input.value.trim()||last?.prompt);
   output.hidden=!text&&!running&&refs.length===0;renderSources();
  }
  function cancelFrame(){if(frame!==null)w.cancelAnimationFrame(frame);frame=null}
  function clearOutput(){cancelFrame();text='';refs=[];body.textContent='';renderSources()}
  function cancelActive(reason){
   const old=active;active=null;if(!old)return;
   closing=true;try{old.controller.abort(reason);
   if(typeof options.onCancel==='function'){try{Promise.resolve(options.onCancel({requestId:old.id,reason})).catch(()=>{})}catch{}}}finally{closing=false}
  }
  function terminal(next,noticeText){
   const hadFocus=d.activeElement===stop;active=null;phase=next;message=noticeText;clearOutput();render();
   if(hadFocus)input.focus();
  }
  function fail(id){if(!alive||active?.id!==id)return;cancelActive('reset');if(!alive)return;terminal('failed','回答中斷，未完成內容已清除。可重試或使用站內搜尋。')}
  function begin(prompt,retryOf){
   if(!alive||!enabled||active||submissionBlocked||closing||!nonempty(prompt,MAX_PROMPT))return false;
   prompt=prompt.trim();clearOutput();
   const id=(global.crypto?.randomUUID?.()||('pds-answer-'+Date.now()+'-'+(++serial))),controller=new AbortController();
   last={prompt,id};active={id,controller,seq:0};phase='streaming';message='正在等待回答；尚未完成來源核驗。';input.value=prompt;render();
   try{Promise.resolve(options.onRequest({requestId:id,prompt,retryOf:retryOf||null,signal:controller.signal})).catch(()=>fail(id))}catch{fail(id)}
   return id;
  }
  function apply(e){
   if(!alive||!enabled||!active||!e||e.requestId!==active.id||!Number.isSafeInteger(e.seq)||e.seq!==active.seq+1)return false;
   if(e.type==='delta'){
    if(!isText(e.text,MAX_TEXT)||!e.text.length||text.length+e.text.length>MAX_TEXT)return false;
    active.seq=e.seq;text+=e.text;output.hidden=false;schedule();return true;
   }
   if(e.type==='complete'){
    if(!nonempty(e.text,MAX_TEXT)||!Array.isArray(e.sources)||e.sources.length>MAX_SOURCES||![...e.sources].every(validSource)||new Set(e.sources.map(s=>s.id)).size!==e.sources.length)return false;
    if(!e.sources.length){terminal('unavailable','沒有可核驗來源，未完成內容已清除。請使用站內搜尋。');return true}
    const hadFocus=d.activeElement===stop;active=null;phase='complete';message='回答已完成；來源由應用層提供。';text=e.text;refs=e.sources.map(s=>({id:s.id,title:s.title,version:s.version}));flush();render();if(hadFocus)output.focus();return true;
   }
   if(e.type==='unavailable'||e.type==='error'){terminal(e.type==='error'?'failed':'unavailable',e.type==='error'?'回答中斷，未完成內容已清除。可重試或使用站內搜尋。':'目前無法提供回答；請使用站內搜尋或稍後重試。');return true}
   return false;
  }
  function stopTurn(){
   if(!alive||!active)return false;
   const hadFocus=d.activeElement===stop;cancelActive('user-stop');if(!alive)return true;phase='cancelled';message='已停止本機顯示；伺服器取消結果由應用層處理。';clearOutput();render();if(hadFocus)input.focus();return true;
  }
  function reset(){
   if(!alive||closing)return false;
   cancelActive('reset');if(!alive)return false;last=null;submissionBlocked=false;phase='idle';message='';input.value='';clearOutput();render();return true;
  }
  function setEnabled(value){
   if(!alive||closing)return false;
   enabled=value===true&&typeof options.onRequest==='function';
   if(!enabled){reset();message='目前未開放生成；可使用站內搜尋。';render()}else{message=phase==='idle'?'可開始提問。':message;render()}return enabled;
  }
  listen(input,'input',render);
  listen(form,'submit',e=>{e.preventDefault();begin(input.value)});
  listen(stop,'click',stopTurn);
  listen(retry,'click',()=>{if(last&&['failed','cancelled','unavailable'].includes(phase))begin(last.prompt,last.id)});
  listen(search,'click',()=>{const q=(input.value.trim()||last?.prompt||'').slice(0,MAX_PROMPT);if(!active&&q&&hasSearch){try{Promise.resolve(options.onSearch(q)).catch(()=>{})}catch{}}});
  const api={element:root,request:prompt=>begin(prompt),setSubmissionBlocked(value){if(!alive||closing)return false;submissionBlocked=value===true;render();return true},setDraft(prompt){if(!alive||active||submissionBlocked||closing||!isText(prompt,MAX_PROMPT))return false;input.value=prompt;render();input.focus();return true},apply,stop:stopTurn,reset,setEnabled,getState:()=>({phase,enabled,submissionBlocked,requestId:active?.id||null,text,sources:refs.map(s=>({...s})),sequence:active?.seq||0}),dispose(){if(!alive)return;alive=false;cancelActive('dispose');cancelFrame();listeners.abort();text='';refs=[];last=null;phase='idle';enabled=false;submissionBlocked=false;input.value='';root.remove();if(mounted.get(host)===api)mounted.delete(host)}};
  mounted.set(host,api);
  message=enabled?'可開始提問。':'目前未開放生成；可使用站內搜尋。';render();return api;
 }
 global.PDSAnswer=Object.freeze({mount});
})(window);
