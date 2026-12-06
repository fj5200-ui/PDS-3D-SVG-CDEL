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
export type SharedInputVariant='text'|'search'|'textarea';
export interface SharedInputState{label:string;value:string;placeholder:string;hint:string;error:string;disabled:boolean;readOnly:boolean;required:boolean}
export type SharedInputOptions=Pick<SharedInputState,'label'|'value'>&Partial<Omit<SharedInputState,'label'|'value'>>&{variant?:SharedInputVariant;maxLength?:number;name?:string;autocomplete?:string;onChange(value:string):void};
export interface SharedInputHandle{
  readonly element:HTMLElement;readonly field:HTMLInputElement|HTMLTextAreaElement;
  readonly state:SharedInputState;readonly disposed:boolean;
  setState(patch:Partial<SharedInputState>):boolean;dispose():void;
}
export type SharedComponentsRuntime=NonNullable<RuntimeEnvironment['PDSComponents']>&{mountTabs(host:HTMLElement,options:SharedTabOptions):SharedTabHandle;mountButton(host:HTMLElement,options:SharedButtonOptions):SharedButtonHandle;mountInput(host:HTMLElement,options:SharedInputOptions):SharedInputHandle};
declare global{
  const PDSComponents:SharedComponentsRuntime;
  interface Window{PDSComponents:SharedComponentsRuntime}
}
