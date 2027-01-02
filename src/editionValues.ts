import type {Edition} from "./steps";
import {locales,type Language} from "./labels";
export function integer(value:string){
  const digits=value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
  return /^\d+$/.test(digits) && Number.isSafeInteger(Number(digits))?Number(digits):-1;
}
export function editionPercent(entry:Edition,lang:Language){
  const fraction=entry.position/entry.pages;
  const percent=entry.position<entry.pages?Math.min(fraction*100,99.99):100;
  return percent.toLocaleString(locales[lang],{maximumFractionDigits:2})+"%";
}
