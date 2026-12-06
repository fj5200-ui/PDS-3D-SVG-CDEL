import type {PDSAnswerEvent,PDSAnswerRequest,PDSAnswerSource,PDSAnswerHandle} from './answer';
export interface PDSSessionScope{scopeToken:string;contextId:string}
export type PDSFeedbackValue='helpful'|'unhelpful';
export interface PDSSessionTurn {id:string;version:string;prompt:string;answer:string;sources:PDSAnswerSource[];feedback:PDSFeedbackValue|null;canFeedback:boolean;requestId?:string|null}
export interface PDSSessionSnapshot {scopeToken:string;revision:number;generation:'allowed'|'limited'|'unavailable';remainingTurns:number|null;turns:PDSSessionTurn[];suggestions:string[]}
export interface PDSFeedbackRequest extends PDSSessionScope{requestId:string;turnId:string;turnVersion:string;revision:number;value:PDSFeedbackValue;signal:AbortSignal}
export interface PDSFeedbackReceipt {scopeToken:string;requestId:string;turnId:string;turnVersion:string;revision:number;ok:boolean}
export interface PDSAnswerSessionOptions{
 onRequest?:(request:PDSAnswerRequest&PDSSessionScope)=>void|Promise<void>;
 onCancel?:(request:PDSSessionScope&{requestId:string;reason:'user-stop'|'reset'|'dispose'})=>void|Promise<void>;
 onSearch?:(request:{query:string;scopeToken:string|null;contextId:string|null})=>void|Promise<void>;
 onSource?:(request:PDSSessionScope&{source:PDSAnswerSource;turnId?:string;turnVersion?:string;requestId?:string})=>void|Promise<void>;
 onFeedback?:(request:PDSFeedbackRequest)=>void|Promise<void>;
}
export interface PDSAnswerSessionHandle{
 element:HTMLElement;activate(contextId:string):string|false;revoke():boolean;update(snapshot:PDSSessionSnapshot):boolean;apply(event:PDSAnswerEvent&{scopeToken:string}):boolean;resolveFeedback(receipt:PDSFeedbackReceipt):boolean;
 getState():{scopeToken:string|null;contextId:string|null;revision:number|null;generation:PDSSessionSnapshot['generation']|null;remainingTurns:number|null;historyCount:number;pendingFeedback:string|null;awaitingFeedback:boolean;answer:ReturnType<PDSAnswerHandle['getState']>};dispose():void;
}
declare global{interface Window{PDSAnswerSession:{mount(host:HTMLElement,options?:PDSAnswerSessionOptions):PDSAnswerSessionHandle}}}
