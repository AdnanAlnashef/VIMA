import type {Decision} from "./parallel";
import type {IncomeChange} from "./income";
import {amount,scaled} from "./money";
import {locales,type Language} from "./labels";

export type Receipt={id:string;date:string;value:string};
export type BudgetPlan={
  decisions?:{all?:Decision;public?:Decision};
  receipts?:Receipt[];
  changes?:IncomeChange[];
  expenses:string;
  commitments:string;
  reserve:string;
  payments:{day:string;sum:string}[];
};
export const fields=["expenses","commitments","reserve"] as const;
export function emptyPlan(income:string):BudgetPlan{
  return {expenses:"",commitments:"",reserve:"",payments:scaled(income)?[{day:"",sum:income}]:[]};
}

// A single payment follows the monthly estimate. Never silently rescale
// a split that the person chose explicitly.
export function currentPlan(plan:BudgetPlan,income:string):BudgetPlan{
  if(!scaled(income))return {...plan,payments:[]};
  if(plan.payments.length>1)return plan;
  return {...plan,payments:[{day:plan.payments[0]?.day??"",sum:income}]};
}

export type BudgetField=typeof fields[number] | `day${number}` | `sum${number}`;
export type BudgetError=BudgetField|"mismatch";
export function budgetError(value:BudgetPlan,income:string,month:string):BudgetError|undefined{
  if(scaled(income)){
    const days=new Set<string>();
    let total=0n;
    for(const [i,payment] of value.payments.entries()){
      const text=amount(payment.day);
      const day=Number(text);
      if(!text || text.includes(".") || day<1 || day>31 || days.has(payday(month,text)))return `day${i}`;
      days.add(payday(month,text));
      const sum=amount(payment.sum);
      if(!sum || !scaled(sum))return `sum${i}`;
      total+=scaled(sum);
    }
    if(total!==scaled(income))return "mismatch";
  }
  return fields.find(field=>!amount(value[field]));
}

export function canonical(value:BudgetPlan):BudgetPlan{
  return {decisions:value.decisions,receipts:value.receipts,changes:value.changes,expenses:amount(value.expenses)!,commitments:amount(value.commitments)!,reserve:amount(value.reserve)!,
    payments:value.payments.map(p=>({day:amount(p.day)!,sum:amount(p.sum)!})).sort((a,b)=>Number(a.day)-Number(b.day))};
}

export function monthly(value:BudgetPlan,expected:bigint){
  const essentials=scaled(value.expenses)+scaled(value.commitments);
  const reserve=scaled(value.reserve);
  const balance=expected-essentials;
  return {expected,essentials,reserve,deficit:balance<0n?-balance:0n,available:balance>reserve?balance-reserve:0n};
}

export function moneyText(value:bigint,currency:string,lang:Language){
  const integer=(value/10000n).toLocaleString(locales[lang]);
  const fraction=Number(value%10000n)/10000;
  return integer+fraction.toLocaleString(locales[lang],{maximumFractionDigits:4}).slice(1)+" "+currency;
}

export function payday(month:string,day:string){
  const [year,m]=month.split("-").map(Number);
  const last=new Date(year,m,0).getDate();
  return month+"-"+String(Math.min(Number(day),last)).padStart(2,"0");
}
