import {useEffect,useState} from "react";
import {alternative,calendarClashes,clashes,signature} from "./clashes";
import {readPeriods,type Period,defaultMinutes} from "./freeTime";
import {resolveClash,type Scheduled} from "./steps";
import {dayLabel,timeLabel,type Language} from "./labels";
import {durationLabel} from "./Weekly";
import {Icon} from "./icons";

type Props={week?:string;visible:Scheduled[];rows:Scheduled[];now:string;lang:Language;saved:(rows:Scheduled[])=>void};
function rules(){
  try{return readPeriods();}catch{return undefined;}
}
export function Clashes(props:Props){
  const [periods,setPeriods]=useState(rules);
  useEffect(()=>{
    const refresh=()=>setPeriods(rules());
    window.addEventListener("storage",refresh);
    window.addEventListener("periods",refresh);
    return ()=>{window.removeEventListener("storage",refresh);window.removeEventListener("periods",refresh);};
  },[]);
  const [message,setMessage]=useState("");
  return <>
    {message && <p className="saved" role="status">{message}</p>}
    {(props.week?calendarClashes(props.visible,props.rows,props.now,props.week):clashes(props.visible,props.now)).map(pair=>
      <Choice {...props} key={JSON.stringify([pair.map(signature),periods])} pair={pair} periods={periods} notify={setMessage}/>
    )}
  </>;
}

function Choice({pair,periods,rows,now,lang,saved,notify}:Props & {
  pair:Scheduled[];periods?:Period[];notify:(message:string)=>void
}){
  const ar=lang==="ar";
  const [declined,decline]=useState(false);
  const [choice,select]=useState<{step:Scheduled;target?:string}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const targets=pair.map(s=>periods && alternative(s,rows,periods,now));
  const offer=!declined && targets.some(Boolean);
  const pinned=pair.find(s=>s.pinned);
  const stamp=(at:string)=>dayLabel(at.slice(0,10),lang,true)+" · "+timeLabel(at.slice(11),lang);
  const label=(s:Scheduled)=>s.goal+" · "+s.action+(pair.every(p=>p.goal===s.goal && p.action===s.action)?" · "+stamp(s.date+"T"+s.time):"");
  const action=(s:Scheduled,to?:string)=>to?
    (ar?"نقل ":"Move ")+label(s)+(ar?" إلى ":" to ")+stamp(to):
    (ar?"تخطّي جلسة ":"Skip ")+label(s)+(ar?" هذه فقط":" this time only");
  async function confirm(){
    if(!choice || busy) return;
    setBusy(true);
    try{
      const updated=await resolveClash(pair,choice.step,choice.target);
      notify(choice.target?(ar?"نُقلت الجلسة إلى ":"Session moved to ")+stamp(choice.target):
        (ar?"تم تخطّي جلسة واحدة.":"One session skipped."));
      saved(updated);
    }catch{setError(true);setBusy(false);}
  }
  return <section className="time-allocation planner clash" aria-label={ar?"تعارض جلستين":"Session conflict"}>
    <h2>{ar?"تعارض جلستين":"Session conflict"}</h2>
    {pair.map(s=><div key={signature(s)} className="period-row">
      <Icon name="clock"/><div><bdi>{label(s)}</bdi>
      <small>{stamp(s.date+"T"+s.time)} · {s.university==="submission"?(ar?"موعد تسليم":"Deadline"):durationLabel(s.duration??defaultMinutes,lang)}</small></div>
    </div>)}
    {pair.every(s=>s.university)?<p>{ar?"موعدان جامعيان ثابتان. راجع التفاصيل لتصحيح التاريخ أو الساعة.":"Both appointments are fixed. Check their details to correct the date or time."}</p>:
    !periods?<p role="alert">{ar?"تعذّرت قراءة الفترات. أعد فتح التقويم.":"Cannot read periods. Reopen Calendar."}</p>:
    choice?<div aria-live="polite">
      <strong>{action(choice.step,choice.target)}</strong>
      <p>{ar?"يبقى في موعده":"Stays scheduled"} · <bdi>{label(pair.find(s=>signature(s)!==signature(choice.step))!)}</bdi></p>
      <small>{ar?"لا تتغيّر بقية الجلسات.":"All other sessions stay unchanged."}</small>
      {error && <p role="alert">{ar?"تعذّر الحفظ. أعد فتح التقويم لمراجعة المواعيد.":"Could not save. Reopen Calendar to review times."}</p>}
      <button className="primary" disabled={busy} onClick={confirm}><Icon name="check"/>{choice.target?(ar?"تأكيد النقل":"Confirm move"):(ar?"تأكيد التخطّي":"Confirm skip")}</button>
      <button disabled={busy} onClick={()=>{select(undefined);setError(false);}}>{ar?"إلغاء":"Cancel"}</button>
    </div>:<>
      <small>{pinned && !pair.every(s=>s.pinned)?(ar?"الأولوية للمثبّت · ":"Pinned first · ")+label(pinned):
        (ar?"اختر ما يناسب أولوياتك ومواعيد التسليم.":"Choose based on your priorities and deadlines.")}</small>
      <p>{offer?(ar?"أوقات شاغرة خلال 7 أيام":"Open times within 7 days"):
        declined?(ar?"اختر جلسة لتخطّيها.":"Choose a session to skip."):
        (ar?"لا وقت شاغر يكفي خلال 7 أيام.":"No suitable opening within 7 days.")}</p>
      {pair.map((s,i)=>s.university || (offer && !targets[i])?null:
        <button key={signature(s)} className="period-add" onClick={()=>select({step:s,target:offer?targets[i]:undefined})}>
          {action(s,offer?targets[i]:undefined)}
        </button>)}
      {offer && <button onClick={()=>decline(true)}>{ar?"رفض البدائل":"Decline alternatives"}</button>}
      {declined && <button onClick={()=>decline(false)}>{ar?"عرض البدائل":"Show alternatives"}</button>}
    </>}
  </section>;
}
