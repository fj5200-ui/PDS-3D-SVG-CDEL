import type {RuntimeEnvironment} from './integration';
/** Shared controlled tab primitive. No demo data or product API ownership. */
export type SharedTabVariant='underline'|'pill'|'cardtabs'|'scrolltabs'|'vertical'|'segmented';
export interface SharedTabItem{id:string;label:string;disabled?:boolean}
export interface SharedTabOptions{
  items:SharedTabItem[];
  selectedId:string;
  variant?:SharedTabVariant;
  label?:string;
  onSelect(id:string):void;
}
export interface SharedTabHandle{
  readonly element:HTMLElement;
  readonly panel:HTMLElement;
  readonly selectedId:string;
  readonly disposed:boolean;
  setSelected(id:string):boolean;
  dispose():void;
}
export type SharedButtonVariant='primary'|'secondary'|'outline'|'ghost'|'danger'|'square';
export interface SharedButtonState{label:string;disabled:boolean;busy:boolean;pressed?:boolean}
export interface SharedButtonHandle{
  readonly element:HTMLElement; readonly button:HTMLButtonElement;
  readonly state:SharedButtonState; readonly disposed:boolean;
  setState(patch:Partial<SharedButtonState>):boolean;dispose():void;
}
type SharedButtonBase={label:string;disabled?:boolean;busy?:boolean;pressed?:boolean;onAction(event:MouseEvent):void};
export type SharedButtonOptions=SharedButtonBase&(
  {variant?:Exclude<SharedButtonVariant,'square'>;icon?:never}|
  {variant:'square';icon:'search'|'plus'|'check'}
);
export type SharedComponentsRuntime=NonNullable<RuntimeEnvironment['PDSComponents']>&{mountTabs(host:HTMLElement,options:SharedTabOptions):SharedTabHandle;mountButton(host:HTMLElement,options:SharedButtonOptions):SharedButtonHandle};
declare global{
  const PDSComponents:SharedComponentsRuntime;
  interface Window{PDSComponents:SharedComponentsRuntime}
}
