import {amount,normalize} from "./money";

export type Funding={
  cost:string;
  previous:string;
  source:string;
  extra:string;
  priority:"high"|"normal"|"low";
  deadline:string;
};
export const emptyFunding:Funding={cost:"",previous:"",source:"",extra:"",priority:"normal",deadline:""};

// Four decimal places, matching the precision of money.amount. Never round via Number.
function units(value:string){
  const [whole,fraction=""]=value.split(".");
  return BigInt(whole+fraction.padEnd(4,"0"));
}
export function needsSource(input:string){
  const value=amount(input);
  return !!value && units(value)>0n;
}
export function fundingError(value?:Funding){
  if(!value)return;
  const cost=amount(value.cost);
  if(!cost || !units(cost))return "cost";
  const previous=amount(value.previous||"0");
  if(!previous)return "previous";
  if(needsSource(previous) && !balanceKey(value.source))return "source";
  if(!amount(value.extra||"0"))return "extra";
}
export type FundingError="fundingCurrency"|"allocated"|ReturnType<typeof fundingError>;
export function cleanFunding(value:Funding):Funding{
  const previous=amount(value.previous||"0")!;
  return {...value,cost:amount(value.cost)!,previous,source:needsSource(previous)?value.source.trim():"",
    extra:amount(value.extra||"0")!};
}
export function totals(value:Funding){
  const saved=units(value.previous)+units(value.extra);
  const difference=units(value.cost)-saved;
  return {cost:units(value.cost),saved,remaining:difference>0n?difference:0n};
}

export function balanceKey(source:string){
  return normalize(source).replace(/ـ/g,"").replace(/\s+/gu," ").trim();
}
export class BalanceAllocated extends Error {}
export class FundingConflict extends Error {}
