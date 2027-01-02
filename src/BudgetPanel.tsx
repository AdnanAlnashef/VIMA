import {FundingGap} from "./FundingGap";
import {PlanComparison} from "./PlanComparison";
import {PriorityPanel} from "./PriorityPanel";
import {ReceiptPanel} from "./ReceiptPanel";
import {IncomePanel} from "./IncomePanel";
import {projection} from "./income";
import {useId,useRef,useState,type FormEvent} from "react";
import {budgetError,currentPlan,canonical,emptyPlan,fields,moneyText,type BudgetError,type BudgetField,type BudgetPlan} from "./budget";
import {FinanceConflict,scaled,type Finance} from "./money";
import {dayLabel,locales,type Language} from "./labels";
import {saveBudget,type Scheduled} from "./steps";
import "./budget.css";

const copy={
  ar:{deficit:"العجز الأساسي",sum:"قيمة الدفعة",add:"إضافة موعد قبض",remove:"حذف الدفعة",
    mismatch:"يجب أن يساوي مجموع الدفعات الدخل الشهري المتوقع.",badSum:"أدخل مبلغًا موجبًا لهذه الدفعة.",
    review:"راجع مواعيد الدفعات ومبالغها لهذا الشهر.",title:"ميزانية الشهر",expected:"الدخل الشهري المتوقع",day:"يوم القبض",expenses:"المصاريف الأساسية",
    commitments:"الالتزامات",reserve:"الاحتياطي المحمي",save:"حفظ الميزانية",cancel:"إلغاء",edit:"تعديل الميزانية",
    available:"المتاح لكل الأهداف",essential:"المصاريف والالتزامات",why:"كيف حُسبت؟",
    hint:"تقدير يتكرر شهريًا لكل الأهداف العامة والخاصة. لا يؤكد قبض المال. أدخل صفرًا لأي بند لا ينطبق.",
    days:"اختر يومًا من ١ إلى ٣١. في الشهر الأقصر نستخدم آخر يوم.",
    badDay:"أدخل يومًا من ١ إلى ٣١ دون تكرار.",invalid:"أدخل صفرًا أو مبلغًا موجبًا حتى ١٥ خانة و٤ منازل عشرية.",
    rule:"نحسب الدخل مرة واحدة ونطرح المصاريف والالتزامات ثم نحمي الاحتياطي. لا ننفقه تلقائيًا.",
    saved:"حُفظت الميزانية",failed:"تعذّر الحفظ. حاول مجددًا.",stale:"تغيّرت الإعدادات في نافذة أخرى. أعد فتح التطبيق قبل الحفظ."},
  en:{deficit:"Essential shortfall",sum:"Payment amount",add:"Add payday",remove:"Remove payment",
    mismatch:"Payments must add up to the expected monthly income.",badSum:"Enter a positive payment amount.",
    review:"Review this month’s payment dates and amounts.",title:"Monthly budget",expected:"Expected monthly income",day:"Payday",expenses:"Essential expenses",
    commitments:"Commitments",reserve:"Protected reserve",save:"Save budget",cancel:"Cancel",edit:"Edit budget",
    available:"Available for all goals",essential:"Expenses and commitments",why:"How was this calculated?",
    hint:"A recurring monthly estimate shared by public and private goals. It does not confirm receipt. Enter zero for items that do not apply.",
    days:"Choose a day from 1 to 31. Shorter months use the last day.",
    badDay:"Choose a distinct day from 1 to 31.",invalid:"Enter zero or a positive amount up to 15 digits and 4 decimals.",
    rule:"We count income once, subtract expenses and commitments, then protect the reserve. It is never spent automatically.",
    saved:"Budget saved",failed:"Could not save. Try again.",stale:"Settings changed elsewhere. Reopen the app before saving."}
};

type Props={rows:Scheduled[];all:boolean;finance:Finance;lang:Language;today:string;saved:(rows:Scheduled[])=>void};
export function Budget({rows:goals,all,finance,lang,today,saved}:Props){
  const t=copy[lang],id=useId(),trigger=useRef<HTMLButtonElement>(null);
  const [open,toggle]=useState(false);
  const [draft,edit]=useState<{plan:BudgetPlan;initial:Finance}>();
  const [error,warn]=useState<BudgetError|"failed"|"stale">();
  const [busy,lock]=useState(false);
  const [notice,report]=useState<number>();
  const month=today.slice(0,7);
  const stored=finance.budgets?.[finance.currency];
  const plan=stored && currentPlan(stored,finance.income);
  const review=plan && budgetError(plan,finance.income,month);
  const data=draft?.initial??finance;
  const format=(value:bigint)=> <bdi dir="ltr">{moneyText(value,data.currency,lang)}</bdi>;
  const result=plan && projection(plan,finance.income,month);
  function begin(){
    edit({initial:finance,plan:plan??emptyPlan(finance.income)});
    warn(undefined);report(undefined);toggle(true);
  }
  function close(){
    toggle(false);edit(undefined);warn(undefined);report(undefined);
    trigger.current?.focus();
  }
  function change(next:BudgetPlan){
    edit({initial:data,plan:next});warn(undefined);
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!draft || busy)return;
    const invalid=budgetError(draft.plan,data.income,month);
    if(invalid){
      warn(invalid);
      event.currentTarget.querySelector<HTMLInputElement>('[name="'+(invalid==="mismatch"?"sum0":invalid)+'"]')?.focus();
      return;
    }
    lock(true);
    try{
      const rows=await saveBudget(data,canonical(draft.plan));
      saved(rows);edit(undefined);report(data.version+1);warn(undefined);
      requestAnimationFrame(()=>trigger.current?.focus());
    }catch(e){warn(e instanceof FinanceConflict?"stale":"failed");}
    finally{lock(false);}
  }
  const value=draft?.plan;
  function input(name:BudgetField,label:string,text:string,set:(s:string)=>void){
    const day=name.startsWith("day");
    const invalid=error===name || (error==="mismatch" && name==="sum0");
    return <div key={name}>
      <label htmlFor={id+name}>{label}</label>
      <input autoFocus={name==="day0" || (day && !text) || (name==="expenses" && !value?.payments.length)} name={name} id={id+name} inputMode={day?"numeric":"decimal"} dir="ltr" required autoComplete="off"
        aria-invalid={invalid} aria-describedby={invalid?id+"error":undefined}
        value={text} onChange={e=>set(e.target.value)}/>
      {invalid && <p role="alert" id={id+"error"}>{error==="mismatch"?t.mismatch:day?t.badDay:name.startsWith("sum")?t.badSum:t.invalid}</p>}
    </div>;
  }
  return <section className="budget">
    <button ref={trigger} className="dream-toggle" type="button" aria-expanded={open} disabled={busy}
      onClick={()=>open?close():plan?toggle(true):begin()}>{t.title}</button>
    {open && <div className="money">
      <strong>{new Date(month+"-01T12:00").toLocaleDateString(locales[lang],{month:"long",year:"numeric"})} · {data.currency}</strong>
      {value && <p>{t.hint}</p>}
      {!value && !plan && <button type="button" className="dream-toggle" onClick={begin}>{t.edit}</button>}
      {notice===finance.version && plan && <strong role="status">{t.saved}</strong>}
      {value?<form noValidate onSubmit={submit}>
        <fieldset disabled={busy}>
          <strong>{value.changes?.length?(lang==="ar"?"الدخل الأساسي قبل التغييرات":"Base income before changes"):t.expected} · {format(scaled(data.income))}</strong>
          {!!value.payments.length && <small>{t.days}</small>}
          {value.payments.map((p,i)=>{
            const number=(i+1).toLocaleString(locales[lang]);
            const update=(patch:Partial<typeof p>)=>change({...value,payments:value.payments.map((x,n)=>i===n?{...x,...patch}:x)});
            return <div className="payday" key={i}>
              {input(`day${i}`,t.day+" "+number,p.day,day=>update({day}))}
              {value.payments.length>1 && <>
                {input(`sum${i}`,t.sum+" "+number,p.sum,sum=>update({sum}))}
                <button className="dream-toggle" type="button" onClick={()=>{
                  document.getElementById(id+"day0")?.focus();
                  change(currentPlan({...value,payments:value.payments.filter((_,n)=>i!==n)},data.income));
                }}>{t.remove} {number}</button>
              </>}
            </div>;
          })}
          {!!value.payments.length && value.payments.length<31 && <button type="button" className="dream-toggle" onClick={()=>{
            change({...value,payments:[...value.payments,{day:"",sum:""}]});
          }}>{t.add}</button>}
          {fields.map(key=>input(key,t[key],value[key],text=>change({...value,[key]:text})))}
          {(error==="failed" || error==="stale") && <p role="alert">{t[error]}</p>}
          <button className="primary">{t.save}</button>
          <button className="cancel" type="button" onClick={close}>{t.cancel}</button>
        </fieldset>
      </form>:plan && result && <>
        <strong>{t.available} · {format(result.available)}</strong>
        <p>{t.deficit} · {format(result.deficit)}</p>
        <p>{t.reserve} · {format(result.reserve)}</p>
        <small>{lang==="ar"?"تقدير مشترك للأهداف. لا يُضاف إلى المقبوض تلقائيًا.":"Shared estimate. Only confirmed receipts count as cash."}</small>
        {review && <p>{t.review}</p>}
        <details>
          <summary>{t.why}</summary>
          <p>{t.expected} · {format(result.expected)}</p>
          {plan.changes?.some(c=>!c.source) && <small>{lang==="ar"
            ?"نوزّع الراتب بنسب الدفعات الأصلية ونطبّق التعديل على كل دفعة من تاريخ السريان. نقرّب الحصص التراكمية إلى أربع منازل عشرية."
            :"Salary follows the original payment proportions. Changes apply on each payday from the effective date. Cumulative shares round to four decimals."}</small>}
          {review && <p>{review==="mismatch"?t.mismatch:plan.payments.length>1
            ?(lang==="ar"?"يتطابق موعد دفعتين في هذا الشهر القصير. عدّل يوم القبض.":"Two payments coincide this short month. Adjust a payday.")
            :t.badDay}</p>}
          {result.salary.map((payment,i)=>{
            const recorded=plan.payments[i];
            const day=recorded?.day??payment.date.slice(-2);
            const sum=review==="mismatch" && recorded?scaled(recorded.sum):payment.amount;
            return day && <p key={i}>
              {dayLabel(payment.date,lang)} · {format(sum)}
              {Number(day)>Number(payment.date.slice(-2)) && (lang==="ar"?" (اليوم المحدد "+day+")":" (configured day "+day+")")}
            </p>;
          })}
          {result.additions.map(p=><p key={p.name}><bdi>{p.name}</bdi> · {dayLabel(p.date,lang)} · {format(p.amount)}</p>)}
          <p>{t.expenses} · {format(scaled(plan.expenses))}</p>
          <p>{t.commitments} · {format(scaled(plan.commitments))}</p>
          <p>{t.essential} · {format(result.essentials)}</p>
          <p>{t.rule}</p>
          {result.deficit>0n && <>
            <p>{lang==="ar"?"العجز هو ما ينقص لتغطية المصاريف والالتزامات وحدها. لا يُضاف إلى تكلفة الهدف.":"The shortfall covers only unmet expenses and commitments. Goal costs stay unchanged."}</p>
            <p dir="ltr">{format(result.essentials)} − {format(result.expected)} = {format(result.deficit)}</p>
          </>}
          {result.expected<result.essentials+result.reserve
            ?<p>{lang==="ar"?"لا يبقى مبلغ متاح للتوزيع بعد حماية الاحتياطي.":"Nothing is available to allocate after protecting the reserve."}</p>
            :<p dir="ltr">{format(result.expected)} − {format(result.essentials)} − {format(result.reserve)} = {format(result.available)}</p>}
        </details>
        <ReceiptPanel plan={stored} finance={finance} today={today} lang={lang} saved={saved}/>
        {!review && <FundingGap saved={saved} rows={goals} all={all} plan={plan} finance={finance} today={today} lang={lang}/> }
        {!review && <PlanComparison stored={stored} rows={goals} all={all} plan={plan} finance={finance} today={today} lang={lang} saved={saved}/> }
        {!review && <PriorityPanel rows={goals} all={all} plan={plan} finance={finance} today={today} lang={lang}/> }
        {review?<button type="button" className="dream-toggle" onClick={begin}>{t.edit}</button>:
          <IncomePanel plan={plan} finance={finance} lang={lang} today={today} saved={saved} editBudget={begin}/>}
      </>}
    </div>}
  </section>;
}
