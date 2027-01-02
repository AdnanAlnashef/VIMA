import {DateInput} from "./DateInput";
import {useId,useRef,useState,type FormEvent} from "react";
import {localDay,localMinuteOf,schedule,AppointmentConflict,DuplicateAppointment,OutcomeConflict,type Scheduled,type UniversityKind} from "./steps";
import {Icon} from "./icons";
import {dayLabel,timeLabel,locales,type Language} from "./labels";
import "./university.css";

const words={
  ar:{title:"موعد جامعي",subject:"المادة",kind:"نوع الموعد",exam:"امتحان",submission:"تسليم مشروع",
    date:"تاريخ الموعد",time:"ساعة الموعد",save:"حفظ الموعد",edit:"حفظ التعديل",cancel:"إلغاء",
    hint:"موعد ثابت بتذكير مستقل داخل VIMA. إنهاء التحضير لا يؤكّد الامتحان أو التسليم.",
    saved:"حُفظ الموعد",missing:"اكتب اسم المادة.",invalid:"اختر تاريخًا وساعة صالحين في المستقبل.",
    duplicate:"الموعد مسجّل بالفعل. راجع المادة والنوع والوقت.",changed:"تغيّر الموعد. أعد فتحه قبل التعديل.",
    failed:"تعذّر حفظ الموعد. أعد المحاولة."},
  en:{title:"University appointment",subject:"Subject",kind:"Appointment type",exam:"Exam",submission:"Project submission",
    date:"Appointment date",time:"Appointment time",save:"Save appointment",edit:"Save changes",cancel:"Cancel",
    hint:"Fixed appointment with its own VIMA reminder. Finishing preparation does not confirm the exam or submission.",
    saved:"Appointment saved",missing:"Enter a subject.",invalid:"Choose a valid future date and time.",
    duplicate:"Already scheduled. Check the subject, type and time.",changed:"Appointment changed. Reopen it before editing.",
    failed:"Could not save this appointment. Retry."}
};
export function universityLabels(rows:Scheduled[],lang:Language){
  return rows.map(row=>row.university?{...row,action:words[lang][row.university]}:row);
}

type Props={lang:Language;steps:Scheduled[];onSave:(step:Scheduled,rows:Scheduled[])=>void};
export function University(props:Props){
  const {lang}=props;
  const t=words[lang];
  const [open,toggle]=useState(false);
  const [success,notice]=useState<Scheduled>();
  const trigger=useRef<HTMLButtonElement>(null);
  function close(){toggle(false);trigger.current?.focus();}
  const current=success && props.steps.find(s=>s.id===success.id);
  return <section className="time-allocation university">
    <button className="availability-toggle" aria-expanded={open} ref={trigger}
      onClick={()=>{notice(undefined);toggle(!open);}}>
      <Icon name="university"/>{t.title}<Icon name="down"/>
    </button>
    {open && <UniversityForm {...props} cancel={close} onSave={(step,rows)=>{
      props.onSave(step,rows);notice(step);close();
    }}/>}
    {current && <p className="planner" role="status">{t.saved} · <bdi>{current.goal}</bdi> · {current.action} · {dayLabel(current.date,lang)} · {timeLabel(current.time,lang)}</p>}
  </section>;
}

export function UniversityForm({initial,lang,steps,onSave,cancel}:Props & {initial?:Scheduled;cancel?:()=>void}){
  const t=words[lang];
  const id=useId();
  const [subject,setSubject]=useState(initial?.goal??"");
  const [kind,setKind]=useState<UniversityKind>(initial?.university??"exam");
  const [date,setDate]=useState(initial?.date??localDay());
  const ar=lang==="ar";
  const [advance,setAdvance]=useState(!!initial?.advance);
  const [custom,setCustom]=useState(String(initial?.advance?.days??""));
  const [lead,setLead]=useState(initial?.advance && ![1,3,5,7].includes(initial.advance.days)?"custom":String(initial?.advance?.days??3));
  const [daily,setDaily]=useState(initial?.advance?.time??"09:00");
  const input=lead==="custom"?custom.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)):lead;
  const days=/^\d+$/.test(input)?Number(input):0;
  const validLead=Number.isInteger(days) && days>=1 && days<=365 && !!daily;
  const [time,setTime]=useState(initial?.time??"");
  const [error,warn]=useState<"missing"|"invalid"|"duplicate"|"changed"|"failed">();
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const subjects=[...new Set(steps.filter(s=>s.university && !s.isPrivate).map(s=>s.goal))];
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving.current)return;
    const goal=subject.trim().normalize();
    const planned=date+"T"+time;
    const instant=new Date(planned);
    if(!goal){warn("missing");return;}
    if(!Number.isFinite(+instant) || date>="9998-12-31" || localMinuteOf(instant.toISOString())!==planned ||
       planned<=localMinuteOf(new Date().toISOString())){warn("invalid");return;}
    if(advance && !validLead)return;
    saving.current=true;
    setBusy(true);warn(undefined);
    try{
      const result=await schedule({goal,action:t[kind],date,time,university:kind,advance:advance?{days,time:daily}:undefined,
        isPrivate:initial?.isPrivate,duration:kind==="submission"?1:undefined},initial);
      onSave(result.step,result.rows);
    }catch(e){
      warn(e instanceof DuplicateAppointment?"duplicate":e instanceof OutcomeConflict?"changed":
        e instanceof AppointmentConflict?"invalid":"failed");
    }finally{saving.current=false;setBusy(false);}
  }
  return <form className="planner university-form" noValidate onSubmit={submit}>
    <small>{t.hint}</small>
    <fieldset disabled={busy} onChange={()=>warn(undefined)}>
      <label>{t.subject}<input type="text" dir="auto" list={id} value={subject} autoComplete="off"
        onChange={e=>setSubject(e.target.value)}/></label>
      <datalist id={id}>{subjects.map(s=><option key={s} value={s}/>)}</datalist>
      <fieldset className="university-kind">
        <legend>{t.kind}</legend>
        <div className="university-slot">
          {(["exam","submission"] as const).map(value=><label key={value}>
            <input type="radio" name={id+"-kind"} value={value} checked={kind===value}
              onChange={()=>setKind(value)}/>{t[value]}
          </label>)}
        </div>
      </fieldset>
      <div className="university-slot">
        <label>{t.date}<DateInput aria-label={t.date} type="date" min={localDay()} max="9998-12-30" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>{t.time}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      </div>
      <div className="advance-fields">
        <button type="button" className="privacy-control" role="switch" aria-checked={advance}
          aria-label={ar?"تذكير مسبق يومي":"Daily advance reminder"} onClick={()=>setAdvance(!advance)}>
          {ar?"تذكير مسبق يومي":"Daily advance reminder"} · {advance?(ar?"مفعّل":"On"):(ar?"متوقف":"Off")}
        </button>
        {advance && <>
          <label>{ar?"بدء التذكير قبل الموعد":"Start before the appointment"}
            <select value={lead} onChange={e=>setLead(e.target.value)}>
              {[1,3,5,7].map(d=><option key={d} value={d}>{ar?(d===1?"يوم واحد":d.toLocaleString(locales.ar)+" أيام"):d+(d===1?" day":" days")}</option>)}
              <option value="custom">{ar?"مدة مخصصة":"Custom"}</option>
            </select>
          </label>
          {lead==="custom" && <label>{ar?"عدد الأيام":"Days before"}<input inputMode="numeric" maxLength={3} value={custom} onChange={e=>setCustom(e.target.value)}/></label>}
          <label>{ar?"ساعة التذكير اليومية":"Daily reminder time"}<input type="time" value={daily} onChange={e=>setDaily(e.target.value)}/></label>
          {!validLead && <p role="alert">{ar?"اختر من يوم إلى 365 يومًا وحدّد الساعة.":"Choose 1 to 365 days and a reminder time."}</p>}
          <small>{ar?"يتوقف التذكير عند الإنجاز أو حلول الموعد. في يوم الموعد يصلك التذكير فقط إذا كانت ساعته أسبق.":"Stops at completion or the deadline. On the final day only an earlier reminder is sent."}</small>
          {(window.VimaAlerts?.status()!=="on" || window.VimaAlerts.regularEnabled?.()===false) && <small>{ar?"التذكير داخل التطبيق فقط ما دامت إشعارات أندرويد غير مفعّلة.":"In-app only while Android notifications are off."}</small>}
        </>}
      </div>
      {error && <p role="alert">{t[error]}</p>}
      <button className="primary" type="submit"><Icon name="check"/>{initial?t.edit:t.save}</button>
      <button className="cancel" type="button" onClick={cancel}>{t.cancel}</button>
    </fieldset>
  </form>;
}
