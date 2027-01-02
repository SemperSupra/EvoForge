export function decorateMosaicChrome(root:ParentNode):void;
export function installChrome(host:HTMLElement|null,arena?:boolean):void;
export interface EfLoadingStage{id:string;label:string;weight?:number}
export interface EfLoadingController{
 el:HTMLElement;
 begin():EfLoadingController;
 stage(id:string):EfLoadingController;
 report(frac:number):EfLoadingController;
 completeStage(id:string):EfLoadingController;
 percent():number|null;
 done():EfLoadingController;
 fail():EfLoadingController;
 dismiss():void;
}
export function efLoadingPercent(stages:readonly {id:string;weight?:number;done?:boolean;frac?:number}[],activeId:string|null):number|null;
export function createEfLoading(options?:{label?:string;stages?:readonly EfLoadingStage[];indeterminate?:boolean;thresholdMs?:number;host?:HTMLElement;onEvent?:(type:string,detail:unknown)=>void}):EfLoadingController;
export function beginEfBootLoading(options?:{label?:string}):EfLoadingController;
export function endEfBootLoading():void;
