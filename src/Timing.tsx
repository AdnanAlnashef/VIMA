import {useId,useState} from "react";
import {Icon} from "./icons";
import {dayLabel,timeLabel,type Language} from "./labels";
import {moveAppointment,OccupiedDate,localMinuteOf,onTime,ReviewConflict,reviewStep,type Scheduled} from "./steps";
import {stepActionId} from "./weeks";
import "./timing.css";

const now=()=>localMinuteOf(new Date().toISOString());
type Props={step:Scheduled;lang:Language;saved:(row:Scheduled,performed:boolean)=>void};
export function Timing({step,lang,saved}:Props){
  const id=useId();
  const ar=lang==="ar";
  const [open,setOpen]=useState(false);
  const [moving,setMoving]=useState(false);
  const [draft,setDraft]=useState("");
  const [day,hour]=draft.split("T");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const planned=step.date+"T"+step.time;
  const actual=step.localTimes?.actual??(step.completedAt && localMinuteOf(step.completedAt));
  const logged=step.localTimes?.logged??(step.completedAt && localMinuteOf(step.recordedAt??step.completedAt));
  function begin(value:string,move=false){
    setDraft(value);setMoving(move);setError("");
  }
  function line(icon:"reschedule"|"calendar"|"punctual"|"logged",label:string,value:string){
    return <div className="stamp"><Icon name={icon}/><div>{label}
      <time dateTime={value}>{dayLabel(value.slice(0,10),lang,true)} · {timeLabel(value.slice(11),lang)}</time>
    </div></div>;
  }
  async function save(){
    const date=new Date(draft);
    if(!Number.isFinite(date.getTime()) || localMinuteOf(date.toISOString())!==draft){
      setError(ar?"اختر تاريخًا ووقتًا صالحين.":"Choose a valid date and time.");return;
    }
    if(moving && (draft<=now() || draft===planned)){
      setError(ar?"اختر موعدًا جديدًا في المستقبل.":"Choose a different future appointment.");return;
    }
    if(!moving && draft>(logged??now())){
      setError(ar?"لا يمكن أن يكون التنفيذ بعد وقت التسجيل.":"Execution cannot be after recording.");return;
    }
    setError("");
    setBusy(true);
    try{saved(await (moving?moveAppointment(step,draft):reviewStep(step,"done",date.toISOString())),!moving);setDraft("");}
    catch(reason){setError(reason instanceof OccupiedDate?
      (ar?"توجد جلسة لهذا الهدف في هذا اليوم. اختر يومًا آخر.":"This goal already has a session that day. Choose another date."):
      reason instanceof ReviewConflict?
      (ar?"تغيّرت الخطوة. أعد فتح التطبيق.":"Step changed. Reopen the app."):
      (ar?"تعذّر حفظ الوقت. حاول مجددًا.":"Could not save time. Try again."));}
    finally{setBusy(false);}
  }
  return <div className="timing">
    <button className="time-toggle" aria-expanded={open} aria-describedby={stepActionId(step)}
      onClick={()=>{setOpen(!open);setDraft("");setError("");}}>
      <Icon name="punctual"/>{ar?"تفاصيل التوقيت":"Timing details"}<Icon name="down"/>
    </button>
    {open && <div className="time-log">
      {line("calendar",ar?"الموعد الأصلي":"Original appointment",step.originalAt??planned)}
      {step.originalAt && line("reschedule",ar?"الموعد الجديد":"New appointment",planned)}
      {actual && logged && <>
        {line("punctual",ar?"وقت التنفيذ":"Performed",actual)}
        {line("logged",ar?"وقت التسجيل":"Recorded",logged)}
        <strong>{onTime(step)?(ar?"في الموعد":"On time"):(ar?"بعد الموعد":"Late")}</strong>
      </>}
      {!draft && <>
        {!step.university && !actual && !step.skippedAt && planned>now() && <button onClick={()=>begin(planned,true)}><Icon name="reschedule"/>{ar?"نقل الموعد":"Reschedule"}</button>}
        {!actual && planned<=now() && <button onClick={()=>begin(planned)}><Icon name="confirmed"/>{ar?"نفّذت في الموعد":"Performed as scheduled"}</button>}
        <button onClick={()=>begin(actual||now())}><Icon name="edit"/>{actual?
          (ar?"تصحيح وقت التنفيذ":"Correct execution time"):(ar?"تحديد وقت التنفيذ":"Set execution time")}</button>
      </>}
      {draft && <fieldset disabled={busy} className="time-fields">
        <small>{moving?(ar?"يُقاس الالتزام بالموعد الجديد لهذه الخطوة فقط.":"Only this step will use the new appointment.") : ar?"وقت التسجيل محفوظ تلقائيًا. حدّد متى نفّذت الخطوة.":"Recording time is automatic. Enter when you did the step."}</small>
        {moving && step.extras && <small>{ar?"تُلغى دقائق التعويض إذا انتقلت الجلسة إلى كتاب آخر أو تجاوزت الأجل.":"Make-up minutes are removed if this session changes books or moves beyond the deadline."}</small>}
        <div className="when">
          <div>
            <label htmlFor={id+"day"}>{moving?(ar?"التاريخ الجديد":"New date"):ar?"تاريخ التنفيذ":"Execution date"}</label>
            <div className="field"><Icon name="calendar"/>
              <span aria-hidden="true">{day?dayLabel(day,lang):"—"}</span>
              <input id={id+"day"} type="date" value={day} onChange={e=>{setDraft(e.target.value+"T"+hour);setError("");}}/>
            </div>
          </div>
          <div>
            <label htmlFor={id+"hour"}>{moving?(ar?"الوقت الجديد":"New time"):ar?"ساعة التنفيذ":"Execution time"}</label>
            <div className="field"><Icon name="clock"/>
              <span aria-hidden="true">{hour?timeLabel(hour,lang):"—"}</span>
              <input id={id+"hour"} type="time" value={hour} onChange={e=>{setDraft(day+"T"+e.target.value);setError("");}}/>
            </div>
          </div>
        </div>
        {error && <span role="alert">{error}</span>}
        <button className="primary" onClick={save}><Icon name="check"/>{moving?(ar?"تأكيد نقل الموعد":"Confirm reschedule"):ar?"حفظ وقت التنفيذ":"Save execution time"}</button>
        <button className="cancel" onClick={()=>{setDraft("");setError("");}}>{ar?"إلغاء":"Cancel"}</button>
      </fieldset>}
    </div>}
  </div>;
}
