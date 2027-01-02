import {test,expect} from "@playwright/test";
import {createWallet,post,summary,allocate,correct,finish,fromLegacy,dueIncome,forecast,debtDue,moveGoal,validate,type Wallet,type Goal} from "../src/wallet";
const day="2031-06-05";
const make=(value="10000")=>createWallet("USD","Cash",value,day);
const goal=(id:string,cost:string):Goal=>({id,name:id,cost,currency:"USD",locked:0n,weight:0,tasks:[]});
function sample(){
 const w=make();
 w.goals=[goal("car","9000"),goal("pc","2000"),goal("travel","3000")];
 return w;
}
const amounts=(w:Wallet)=>allocate(w,day).map(x=>Number(x.funded)/10000);
test("2.1 accounts and dated rates use exact amounts",()=>{
 const w=make("0.1");
 w.accounts.push({id:"bank",name:"Bank",currency:"EUR"});
 w.rates.EUR={date:day,rate:"1.25"};
 post(w,"deposit","bank","0.2",day);
 expect(summary(w,day).balance).toBe(3500n);
 expect(()=>post(w,"withdraw","bank","0.21",day)).toThrow();
});
test("2.2 migration uses confirmed cash once",()=>{
 const old=[1,2].map(id=>({id,goal:"Old"+id,action:"Read",date:day,time:"09:00",goalCurrency:"USD",funding:{previous:"100",extra:"10",cost:"500",source:"bank",priority:"high" as const,deadline:""}}));
 const w=fromLegacy(old,"USD","Cash","110",day);
 expect(summary(w,day).balance).toBe(1100000n);
 expect(w.goals).toHaveLength(2);
 expect(old[0].funding.previous).toBe("100");
});
test("2.3 corrections preserve audit history and reject overdrafts",()=>{
 const w=make();
 post(w,"withdraw","main","500",day);
 correct(w,w.entries[1].id,"300",day);
 expect(w.entries).toHaveLength(3);
 expect(summary(w,day).balance).toBe(97000000n);
 expect(()=>correct(w,w.entries[1].id,"100",day)).toThrow();
});
test("2.4 expected salary does not count until paid and never twice",()=>{
 const w=make("0");
 w.plan.payments=[{day:"5",sum:"800"}];w.income="800";
 const key=dueIncome(w,day)[0].key;
 expect(summary(w,day).balance).toBe(0n);
 post(w,"income","main","750",day,{key});
 expect(dueIncome(w,day)).toHaveLength(0);
 expect(()=>post(w,"income","main","800",day,{key})).toThrow();
 expect(dueIncome(w,"2031-07-05")).toHaveLength(1);
});
test("2.5 a monthly expense releases its provision once",()=>{
 const w=make(); w.plan.expenses="1000";w.plan.reserve="1000";
 expect(summary(w,day).available).toBe(80000000n);
 post(w,"expenses","main","400",day);
 expect(summary(w,day).available).toBe(80000000n);
 expect(summary(w,"2031-07-01").available).toBe(76000000n);
 expect(()=>post(w,"withdraw","main","8100",day)).toThrow();
});
test("2.6 priority, deposits, withdrawals, locks, dates and weighted allocation",()=>{
 const w=sample();
 expect(amounts(w)).toEqual([9000,1000,0]);
 post(w,"deposit","main","2000",day);expect(amounts(w)).toEqual([9000,2000,1000]);
 post(w,"withdraw","main","4000",day);expect(amounts(w)).toEqual([8000,0,0]);
 w.goals[2].locked=20000000n;
 expect(amounts(w)).toEqual([6000,0,2000]);
 expect(()=>post(w,"withdraw","main","6001",day)).toThrow();
 w.mode="date";w.goals[1].deadline=day;
 expect(allocate(w,day).map(s=>s.goal.id)).toEqual(["pc","car","travel"]);
 expect(amounts(w)).toEqual([2000,4000,2000]);
 w.mode="parallel";w.goals[0].weight=75;w.goals[1].weight=25;
 expect(amounts(w)).toEqual([4500,1500,2000]);
 w.goals[2].weight=1;expect(()=>validate(w,day)).toThrow();
});
test("2.7 reorder edit delete and keep excess",()=>{
 const w=sample();moveGoal(w,2,0);
 expect(amounts(w)).toEqual([3000,7000,0]);
 w.goals[1].cost="2000";w.goals.pop();
 expect(amounts(w)).toEqual([3000,2000]);
 expect(summary(w,day).available).toBe(100000000n);
});
test("2.8 actual price once, protected savings and installments",()=>{
 const w=sample();finish(w,"car","purchase","main","8500",day);
 expect(summary(w,day).balance).toBe(15000000n);
 expect(amounts(w)).toEqual([1500,0]);
 expect(()=>finish(w,"car","purchase","main","8500",day)).toThrow();
 const s=sample();finish(s,"car","protect","main","0",day);
 expect(summary(s,day).balance).toBe(100000000n);
 expect(summary(s,day).available).toBe(10000000n);
 const d=sample();finish(d,"car","installment","main","9000",day,{down:"2000",payment:"500",first:day});
 expect(debtDue(d,d.debts[0],day).remaining).toBe(70000000n);
 post(d,"debt","main","500",day,{debt:d.debts[0].id});
 expect(debtDue(d,d.debts[0],day).remaining).toBe(65000000n);
 expect(summary(d,day).available).toBe(75000000n);
});
test("2.9 forecast separates reality and future payments",()=>{
 const w=sample();w.income="1000";w.plan.payments=[{day:"15",sum:"1000"}];
 expect(forecast(w,day).get("pc")).toBe("2031-06-15");
 expect(amounts(w)).toEqual([9000,1000,0]);
});
test("2.10 completion leaves pending priority order intact",()=>{
 const w=sample();finish(w,"car","release","main","0",day);
 expect(w.goals[0].id).toBe("pc");expect(amounts(w)).toEqual([2000,3000]);
});
test("2.11 lock survives month change and protects against spending even a provision",()=>{
 const w=sample();w.plan.expenses="2000";post(w,"expenses","main","2000",day);
 w.goals[0].locked=80000000n;
 expect(()=>post(w,"expenses","main","100","2031-07-01")).toThrow();
 post(w,"deposit","main","100","2031-07-01");
 expect(summary(w,"2031-07-01").balance).toBe(81000000n);
});
test("2.12 correcting down payment adjusts principal and preserves price",()=>{
 const w=sample();finish(w,"car","installment","main","9000",day,{down:"2000",payment:"500",first:day});
 correct(w,w.entries[1].id,"2500",day);
 expect(debtDue(w,w.debts[0],day).remaining).toBe(65000000n);
});
test("2.13 split salary and side income never re-credit included funds",()=>{
 const w=make("0");w.income="1000";w.plan.payments=[{day:"1",sum:"400"},{day:"5",sum:"600"}];
 w.plan.changes=[{id:"s",source:"Side",date:day,value:"200"}];
 w.included.push("2031-06:salary:0");
 expect(()=>post(w,"income","main","400",day,{key:w.included[0]})).toThrow();
 expect(dueIncome(w,day).map(p=>p.amount)).toEqual([6000000n,2000000n]);
});

test("2.14 deadlines exclude later receipts and reflect earlier commitments",()=>{
 const w=sample();w.income="1000";w.plan.payments=[{day:"15",sum:"1000"}];
 w.goals[1].deadline="2031-06-14";w.goals[2].deadline="2031-07-15";w.plan.commitments="200";
 const gaps=new Map<string,bigint>();forecast(w,day,undefined,gaps);
 expect(gaps.get("pc")).toBe(12000000n);expect(gaps.get("travel")).toBe(24000000n);
});
test("2.15 released, reserved and protected savings have different effects without debits",()=>{
 for(const method of ["release","reserve","protect"] as const){
  const w=sample();finish(w,"car",method,"main","0",day);
  expect(w.entries.length).toBe(1);expect(summary(w,day).balance).toBe(100000000n);
  expect(summary(w,day).available).toBe(method==="release"?100000000n:10000000n);
  expect(w.plan.reserve).toBe(method==="reserve"?"9000":"0");
 }
});
test("2.16 corrected differences are reversible and never duplicate salary",()=>{
 const w=sample();post(w,"income","main","500",day,{key:"2031-06:salary:0"});
 correct(w,w.entries.at(-1)!.id,"0",day);correct(w,w.entries.at(-1)!.id,"250",day);
 expect(summary(w,day).balance).toBe(102500000n);
 expect(()=>post(w,"income","main","500",day,{key:"2031-06:salary:0"})).toThrow();
});
