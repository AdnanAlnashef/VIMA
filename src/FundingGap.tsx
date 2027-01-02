import {DateInput} from "./DateInput";
import {JobOffer} from "./IncomeGoal";
import {Scenarios} from "./Scenarios";
import {useId,useState} from "react";
import {moneyText,type BudgetPlan} from "./budget";
import {dayLabel,locales,type Language} from "./labels";
import type {Finance} from "./money";
import type {Scheduled} from "./steps";
import {target} from "./priority";
import {capacity,estimate,gapGoals} from "./gap";
import "./gap.css";

type Props={saved:(rows:Scheduled[])=>void;rows:Scheduled[];finance:Finance;plan:BudgetPlan;today:string;lang:Language;all:boolean};
export function FundingGap(props:Props){
  const {rows,lang,all}=props;
  const [open,toggle]=useState(false);
  const ar=lang==="ar";
  const goals=gapGoals(rows,all);
  if(!goals.length)return null;
  return <div className="gap-tool">
    <button type="button" className="dream-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      {all?(ar?"فجوة التمويل لجميع الأهداف بما فيها الخاصة":"Funding gap including private goals"):(ar?"فجوة التمويل":"Funding gap")}
    </button>
    {open && <GapDetails {...props} rows={goals} key={props.today}/>}
  </div>;
}

function GapDetails({saved,rows,finance,plan,today,lang,all}:Props){
  const ar=lang==="ar",id=useId();
  const [start,setStart]=useState(today);
  const [selected,select]=useState("");
  const dates=[...new Set(rows.map(r=>r.funding!.deadline))].sort();
  const due=dates.includes(selected)?selected:dates.find(d=>d>=today)??dates[dates.length-1];
  const goals=gapGoals(rows,all,due);
  const amounts=goals.map(g=>target(g,finance.currency));
  const missing=goals.find((_,i)=>!amounts[i]);
  const required=amounts.reduce((n,g)=>n+(g?.need??0n),0n);
  const invalid=start.length!==10 || start<today;
  const money=(value:bigint)=><bdi dir="ltr">{moneyText(value,finance.currency,lang)}</bdi>;
  const window=capacity(plan,finance.income,today,invalid?today:start,due);
  const {gap,extra,net}=estimate(required,window);
  return <div className="funding-gap">
    <strong>{all?(ar?"جميع الأهداف ذات الأجل":"All goals with deadlines"):(ar?"الأهداف العامة ذات الأجل":"Public goals with deadlines")}</strong>
    {dates.length>1?<><label htmlFor={id+"end"}>{ar?"حتى الأجل":"Through deadline"}</label>
      <select id={id+"end"} value={due} onChange={e=>select(e.target.value)}>
        {dates.map(d=><option key={d} value={d}>{dayLabel(d,lang)}</option>)}
      </select></>:<p>{ar?"حتى":"Through"} {dayLabel(due,lang)}</p>}
    {dates[0]<due && <small>{ar?"الإجمالي حتى الأجل المختار لا يضمن تغطية الآجال السابقة. راجع كل أجل على حدة.":"Coverage by this date does not guarantee earlier deadlines. Check each date separately."}</small>}
    {missing?<p role="alert">{ar?"أكمل سعر الصرف وتاريخه لحساب الفجوة":"Enter a dated exchange rate to calculate the gap"} · <bdi>{missing.goal}</bdi></p>:<>
      <p>{ar?"المطلوب":"Required"} · {money(required)}</p>
      <p>{ar?"المتاح المتوقع":"Expected availability"} · {money(window.available)}</p>
      <strong>{ar?"الفجوة":"Gap"} · {money(gap)}</strong>
      {gap===0n?<p>{ar?"يغطي المتاح المبلغ المطلوب حتى هذا الأجل.":"The total is covered by this deadline."}</p>:<>
        <label htmlFor={id}>{ar?"بداية الزيادة المفترضة":"Assumed increase start"}</label>
        <DateInput type="date" min={today} id={id} value={start} aria-invalid={invalid} aria-describedby={invalid?id+"error":undefined} onChange={e=>setStart(e.target.value)}/>
        {invalid?<p id={id+"error"} role="alert">{ar?"اختر اليوم أو تاريخًا لاحقًا.":"Choose today or a later date."}</p>:
          <div aria-live="polite" aria-atomic="true">
            <p>{ar?"الدفعات المشمولة":"Eligible payments"} · {window.count.toLocaleString(locales[lang])}</p>
            {extra===undefined?<p>{ar?"تعذّر التوزيع. لا توجد دفعات من تاريخ البداية حتى الأجل.":"Cannot distribute. No payments from the start date through the deadline."}</p>:
              <><strong>{ar?"الزيادة اللازمة لكل دفعة":"Extra needed per payment"} · {money(extra)}</strong>
                {extra!==net && <p>{ar?"نحتاج إلى تغطية النفقات والاحتياطي أيضًا. الحصة الصافية لسد الفجوة":"Expenses and reserve also need covering. Net share for the gap"} · {money(net!)}</p>}</>}
          </div>}
        {start!==today && <button type="button" className="dream-toggle" onClick={()=>setStart(today)}>{ar?"العودة إلى اليوم":"Reset to today"}</button>}
      </>}
      {gap>0n && <Scenarios key={due} goals={goals} plan={plan} income={finance.income} currency={finance.currency}
        today={today} due={due} start={start} eligible={invalid?undefined:window} lang={lang} required={required}/>}
      {gap>0n && <JobOffer key={due+"-"+finance.version} goals={goals} all={all} saved={saved} today={today} gap={gap} finance={finance} due={due} lang={lang}/>}
      <details>
        <summary>{ar?"كيف حسبنا الفجوة؟":"How is the gap calculated?"}</summary>
        {amounts.map(g=>g && <p key={g.id}><bdi>{g.title}</bdi> · {dayLabel(g.deadline,lang)} · {money(g.need)}
          {g.quote && <small>{ar?"سعر الصرف":"Exchange rate"} · {g.quote.rate} · {dayLabel(g.quote.date,lang)}</small>}</p>)}
        <p>{ar?"بداية الحساب":"Calculation starts"} · {dayLabel(today,lang)}</p>
        <p>{ar?"نجمع المتبقي بعد المدّخرات للأهداف المستحقة حتى الأجل المحدد. نحسب دفعات الدخل المتوقعة من اليوم فقط ونحمي النفقات والاحتياطي مرة في الشهر.":"We add remaining costs after savings for goals due by this date. Only expected payments from today count. Expenses and reserve are protected once per month."}</p>
        <p>{ar?"نوزّع الفجوة على الدفعات من بداية الزيادة حتى الأجل، ونقرّب لأعلى إلى أربع منازل عشرية. هذه معاينة لا تغيّر الدخل أو المقبوض.":"We spread the gap over payments from the increase start through the deadline, rounding up to four decimal places. This preview changes neither income nor receipts."}</p>
      </details>
    </>}
  </div>;
}
