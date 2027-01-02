import type {Edition} from "./steps";
import {locales,type Language} from "./labels";
export function integer(value:string){
  const digits=value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
  return /^\d+$/.test(digits) && Number.isSafeInteger(Number(digits))?Number(digits):-1;
}
export function editionPercent(entry:Edition,lang:Language){
  const fraction=entry.position/entry.pages;
  return (entry.position<entry.pages?Math.min(fraction,0.9999):1).toLocaleString(locales[lang],{style:"percent",maximumFractionDigits:2});
}
