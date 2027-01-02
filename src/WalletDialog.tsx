import {useEffect,useRef,useState,type ReactNode} from "react";
import {amount,currencyOptions,deviceCurrency,latestFinance} from "./money";
import {monthLabel,numericDate,type Language} from "./labels";
import {financialRows,commitWallet,legacyBackup,type Scheduled} from "./steps";
import {carry} from "./carry";
import {JobWeek} from "./JobWeek";
import {DateInput} from "./DateInput";
import {PhotoPicker,DreamPhoto} from "./PhotoPicker";
import {datesFrom} from "./weeks";
import {projection,sourceKey} from "./income";
import {budgetError,canonical} from "./budget";
import {accountBalance,allocate,correct,convert,debtDue,dueIncome,expectedPayments,finish,forecast,fromLegacy,moveGoal,post,preserveHistory,raw,summary,units,validate,type Wallet,type Goal} from "./wallet";
import "./wallet.css";

type Props={stepsSaved:(rows:Scheduled[])=>void;wallet?:Wallet;today:string;lang:Language;rows:Scheduled[];close:()=>void;saved:(value:Wallet)=>void;create:boolean};
type Translate=(ar:string,en:string)=>string;
const translate=(lang:Language):Translate=>(ar,en)=>lang==="ar"?ar:en;
const money=(n:bigint,c:string)=>raw(n).replace(/\d+/,x=>BigInt(x).toLocaleString("en-US"))+" "+c;
const percent=(n:bigint,c:bigint)=>c?String(n*100n/c)+"%":"—";
const uid=()=>crypto.randomUUID();
function DateField({label,name,initial="",optional=false,max}:{label:string;name:string;initial?:string;optional?:boolean;max?:string}){
 const [value,set]=useState(initial);
 return <label>{label}<DateInput name={name} type="date" required={!optional} max={max} value={value} onChange={e=>set(e.target.value)}/></label>;
}
function Photo({goal,lang,change}:{goal?:Goal;lang:Language;change:(photo?:ArrayBuffer)=>void}){
 const [image,set]=useState(goal?.photo),[busy,wait]=useState(false);
 return <><PhotoPicker lang={lang} value={image} preparing={busy} setPreparing={wait} onChange={p=>{set(p);change(p);}}/>
 {busy && <input className="sr-complete" required value="" readOnly={false} onChange={()=>{}}/>}</>;
}
function Breakdown({w,date,t,hidden,details=false}:{w:Wallet;date:string;t:Translate;hidden:boolean;details?:boolean}){
 const s=summary(w,date),slots=allocate(w,date),used=slots.reduce((a,b)=>a+b.funded,0n);
 const row=(label:string,n:bigint)=><div className="cash-line"><span>{label}</span><bdi dir="ltr">{hidden?"••••":money(n,w.base)}</bdi></div>;
 return <section className="cash-totals">
 {row(t("الرصيد الفعلي","Actual balance"),s.balance)}
 {row(t("المتاح للأهداف","Available for goals"),s.available)}
 {row(t("المخصص","Allocated"),used)}{row(t("غير المخصص","Unallocated"),s.available-used)}
 {details && <>{row(t("متبقي مصاريف الشهر","Expenses remaining"),s.expenses)}
 {row(t("متبقي الالتزامات","Commitments remaining"),s.commitments)}
 {row(t("أقساط حتى نهاية الشهر","Installments through month end"),s.debt)}
 {row(t("الاحتياطي والمدخرات المحمية","Reserve and protected savings"),s.reserve)}
 {row(t("محجوز ضمن المخصص","Locked within allocations"),s.locked)}</>}
 {s.deficit+s.locked>s.available && row(t("عجز التغطية","Shortfall"),s.deficit+s.locked-s.available)}
 {details && slots.map(({goal,funded})=><div key={goal.id}>{row(hidden?"••••":goal.name,funded)}</div>)}
 </section>;
}
export function WalletSummary({w,today,lang,open,report}:{w:Wallet;today:string;lang:Language;open:()=>void;report:boolean}){
 const t=translate(lang),due=dueIncome(w,today);
 const hidden=w.mask || w.goals.some(g=>g.private);
 return <button className="cash-summary" onClick={open}>
 <strong>{t("المحفظة","Wallet")} ‹</strong>
 {!!due.length && <span>{due.some(p=>!p.name)?t("هل استلمت راتبك هذا الشهر؟","Have you received your salary this month?"):t("دخل بانتظار التأكيد","Income awaiting confirmation")}</span>}
 {!hidden && <><Breakdown w={w} t={t} date={today} hidden={false}/>
 {allocate(w,today).map(s=><span key={s.goal.id}>{s.goal.name} · {percent(s.funded,s.cost)}</span>)}
 {report && <span>{t("أهداف محققة","Achieved goals")} · {w.goals.filter(g=>g.done).length}</span>}</>}
 </button>;
}
function input(name:string,label:string,value="",optional=false,decimal=true){
 return <label>{label}<input name={name} required={!optional} defaultValue={value} maxLength={decimal?30:140} inputMode={decimal?"decimal":"text"} dir={decimal?"ltr":"auto"}/></label>;
}
function choices(name:string,label:string,items:Record<string,string>,value?:string){
 return <label>{label}<select name={name} defaultValue={value}>{Object.entries(items).map(([v,s])=><option key={v} value={v}>{s}</option>)}</select></label>;
}
function requireValue(ok:unknown,reason="invalid"):asserts ok{if(!ok)throw Error(reason);}
const field=(f:FormData,key:string)=>String(f.get(key)??"").trim();
function number(f:FormData,key:string,zero=false){
 const v=amount(field(f,key));requireValue(v && (zero || units(v)>0n));return v;
}
type Change=(w:Wallet,f:FormData)=>void;
type View="home"|"goal"|"cash"|"plan"|"accounts"|"debts"|"history"|"strategy"|"report";
export function WalletDialog({stepsSaved,wallet:w,today,lang,rows,close,saved,create}:Props){
 const t=translate(lang),dialog=useRef<HTMLDialogElement>(null);
 const [view,setView]=useState<View>(create && w?"goal":"home");
 const [selected,select]=useState<string>(),[error,fail]=useState(""),[busy,wait]=useState(false);
 const [backup,setBackup]=useState<Scheduled[]>();
 const [proposal,preview]=useState<{next:Wallet;label:string;day:string;shown:Scheduled[]}>();
 const [hidden,hide]=useState(!!w?.mask || !!w?.goals.some(g=>g.private) || w?.archive?.some(g=>g.private) || financialRows(rows).some(s=>s.isPrivate));
 const drag=useRef(0),photo=useRef<ArrayBuffer|undefined>(undefined);
 const month=today.slice(0,7),old=latestFinance(rows),legacy=financialRows(rows);
 const base=w?.base??old?.currency??(deviceCurrency()||"USD");
 const [currency,choose]=useState(base);
 const cash=(v:bigint,c=base)=>money(v,c);
 const names={home:t("المحفظة","Wallet"),goal:t("هدف مالي جديد","New financial goal"),cash:t("تسجيل عملية","Record transaction"),plan:t("الدخل والميزانية","Income and budget"),accounts:t("الحسابات والصرف","Accounts and rates"),debts:t("الديون والأقساط","Debts and installments"),history:t("سجل العمليات","Transaction history"),strategy:t("توزيع التمويل","Funding strategy"),report:t("الحصاد والتوقعات","Reports and outlook")};
 const kinds={opening:t("رصيد افتتاحي","Opening balance"),deposit:t("إيداع","Deposit"),withdraw:t("سحب","Withdrawal"),expenses:t("مصروف شهري","Monthly expense"),commitments:t("التزام شهري","Monthly commitment"),income:t("استلام دخل","Income receipt"),purchase:t("شراء","Purchase"),settle:t("سداد","Settlement"),debt:t("دفع قسط","Installment payment"),installment:t("دفعة أولى","Down payment")};
 const strategies={priority:t("حسب الأولوية","Priority"),parallel:t("بالتوازي","Parallel"),date:t("الأقرب موعدًا","Earliest deadline")};
 const problems:Record<string,string>={paid:t("لا يمكن تغيير أيام دفعات الشهر بعد تأكيد إحداها.","Paydays cannot change after receipt this month."),
 locked:t("المبلغ محجوز. فك الحجز أولًا أو راجع التكلفة والرصيد.","Funds locked. Unlock first or review cost and balance."),
 weights:t("أدخل نسبًا صحيحة بين 0 و100 مجموعها لا يتجاوز 100%.","Use whole percentages totaling at most 100%."),
 debt:t("راجع القسط والمتبقي من الدين.","Check installment and outstanding debt."),
 balance:t("رصيد الحساب أو تمويل الهدف غير كافٍ.","Insufficient account balance or funding."),
 protected:t("العملية تتجاوز المتاح بعد حماية الاحتياطي والالتزامات.","Would use protected reserves or provisions."),
 rate:t("أدخل سعر صرف موجبًا وتاريخه.","Enter a positive dated rate."),
 duplicate:t("سُجّلت العملية سابقًا.","Already recorded."),
 budget:t("راجع أيام الراتب وتأكد أن مجموع الدفعات يساوي الراتب.","Check paydays and ensure payments total the salary."),
 invalid:t("راجع القيم. أدخل مبلغًا صالحًا حتى 4 منازل عشرية.","Check values. Use valid amounts with up to 4 decimal places.")};
 function top(){dialog.current?.scrollTo(0,0);}
 function go(v:View,g?:Goal){select(g?.id);photo.current=g?.photo;choose(g?.currency??base);setView(v);fail("");preview(undefined);top();}
 useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close();},[]);
 useEffect(()=>{
   function lock(){if(document.hidden && (w?.mask || w?.goals.some(g=>g.private) || w?.archive?.some(g=>g.private)))hide(true);}
   document.addEventListener("visibilitychange",lock);return ()=>document.removeEventListener("visibilitychange",lock);
 },[w]);
 function propose(label:string,change:Change,f=new FormData()){
  try{
   const next=w?structuredClone(w):fromLegacy(rows,base,field(f,"name"),number(f,"opening",true),today);
   change(next,f);
   const before=w && summary(w,today);
   validate(next,today,before && before.locked>before.available?before.locked-before.available:0n);
   if(view==="goal")label+=" · "+field(f,"name");
   fail("");preview({label,next,day:today,shown:rows});top();
  }catch(e){fail(problems[(e as Error).message]??problems.invalid);top();}
 }
 async function approve(){
  if(!proposal || busy)return;
  wait(true);
  try{
   requireValue(today===proposal.day);
   const draft=proposal.next;
   const now=Date.now();
   for(const e of draft.entries.slice(w?.entries.length??0))e.at=now;
   if(draft.entries.length===(w?.entries.length??0)){
    draft.changes=[...(w?.changes??[]),{date:today,at:now,title:proposal.label,before:w?summary(w,today).balance:0n,after:summary(draft,today).balance}];
   }
   const next=await commitWallet(draft,proposal.shown);
   saved(next);go(!w && create?"goal":"home");hide(next.mask);
  }catch{fail(t("لم تُحفظ العملية. أغلق المحفظة وأعد تحميل البيانات ثم حاول مجددًا.","Could not save. Close, refresh and retry."));top();}
  finally{wait(false);}
 }
 function form(title:string,fields:ReactNode,change:Change){
  return <form onSubmit={e=>{e.preventDefault();propose(title,change,new FormData(e.currentTarget));}}>{fields}<button className="primary">{title}</button></form>;
 }
 const account=(mainOnly=false)=>choices("account",t("الحساب","Account"),Object.fromEntries(w!.accounts.filter(a=>!mainOnly || a.id==="main").map(a=>[a.id,a.name+" · "+a.currency])));
 function currencyField(){
  return <label>{t("العملة","Currency")}<select name="currency" value={currency} onChange={e=>choose(e.target.value)}>{currencyOptions(lang).map(o=><option key={o.code} value={o.code}>{o.label}</option>)}</select></label>;
 }
 function quote(c:string,rate=w?.rates[c]){
  return c!==base && <div key={c}>{input("rate"+c,"1 "+c+" = … "+base,rate?.rate)}
  <DateField name={"date"+c} label={t("تاريخ الصرف","Rate date")} initial={rate?.date||today} max={today}/></div>;
 }
 function setRate(n:Wallet,f:FormData,c:string){
  if(c!==base){
    n.rates[c]={rate:field(f,"rate"+c),date:field(f,"date"+c)};
    convert(n,10000n,c,true);
  }
 }
 function setup(){
  const initial=fromLegacy(rows,base,"—","0",today);
  const receipts=old?.budgets?.[base]?.receipts??[];
  const currencies=[...new Set(initial.goals.map(g=>g.currency))];
  return <><p>{t("اجمع النقد والمدخرات المتاحة مرة واحدة. لا تضمّن الدخل المتوقع. اختر عملتك الأساسية بعناية، فهي ثابتة.","Count cash and savings once. Exclude expected income. Your base currency is fixed.")}</p>
  {!!legacy.length && <section><strong>{t("راجع الأرصدة السابقة","Review previous savings")}</strong>
  {legacy.map(s=><p key={s.id}>{s.goal} · {s.funding?.source} · {s.funding?.previous||0} + {s.funding?.extra||0} {s.goalCurrency}</p>)}
  {receipts.map(r=><p key={r.id}>{numericDate(r.date)} · {r.value} {base}</p>)}
  <p>{t("ستبقى المواعيد كخطوات مستقلة وستُحفظ نسخة محلية من بياناتك السابقة. تُنقل ميزانية العملة الأساسية فقط.","Appointments remain actionable steps. A local copy of previous data is kept. Only the base currency budget is imported.")}</p></section>}
  {form(t("مراجعة الرصيد","Review balance"),<>
  {input("name",t("الحساب الرئيسي","Primary account"),t("نقدي","Cash"),false,false)}
  <strong>{base}</strong>
  {!old && <label>{t("العملة الأساسية","Base currency")}<select name="base" defaultValue={base}>{currencyOptions(lang).map(o=><option key={o.code} value={o.code}>{o.label}</option>)}</select></label>}
  {input("opening",t("الرصيد الفعلي شامل المدخرات","Actual balance including savings"))}
  {currencies.map(c=>quote(c,initial.rates[c]))}
  {expectedPayments(initial,month).filter(p=>p.date<=today).map(p=><label key={p.key}><input type="checkbox" name={p.key}/> {t("مشمول في الرصيد","Already included")} · {p.name||t("الراتب","Salary")} {numericDate(p.date)} {cash(p.amount)}</label>)}
  <label><input type="checkbox" name="mask"/> {t("إخفاء الأرقام عند الفتح","Hide amounts on open")}</label>
  </>,(n,f)=>{
   if(!old)n.base=n.accounts[0].currency=field(f,"base");
   currencies.forEach(c=>setRate(n,f,c));n.mask=f.has("mask");
   n.included=expectedPayments(n,month).filter(p=>f.has(p.key)).map(p=>p.key);
  })}</>;
 }
 function goalForm(w:Wallet){
  const g=w.goals.find(g=>g.id===selected),count=w.goals.filter(x=>!x.done).length+(g?0:1);
  return form(g?t("تعديل الهدف","Edit goal"):names.goal,<>
   {input("name",t("اسم الهدف","Goal name"),g?.name,false,false)}
   {input("cost",t("التكلفة المطلوبة","Target cost"),g?.cost)}
   {currencyField()}{quote(currency)}
   {choices("order",t("الأولوية","Priority"),Object.fromEntries(Array.from({length:count},(_,i)=>[i+1,String(i+1)])),String(g?w.goals.indexOf(g)+1:count))}
   <DateField name="deadline" label={t("التاريخ المستهدف · اختياري","Target date · optional")} initial={g?.deadline} optional/>
   {input("note",t("وصف اختياري","Optional description"),g?.note,true,false)}
   <label><input type="checkbox" name="private" defaultChecked={g?.private}/> {t("خاص","Private")}</label>
   <Photo goal={g} lang={lang} change={p=>photo.current=p}/>
   {w.mode==="parallel" && <p>{t("عدّل النسب من توزيع التمويل بعد الحفظ.","Adjust shares in Funding strategy after saving.")}</p>}
   </>,(n,f)=>{
    setRate(n,f,currency);const name=field(f,"name");requireValue(name);
    const goal:Goal={id:uid(),locked:0n,weight:0,tasks:[],...g,name,currency,cost:number(f,"cost"),deadline:field(f,"deadline"),note:field(f,"note"),private:f.has("private"),photo:photo.current};
    n.goals=n.goals.filter(x=>x.id!==goal.id);n.goals.splice(Number(field(f,"order"))-1,0,goal);
   });
 }
 function strategy(w:Wallet){
  return form(names.strategy,<>{choices("mode",t("الطريقة","Mode"),strategies,w.mode)}
   <p>{t("نحمي الحجوزات أولًا. نسب التوازي من الباقي، والفائض يبقى غير مخصص. أدخل 0 لفك الحجز.","Locks apply first. Parallel shares use the rest. Excess stays unallocated. Enter 0 to unlock.")}</p>
   {w.goals.filter(g=>!g.done).map(g=><section key={g.id}><strong>{g.name}</strong>
    {input("locked"+g.id,t("الحجز","Lock")+" · "+base,raw(g.locked))}
    {input("weight"+g.id,t("نسبة التوازي","Parallel share")+" %",String(g.weight))}</section>)}
   </>,(n,f)=>{
    n.mode=field(f,"mode") as Wallet["mode"];
    for(const g of n.goals.filter(g=>!g.done)){
     g.locked=units(number(f,"locked"+g.id,true));g.weight=Number(number(f,"weight"+g.id,true));
    }
   });
 }
 function income(w:Wallet){
  const changes=w.plan.changes??[];
  const payments=w.plan.payments;
  return <><p>{t("المبالغ بالعملة الأساسية. تُحمى المصاريف والالتزامات المتبقية شهريًا. يبقى الاحتياطي ثابتًا.","Base currency. Monthly provisions cover unpaid expenses and commitments. The reserve carries over.")} {base}</p>
  {form(names.plan,<>{input("salary",t("الراتب الشهري المتوقع","Expected monthly salary"),w.income)}
  {Array.from({length:Math.max(3,payments.length)},(_,i)=><div className="cash-pair" key={i}>
  {input("day"+i,t("يوم الدفعة","Payday")+" "+(i+1),payments[i]?.day,true)}
  {input("sum"+i,t("المبلغ","Amount")+" "+(i+1),payments[i]?.sum,true)}</div>)}
  <small>{t("للراتب الواحد أدخل اليوم فقط أو اترك الأيام فارغة إن لم يكن لديك دخل. لتقسيم الراتب أدخل مبلغ كل دفعة.","One salary needs only a day. Leave days blank for no salary. For split pay, enter each amount.")}</small>
  {input("expenses",t("المصروفات الشهرية","Monthly expenses"),w.plan.expenses)}
  {input("commitments",t("الالتزامات دون الأقساط","Commitments excluding installments"),w.plan.commitments)}
  {input("reserve",t("الاحتياطي","Reserve"),w.plan.reserve)}
  {!!w.protected && input("protected",t("مدخرات محمية · خفّض لفك الحماية","Protected savings · reduce to release"),raw(w.protected))}
  <label><input type="checkbox" name="mask" defaultChecked={w.mask}/> {t("إخفاء الأرقام عند الفتح","Hide amounts on open")}</label>
  </>,(n,f)=>{
   preserveHistory(n,today);
   const salary=number(f,"salary",true);
   const parts=Array.from({length:Math.max(3,payments.length)},(_,i)=>({day:field(f,"day"+i),sum:field(f,"sum"+i)})).filter(p=>p.day);
   if(parts.length===1)parts[0].sum=salary;
   if(!units(salary))parts.length=0;
   const plan={...n.plan,payments:parts,expenses:number(f,"expenses",true),commitments:number(f,"commitments",true),reserve:number(f,"reserve",true)};
   requireValue(!budgetError(plan,salary,month),"budget");
   if(n.entries.some(e=>e.key?.startsWith(month+":salary:")) || n.included.some(k=>k.startsWith(month+":salary:"))){
    requireValue(parts.length===payments.length && parts.every((p,i)=>Number(p.day)===Number(payments[i].day)),"paid");
   }
   n.plan=canonical(plan);n.income=salary;n.mask=f.has("mask");
   if(n.protected){const v=units(number(f,"protected",true));requireValue(v<=n.protected);n.protected=v;}
  })}
  <h3>{t("مصادر الدخل وتغيّر الراتب","Sources and salary changes")}</h3>
  {changes.map(c=><div key={c.id}>{c.source||t("راتب","Salary")} · {numericDate(c.date)} · {c.value}
   <button onClick={()=>propose(t("إيقاف التغيير","Remove change"),n=>{preserveHistory(n,today);n.plan.changes=changes.filter(x=>x.id!==c.id);})}>{t("إزالة","Remove")}</button></div>)}
  {form(t("إضافة دخل متوقع","Add expected income"),<>
   {input("source",t("اسم المصدر · فارغ لتغيير الراتب","Source · blank for salary change"),"",true,false)}
   {input("amount",t("المبلغ الشهري الجديد","New monthly amount"))}
   <DateField name="start" label={t("تاريخ البدء","Start date")} initial={today}/>
   </>,(n,f)=>{
    preserveHistory(n,today);
    const source=field(f,"source")||undefined,date=field(f,"start");
    requireValue(!changes.some(c=>source?c.source && sourceKey(c.source)===sourceKey(source):!c.source && c.date===date),"duplicate");
    n.plan.changes=[...changes,{id:uid(),source,date,value:number(f,"amount")}].sort((a,b)=>a.date.localeCompare(b.date));
   })}</>;
 }
 function accounts(w:Wallet){
  return <>{w.accounts.map(a=><p key={a.id}>{a.name} · <bdi>{cash(accountBalance(w,a.id),a.currency)}</bdi></p>)}
  {Object.entries(w.rates).map(([c])=><section key={c}>{form(t("تحديث الصرف","Update rate"),quote(c),(n,f)=>setRate(n,f,c))}</section>)}
  {form(t("إضافة حساب","Add account"),<>
  {input("name",t("اسم الحساب","Account name"),"",false,false)}{currencyField()}{quote(currency)}
  {input("amount",t("رصيد إضافي غير مدرج سابقًا","Opening amount not already counted"),"0")}
  </>,(n,f)=>{
   const name=field(f,"name"),id=uid();requireValue(name && !n.accounts.some(a=>a.name===name));
   setRate(n,f,currency);n.accounts.push({id,name,currency});
   const v=number(f,"amount",true);if(units(v))post(n,"opening",id,v,today);
  })}</>;
 }
 function transaction(){
  return form(names.cash,<>{account()}{choices("kind",t("نوع العملية","Transaction type"),{deposit:kinds.deposit,withdraw:kinds.withdraw,expenses:kinds.expenses,commitments:kinds.commitments})}
   {input("value",t("المبلغ بعملة الحساب","Amount in account currency"))}
   {input("note",t("المصدر أو السبب","Source or reason"),"",true,false)}
   </>,(n,f)=>post(n,field(f,"kind") as "withdraw"|"deposit"|"expenses"|"commitments",field(f,"account"),number(f,"value"),today,{note:field(f,"note")}));
 }
 const terms=<>{input("payment",t("القسط الشهري","Monthly installment")+" · "+base)}
  <DateField name="first" label={t("أول استحقاق","First due date")} initial={today}/></>;
 function debts(w:Wallet){
  return <>{w.debts.map(d=>{
    const s=debtDue(w,d,today);
    return <section key={d.id}><strong>{d.name}</strong>
    <p>{t("الأصل","Principal")} {d.principal} · {t("المتبقي","Remaining")} {cash(s.remaining)}</p>
    {!!s.remaining && <><p>{numericDate(s.next)} · {t("القسط","Installment")} {d.payment} · {t("مستحق حتى نهاية الشهر","Due through month end")} {cash(s.due)}</p>
    {form(kinds.debt,input("amount",t("من الحساب الرئيسي","From primary account"),raw(s.due||s.remaining)),(n,f)=>post(n,"debt","main",number(f,"amount"),today,{debt:d.id,note:d.name}))}</>}
    </section>;
  })}
  {form(t("إضافة دين","Add debt"),<>
   {input("name",t("الجهة","Creditor"),"",false,false)}
   {input("principal",t("أصل الدين","Principal")+" · "+base)}{terms}
   <small>{t("تسجيل التزام دون إضافة نقد. لا تكرره في الميزانية.","Records a liability without adding cash. Exclude it from budget commitments.")}</small>
   </>,(n,f)=>{
    const name=field(f,"name");requireValue(name);
    n.debts.push({id:uid(),name,first:field(f,"first"),principal:number(f,"principal"),payment:number(f,"payment")});
   })}</>;
 }
 function history(w:Wallet){
  return <>{w.entries.slice().reverse().map(e=>{
   const a=w.accounts.find(a=>a.id===e.account)!;
   return <section key={e.id}>
   <strong>{e.fix?t("تصحيح","Correction")+" · ":""}{kinds[e.kind]} · <bdi>{cash(e.delta,a.currency)}</bdi></strong>
   <p>{numericDate(e.date)} · {new Date(e.at).toTimeString().slice(0,5)} · {a.name}</p>
   <p>{e.note} {w.goals.find(g=>g.id===e.goal)?.name}</p>
   <p>{t("قبل","Before")} <bdi>{cash(e.before)}</bdi> · {t("بعد","After")} <bdi>{cash(e.after)}</bdi></p>
   {e.adjusted!==undefined && <p>{t("القيمة المصححة","Corrected total")} · {cash(e.adjusted,a.currency)}</p>}
   {!w.entries.some(x=>x.fix===e.id) && <details><summary>{t("تصحيح","Correct")}</summary>
   {form(t("مراجعة التصحيح","Review correction"),input("amount",t("المبلغ الصحيح","Correct amount")+" · "+a.currency),(n,f)=>correct(n,e.id,number(f,"amount",true),today))}</details>}
   </section>;
  })}
  {!!w.changes?.length && <details><summary>{t("سجل التعديلات دون حركة نقدية","Changes without cash movement")}</summary>
  {w.changes.slice().reverse().map((c,i)=><section key={i}>{c.title} · {numericDate(c.date)} · {new Date(c.at).toTimeString().slice(0,5)}
  <p>{t("قبل","Before")} {cash(c.before)} · {t("بعد","After")} {cash(c.after)}</p></section>)}</details>}
  <button onClick={()=>legacyBackup().then(r=>setBackup(r?.rows??[])).catch(()=>fail(problems.invalid))}>{t("عرض النسخة السابقة","Review legacy copy")}</button>
  {backup && <>{!backup.length && t("لا توجد أرصدة سابقة","No legacy balances")}
  {backup.map(s=><section key={s.id}>{s.goal} · {s.funding?.previous} + {s.funding?.extra} {s.goalCurrency}
  {Object.entries(s.finance?.budgets??{}).map(([c,b])=><div key={c}>{c} · {b.expenses} + {b.commitments} · {b.reserve}
  {b.receipts?.map(r=><p key={r.id}>{numericDate(r.date)} · {r.value}</p>)}</div>)}</section>)}</>}
  </>;
 }
 function actions(w:Wallet,g:Goal,index:number){
  const confirm=t("تأكيد الشراء","Confirm purchase");
  const shift=(to:number)=>propose(t("تغيير الأولوية","Change priority"),n=>moveGoal(n,index,to));
  return <>
   {w.mode==="priority" && <div className="cash-actions">
    {index>0 && <button onClick={()=>shift(index-1)}>↑ {t("تقديم","Move up")}</button>}
    {index+1<w.goals.filter(x=>!x.done).length && <button onClick={()=>shift(index+1)}>↓ {t("تأخير","Move down")}</button>}
   </div>}
   <details><summary>{t("الشراء أو السداد","Buy or settle")}</summary>
    {form(confirm,<>{account()}{input("price",t("السعر الفعلي بعملة الحساب","Actual price in account currency"))}</>,(n,f)=>finish(n,g.id,"purchase",field(f,"account"),number(f,"price"),today))}
    {form(t("تأكيد السداد","Confirm settlement"),<>{account()}{input("price",t("المدفوع بعملة الحساب","Paid in account currency"))}</>,(n,f)=>finish(n,g.id,"settle",field(f,"account"),number(f,"price"),today))}
    <details><summary>{t("شراء بالتقسيط","Buy in installments")}</summary>
    {form(t("تأكيد التقسيط","Confirm financing"),<>
    {input("total",t("السعر الإجمالي","Total price")+" · "+base)}
    {input("down",t("الدفعة الأولى من الحساب الرئيسي","Down payment from primary account"),"0")}{terms}</>,(n,f)=>finish(n,g.id,"installment","main",number(f,"total"),today,{payment:number(f,"payment"),down:number(f,"down",true),first:field(f,"first")}))}</details>
   </details>
   <details><summary>{t("تحقيق هدف ادخاري","Complete savings goal")}</summary>
    {form(t("تأكيد الادخار","Confirm savings"),choices("method",t("دون خصم من الرصيد","No spending"),{protect:t("إبقاء المدخرات محمية","Keep protected"),reserve:t("ضم للاحتياطي","Move to reserve"),release:t("إتاحة لأهداف أخرى","Release for other goals")}),(n,f)=>finish(n,g.id,field(f,"method") as "reserve"|"release"|"protect","main","0",today))}
   </details>
   <details><summary>{t("خطوات فرعية","Substeps")} · {g.tasks.length}</summary>
    {g.legacy && <p>{rows.find(s=>s.id===g.legacy)?.action} · {t("في الجدول","In schedule")}</p>}
    {g.tasks.map((task,i)=><div key={i}>{task.name} {task.done?"✓":<button onClick={()=>propose(task.name,n=>{n.goals[index].tasks[i].done=true;})}>{t("أنجزت","Done")}</button>}</div>)}
    {form(t("إضافة خطوة","Add step"),input("step",t("الخطوة","Step"),"",false,false),(n,f)=>{const name=field(f,"step");requireValue(name);n.goals[index].tasks.push({name,done:false});})}
   </details>
   <div className="cash-actions"><button onClick={()=>go("goal",g)}>{t("تعديل الهدف","Edit goal")}</button>
   <button onClick={()=>go("strategy")}>{t("إدارة الحجز","Manage lock")}</button>
   <button onClick={()=>propose(t("حذف الهدف","Delete goal")+" · "+g.name,n=>{requireValue(!g.locked,"locked");n.goals.splice(index,1);})}>{t("حذف","Delete")}</button></div>
  </>;
 }
 function home(w:Wallet){
  const gaps=new Map<string,bigint>(),dates=forecast(w,today,undefined,gaps);
  return <>
  <Breakdown w={w} t={t} date={today} hidden={false}/>
  {dueIncome(w,today).map(p=><section key={p.key}><strong>{p.name||t("هل استلمت راتبك هذا الشهر؟","Have you received your salary this month?")}</strong>
   <p>{numericDate(p.date)} · {cash(p.amount)}</p>
   {form(t("تأكيد الاستلام","Confirm receipt"),input("received",t("المستلم في الحساب الرئيسي","Received in primary account"),raw(p.amount)),(n,f)=>post(n,"income","main",number(f,"received"),today,{key:p.key,note:(p.name||t("راتب","Salary"))+" · "+numericDate(p.date)}))}
   <button onClick={()=>propose(t("مشمول في الرصيد مسبقًا","Already included in balance")+" · "+numericDate(p.date)+" · "+cash(p.amount),n=>{n.included.push(p.key);delete n.defer[p.key];})}>{t("مشمول في الرصيد مسبقًا","Already included in balance")}</button>
   <button onClick={()=>propose(t("تأجيل للغد","Defer until tomorrow"),n=>{n.defer[p.key]=datesFrom(today,1);})}>{t("تأجيل للغد","Defer until tomorrow")}</button></section>)}
  <div className="cash-grid">{(Object.keys(names) as View[]).slice(1).map(v=><button key={v} onClick={()=>go(v)}>{names[v]}</button>)}</div>
  <h3>{strategies[w.mode]}</h3>
  {allocate(w,today).map(({goal:g,cost,funded},i)=>{
   const index=w.goals.indexOf(g),eta=dates.get(g.id),year=carry(w,g);
   return <section key={g.id} draggable={w.mode==="priority"} onDragStart={()=>{drag.current=index;}} onDragOver={e=>e.preventDefault()} onDrop={e=>{
    e.preventDefault();if(w.mode==="priority")propose(t("تغيير الأولوية","Change priority"),n=>moveGoal(n,drag.current,index));
   }}>
   {g.photo && <DreamPhoto image={g.photo} lang={lang}/>}
   <strong>{i+1} · {g.name}</strong><p>{g.note}</p>
   <p>{t("التكلفة","Cost")} <bdi>{cash(units(g.cost),g.currency)}</bdi> {g.currency!==base && <bdi>≈ {cash(cost)}</bdi>}</p>
   <progress aria-label={g.name} max={10000} value={cost?Number(funded*10000n/cost):0}/>
   <p>{t("المخصص","Funded")} <bdi>{cash(funded)}</bdi> · {percent(funded,cost)}</p>
   {year && <p className="carry">{t("الرصيد المرحّل","Carried forward")} · <bdi>{year.prior.balance} {year.prior.currency}</bdi>
    <br/>{t("المضاف خلال الفترة","Added this period")} · <bdi>{cash(year.added)}</bdi>
    <br/><small>{t("من الإيداعات والدخل المؤكد فقط. قد يتغير التخصيص مع ترتيب الأهداف.","Deposits and confirmed income only. Reordering may change funding.")}</small></p>}
   <p>{t("المتبقي","Remaining")} <bdi>{cash(cost-funded)}</bdi> {!!g.locked && " · "+t("محجوز","Locked")+" "+cash(g.locked)}</p>
   {g.deadline && <p>{t("المستهدف","Target")} {numericDate(g.deadline)}</p>}
   {g.deadline && gaps.has(g.id) && <p>{t("الفجوة المتوقعة في الموعد","Projected gap at deadline")} · {cash(gaps.get(g.id)!)}</p>}
   <strong>{!cost?t("حدد التكلفة","Set target cost"):cost===funded?t("اكتمل التمويل","Fully funded"):eta?t("اكتمال متوقع","Estimated completion")+" "+numericDate(eta):t("لا تقدير خلال 5 سنوات","No estimate within 5 years")}</strong>
   {g.deadline && (!eta || eta>g.deadline) && <p>{t("راجع الموعد أو الأولوية أو خطة الدخل.","Review deadline, priority or income.")}</p>}
   {(g.support || cost>funded) && !rows.some(r=>r.id===g.legacy && r.incomeGoal) && <details>
    <summary>{t("زيادة الدخل بالبحث عن عمل","Increase income through work")}</summary>
    {g.support && <JobWeek rows={rows} lang={lang} saved={stepsSaved} parent={{id:-1,goal:g.name,isPrivate:g.private,date:today,time:"",action:"",
      incomeGoal:{id:g.support,parent:-1,createdAt:today,reason:{currency:base,gap:String(cost-funded),due:g.deadline||today,all:true}}}}/>}
    <button onClick={()=>propose(g.name,n=>{n.goals[index].support=g.support?undefined:uid();})}>
    {g.support?t("فك الربط مع إبقاء الجلسات","Unlink and keep sessions"):t("ربط هدف زيادة الدخل","Link income goal")}</button>
   </details>}
   {actions(w,g,index)}</section>;
  })}
  {w.goals.filter(g=>g.done).map(g=><p key={g.id}>✓ {t("تحقق الهدف","Achieved")} · {g.name} · {numericDate(g.done!)}</p>)}
  </>;
 }
 function alternatives(w:Wallet){
  return <details><summary>{t("مقارنة طرق التمويل دون حفظ","Compare strategies without saving")}</summary>
  {(["priority","date","parallel"] as const).map(mode=>{
    const alt={...w,mode},dates=forecast(alt,today);
    return <section key={mode}><strong>{strategies[mode]}</strong>
    {allocate(alt,today).map(s=><p key={s.goal.id}>{s.goal.name} · {cash(s.funded)} · {numericDate(dates.get(s.goal.id)??"")||"—"}</p>)}</section>;
  })}</details>;
 }
 function report(w:Wallet){
  const months:{month:string;cash:bigint}[]=[];forecast(w,today,months);
  return <><Breakdown w={w} date={today} t={t} hidden={false} details/>
  <strong>{t("دخل الشهر المستلم","Received this month")} · {cash(w.entries.reduce((a,e)=>e.kind==="income" && e.effective.startsWith(month)?a+e.baseDelta:a,0n))}</strong>
  <p>{t("توقعات تراكمية تشمل الدفعات المقبلة وتخصم المؤن والأقساط. لا تُضاف إلى الرصيد.","Cumulative projections include upcoming payments less provisions and installments. Cash is unchanged.")}</p>
  {[...w.goals,...w.archive??[]].flatMap(g=>Object.entries(g.years??{}).map(([end,y])=>y.fund &&
    <section key={end+g.id}><strong>{y.before} · {numericDate(end)}</strong>
    <p>{t("رصيد نهاية الفترة","Closing balance")} · <bdi>{y.fund.balance} {y.fund.currency}</bdi></p>
    <p>{t("المضاف خلال الفترة","Added this period")} · <bdi>{y.fund.added} {y.fund.currency}</bdi></p></section>))}
  {alternatives(w)}
  {months.map(m=><section key={m.month}><strong>{monthLabel(m.month)}</strong>
   <p>{t("الدخل المتوقع","Expected income")} · {cash(projection(w.plan,w.income,m.month).expected)}</p>
   <p>{t("صافي التمويل المتوقع","Projected net funding")} · {cash(m.cash)}</p>
   {allocate(w,today,m.cash<0n?0n:m.cash).map(s=><p key={s.goal.id}>{s.goal.name} · {cash(s.funded)} · {percent(s.funded,s.cost)}</p>)}</section>)}</>;
 }
 const panels={home,goal:goalForm,plan:income,cash:transaction,accounts,debts,history,strategy,report};
 return <dialog className="wallet" ref={dialog} aria-label={names.home} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
 <div className="cash-head"><strong>{names[view]}</strong>
 <button onClick={()=>hide(!hidden)} aria-label={hidden?t("إظهار البيانات","Show data"):t("إخفاء البيانات","Hide data")}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>{hidden && <path d="M3 3L21 21"/>}</svg></button>
 <button disabled={busy} onClick={close}>{t("إغلاق","Close")}</button></div>
 {error && <p role="alert">{error}</p>}
 {hidden?<button onClick={()=>hide(false)}>{t("عرض البيانات الخاصة","Show private data")}</button>:<>
 <div key={view} hidden={!!proposal}>
 {view!=="home" && <button onClick={()=>go("home")}>‹ {names.home}</button>}
 {w?panels[view](w):setup()}
 </div>
 {proposal && <section><strong>{proposal.label}</strong>
 {w && <><h3>{t("قبل العملية","Before")}</h3><Breakdown w={w} date={today} t={t} hidden={false} details/></>}
 <h3>{t("بعد الاعتماد","After approval")}</h3>
 <Breakdown w={proposal.next} date={today} t={t} hidden={false} details/>
 <p>{strategies[proposal.next.mode]} · {t("الدخل المتوقع","Expected income")} {money(projection(proposal.next.plan,proposal.next.income,month).expected,proposal.next.base)}</p>
 {proposal.next.accounts.map(a=><p key={a.id}>{a.name} · <bdi>{cash(accountBalance(proposal.next,a.id),a.currency)}</bdi></p>)}
 {proposal.next.entries.slice(w?.entries.length??0).map(e=><strong key={e.id}>{kinds[e.kind]} · {cash(e.delta,proposal.next.accounts.find(a=>a.id===e.account)!.currency)} {e.note}</strong>)}
 {proposal.next.debts.map(d=><p key={d.id}>{d.name} · {t("دين متبقٍ","Debt outstanding")} {cash(debtDue(proposal.next,d,today).remaining)}</p>)}
 <button className="primary" disabled={busy} onClick={approve}>{t("اعتماد","Approve")}</button>
 <button disabled={busy} onClick={()=>{preview(undefined);fail("");}}>{t("رجوع","Back")}</button></section>}
 </>}
 </dialog>;
}
