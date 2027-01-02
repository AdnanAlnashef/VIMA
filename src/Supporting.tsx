import {DateInput} from "./DateInput";
import {useEffect,useRef,useState} from "react";
import {AlreadyLinked,compareTime,EvidenceChanged,hoursInMinutes,type Evidence,type LinkedGoal,type Path} from "./timeEvidence";
import {linkGoal,loadSteps,localMinuteOf,toggleLinkedGoal,type Scheduled} from "./steps";
import {dayLabel,locales,type Language} from "./labels";
import {Icon} from "./icons";
import "./supporting.css";

const words={
  ar:{open:"مقارنة الوقت",need:"الساعات المطلوبة",first:"من تاريخ",last:"حتى تاريخ",check:"حساب المتاح",
    hint:"قدّر الوقت الإضافي الذي تحتاجه خلال الفترة. نخصم كل الحجوزات بما فيها جلسات هذا الهدف من الفراغ المتبقي.",
    hours:"أدخل عدد ساعات موجبًا، مثل 4 أو 1.5.",range:"اختر فترة تبدأ اليوم أو بعده ولا تتجاوز 366 يومًا.",
    missing:"بيانات الفراغ ناقصة. سجّل فراغ كل يوم في التقويم من «توزيع الوقت» ثم أعد الحساب.",
    failed:"تعذّر الوصول إلى البيانات. حاول مجددًا.",stale:"تغيّرت البيانات. أعد الحساب قبل الموافقة.",
    duplicate:"هذا الهدف المساند مضاف بالفعل.",needed:"المطلوب",available:"المتاح",gap:"العجز",enough:"الوقت المتاح يكفي.",
    capacity:"فراغ مسجّل متبقٍ",fixed:"التزامات ثابتة",booked:"مواعيد محجوزة",source:"من سجل التقويم",
    scope:"تقليل النطاق",deadline:"تمديد المهلة",release:"تحرير وقت",choose:"اختر هدفًا مساندًا",
    title:"اسم الهدف المساند",save:"إضافة الهدف المساند",ignore:"تجاهل الاقتراح",edit:"تعديل المقارنة",cancel:"إلغاء",
    linked:"هدف مساند",notice:"يُضاف تحت هدفك في اللوحة دون حجز وقت أو تعديل خطتك.",added:"أُضيف الهدف المساند دون موعد.",
    done:"إنهاء الهدف المساند",undo:"التراجع عن إنهاء الهدف المساند",finished:"مكتمل"},
  en:{open:"Compare time",need:"Hours needed",first:"From date",last:"Through date",check:"Check availability",
    hint:"Estimate additional time for this period. We deduct all bookings, including this goal’s sessions, from remaining free hours.",
    hours:"Enter positive hours, such as 4 or 1.5.",range:"Choose up to 366 days starting today or later.",
    missing:"Free hours are missing. Record each day in Calendar under Time allocation, then check again.",
    failed:"Could not access your data. Try again.",stale:"Data changed. Check availability again before approving.",
    duplicate:"This supporting goal already exists.",needed:"Needed",available:"Available",gap:"Shortfall",enough:"You have enough time.",
    capacity:"Remaining recorded hours",fixed:"Fixed commitments",booked:"Booked appointments",source:"From your calendar",
    scope:"Reduce scope",deadline:"Extend deadline",release:"Free up time",choose:"Choose a supporting goal",
    title:"Supporting goal name",save:"Add supporting goal",ignore:"Ignore suggestion",edit:"Edit comparison",cancel:"Cancel",
    linked:"Supporting goal",notice:"Adds a goal to your board without booking time or changing your plan.",added:"Supporting goal added without a booking.",
    done:"Complete supporting goal",undo:"Undo supporting goal completion",finished:"Completed"}
};
function duration(n:number,lang:Language){
  const ar=lang==="ar";
  const units=(v:number,h:boolean)=>ar?
    (v===1?(h?"ساعة":"دقيقة"):v===2?(h?"ساعتان":"دقيقتان"):v.toLocaleString(locales.ar)+" "+(h?(v>=3&&v<=10?"ساعات":"ساعة"):(v>=3&&v<=10?"دقائق":"دقيقة"))):
    v+(h?" h":" min");
  const h=Math.floor(n/60),m=n%60;
  return [h?units(h,true):"",m||!h?units(m,false):""].filter(Boolean).join(ar?" و":" ");
}
function period(e:Evidence,lang:Language){
  return dayLabel(e.first,lang)+(e.first===e.last?"":" – "+dayLabel(e.last,lang));
}
function suggestion(path:Path,e:Evidence,lang:Language){
  const gap=duration(e.needed-e.available,lang);
  const time=duration(e.available,lang);
  if(lang==="ar") return {
    scope:e.available?"اختيار أهم جزء يناسب المتاح · "+time:"تحديد ما يمكن تأجيله من العمل",
    deadline:"اختيار مهلة جديدة تستوعب النقص · "+gap,
    release:"مراجعة التزاماتي لتوفير وقت إضافي · "+gap
  }[path];
  return {scope:e.available?"Prioritize work that fits in "+time:"Identify work to defer",
    deadline:"Find a later deadline allowing another "+gap,release:"Review commitments to free up "+gap}[path];
}

type Props={parent:Scheduled;lang:Language};
export function LinkedGoals({parent,lang,update}:Props & {update?:(row:Scheduled)=>void}){
  const t=words[lang];
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<{id:string;duplicate:boolean}>();
  async function toggle(goal:LinkedGoal){
    if(!update || busy)return;
    setBusy(true);setError(undefined);
    try{update(await toggleLinkedGoal(parent,goal));}
    catch(e){setError({id:goal.id,duplicate:e instanceof AlreadyLinked});}
    finally{setBusy(false);}
  }
  return <>{parent.supporting?.map(g=><div key={g.id} className="linked-goal">
    <small>{t.linked} · {t[g.path]}{g.doneAt && " · "+t.finished}</small>
    <strong dir="auto">{g.title}</strong>
    <small>{period(g.reason,lang)}</small>
    <small>{t.needed} · {duration(g.reason.needed,lang)} / {t.available} · {duration(g.reason.available,lang)}</small>
    {update && <button className="cancel" aria-label={(g.doneAt?t.undo:t.done)+" · "+g.title} disabled={busy} onClick={()=>toggle(g)}>
      <Icon name={g.doneAt?"undo":"check"}/>{g.doneAt?t.undo:t.done}
    </button>}
    {error?.id===g.id && <p role="alert">{error.duplicate?t.duplicate:t.failed}</p>}
  </div>)}</>;
}

export function Supporting({parent,lang,today,saved}:Props & {today:string;saved:(row:Scheduled)=>void}){
  const t=words[lang];
  const [open,setOpen]=useState(false);
  const [hours,setHours]=useState("");
  const [first,setFirst]=useState(today);
  const [last,setLast]=useState(today);
  const [evidence,setEvidence]=useState<Evidence>();
  const [path,setPath]=useState<Path>();
  const [title,setTitle]=useState("");
  const [busy,setBusy]=useState(false);
  const [added,setAdded]=useState(false);
  const [error,setError]=useState<"missing"|"hours"|"range"|"stale"|"duplicate"|"failed">();
  const heading=useRef<HTMLHeadingElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{heading.current?.focus();},[evidence]);
  function reset(){
    setEvidence(undefined);setError(undefined);setPath(undefined);setTitle("");
  }
  function close(){
    reset();setHours("");setOpen(false);setFirst(today);setLast(today);
    requestAnimationFrame(()=>trigger.current?.focus());
  }
  async function check(){
    setBusy(true);reset();
    try{
      const rows=await loadSteps();
      const result=compareTime({first,last,needed:hoursInMinutes(hours)},rows,localMinuteOf(new Date().toISOString()));
      if(typeof result==="string")setError(result);
      else setEvidence(result);
    }catch{setError("failed");}
    finally{setBusy(false);}
  }
  async function add(){
    if(!evidence || !path || !title.trim() || busy)return;
    setBusy(true);setError(undefined);
    try{
      saved(await linkGoal(parent,{parent:parent.id,id:crypto.randomUUID(),path,title:title.trim(),reason:evidence,createdAt:new Date().toISOString()}));
      close();setAdded(true);
    }catch(e){
      if(e instanceof EvidenceChanged){reset();setError("stale");}
      else setError(e instanceof AlreadyLinked?"duplicate":"failed");
    }finally{setBusy(false);}
  }
  const gap=evidence?evidence.needed-evidence.available:0;
  return <section className="supporting">
    <button className="availability-toggle" ref={trigger} disabled={busy} aria-expanded={open}
      onClick={()=>{if(open)close();else{setAdded(false);setOpen(true);}}}>
      <Icon name="clock"/>{t.open}<Icon name="down"/>
    </button>
    {added && <p role="status">{t.added}</p>}
    {open && <div className="support-body">
      {!evidence?<fieldset disabled={busy} onChange={()=>setError(undefined)}>
        <small>{t.hint}</small>
        <label>{t.need}<input inputMode="decimal" value={hours} onChange={e=>setHours(e.target.value)}/></label>
        <div className="slot">
          <label>{t.first}<DateInput aria-label={t.first} type="date" min={today} value={first} onChange={e=>{
            setFirst(e.target.value);if(last<e.target.value)setLast(e.target.value);
          }}/></label>
          <label>{t.last}<DateInput aria-label={t.last} type="date" min={first} value={last} onChange={e=>setLast(e.target.value)}/></label>
        </div>
        <button className="primary" onClick={check}>{t.check}</button>
      </fieldset>:<>
        <h3 ref={heading} tabIndex={-1}>{t.source}</h3>
        <small>{period(evidence,lang)}</small>
        <div className="time-proof">
          <small>{t.capacity} · {duration(evidence.capacity,lang)}</small>
          <small>{t.fixed} · {duration(evidence.capacity-evidence.booked-evidence.available,lang)}</small>
          <small>{t.booked} · {duration(evidence.booked,lang)}</small>
          <p>{t.needed} · {duration(evidence.needed,lang)}</p>
          <p>{t.available} · {duration(evidence.available,lang)}</p>
          <strong>{gap>0?t.gap+" · "+duration(gap,lang):t.enough}</strong>
        </div>
        {gap>0 && <fieldset disabled={busy}>
          <legend>{t.choose}</legend>
          {(["scope","deadline","release"] as const).map(key=>
            <button key={key} className="support-route" aria-pressed={path===key}
              onClick={()=>{setPath(key);setError(undefined);setTitle(suggestion(key,evidence,lang));}}>
              <strong>{path===key && <Icon name="check"/>}{t[key]}</strong>
              <small>{suggestion(key,evidence,lang)}</small>
            </button>)}
          {path && <>
            <label>{t.title}<input dir="auto" value={title} onChange={e=>{setTitle(e.target.value);setError(undefined);}}/></label>
            <small>{t.notice}</small>
            <button className="primary" disabled={!title.trim()} onClick={add}>{t.save}</button>
          </>}
        </fieldset>}
        <button className="cancel" disabled={busy} onClick={reset}>{t.edit}</button>
      </>}
      {error && <p role="alert">{t[error]}</p>}
      <button className="cancel" disabled={busy} onClick={close}>{gap>0?t.ignore:t.cancel}</button>
    </div>}
  </section>;
}