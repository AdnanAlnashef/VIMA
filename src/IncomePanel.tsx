import {useId,useLayoutEffect,useRef,useState,type FormEvent} from "react";
import {dayLabel,locales,type Language} from "./labels";
import {moneyText,type BudgetPlan} from "./budget";
import {amount,scaled,FinanceConflict,type Finance} from "./money";
import {saveBudget,type Scheduled} from "./steps";
import {isSalary,sourceKey,monthAt,projection,type IncomeChange} from "./income";
import "./income.css";

type Props={plan:BudgetPlan;finance:Finance;today:string;lang:Language;saved:(rows:Scheduled[])=>void;editBudget:()=>void};
type Draft={existing:boolean;change:IncomeChange;initial:Finance;plan:BudgetPlan};
export function IncomePanel({plan,finance,today,lang,saved,editBudget}:Props){
  const ar=lang==="ar",id=useId();
  const [draft,edit]=useState<Draft>();
  const [error,warn]=useState<"source"|"value"|"date"|"failed"|"stale">();
  const [confirm,ask]=useState(false);
  const [notice,report]=useState<"removed"|"saved">();
  const [busy,lock]=useState(false);
  const origin=useRef<string|undefined>(undefined);
  useLayoutEffect(()=>{
    if(draft || !origin.current)return;
    (document.getElementById(origin.current)??document.getElementById(id+"add"))?.focus();
    origin.current=undefined;
  },[draft,id]);
  const changes=plan.changes??[];
  const month=today.slice(0,7);
  const periods=Array.from({length:6},(_,i)=>projection(plan,finance.income,monthAt(month,i)));
  const format=(value:bigint)=><bdi dir="ltr">{moneyText(value,finance.currency,lang)}</bdi>;
  function begin(source?:string,existing?:IncomeChange){
    origin.current=id+(existing?.id??(source===undefined?"salary":"add"));
    edit({existing:!!existing,change:existing??{source,id:crypto.randomUUID(),date:"",value:""},initial:finance,plan});
    warn(undefined);ask(false);report(undefined);
  }
  function close(){
    edit(undefined);warn(undefined);
  }
  function patch(update:Partial<IncomeChange>){
    if(draft)edit({...draft,change:{...draft.change,...update}});
    warn(undefined);ask(false);
  }
  async function submit(event:FormEvent,remove=false){
    event.preventDefault();
    if(!draft || busy)return;
    const {change,initial,plan}=draft;
    const others=(plan.changes??[]).filter(x=>x.id!==change.id);
    const original=plan.changes?.find(x=>x.id===change.id);
    if(original && original.date<today){warn("stale");return;}
    const value=amount(change.value);
    const source=change.source?.trim();
    const invalid=source!==undefined && (!sourceKey(source) || others.some(x=>x.source && sourceKey(x.source)===sourceKey(source)))?"source":
      !value || (source && !scaled(value))?"value":!change.date || change.date<today || change.date.length!==10 ||
      (isSalary(change) && others.some(x=>isSalary(x) && x.date===change.date))?"date":undefined;
    if(!remove && invalid){
      warn(invalid);document.getElementById(id+invalid)?.focus();return;
    }
    const next=remove?others:[...others,{...change,source,value:value!}].sort((a,b)=>a.date.localeCompare(b.date));
    lock(true);
    try{
      saved(await saveBudget(initial,{...plan,changes:next}));
      report(remove?"removed":"saved");close();
    }catch(e){warn(e instanceof FinanceConflict?"stale":"failed");}
    finally{lock(false);}
  }
  const extra=draft && !isSalary(draft.change);
  const add=ar?"إضافة مصدر دخل":"Add income source";
  const raise=ar?"تعديل الراتب":"Change salary";
  return <div className="income">
    {notice && <p role="status">{notice==="removed"?(ar?"أُلغي التغيير المجدول":"Scheduled change removed"):(ar?"حُفظ التغيير":"Change saved")}</p>}
    {draft?<form className="source-editor" noValidate onSubmit={submit}>
      <fieldset disabled={busy}>
        <strong>{extra?(draft.existing?(ar?"تعديل المصدر":"Edit source"):add):raise} · {draft.initial.currency}</strong>
        {extra?<><small>{ar?"تتكرر هذه الدفعة شهريًا في نفس اليوم أو آخر يوم في الشهر الأقصر.":"This payment repeats monthly on the same day or the last day of a shorter month."}</small>
          <label htmlFor={id+"source"}>{ar?"اسم المصدر":"Source name"}</label>
          <input id={id+"source"} autoFocus required dir="auto" value={draft.change.source} autoComplete="off"
            aria-invalid={error==="source"} aria-describedby={error==="source"?id+"error":undefined}
            onChange={e=>patch({source:e.target.value})}/>
          {error==="source" && <p role="alert" id={id+"error"}>{ar?"أدخل اسمًا مميزًا لمصدر الدخل.":"Enter a unique source name."}</p>}
        </>:<small>{ar?"أدخل الراتب الكامل بعد التعديل. يسري على الدفعات من التاريخ المختار.":"Enter the full new salary. It applies to payments due on or after the chosen date."}</small>}
        {!extra && <small>{!scaled(draft.initial.income)
          ?(ar?"يُحدّد أول تاريخ سريان يوم القبض الشهري.":"The first effective date sets the monthly payday.")
          :(ar?"نستخدم مواعيد القبض ونسب الدفعات المحفوظة.":"Saved paydays and installment proportions apply.")}</small>}
        <label htmlFor={id+"value"}>{extra?(ar?"الدخل الشهري الإضافي":"Additional monthly income"):ar?"الراتب الشهري الجديد":"New monthly salary"}</label>
        <input autoFocus={!extra} id={id+"value"} dir="ltr" inputMode="decimal" required autoComplete="off"
          aria-invalid={error==="value"} aria-describedby={error==="value"?id+"error":undefined}
          value={draft.change.value} onChange={e=>patch({value:e.target.value})}/>
        {error==="value" && <p id={id+"error"} role="alert">{extra?(ar?"أدخل مبلغًا أكبر من صفر.":"Enter a positive amount."):ar?"أدخل مبلغًا غير سالب.":"Enter a non-negative amount."}</p>}
        <label htmlFor={id+"date"}>{extra?(ar?"أول دفعة متوقعة":"First expected payment"):ar?"تاريخ السريان":"Effective date"}</label>
        <input id={id+"date"} type="date" min={today} max="9999-12-31" required
          aria-invalid={error==="date"} aria-describedby={error==="date"?id+"error":undefined}
          value={draft.change.date} onChange={e=>patch({date:e.target.value})}/>
        {error==="date" && <p id={id+"error"} role="alert">{ar?"اختر اليوم أو تاريخًا مقبلًا دون تكرار.":"Choose today or a future date without duplicates."}</p>}
        {error==="failed" && <p role="alert">{ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again."}</p>}
        {error==="stale" && <p role="alert">{ar?"تغيّرت الميزانية في نافذة أخرى. أعد فتح التطبيق.":"Budget changed elsewhere. Reopen the app."}</p>}
        {!confirm && <button className="primary">{ar?"حفظ التغيير":"Save change"}</button>}
        {draft.existing && (confirm?<div>
          <p>{ar?"سيُعاد الحساب بدون هذا التغيير.":"The forecast will be recalculated without this change."}</p>
          <button autoFocus type="button" className="primary" onClick={e=>submit(e,true)}>{ar?"تأكيد الإلغاء":"Confirm removal"}</button>
        </div>:<button type="button" className="dream-toggle" onClick={()=>ask(true)}>{ar?"إلغاء التغيير المجدول":"Remove scheduled change"}</button>)}
        <button className="cancel" type="button" onClick={close}>{ar?"إلغاء":"Cancel"}</button>
      </fieldset>
    </form>:<>
      <button type="button" className="dream-toggle" onClick={editBudget}>{ar?"تعديل الميزانية":"Edit budget"}</button>
      <button id={id+"salary"} type="button" className="dream-toggle" onClick={()=>begin()}>{raise}</button>
      <button type="button" className="dream-toggle" id={id+"add"} onClick={()=>begin("")}>{add}</button>
    </>}
    {changes.map(change=><div className="income-change" key={change.id}>
      <span id={id+"label"+change.id}><bdi>{change.source??(ar?"الراتب":"Salary")}</bdi> · {dayLabel(change.date,lang)} · {format(scaled(change.value))}</span>
      {!draft && change.date>=today && <button type="button" className="dream-toggle" id={id+change.id} aria-describedby={id+"label"+change.id}
        onClick={()=>begin(change.source,change)}>{change.source?(ar?"تعديل ":"Edit ")+change.source:(ar?"تعديل الراتب المجدول":"Edit scheduled salary")}</button>}
    </div>)}
    {!!changes.length && <section className="forecast">
      <strong>{ar?"المتاح المتوقع لستة أشهر":"Expected availability over six months"}</strong>
      <small>{ar?"يشمل الشهر الحالي والخمسة التالية. نكرر المصاريف والالتزامات والاحتياطي كل شهر دون تسجيل قبض فعلي.":"This month and the next five. Expenses, commitments and reserve repeat monthly. No receipt is recorded."}</small>
      <ol>{periods.map(p=><li key={p.month}>
        <span>{new Date(p.month+"-01T12:00").toLocaleDateString(locales[lang],{month:"long",year:"numeric"})}</span>
        <strong>{format(p.available)}</strong>
      </li>)}</ol>
      <strong>{ar?"إجمالي المتاح المتوقع":"Total expected availability"} · {format(periods.reduce((sum,p)=>sum+p.available,0n))}</strong>
    </section>}
  </div>;
}
