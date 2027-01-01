import {scaled} from "./money";
import {locales,type Language} from "./labels";
import type {Funding} from "./funding";

export type Exchange={base:string;rate:string;date:string};

export function rateText(raw:string){
  return raw.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace("٫",".").replace(/^0+(?=\d)/,"");
}
export function exchangeError(quote?:Exchange){
  if(!quote)return;
  const rate=rateText(quote.rate);
  if(!rate && !quote.date)return;
  if(!/^\d{1,15}(\.\d{1,12})?$/.test(rate) || !/[1-9]/.test(rate))return "rate";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(quote.date))return "rateDate";
}

export function precision(currency:string){
  return new Intl.NumberFormat("en",{style:"currency",currency}).resolvedOptions().maximumFractionDigits??2;
}

export function rebase(value:Funding|undefined,base:string){
  if(!value?.exchange || !base || value.exchange.base===base)return value;
  return {...value,exchange:{base,rate:"",date:""}};
}

export function savedExchange(quote:Exchange|undefined,currency?:string,base?:string){
  if(!quote || currency===base || quote.base!==base || !quote.date || exchangeError(quote))return;
  return {...quote,rate:rateText(quote.rate)};
}

// Cost has 4 decimal places and the rate has 12. Round each positive
// product once to base minor units, then add those integers.
export function equivalent(value:Funding,currency:string,base:string){
  const quote=value.exchange;
  const rate=currency===base?"1":quote?.base===base && quote.date && !exchangeError(quote)?rateText(quote.rate):undefined;
  if(!rate)return;
  const divisor=10n**BigInt(16-precision(base));
  return (scaled(value.cost,4)*scaled(rate,12)+divisor/2n)/divisor;
}
export function displayMoney(units:bigint,base:string,lang:Language){
  const digits=precision(base),scale=10n**BigInt(digits);
  const integer=(units/scale).toLocaleString(locales[lang]);
  const tail=(units%scale).toString().padStart(digits,"0").replace(/0+$/,"");
  const fraction=lang==="ar"?tail.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[Number(d)]):tail;
  return integer+(tail?(lang==="ar"?"٫":".")+fraction:"")+" "+base;
}
