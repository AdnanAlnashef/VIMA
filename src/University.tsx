import {useId,useRef,useState,type FormEvent} from "react";
import {localDay,localMinuteOf,schedule,AppointmentConflict,DuplicateAppointment,OutcomeConflict,type Scheduled,type UniversityKind} from "./steps";
import {Icon} from "./icons";
import {dayLabel,timeLabel,type Language} from "./labels";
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
    saving.current=true;
    setBusy(true);warn(undefined);
    try{
      const result=await schedule({goal,action:t[kind],date,time,university:kind,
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
        <label>{t.date}<input type="date" min={localDay()} max="9998-12-30" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>{t.time}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      </div>
      {error && <p role="alert">{t[error]}</p>}
      <button className="primary" type="submit"><Icon name="check"/>{initial?t.edit:t.save}</button>
      <button className="cancel" type="button" onClick={cancel}>{t.cancel}</button>
    </fieldset>
  </form>;
}
