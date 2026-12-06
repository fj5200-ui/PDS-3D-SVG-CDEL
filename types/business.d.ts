/** PDS 2.6 presentation adapters. Screen coordinates are percentages, not lat/lng.
 * Supply authorized/projected data from the existing application; no network is used. */
export interface MapPoint { id: string; name: string; description?: string; x: number; y: number }
export interface MapCluster { id: string; count: number; x: number; y: number }
export interface MapUIState { points: MapPoint[]; clusters: MapCluster[]; selectedId: string|null; zoom: number; layer: 'normal'|'terrain' }
export type MapAction = {type:'map-select'|'map-expand';id:string}|{type:'map-clear'|'map-locate'}|{type:'map-zoom';direction:1|-1}|{type:'map-layer';layer:'normal'|'terrain'};
export interface ReactionState { selected: 'support'|'thanks'|'like'|'fun'|null; counts: Partial<Record<'support'|'thanks'|'like'|'fun',number>> }
export interface StoryEntry { id:string; title:string; body:string; durationMs?:number }
export interface StoryState { index:number; id?:string; elapsedMs:number; playing:boolean; seen:string[] }
export interface CommentEntry { id:string; author:string; body:string }
export interface CommentState { entries:CommentEntry[]; draft:string; pending:boolean }
export interface Handle<T> { element:HTMLElement; getState():T; dispose():void }
export interface ControlledHandle<T,U=Partial<T>> extends Handle<T> { update(next:U):void }
export interface BusinessAPI {
 mountMap(host:HTMLElement, options?:{demo?:boolean;layout?:'marker'|'cluster'|'toolbar'|'sheet';state?:Partial<MapUIState>;onAction?:(action:MapAction)=>void}):ControlledHandle<MapUIState>;
 mountReaction(host:HTMLElement, options?:{demo?:boolean;state?:Partial<ReactionState>;onAction?:(action:{type:'reaction-change';selected:ReactionState['selected']})=>void}):ControlledHandle<ReactionState>;
 mountStory(host:HTMLElement, options?:{demo?:boolean;stories?:StoryEntry[];onAction?:(action:{type:'story-select'|'story-complete';id:string})=>void}):Handle<StoryState>&{pause():void};
 mountComment(host:HTMLElement, options?:{demo?:boolean;state?:{entries?:CommentEntry[];pending?:boolean;message?:string;clearDraft?:boolean};onAction?:(action:{type:'comment-submit';body:string})=>void}):ControlledHandle<CommentState,{entries?:CommentEntry[];pending?:boolean;message?:string;clearDraft?:boolean}>;
}
declare global { interface Window { PDSBusiness:BusinessAPI } }
