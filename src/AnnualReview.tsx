import {DateInput} from "./DateInput";
import {useState} from "react";
import {Growth} from "./Growth";
import {localMinuteOf,reviewStep,type Scheduled} from "./steps";
import {datesFrom,weekOf} from "./weeks";
import {locales,type Language} from "./labels";

const unanswered=(s:Scheduled)=>!s.completedAt && !s.skippedAt;

export function AnnualRates({due,start,end,lang}:{due:Scheduled[];start:string;end:string;lang:Language}){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang],{maximumFractionDigits:1});
  const pending=due.filter(unanswered).length;
  function rate(slots:Scheduled[]){
    if(slots.some(unanswered))return ar?"بانتظار التأكيد":"Awaiting confirmation";
    return n(100*slots.filter(s=>s.completedAt).length/slots.length)+"%";
  }
  const groups=new Map<string,Scheduled[]>();
  for(const s of due){
    const key=JSON.stringify([s.dream,s.goal,!!s.isPrivate]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(s);
  }
  const boundary=weekOf(datesFrom(end,1));
  if(!due.length)return null;
  return <section className="annual-rates">
    <div role="status">
      <strong>{ar?"جلسات غير مؤكدة ":"Unconfirmed sessions "}{n(pending)}</strong>
      <div>{ar?"الالتزام العام · ":"Overall adherence · "}{rate(due)}</div>
    </div>
    <small>{ar?"نقسم المنجز على المستحق. تتوقف فقط النسب والمقارنات التي تنقصها ردود.":"Completed divided by due. Only rates and comparisons with missing replies are deferred."}</small>
    {[...groups].map(([key,slots])=><div key={key} className="review-item">
      <bdi>{slots[0].goal}</bdi> · {rate(slots)}
      {datesFrom(boundary,-56)>=start && <Growth history={slots} start={boundary} lang={lang}/>}
    </div>)}
  </section>;
}

export function ConfirmSession({slot,lang,saved}:{slot:Scheduled;lang:Language;saved:(s:Scheduled)=>void}){
  const ar=lang==="ar";
  const [stamp,setStamp]=useState(slot.date+"T"+slot.time);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!unanswered(slot))return null;
  if(slot.archivedAt)return <small>{ar?"جلسة مؤرشفة":"Archived session"}</small>;
  async function mark(done:boolean){
    if(busy)return;
    const date=new Date(stamp);
    if(done && (!Number.isFinite(date.getTime()) || localMinuteOf(date.toISOString())!==stamp || date.getTime()>Date.now())){
      setError(ar?"حدّد وقت تنفيذ صالحًا حتى الآن.":"Choose a valid execution time up to now.");return;
    }
    setBusy(true);setError("");
    try{saved(await reviewStep(slot,done?"done":"skipped",done?date.toISOString():undefined));}
    catch{setError(ar?"تعذّر الحفظ. راجع السجل وأعد المحاولة.":"Could not save. Check the log and retry.");}
    finally{setBusy(false);}
  }
  return <fieldset className="annual-confirm" disabled={busy}>
    <legend>{ar?"تأكيد الجلسة":"Confirm session"} · <bdi>{slot.action}</bdi></legend>
    <label>{ar?"وقت التنفيذ الفعلي":"Actual execution time"}
      <DateInput aria-label={ar?"وقت التنفيذ الفعلي":"Actual execution time"} type="datetime-local" value={stamp} onChange={e=>{setStamp(e.target.value);setError("");}}/>
    </label>
    {error && <p role="alert">{error}</p>}
    <button className="privacy-control" onClick={()=>mark(true)}>{ar?"تأكيد التنفيذ":"Confirm done"}</button>
    <button className="privacy-control" onClick={()=>mark(false)}>{ar?"تأكيد عدم التنفيذ":"Confirm missed"}</button>
  </fieldset>;
}
