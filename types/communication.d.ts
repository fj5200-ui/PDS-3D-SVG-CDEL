/** V2.8 controlled communication and local practice adapters; no API transport. */
export interface Cue {start:number;end:number;text:string}
export interface ReferenceAudio {src:Blob|string;label?:string;cues:Cue[]}
export interface PracticeState {phase:'idle'|'requesting'|'recording'|'stopping'|'ready'|'error';activeCue:number;hasRecording:boolean;recordingBytes:number}
export interface Conversation {id:string;name:string;preview:string;unread:number}
export interface Message {id:string;author?:string;body:string;mine?:boolean;status?:'sent'|'read'|'failed';attachments?:string[]}
export interface Notice {id:string;title:string;body:string;kind:'system'|'social';read:boolean}
export interface Base<T> {element:HTMLElement;getState():T;dispose():void}
export interface Controlled<T,U> extends Base<T> {update(next:U):void|boolean}
export interface Receipt<T> {requestId:string;ok:boolean;rows?:T[];message?:string}
export interface MessageAction {type:'message-send';requestId:string;conversationId:string|null;body:string;files:File[]}
export interface NoticeAction {type:'notification-read';requestId:string;ids:string[]}
export interface MessageState {conversationId:string|null;rows:Message[];draft:string;attachments:string[];pending:string|null}
export interface NoticeState {rows:Notice[];filter:'all'|'unread'|'system'|'social';pending:string|null}
export interface ConversationState {rows:Conversation[];selectedId:string|null}
export interface AttachmentState {files:Array<{name:string;size:number;type:string}>}
export interface CommunicationAPI {
  setPracticeDemo(src:Blob|string,cues:Cue[]):void;
  mountPractice(host:HTMLElement,options?:{demo?:boolean;reference?:ReferenceAudio;voiceOnly?:boolean;onState?:(state:Pick<PracticeState,'phase'|'hasRecording'>)=>void}):Base<PracticeState>&{setReference(next:ReferenceAudio|null):void;getRecording():Blob|null;clear():boolean};
  mountConversation(host:HTMLElement,options?:{demo?:boolean;state?:Partial<ConversationState>;onAction?:(a:{type:'conversation-select';id:string})=>void}):Controlled<ConversationState,Partial<ConversationState>>;
  mountAttachment(host:HTMLElement):Base<AttachmentState>&{getFiles():File[];clear():void};
  mountChat(host:HTMLElement,options?:{demo?:boolean;conversationId?:string;canSend?:boolean;state?:{rows?:Message[];conversationId?:string;canSend?:boolean;message?:string};onAction?:(action:MessageAction)=>void}):Controlled<MessageState,{rows?:Message[];conversationId?:string;canSend?:boolean;message?:string;discardDraft?:boolean}>&{resolve(result:Receipt<Message>):boolean};
  mountNotifications(host:HTMLElement,options?:{demo?:boolean;canMark?:boolean;state?:{rows?:Notice[];canMark?:boolean;message?:string};onAction?:(action:NoticeAction)=>void}):Controlled<NoticeState,{rows?:Notice[];canMark?:boolean;message?:string}>&{resolve(result:Receipt<Notice>):boolean};
}
declare global {interface Window { PDSCommunication:CommunicationAPI }}
