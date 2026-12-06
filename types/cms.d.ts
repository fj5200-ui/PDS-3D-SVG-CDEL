/** PDS V2.7 presentation only. MAIN owns authorization, transport and data truth.
 * `resolve` accepts only the matching pending request; no stale response updates.
 * Supply authoritative rows after each server-confirmed mutation. */
import type { Handle } from './business';
export type CMSStatus='draft'|'pending'|'approved'|'returned'|'published'|'archived'|'unknown';
export type CMSStatusFilter=CMSStatus|'all';
export type CMSActionKind='submit'|'approve'|'return'|'publish'|'archive';
export interface CMSRecord {id:string;name:string;status:CMSStatus;revision:string;value:number;allowedActions?:CMSActionKind[]}
export interface CMSAction {type:'cms-action';requestId:string;action:CMSActionKind;records:{id:string;revision:string}[];reason:string}
export interface CMSRecordOutcome {id:string;revision:string;status:'succeeded'|'failed'|'conflict';message?:string}
/** Table: optional outcomes must exactly cover the requested IDs/revisions. Explicit outcomes take precedence over ok. Review: legacy whole-request receipt. */
export interface CMSResolution {requestId:string;ok:boolean;rows?:CMSRecord[];message?:string;outcomes?:CMSRecordOutcome[]}
export interface CMSListState {rows:CMSRecord[];selected:string[];page:number;query:string;statusFilter:CMSStatusFilter;filteredCount:number;hiddenSelected:number;sortKey:'name'|'value';sortDirection:-1|0|1;pending:string|null;confirmation:boolean;outcomes:CMSRecordOutcome[]}
export interface CMSReviewState {rows:CMSRecord[];selectedId:string|null;reason:string;pending:string|null;confirmation:boolean}
export interface CMSHandle<T> extends Handle<T> {update(next:{rows?:CMSRecord[];message?:string}):void;resolve(result:CMSResolution):boolean}
export interface CMSPageRequest {type:'cms-page-request';requestId:string;page:number;pageSize:number;query:string;statusFilter:CMSStatusFilter;sortKey:'name'|'value';sortDirection:-1|0|1}
export type CMSPageResolution={requestId:string;ok:true;rows:CMSRecord[];total:number}|{requestId:string;ok:false;message?:string};
export interface CMSPagedState extends Omit<CMSListState,'filteredCount'> {filteredCount:number|null;pageStatus:'loading'|'ready'|'error'|'refresh-required';pageRequestId:string|null;pageSize:number}
export interface CMSPagedHandle extends CMSHandle<CMSPagedState> {requestPage(page?:number):boolean;resolvePage(result:CMSPageResolution):boolean}
export interface CMSOptions {demo?:boolean;rows?:CMSRecord[];onAction?:(action:CMSAction)=>void}
export interface SystemState {status:'loading'|'empty'|'error'|'data';title:string;message:string;items:string[];retryEnabled:boolean;emptyAction:boolean}
export interface CMSAPI {
 mountTable(host:HTMLElement,options:Omit<CMSOptions,'demo'|'rows'>&{demo?:false;pageSize?:number;statusFilter?:CMSStatusFilter;onPageRequest:(request:CMSPageRequest)=>void|Promise<void>}):CMSPagedHandle;
 mountTable(host:HTMLElement,options?:CMSOptions&{pageSize?:number;statusFilter?:CMSStatusFilter}):CMSHandle<CMSListState>;
 mountReview(host:HTMLElement,options?:CMSOptions&{layout?:'review'|'flow'}):CMSHandle<CMSReviewState>;
 mountState(host:HTMLElement,options?:{demo?:boolean;state?:Partial<SystemState>;onAction?:(action:{type:'state-retry'|'state-explore'})=>void}):Handle<SystemState&{requested:boolean}>&{update(next:Partial<SystemState>):void};
}
declare global { interface Window { PDSCMS:CMSAPI } }
