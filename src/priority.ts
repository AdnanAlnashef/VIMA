import {monthly,type BudgetPlan} from "./budget";
import {totals} from "./funding";
import {savedExchange} from "./exchange";
import {monthAt,projection} from "./income";
import {scaled} from "./money";
import type {Scheduled} from "./steps";

const rank={high:0,normal:1,low:2};
export function target(row:Scheduled,base:string){
  const funding=row.funding;
  if(!funding || !row.goalCurrency)return;
  const {saved,remaining}=totals(funding);
  const quote=savedExchange(funding.exchange,row.goalCurrency,base);
  if(row.goalCurrency!==base && !quote)return;
  // Preserve the budget's four decimals. A positive shortfall must never round to zero.
  const rate=scaled(quote?.rate??"1",12);
  const unit=10n**12n;
  return {id:row.id,title:row.goal,deadline:funding.deadline,priority:funding.priority,quote,
    saved:saved*rate/unit,need:(remaining*rate+unit-1n)/unit};
}
export function priorityPlan(rows:Scheduled[],base:string,plan:BudgetPlan,income:string,month:string,actual=false){
  const targets:NonNullable<ReturnType<typeof target>>[]=[];
  for(const row of rows){
    if(!row.goalCurrency || row.achievedAt)continue;
    const goal=target(row,base);
    if(!goal)return {missing:row.goal};
    targets.push(goal);
  }
  targets.sort((a,b)=>rank[a.priority]-rank[b.priority] || a.id-b.id);
  const payments=Array.from({length:actual?1:6},(_,offset)=>{
    const period=projection(plan,income,monthAt(month,offset));
    const sources=actual?(plan.receipts??[]).filter(r=>r.date.startsWith(month))
      .map(r=>({date:r.date,amount:scaled(r.value),name:undefined})):
      [...period.salary.map(p=>({...p,name:undefined})),...period.additions]
        .sort((a,b)=>a.date.localeCompare(b.date));
    let received=0n,available=0n;
    return sources.flatMap(p=>{
      if(!p.amount)return [];
      received+=p.amount;
      const before=available;
      available=monthly(plan,received).available;
      return [{date:p.date,name:p.name,amount:available-before}];
    });
  }).flat();
  return {targets,payments};
}

export function allocate(plan:Extract<ReturnType<typeof priorityPlan>,{payments:unknown}>,index:number){
  const {targets,payments}=plan;
  const payment=payments[index];
  let prior=payments.slice(0,index).reduce((sum,p)=>sum+p.amount,0n);
  let surplus=payment.amount;
  const goals=targets.map(goal=>{
    const earlier=prior<goal.need?prior:goal.need;
    prior-=earlier;
    const due=goal.need-earlier;
    const share=surplus<due?surplus:due;
    surplus-=share;
    return {...goal,share,balance:goal.saved+earlier+share,left:due-share};
  });
  return {payment,goals,surplus};
}
