import type {Scheduled} from "./steps";
import {monthly,type BudgetPlan} from "./budget";
import {monthAt,projection} from "./income";

type Month={room:bigint;count:bigint;repeat:bigint};
const positive=(n:bigint)=>n>0n?n:0n;
const ordinal=(month:string)=>Number(month.slice(0,4))*12+Number(month.slice(5,7));

// Ordinary full months between changes have the same totals and payment count.
// Only the boundary months need exact payday calculations.
export function capacity(plan:BudgetPlan,income:string,today:string,start:string,due:string){
  const first=today.slice(0,7),last=due.slice(0,7);
  const boundaries=[...new Set([first,last,start.slice(0,7),...(plan.changes??[]).map(c=>c.date.slice(0,7))])]
    .filter(m=>m>=first && m<=last).sort();
  let available=0n,count=0n;
  const months:Month[]=[];
  function add(month:string,repeat:bigint){
    const period=projection(plan,income,month);
    let before=0n,gross=0n,eligible=0n;
    for(const p of [...period.salary,...period.additions]){
      if(!p.amount || p.date>due)continue;
      gross+=p.amount;
      if(p.date<today)before+=p.amount;
      else if(p.date>=start)eligible++;
    }
    const budget=monthly(plan,gross);
    available+=(budget.available-monthly(plan,before).available)*repeat;
    count+=eligible*repeat;
    if(eligible)months.push({room:gross-budget.essentials-budget.reserve,count:eligible,repeat});
  }
  boundaries.forEach((month,i)=>{
    add(month,1n);
    if(!i)return;
    const previous=boundaries[i-1];
    const between=ordinal(month)-ordinal(previous)-1;
    if(between>0)add(monthAt(previous,1),BigInt(between));
  });
  return {available,count,months};
}

export function additionalFunds(months:Month[],increase:bigint){
  return months.reduce((n,m)=>n+(positive(m.room+increase*m.count)-positive(m.room))*m.repeat,0n);
}

// Find the smallest equal top-up that actually closes the gap after protection.
// Integer units are 1/10000 of the base currency.
export function estimate(required:bigint,window:ReturnType<typeof capacity>){
  const {available,count,months}=window;
  const gap=positive(required-available);
  if(!gap || !count)return {gap,extra:undefined};
  const net=(gap+count-1n)/count;
  let low=net,high=net+months.reduce((largest,m)=>positive(-m.room)>largest?-m.room:largest,0n);
  while(low<high){
    const mid=(low+high)/2n;
    const added=additionalFunds(months,mid);
    if(added>=gap)high=mid;
    else low=mid+1n;
  }
  return {gap,extra:low,net};
}

export function gapGoals(rows:Scheduled[],all:boolean,due?:string){
  return rows.filter(r=>(all || !r.isPrivate) && r.goalCurrency && !r.achievedAt &&
    r.funding?.deadline && (!due || r.funding.deadline<=due));
}
