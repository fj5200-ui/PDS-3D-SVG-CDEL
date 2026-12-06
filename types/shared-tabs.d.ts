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
export type SharedCardVariant='image'|'horizontal'|'feature'|'person'|'media'|'event';
export interface SharedCardState{title:string;description:string;actionLabel?:string;busy?:boolean;disabled?:boolean}
export type SharedCardOptions={title:string;description?:string;variant?:SharedCardVariant}&({onAction(event:MouseEvent):void;actionLabel:string;busy?:boolean;disabled?:boolean}|{onAction?:never;actionLabel?:never;busy?:never;disabled?:never});
export interface SharedCardHandle{
  readonly element:HTMLElement;readonly media:HTMLElement;readonly button:HTMLButtonElement|null;
  readonly state:SharedCardState;readonly disposed:boolean;
  setState(patch:Partial<SharedCardState>):boolean;dispose():void;
}
export type SharedSelectionVariant='checkbox'|'switch';
export interface SharedSelectionState{label:string;checked:boolean;disabled:boolean}
export type SharedSelectionOptions=Pick<SharedSelectionState,'label'|'checked'>&Partial<Pick<SharedSelectionState,'disabled'>>&{variant?:SharedSelectionVariant;onChange(checked:boolean):void};
export interface SharedSelectionHandle{
  readonly element:HTMLLabelElement;readonly field:HTMLInputElement;
  readonly state:SharedSelectionState;readonly disposed:boolean;
  setState(patch:Partial<SharedSelectionState>):boolean;dispose():void;
}
export interface SharedRadioItem{id:string;label:string;disabled?:boolean}
export interface SharedRadioState{label:string;selectedId:string|null;disabled:boolean}
export type SharedRadioOptions=Pick<SharedRadioState,'label'|'selectedId'>&Partial<Pick<SharedRadioState,'disabled'>>&{items:readonly SharedRadioItem[];onChange(id:string):void};
export interface SharedRadioHandle{
  readonly element:HTMLFieldSetElement;readonly state:SharedRadioState;readonly disposed:boolean;
  setState(patch:Partial<SharedRadioState>):boolean;dispose():void;
}
export interface SharedSelectItem{id:string;label:string;disabled?:boolean}
export interface SharedSelectState{label:string;selectedId:string|null;placeholder:string;hint:string;error:string;required:boolean;disabled:boolean}
export type SharedSelectOptions=Pick<SharedSelectState,'label'|'selectedId'>&Partial<Omit<SharedSelectState,'label'|'selectedId'>>&{items:readonly SharedSelectItem[];name?:string;onChange(id:string|null):void};
export interface SharedSelectHandle{
  readonly element:HTMLElement;readonly field:HTMLSelectElement;readonly state:SharedSelectState;readonly disposed:boolean;
  setState(patch:Partial<SharedSelectState>):boolean;dispose():void;
}
export interface SharedMultiSelectState{label:string;selectedIds:string[];disabled:boolean;hint:string;error:string}
export type SharedMultiSelectOptions=Pick<SharedMultiSelectState,'label'|'selectedIds'>&Partial<Omit<SharedMultiSelectState,'label'|'selectedIds'>>&{items:readonly SharedSelectItem[];name?:string;onChange(ids:string[]):void};
export interface SharedMultiSelectHandle{
  readonly element:HTMLDetailsElement;readonly state:SharedMultiSelectState;readonly disposed:boolean;
  setState(patch:Partial<SharedMultiSelectState>):boolean;dispose():void;
}
export interface SharedDateState{label:string;startLabel:string;endLabel:string;start:string;end:string;min:string;max:string;hint:string;error:string;disabled:boolean;required:boolean;readOnly:boolean}
export type SharedDateOptions=Pick<SharedDateState,'label'|'start'>&Partial<Omit<SharedDateState,'label'|'start'>>&{variant?:'single'|'range';startName?:string;endName?:string;onChange(value:{start:string;end:string}):void};
export interface SharedDateHandle{readonly element:HTMLFieldSetElement;readonly startField:HTMLInputElement;readonly endField:HTMLInputElement|null;readonly state:SharedDateState;readonly disposed:boolean;setState(patch:Partial<SharedDateState>):boolean;dispose():void}
export type SharedComponentsRuntime=NonNullable<RuntimeEnvironment['PDSComponents']>&{mountTabs(host:HTMLElement,options:SharedTabOptions):SharedTabHandle;mountButton(host:HTMLElement,options:SharedButtonOptions):SharedButtonHandle;mountInput(host:HTMLElement,options:SharedInputOptions):SharedInputHandle;mountCard(host:HTMLElement,options:SharedCardOptions):SharedCardHandle;mountSelection(host:HTMLElement,options:SharedSelectionOptions):SharedSelectionHandle;mountRadioGroup(host:HTMLElement,options:SharedRadioOptions):SharedRadioHandle;mountSelect(host:HTMLElement,options:SharedSelectOptions):SharedSelectHandle;mountMultiSelect(host:HTMLElement,options:SharedMultiSelectOptions):SharedMultiSelectHandle;mountDateField(host:HTMLElement,options:SharedDateOptions):SharedDateHandle};
declare global{
  const PDSComponents:SharedComponentsRuntime;
  interface Window{PDSComponents:SharedComponentsRuntime}
}
