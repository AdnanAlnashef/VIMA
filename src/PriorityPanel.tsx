import {useState} from "react";
import {type BudgetPlan,moneyText} from "./budget";
import {dayLabel,locales,type Language} from "./labels";
import type {Finance} from "./money";
import type {Scheduled} from "./steps";
import {allocate,priorityPlan} from "./priority";
import "./priority.css";

type Props={rows:Scheduled[];finance:Finance;plan:BudgetPlan;today:string;lang:Language;all:boolean};
export function PriorityPanel(props:Props){
  const [open,toggle]=useState(false);
  const [revealed,reveal]=useState(false);
  if(!props.rows.some(r=>r.goalCurrency && r.funding && !r.achievedAt))return null;
  return <div className="priority-plan">
    <button type="button" className="dream-toggle" aria-expanded={open} onClick={()=>{toggle(!open);reveal(false);}}>
      {props.lang==="ar"?"التوزيع حسب الأولوية":"Allocate by priority"}
    </button>
    {open && (props.all && !revealed?
      <button className="dream-toggle" type="button" onClick={()=>reveal(true)}>
        {props.lang==="ar"?"عرض جميع الأهداف بما فيها الخاصة":"Show all goals including private ones"}
      </button>:<Preview {...props}/> )}
  </div>;
}

function Preview({rows,finance,plan,today,lang,all}:Props){
  const [position,move]=useState(0);
  const ar=lang==="ar";
  const [cash,choose]=useState(false);
  const month=today.slice(0,7);
  const hasCash=plan.receipts?.some(r=>r.date.startsWith(month));
  const actual=!!hasCash && cash;
  const data=priorityPlan(rows,finance.currency,plan,finance.income,month,actual);
  if(!data.payments)return <p>{ar?"أكمل التكلفة أو سعر الصرف المؤرّخ قبل التوزيع":"Add the cost or dated exchange rate before allocating"} · <bdi>{data.missing}</bdi></p>;
  const count=data.payments.length;
  const switchMode=hasCash && <button className="dream-toggle" type="button" onClick={()=>{choose(!actual);move(0);}}>
    {actual?(ar?"توزيع الدفعات المتوقعة":"Allocate expected payments"):(ar?"توزيع المقبوض هذا الشهر":"Allocate this month’s receipts")}
  </button>;
  if(!count)return <>{switchMode}<p>{ar?"لا توجد دفعات دخل متوقعة خلال ستة أشهر.":"No income payments expected over six months."}</p></>;
  const index=Math.min(position,count-1);
  const {payment,goals,surplus}=allocate(data,index);
  const number=(n:number)=>n.toLocaleString(locales[lang]);
  const money=(n:bigint)=><bdi dir="ltr">{moneyText(n,finance.currency,lang)}</bdi>;
  const labels=ar?{high:"عالية",normal:"متوسطة",low:"منخفضة"}:{high:"High",normal:"Medium",low:"Low"};
  return <div className="priority-preview">
    <strong>{all?(ar?"جميع الأهداف":"All goals"):(ar?"الأهداف العامة فقط":"Public goals only")}</strong>
    {switchMode}
    <small>{actual?(ar?"معاينة من المقبوض هذا الشهر فقط. لا تتغيّر مدّخراتك.":"Preview using only this month’s receipts. Savings stay unchanged."):ar?"تقدير لستة أشهر من بداية الشهر الحالي. نبدأ بالأعلى أولوية، ثم الأقدم عند التعادل. لا يتغيّر المقبوض أو الادّخار.":"Six months from the start of this month. Highest priority first, oldest first on ties. Receipts and savings stay unchanged."}</small>
    <div className="priority-actions">
      <button type="button" className="dream-toggle" disabled={!index} onClick={()=>move(index-1)}>{ar?"الدفعة السابقة":"Previous payment"}</button>
      <button type="button" className="dream-toggle" disabled={index===count-1} onClick={()=>move(index+1)}>{ar?"الدفعة التالية":"Next payment"}</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <strong>{ar?"الدفعة":"Payment"} {number(index+1)} / {number(count)} · {dayLabel(payment.date,lang)}</strong>
      <small><bdi>{actual?(ar?"قبض فعلي":"Actual receipt"):payment.name??(ar?"راتب متوقع":"Expected salary")}</bdi></small>
      <p>{ar?"المتاح للتوزيع":"Available to allocate"} · {money(payment.amount)}</p>
      <ol>{goals.map(g=><li key={g.id}>
        <strong><bdi>{g.title}</bdi> · {labels[g.priority]}</strong>
        {g.quote && <small>{ar?"سعر الصرف":"Exchange rate"} · {g.quote.rate} · {dayLabel(g.quote.date,lang)}</small>}
        <p>{ar?"من هذه الدفعة":"From this payment"} · {money(g.share)}</p>
        <p>{ar?"الرصيد المتوقع":"Expected balance"} · {money(g.balance)}</p>
        {g.left?<span>{ar?"المتبقي":"Remaining"} · {money(g.left)}</span>:<strong>{ar?"اكتمل التمويل المتوقع":"Projected funding complete"}</strong>}
      </li>)}</ol>
      {surplus>0n && <strong>{ar?"فائض هذه الدفعة":"Unused this payment"} · {money(surplus)}</strong>}
    </div>
  </div>;
}
