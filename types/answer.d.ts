/** View-only, caller-validated stream. No transport or authorization implementation. */
export interface PDSAnswerSource { id: string; title: string; version: string }
export type PDSAnswerEvent = { requestId: string; seq: number } & (
 {type:'delta';text:string} | {type:'complete';text:string;sources:PDSAnswerSource[]} | {type:'error'|'unavailable'}
);
export interface PDSAnswerRequest {requestId:string;prompt:string;retryOf:string|null;signal:AbortSignal}
export interface PDSAnswerOptions {
 enabled?:boolean;
 onRequest?:(request:PDSAnswerRequest)=>void|Promise<void>;
 onCancel?:(request:{requestId:string;reason:'user-stop'|'reset'|'dispose'})=>void|Promise<void>;
 onSource?:(source:PDSAnswerSource)=>void|Promise<void>;
 onSearch?:(query:string)=>void|Promise<void>;
}
export interface PDSAnswerHandle {
 element:HTMLElement; request(prompt:string):string|false;setDraft(prompt:string):boolean;setSubmissionBlocked(value:boolean):boolean;apply(event:PDSAnswerEvent):boolean;stop():boolean;reset():boolean;setEnabled(value:boolean):boolean;
 getState():{phase:'idle'|'streaming'|'complete'|'failed'|'cancelled'|'unavailable';enabled:boolean;submissionBlocked:boolean;requestId:string|null;text:string;sources:PDSAnswerSource[];sequence:number};
 dispose():void;
}
declare global {interface Window {PDSAnswer:{mount(host:HTMLElement,options?:PDSAnswerOptions):PDSAnswerHandle}}}
