import {DateInput} from "./DateInput";
import {useEffect,useRef,useState} from "react";
import {AlertType,alertLabel} from "./AlertType";
import {approvePlan,loadSteps,ReviewConflict,type Scheduled} from "./steps";
import {readPeriods} from "./freeTime";
import {propose,type Preview,type Problem} from "./temporary";
import {datesFrom,minutes} from "./weeks";
import {durationLabel} from "./Weekly";
import {dayLabel,timeLabel,type Language} from "./labels";
import {Icon} from "./icons";
import "./temporary.css";

const words={
  ar:{title:"خطة مؤقتة",help:"أضف جلسة يومية حتى آخر يوم شاملًا. راجع التغييرات قبل الحفظ.",
    name:"اكتب اسم الخطة.",range:"اختر فترة مرتّبة لا تتجاوز 366 يومًا.",past:"اختر بداية في المستقبل.",
    duration:"اختر مدة بالدقائق تنتهي في اليوم نفسه.",blocked:"يتعارض الوقت مع موعد لا يمكن تغييره. اختر وقتًا أو فترة أخرى.",
    stale:"تغيّر الجدول أو مضى الموعد. عاين الخطة مجددًا.",failed:"تعذّر الحفظ أو قراءة الجدول. حاول مجددًا.",
    first:"أول يوم",last:"آخر يوم",time:"بداية الجلسة",length:"المدة بالدقائق",label:"اسم الخطة",session:"جلسة مؤقتة",
    preview:"معاينة الخطة",save:"اعتماد الخطة",cancel:"إلغاء الخطة",edit:"تعديل الخطة",
    add:"جلسة جديدة",move:"نقل",skip:"تخطّي مخطّط",to:"إلى",back:"عودة الجدول المعتاد",success:"اعتُمدت الخطة",
    note:"نبحث عن فراغ في اليوم نفسه. التخطّي المخطّط لا يُحسب إخفاقًا. لن يتغيّر سوى ما تراه هنا."},
  en:{title:"Temporary plan",help:"Add one session daily through the last day. Review changes before saving.",
    name:"Enter a plan name.",range:"Choose dates in order, up to 366 days.",past:"Choose a future start.",
    duration:"Enter minutes that fit within the day.",blocked:"This overlaps a protected appointment. Choose another time or period.",
    stale:"Schedule changed or time passed. Preview again.",failed:"Could not read or save your schedule. Try again.",
    first:"First day",last:"Last day",time:"Session start",length:"Minutes per session",label:"Plan name",session:"Temporary session",
    preview:"Preview plan",save:"Approve plan",cancel:"Cancel plan",edit:"Edit plan",
    add:"New session",move:"Move",skip:"Planned skip",to:"to",back:"Normal schedule resumes",success:"Plan approved",
    note:"We look for openings on the same day. Planned skips do not count as failures. Only the changes shown will apply."}
};
type Props={lang:Language;now:string;saved:(rows:Scheduled[],first:string)=>void};
export function TemporaryPlan({lang,now,saved}:Props){
  const t=words[lang];
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [success,setSuccess]=useState("");
  const toggle=useRef<HTMLButtonElement>(null);
  return <section className="time-allocation temporary">
    <button className="availability-toggle" ref={toggle} aria-expanded={open} onClick={()=>{
      setSuccess("");setOpen(!open);
    }} disabled={busy}><Icon name="calendar"/>{t.title}<Icon name="down"/></button>
    {success && <p className="planner" role="status">{t.success} · <bdi>{success}</bdi></p>}
    {open && <PlanEditor busy={busy} setBusy={setBusy} lang={lang} now={now} close={()=>{setOpen(false);requestAnimationFrame(()=>toggle.current?.focus());}}
      saved={(rows,first,name)=>{saved(rows,first);setSuccess(name);}}/>}
  </section>;
}

function PlanEditor({lang,now,saved,close,busy,setBusy}:Omit<Props,"saved"> & {
  busy:boolean;setBusy:(busy:boolean)=>void;close:()=>void;saved:(rows:Scheduled[],first:string,name:string)=>void
}){
  const t=words[lang];
  const [name,setName]=useState("");
  const [first,setFirst]=useState(datesFrom(now.slice(0,10),now.slice(11)>="10:00"?1:0));
  const [last,setLast]=useState(first);
  const [sound,setSound]=useState(false);
  const [time,setTime]=useState("10:00");
  const [length,setLength]=useState("60");
  const [preview,setPreview]=useState<Preview>();
  const [error,setError]=useState<Problem|"failed"|"stale">();
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[preview]);
  async function submit(){
    if(busy) return;
    setBusy(true);setError(undefined);
    try{
      if(preview){
        const rows=await approvePlan(preview);
        saved(rows,first,name);close();
      }else{
        const rows=await loadSteps();
        const result=propose({name:name.trim(),first,last,time,sound,duration:minutes(length),action:t.session},rows,readPeriods(),now);
        if(typeof result==="string") setError(result);
        else setPreview(result);
      }
    }catch(reason){
      if(reason instanceof ReviewConflict){setPreview(undefined);setError("stale");}
      else setError("failed");
    }finally{setBusy(false);}
  }
  const clock=(time:string)=>timeLabel(time,lang);
  const day=(date:string)=>dayLabel(date,lang,true);
  return <div className="planner">
    {!preview?<fieldset disabled={busy} onChange={()=>setError(undefined)}>
      <small>{t.help}</small>
      <label>{t.label}<input dir="auto" value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="slot">
        <label>{t.first}<DateInput aria-label={t.first} type="date" min={now.slice(0,10)} value={first} onChange={e=>{
          setFirst(e.target.value);if(last<e.target.value)setLast(e.target.value);
        }}/></label>
        <label>{t.last}<DateInput aria-label={t.last} type="date" min={first} value={last} onChange={e=>setLast(e.target.value)}/></label>
        <label>{t.time}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
        <label>{t.length}<input inputMode="numeric" value={length} onChange={e=>setLength(e.target.value)}/></label>
      </div>
      <AlertType lang={lang} sound={sound} set={setSound}/>
    </fieldset>:<div className="plan-preview">
      {window.VimaAlerts?.alarmStatus && <small>{alertLabel(lang,sound)}</small>}
      <h2 tabIndex={-1} ref={heading}>{t.preview} · <bdi>{preview.draft.name}</bdi></h2>
      <strong>{day(first)} {t.to} {day(last)}</strong>
      <small>{t.note}</small>
      {preview.days.map(({date,changes})=><div key={date} className="free-list">
        <strong><Icon name="calendar"/>{day(date)}</strong>
        <div>{t.add} · {clock(time)} · {durationLabel(preview.draft.duration,lang)}</div>
        {changes.map(c=><div key={c.id} className="plan-change">
          <b>{c.after?t.move:t.skip}</b> · <bdi>{c.goal} · {c.action}</bdi>
          <small>{clock(c.before)} {c.after && t.to+" "+clock(c.after)} · {durationLabel(c.duration,lang)}</small>
        </div>)}
      </div>)}
      <p>{t.back} · {day(datesFrom(last,1))}</p>
    </div>}
    {error && <p role="alert">{t[error]}</p>}
    <button className="primary" disabled={busy} onClick={submit}><Icon name={preview?"check":"calendar"}/>{preview?t.save:t.preview}</button>
    {preview && <button disabled={busy} onClick={()=>{setPreview(undefined);setError(undefined);}}>{t.edit}</button>}
    <button disabled={busy} onClick={close}>{t.cancel}</button>
  </div>;
}