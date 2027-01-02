import {DateInput} from "./DateInput";
import {useId,useRef,useState} from "react";
import {moneyText,type BudgetPlan} from "./budget";
import {amount,scaled} from "./money";
import {target} from "./priority";
import {additionalFunds,capacity} from "./gap";
import {dayLabel,locales,type Language} from "./labels";
import type {Scheduled} from "./steps";
import "./scenarios.css";

type Props={goals:Scheduled[];plan:BudgetPlan;currency:string;income:string;today:string;due:string;start:string;eligible?:ReturnType<typeof capacity>;lang:Language;required:bigint};
export function Scenarios(props:Props){
  const [open,toggle]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  function close(){
    toggle(false);
    trigger.current?.focus();
  }
  return <div className="gap-options">
    <button ref={trigger} type="button" className="dream-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      {props.lang==="ar"?"معاينة بدائل سدّ الفجوة":"Preview ways to close the gap"}
    </button>
    {open && <Alternatives {...props} close={close}/>}
  </div>;
}

function Alternatives({goals,start,eligible,plan,income,today,due,required,currency,lang,close}:Props & {close:()=>void}){
  const id=useId(),ar=lang==="ar";
  const [prices,setPrices]=useState<Record<number,string>>({});
  const [raise,setRaise]=useState("");
  const increase=amount(raise);
  const badRaise=!!raise && (!increase || !scaled(increase));
  const [date,extend]=useState("");
  const invalid=!!date && (date.length!==10 || date<=due || date<today);
  const later=date && !invalid?capacity(plan,income,today,today,date):undefined;
  const money=(value:bigint)=><bdi dir="ltr">{moneyText(value,currency,lang)}</bdi>;
  function result(need:bigint,available:bigint,count:bigint,raised=false){
    return <div className="scenario-result" aria-live="polite" aria-atomic="true">
      <p>{raised?(ar?"الدفعات المشمولة بالزيادة":"Payments with increase"):(ar?"الدفعات":"Payments")} · {count.toLocaleString(locales[lang])}</p>
      <p>{ar?"المطلوب":"Required"} · {money(need)}</p>
      <p>{ar?"المتاح":"Available"} · {money(available)}</p>
      <strong>{available===need?(ar?"أُغلقت الفجوة":"Gap closed"):
        available>need?<>{ar?"الفائض":"Surplus"} · {money(available-need)}</>:
        <>{ar?"الفجوة المتبقية":"Remaining gap"} · {money(need-available)}</>}</strong>
    </div>;
  }
  const proposed=goals.map(row=>{
    const funding=row.funding!;
    const text=prices[row.id]??"";
    const cost=amount(text);
    const invalid=!!text && (!cost || !scaled(cost) || scaled(cost)>=scaled(funding.cost));
    const changed=cost && !invalid?{...row,funding:{...funding,cost}}:row;
    return {row,text,invalid,need:target(changed,currency)!.need};
  });
  const lower=proposed.reduce((n,p)=>n+p.need,0n);
  const original=start===today && eligible?eligible:capacity(plan,income,today,today,due);
  return <div className="scenarios">
    <small>{ar?"كل بديل مستقل. لن تتغيّر الخطة أو المدخرات أو المقبوض.":"Each option stands alone. Your plan, savings and receipts stay unchanged."}</small>
    <div className="scenario-card">
      <strong>{ar?"الخطة الأصلية":"Original plan"} · {dayLabel(due,lang)}</strong>
      {result(required,original.available,original.count)}
    </div>
    <div className="scenario-card later">
      <strong>{ar?"تمديد الأجل":"Extend the deadline"}</strong>
      <small>{ar?"نمدد الأجل لهذه المجموعة فقط. لا نضيف أهدافًا أخرى قد تستحق لاحقًا.":"Only the current group is extended. Other goals due later are excluded."}</small>
      <label htmlFor={id}>{ar?"الأجل المقترح":"Proposed deadline"}</label>
      <DateInput type="date" id={id} value={date} aria-invalid={invalid} aria-describedby={invalid?id+"error":undefined}
        onChange={e=>extend(e.target.value)}/>
      {invalid && <p role="alert" id={id+"error"}>{ar?"اختر تاريخًا بعد الأجل الأصلي لا يسبق اليوم.":"Choose a date after the original deadline, today or later."}</p>}
      {later && result(required,later.available,later.count)}
    </div>
    <div className="scenario-card lower-cost">
      <strong>{ar?"خفض التكلفة":"Reduce costs"}</strong>
      <small>{ar?"اترك الحقل فارغًا للإبقاء على التكلفة الأصلية. نطرح مدّخرات كل هدف منه فقط.":"Leave a field blank to keep its cost. Savings stay with their original goal."}</small>
      {proposed.map(({row,text,invalid})=>{
        const key=id+"cost"+row.id;
        return <div key={key}>
          <label htmlFor={key}>{ar?"التكلفة المقترحة":"Proposed cost"} · <bdi>{row.goal}</bdi></label>
          <small id={key+"hint"}>{ar?"الأصلية":"Original"} · <bdi dir="ltr">{moneyText(scaled(row.funding!.cost),row.goalCurrency!,lang)}</bdi></small>
          <input id={key} dir="ltr" inputMode="decimal" autoComplete="off" value={text} aria-invalid={invalid}
            aria-describedby={key+"hint"+(invalid?" "+key+"error":"")}
            onChange={e=>setPrices({...prices,[row.id]:e.target.value})}/>
          {invalid && <p id={key+"error"} role="alert">{ar?"أدخل تكلفة موجبة أقل من الأصلية حتى أربع منازل عشرية.":"Enter a positive cost below the original with up to four decimal places."}</p>}
        </div>;
      })}
      {proposed.some(p=>p.text) && !proposed.some(p=>p.invalid) && result(lower,original.available,original.count)}
    </div>
    <div className="scenario-card more-income">
      <strong>{ar?"زيادة الدخل":"Increase income"}</strong>
      {!eligible?<p>{ar?"صحّح بداية الزيادة أعلاه.":"Correct the increase start above."}</p>:
        !eligible.count?<p>{ar?"لا توجد دفعات من البداية المحددة حتى الأجل.":"No payments between the chosen start and deadline."}</p>:<>
          <small id={id+"hint"}>{dayLabel(start,lang)} · {currency} · {ar?"يشمل المتاح كل الدفعات. تبدأ الزيادة من التاريخ أعلاه بعد حماية النفقات والاحتياطي.":"Availability includes all payments. Only payments from this date get the increase, after expenses and reserve."}</small>
          <label htmlFor={id+"raise"}>{ar?"الزيادة في كل دفعة":"Increase per payment"}</label>
          <input id={id+"raise"} inputMode="decimal" dir="ltr" autoComplete="off" aria-invalid={badRaise}
            aria-describedby={id+"hint"+(badRaise?" "+id+"bad":"")} value={raise} onChange={e=>setRaise(e.target.value)}/>
          {badRaise?<p id={id+"bad"} role="alert">{ar?"أدخل زيادة موجبة حتى أربع منازل عشرية.":"Enter a positive increase with up to four decimal places."}</p>:
            increase && result(required,original.available+additionalFunds(eligible.months,scaled(increase)),eligible.count,true)}
        </>}
    </div>
    <button type="button" className="cancel" onClick={close}>{ar?"التراجع عن المعاينة":"Discard preview"}</button>
  </div>;
}
