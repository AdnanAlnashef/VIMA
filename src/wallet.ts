import {amount,scaled,latestFinance} from "./money";
import {payday,type BudgetPlan} from "./budget";
import {projection,monthAt,sourceKey} from "./income";
import {rateText,exchangeError} from "./exchange";
import type {Scheduled,Transition} from "./steps";

export type Goal={id:string;name:string;currency:string;cost:string;deadline?:string;locked:bigint;weight:number;
  years?:Record<string,Transition>;support?:string;photo?:ArrayBuffer;note?:string;private?:boolean;done?:string;legacy?:number;tasks:{name:string;done:boolean}[]};
type Account={id:string;name:string;currency:string};
type Kind="opening"|"deposit"|"income"|"expenses"|"commitments"|"withdraw"|"purchase"|"settle"|"debt"|"installment";
type Details={key?:string;note?:string;goal?:string;debt?:string;adjusted?:bigint};
type Entry=Details & {shares?:Record<string,bigint>;id:string;account:string;date:string;at:number;kind:Kind;delta:bigint;baseDelta:bigint;before:bigint;after:bigint;fix?:string;effective:string};
export type Debt={id:string;name:string;principal:string;payment:string;first:string;goal?:string};
export type Wallet={id:-1;version:number;base:string;accounts:Account[];rates:Record<string,{rate:string;date:string}>;
  changes?:{date:string;at:number;title:string;before:bigint;after:bigint}[];
  archive?:Goal[];entries:Entry[];goals:Goal[];debts:Debt[];mode:"priority"|"parallel"|"date";income:string;plan:BudgetPlan;
  start:string;defer:Record<string,string>;mask:boolean;protected:bigint;included:string[];past?:Record<string,{name:string;date:string;key:string;amount:bigint}[]>};
const uid=()=>crypto.randomUUID();
const max=(a:bigint,b=0n)=>a>b?a:b;
const min=(a:bigint,b:bigint)=>a<b?a:b;
const sum=(values:bigint[])=>values.reduce((a,b)=>a+b,0n);
function check(ok:unknown,reason="invalid"):asserts ok{if(!ok)throw Error(reason);}
export function units(value:string){
 const n=amount(value);check(n);return scaled(n);
}
export function raw(n:bigint){
 const a=n<0n?-n:n;
 return (n<0n?"-":"")+String(a/10000n)+("."+String(a%10000n).padStart(4,"0")).replace(/\.?0+$/,"");
}
export function convert(w:Wallet,n:bigint,currency:string,up=false){
 if(currency===w.base || !n)return n;
 const quote=w.rates[currency];
 check(quote && !exchangeError({...quote,base:w.base}) && quote.date && quote.rate,"rate");
 const scale=1000000000000n;
 return (n*scaled(rateText(quote.rate),12)+(up?scale-1n:0n))/scale;
}
export function accountBalance(w:Wallet,id:string){
 return sum(w.entries.filter(e=>e.account===id).map(e=>e.delta));
}
export function createWallet(base:string,name:string,value:string,date:string):Wallet{
 const wallet:Wallet={id:-1,version:0,base,accounts:[{id:"main",name,currency:base}],rates:{},entries:[],goals:[],debts:[],
 mode:"priority",income:"0",start:date,defer:{},protected:0n,mask:false,included:[],
 plan:{expenses:"0",commitments:"0",reserve:"0",payments:[]}};
 if(units(value))post(wallet,"opening","main",value,date);
 return wallet;
}
export function fromLegacy(rows:Scheduled[],base:string,name:string,value:string,date:string){
 const w=createWallet(base,name,value,date);
 const old=latestFinance(rows);
 if(old && old.currency===base){
   w.income=old.income;
   const plan=old.budgets?.[base];
   if(plan){
     w.plan={...plan,receipts:undefined,decisions:undefined};
   }
 }
 const rank={high:0,normal:1,low:2};
 for(const s of rows.filter(s=>s.goalCurrency || s.finance).sort((a,b)=>rank[a.funding?.priority??"normal"]-rank[b.funding?.priority??"normal"])){
   const f=s.funding,currency=s.goalCurrency??s.finance?.currency??base;
   if(f?.exchange?.base===base && (!w.rates[currency] || w.rates[currency].date<f.exchange.date))
     w.rates[currency]={rate:f.exchange.rate,date:f.exchange.date};
   w.goals.push({name:s.goal,id:uid(),legacy:s.id,years:s.years,currency,cost:f?.cost??"0",deadline:f?.deadline,private:s.isPrivate,
     photo:s.photo,locked:0n,weight:0,tasks:[],done:s.achievedAt?.slice(0,10)});
 }
 w.goals.sort((a,b)=>Number(!!a.done)-Number(!!b.done));
 return w;
}
export function debtDue(w:Wallet,d:Debt,date:string){
 const paid=-sum(w.entries.filter(e=>e.debt===d.id && e.kind==="debt").map(e=>e.baseDelta));
 const principal=units(d.principal),payment=units(d.payment);
 const months=(Number(date.slice(0,4))-Number(d.first.slice(0,4)))*12+Number(date.slice(5,7))-Number(d.first.slice(5,7))+1;
 const scheduled=BigInt(Math.max(0,months))*payment;
 check(payment>0n && paid>=0n && paid<=principal,"debt");
 const nextMonth=monthAt(d.first.slice(0,7),Number(paid/payment));
 return {remaining:principal-paid,due:max(min(principal,scheduled)-paid),next:payday(nextMonth,d.first.slice(-2))};
}
export function summary(w:Wallet,date:string){
 const balance=sum(w.accounts.map(a=>convert(w,accountBalance(w,a.id),a.currency)));
 const outstanding=(kind:"expenses"|"commitments")=>max(units(w.plan[kind])+sum(w.entries.filter(e=>e.kind===kind && e.effective.startsWith(date.slice(0,7))).map(e=>e.baseDelta)));
 const expenses=outstanding("expenses"),commitments=outstanding("commitments");
 const debt=sum(w.debts.map(d=>debtDue(w,d,date).due));
 const reserve=units(w.plan.reserve)+w.protected;
 const locked=sum(w.goals.filter(g=>!g.done).map(g=>g.locked));
 const net=balance-expenses-commitments-debt-reserve;
 return {balance,expenses,commitments,debt,reserve,locked,available:max(net),deficit:max(-net)};
}
export function validate(w:Wallet,date:string,allowance=0n){
 const totals=summary(w,date);
 check(w.accounts.every(a=>a.name.trim() && accountBalance(w,a.id)>=0n),"balance");
 check(totals.locked<=totals.available+allowance,"locked");
 check(w.debts.every(d=>debtDue(w,d,date).remaining>=0n),"debt");
 const active=w.goals.filter(g=>!g.done);
 check(active.every(g=>g.locked>=0n && g.locked<=convert(w,units(g.cost),g.currency,true)),"locked");
 check(active.every(g=>Number.isInteger(g.weight) && g.weight>=0) && active.reduce((s,g)=>s+g.weight,0)<=100,"weights");
}
function write(w:Wallet,kind:Kind,account:string,delta:bigint,date:string,info:Details,prior?:Entry){
 const a=w.accounts.find(a=>a.id===account);check(a);
 const before=summary(w,date),cash=accountBalance(w,account);
 check(cash+delta>=0n,"balance");
 const after=before.balance+convert(w,cash+delta,a.currency)-convert(w,cash,a.currency);
 const entry:Entry={...info,id:uid(),kind,account,date,delta,baseDelta:after-before.balance,before:before.balance,after,
  effective:prior?.effective??date,at:Date.now(),fix:prior?.id};
 const track=kind==="deposit" || kind==="income";
 const previous=track?allocate(w,date):[];
 w.entries.push(entry);
 try{
   const next=summary(w,date);
   if(delta<0n){
    check(next.deficit<=before.deficit && next.balance>=next.reserve,"protected");
    check(next.balance>=next.reserve+next.locked,"locked");
   }
   validate(w,date,max(before.locked-before.available));
   // Attribute only changes funded by real receipts, never an edit or reprioritization.
   if(track){
    const shares:Record<string,bigint>={};
    for(const s of allocate(w,date)){
     const change=s.funded-previous.find(p=>p.goal===s.goal)!.funded;
     if(change)shares[s.goal.id]=change;
    }
    entry.shares=shares;
   }
 }catch(e){w.entries.pop();throw e;}
}
export function post(w:Wallet,kind:Kind,account:string,value:string,date:string,info:Details={}){
 const n=units(value);check(n>0n);
 if(info.key)check(!w.included.includes(info.key) && !w.entries.some(e=>e.key===info.key),"duplicate");
 if(kind==="debt")check(w.debts.some(d=>d.id===info.debt) && account==="main","debt");
 const credit=["opening","deposit","income"].includes(kind);
 write(w,kind,account,credit?n:-n,date,info);
}
export function correct(w:Wallet,id:string,value:string,date:string){
 const original=w.entries.find(e=>e.id===id);
 check(original && !w.entries.some(e=>e.fix===id),"duplicate");
 const {goal,debt,note,kind}=original;
 const adjusted=units(value)*(["deposit","income","opening"].includes(kind)?1n:-1n);
 const difference=adjusted-(original.adjusted??original.delta);
 check(difference);
 const loan=kind==="installment"?w.debts.find(d=>d.goal===goal):undefined;
 const principal=loan?.principal;
 if(loan){
  const next=units(loan.principal)+difference;
  check(next>0n,"debt");loan.principal=raw(next);
 }
 try{write(w,kind,original.account,difference,date,{goal,debt,note,adjusted},original);}
 catch(e){if(loan && principal)loan.principal=principal;throw e;}
}
export function expectedPayments(w:Wallet,month:string){
 const p=projection(w.plan,w.income,month);
 return [...p.salary.map((s,i)=>({...s,key:month+":salary:"+i,name:""})),
 ...p.additions.map(s=>({...s,name:s.name??"",key:month+":extra:"+sourceKey(s.name??"")}))].filter(s=>s.amount).sort((a,b)=>a.date.localeCompare(b.date));
}
export function payments(w:Wallet,month:string){
 return (w.past?.[month]??expectedPayments(w,month)).filter(s=>!w.included.includes(s.key) && !w.entries.some(e=>e.key===s.key));
}
export function preserveHistory(w:Wallet,day:string){
 w.past??={};
 for(let m=w.start.slice(0,7);m<day.slice(0,7);m=monthAt(m,1))w.past[m]??=expectedPayments(w,m);
}
export function dueIncome(w:Wallet,date:string){
 const list=[];
 for(let m=w.start.slice(0,7);m<=date.slice(0,7);m=monthAt(m,1)){
  list.push(...payments(w,m).filter(p=>p.date<=date && (w.defer[p.key]??"")<=date));
 }
 return list;
}
export function moveGoal(w:Wallet,from:number,to:number){
 check(from>=0 && to>=0 && from<w.goals.length && to<w.goals.length);
 w.goals.splice(to,0,...w.goals.splice(from,1));
}
export function allocate(w:Wallet,date:string,capacity=summary(w,date).available){
 const active=w.goals.filter(g=>!g.done);
 if(w.mode==="date")active.sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999"));
 let free=capacity;
 const slots=active.map(goal=>{
  const cost=convert(w,units(goal.cost),goal.currency,true);
  const funded=min(free,goal.locked);free-=funded;
  return {goal,cost,funded};
 });
 const pool=free;
 for(const s of slots){
  const grant=min(s.cost-s.funded,w.mode==="parallel"?pool*BigInt(s.goal.weight)/100n:free);
  s.funded+=grant;free-=grant;
 }
 return slots;
}
export function finish(w:Wallet,id:string,kind:"purchase"|"settle"|"protect"|"reserve"|"release"|"installment",account:string,value:string,date:string,terms?:{down:string;payment:string;first:string}){
 const g=w.goals.find(g=>g.id===id && !g.done);check(g,"duplicate");
 const slot=allocate(w,date).find(s=>s.goal===g)!;
 const saved={...g};
 const debts=w.debts.length,entries=w.entries.length,reserve=w.plan.reserve,protectedAmount=w.protected;
 try{
  g.done=date;g.locked=0n;
  if(kind==="purchase" || kind==="settle")post(w,kind,account,value,date,{goal:id});
  else if(kind==="installment"){
   check(terms && terms.first>=date && units(terms.payment)>0n && units(value)>units(terms.down) && account==="main");
   if(units(terms.down))post(w,kind,account,terms.down,date,{goal:id});
   w.debts.push({id:uid(),goal:id,name:g.name,first:terms.first,payment:terms.payment,principal:raw(units(value)-units(terms.down))});
  }else{
   check(slot.funded===slot.cost && slot.cost>0n,"balance");
   if(kind==="protect")w.protected+=slot.cost;
   if(kind==="reserve")w.plan.reserve=raw(units(reserve)+slot.cost);
  }
  validate(w,date);
  w.goals.splice(w.goals.indexOf(g),1);w.goals.push(g);
 }catch(e){Object.assign(g,saved);g.done=saved.done;w.entries.length=entries;w.debts.length=debts;w.protected=protectedAmount;w.plan.reserve=reserve;throw e;}
}
export function forecast(w:Wallet,today:string,months?:{month:string;cash:bigint}[],gaps?:Map<string,bigint>){
 const current=summary(w,today),dates=new Map<string,string>();
 let cash=current.available-current.deficit;
 function mark(date:string){
  for(const s of allocate(w,date,max(cash)))if(s.cost && s.funded===s.cost && !dates.has(s.goal.id))dates.set(s.goal.id,date);
 }
 mark(today);
 for(let i=0;i<60 && ((months && i<6) || (gaps && w.goals.some(g=>!g.done && g.deadline && g.deadline>=today && !gaps.has(g.id))) || dates.size<w.goals.filter(g=>!g.done).length);i++){
  const m=monthAt(today.slice(0,7),i);
  if(i){
   cash-=units(w.plan.expenses)+units(w.plan.commitments);
   for(const d of w.debts)cash-=debtDue(w,d,m+"-01").due-debtDue(w,d,monthAt(today.slice(0,7),i-1)+"-01").due;
  }
  const expected=payments(w,m).filter(p=>p.date>=today);
  if(gaps)for(const goal of w.goals){
   const due=goal.deadline;
   if(goal.done || !due || due<today || !due.startsWith(m))continue;
   const projected=cash+sum(expected.filter(p=>p.date<=due).map(p=>p.amount));
   const slot=allocate(w,due,max(projected)).find(s=>s.goal===goal)!;
   gaps.set(goal.id,slot.cost-slot.funded);
  }
  for(const p of expected){cash+=p.amount;mark(p.date);}
  if(i<6)months?.push({month:m,cash});
 }
 return dates;
}
