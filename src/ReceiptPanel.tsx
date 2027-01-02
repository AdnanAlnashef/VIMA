import {useId,useLayoutEffect,useRef,useState,type FormEvent} from "react";
import {dayLabel,type Language} from "./labels";
import {moneyText,monthly,type BudgetPlan,type Receipt} from "./budget";
import {amount,scaled,FinanceConflict,type Finance} from "./money";
import {saveBudget,type Scheduled} from "./steps";

type Props={plan:BudgetPlan;finance:Finance;today:string;lang:Language;saved:(rows:Scheduled[])=>void};
type Draft={initial:Finance;plan:BudgetPlan;entry:Receipt};
export function ReceiptPanel({plan,finance,today,lang,saved}:Props){
  const ar=lang==="ar",id=useId();
  const [draft,edit]=useState<Draft>();
  const [error,warn]=useState("");
  const [notice,report]=useState("");
  const [confirm,ask]=useState<"duplicate"|"delete">();
  const [busy,lock]=useState(false);
  const origin=useRef<string>("");
  useLayoutEffect(()=>{
    if(!draft && origin.current){
      (document.getElementById(origin.current)??document.getElementById(id))?.focus();
      origin.current="";
    }
  },[draft,id]);
  const entries=plan.receipts??[];
  const month=today.slice(0,7);
  const format=(value:bigint)=><bdi dir="ltr">{moneyText(value,finance.currency,lang)}</bdi>;
  let total=0n,available=0n;
  const rows=entries.filter(r=>r.date.startsWith(month)).map(r=>{
    total+=scaled(r.value);
    const previous=available;
    available=monthly(plan,total).available;
    return {...r,share:available-previous};
  });
  const existing=draft && draft.plan.receipts?.find(r=>r.id===draft.entry.id);
  function begin(row?:Receipt){
    origin.current=id+(row?.id??"");
    ask(undefined);
    edit({initial:finance,plan,entry:row??{id:crypto.randomUUID(),date:today,value:""}});
    warn("");report("");
  }
  async function submit(event:FormEvent){
    event.preventDefault();
    if(!draft || busy)return;
    const {entry,initial,plan}=draft;
    const value=amount(entry.value);
    if(!value || !scaled(value)){
      warn(ar?"أدخل مبلغًا أكبر من صفر بحد أقصى ١٥ رقمًا صحيحًا و٤ منازل عشرية.":"Enter a positive amount with up to 15 whole digits and 4 decimal places.");
      document.getElementById(id+"sum")?.focus();return;
    }
    const prior=plan.receipts??[];
    const remove=confirm==="delete";
    if(entry.date.slice(0,7)!==month || (!existing && entry.date!==today)){
      warn(ar?"تغيّر اليوم. افتح التسجيل مجددًا.":"Date changed. Reopen the form.");return;
    }
    if(!confirm && prior.some(r=>r.id!==entry.id && r.date===entry.date && scaled(r.value)===scaled(value))){
      ask("duplicate");return;
    }
    const receipts=remove?prior.filter(r=>r.id!==entry.id):existing?
      prior.map(r=>r.id===entry.id?{...entry,value}:r):[...prior,{...entry,value}];
    lock(true);
    try{
      saved(await saveBudget(initial,{...plan,receipts}));
      edit(undefined);report(remove?(ar?"حُذفت الدفعة":"Receipt deleted"):ar?"حُفظ القبض":"Receipt saved");
    }catch(e){
      warn(e instanceof FinanceConflict?(ar?"تغيّرت الميزانية. أعد تحميل الصفحة.":"Budget changed. Reload the page."):
        (ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again."));
    }finally{lock(false);}
  }
  return <div className="receipts">
    <strong>{ar?"المقبوض هذا الشهر":"Received this month"} · {format(total)}</strong>
    <p>{ar?"المتاح الفعلي":"Actually available"} · {format(available)}</p>
    <small>{ar?"نحمي المصاريف والالتزامات والاحتياطي مرة واحدة من مجموع المقبوض شهريًا.":"Expenses, commitments and reserve are protected once per month across all receipts."}</small>
    {notice && <p role="status">{notice}</p>}
    {draft?<form className="source-editor" noValidate onSubmit={submit}>
      <fieldset disabled={busy}>
        <strong>{dayLabel(draft.entry.date,lang)} · {draft.initial.currency}</strong>
        <label htmlFor={id+"sum"}>{ar?"المبلغ المقبوض":"Amount received"}</label>
        <input id={id+"sum"} aria-describedby={error?id+"error":undefined} dir="ltr" required autoFocus autoComplete="off" inputMode="decimal"
          disabled={confirm==="delete"} value={draft.entry.value} onChange={e=>{ask(undefined);warn("");edit({...draft,entry:{...draft.entry,value:e.target.value}});}}/>
        {error && <p id={id+"error"} role="alert">{error}</p>}
        {confirm && <p role="alert">{confirm==="delete"?(ar?"هل تحذف هذه الدفعة وتعيد الحساب؟":"Delete this receipt and recalculate?"):
          (ar?"سُجّلت دفعة مماثلة في اليوم نفسه. تأكد أنها دفعة منفصلة.":"Same amount already recorded on this day. Confirm this is separate.")}</p>}
        <button id={id+"submit"} className="primary">{confirm==="delete"?(ar?"تأكيد الحذف":"Confirm deletion"):
          confirm==="duplicate"?(ar?"تسجيل دفعة أخرى":"Confirm separate receipt"):
          existing?(ar?"حفظ التصحيح":"Save correction"):(ar?"تأكيد القبض":"Confirm receipt")}</button>
        {existing && confirm!=="delete" && <button type="button" className="cancel" onClick={()=>{
          edit({...draft,entry:existing});ask("delete");warn("");
          requestAnimationFrame(()=>document.getElementById(id+"submit")?.focus());
        }}>{ar?"حذف الدفعة":"Delete receipt"}</button>}
        <button type="button" className="cancel" onClick={()=>edit(undefined)}>{ar?"إلغاء":"Cancel"}</button>
      </fieldset>
    </form>:<button type="button" id={id} className="dream-toggle" onClick={()=>begin()}>{ar?"تسجيل قبض":"Record receipt"}</button>}
    {rows.map(r=><div key={r.id} className="receipt-row">
      <span>{dayLabel(r.date,lang)} · {format(scaled(r.value))}</span>
      <span>{ar?"المتاح من الدفعة":"Available from payment"} · {format(r.share)}</span>
      {!draft && <button type="button" id={id+r.id} className="dream-toggle"
        onClick={()=>begin({id:r.id,date:r.date,value:r.value})}>{ar?"تصحيح الدفعة":"Correct payment"} · {format(scaled(r.value))}</button>}
    </div>)}
    {entries.some(r=>!r.date.startsWith(month)) && <details>
      <summary>{ar?"دفعات الأشهر السابقة":"Earlier receipts"}</summary>
      {entries.filter(r=>!r.date.startsWith(month)).map(r=><p key={r.id}>{dayLabel(r.date,lang)} · {format(scaled(r.value))}</p>)}
    </details>}
  </div>;
}
