import type {Exchange} from "./exchange";
import {amount,normalize,scaled} from "./money";

export type Funding={
  exchange?:Exchange;
  cost:string;
  previous:string;
  source:string;
  extra:string;
  priority:"high"|"normal"|"low";
  deadline:string;
};
export const emptyFunding:Funding={cost:"",previous:"",source:"",extra:"",priority:"normal",deadline:""};


export function needsSource(input:string){
  const value=amount(input);
  return !!value && scaled(value)>0n;
}
export function fundingError(value?:Funding){
  if(!value)return;
  const cost=amount(value.cost);
  if(!cost || !scaled(cost))return "cost";
  const previous=amount(value.previous||"0");
  if(!previous)return "previous";
  if(needsSource(previous) && !balanceKey(value.source))return "source";
  if(!amount(value.extra||"0"))return "extra";
}
export type FundingError="rate"|"rateDate"|"fundingCurrency"|"allocated"|ReturnType<typeof fundingError>;
export function cleanFunding(value:Funding):Funding{
  const previous=amount(value.previous||"0")!;
  return {...value,cost:amount(value.cost)!,previous,source:needsSource(previous)?value.source.trim():"",
    extra:amount(value.extra||"0")!};
}
export function totals(value:Funding){
  const saved=scaled(value.previous)+scaled(value.extra);
  const difference=scaled(value.cost)-saved;
  return {cost:scaled(value.cost),saved,remaining:difference>0n?difference:0n};
}

export function balanceKey(source:string){
  return normalize(source).replace(/ـ/g,"").replace(/\s+/gu," ").trim();
}
export class BalanceAllocated extends Error {}
export class FundingConflict extends Error {}
