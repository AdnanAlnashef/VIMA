import {monthly,payday,type BudgetPlan} from "./budget";
import {normalize,scaled} from "./money";

export type IncomeChange={id:string;date:string;value:string;source?:string};
export function isSalary(change:IncomeChange){
  return change.source===undefined;
}
export function sourceKey(name:string){
  return normalize(name).replace(/ـ/g,"").replace(/\s+/g," ").trim();
}
export function monthAt(month:string,offset:number){
  const [year,m]=month.split("-").map(Number);
  const index=m-1+offset;
  return (year+Math.floor(index/12))+"-"+String(index%12+1).padStart(2,"0");
}

export function projection(plan:BudgetPlan,income:string,month:string){
  const original=scaled(income);
  const changes=(plan.changes??[]).filter(isSalary);
  const additions=(plan.changes??[]).flatMap(change=>{
    if(isSalary(change) || change.date.slice(0,7)>month)return [];
    return [{name:change.source,date:payday(month,change.date.slice(-2)),amount:scaled(change.value)}];
  });
  const payments=plan.payments.filter(p=>p.day);
  const split=payments.reduce((sum,p)=>sum+scaled(p.sum),0n);
  let cumulative=0n;
  // Round cumulative shares, so an unchanged salary always sums exactly.
  const salary=payments.map(p=>{
    const date=payday(month,p.day);
    const active=changes.filter(change=>change.date<=date).at(-1);
    const value=active?scaled(active.value):original;
    const share=(part:bigint)=>(value*part+split/2n)/split;
    const before=share(cumulative);
    cumulative+=scaled(p.sum);
    return {date,amount:share(cumulative)-before};
  });
  // With no original salary the first change establishes a recurring payday.
  // A later raise cannot move an installment that was already due.
  if(!original && changes.length){
    const date=payday(month,changes[0].date.slice(-2));
    const active=changes.filter(change=>change.date<=date).at(-1);
    if(active)salary.push({date,amount:scaled(active.value)});
  }
  const undated=payments.length?0n:original;
  const expected=[...salary,...additions].reduce((sum,p)=>sum+p.amount,undated);
  return {month,salary,additions,...monthly(plan,expected)};
}
