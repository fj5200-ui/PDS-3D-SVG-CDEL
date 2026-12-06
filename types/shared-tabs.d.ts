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
export type SharedComponentsRuntime=NonNullable<RuntimeEnvironment['PDSComponents']>&{mountTabs(host:HTMLElement,options:SharedTabOptions):SharedTabHandle};
declare global{
  const PDSComponents:SharedComponentsRuntime;
  interface Window{PDSComponents:SharedComponentsRuntime}
}
