import {DateInput} from "./DateInput";
import {useEffect,useRef,useState} from "react";
import {BreakChanged,previewBreak,ResumeBlocked,type BreakPreview} from "./pause";
import {saveBreak,type Scheduled} from "./steps";
import {dayLabel,timeLabel,locales,type Language} from "./labels";
import {datesFrom,nextSession} from "./weeks";
import {durationLabel} from "./Weekly";
import {Icon} from "./icons";
import "./temporary.css";

const words={
  ar:{title:"تخفيف نشاط أو إيقافه",activity:"النشاط",pick:"اختر نشاطًا",first:"بداية التوقّف",last:"نهاية التوقّف",
    help:"اختر الفترة، ثم حدّد الجلسات التي تريد إيقافها. تبقى الجلسات السابقة والمنجزة كما هي.",
    preview:"معاينة الجلسات",empty:"لا توجد جلسات مقبلة قابلة للتعديل في هذه الفترة.",
    invalid:"اختر فترة تبدأ اليوم أو بعده وتنتهي خلال 366 يومًا.",none:"لا يوجد نشاط متاح الآن.",
    hint:"أبقِ كل الجلسات محدّدة لإيقاف النشاط، أو أزل التحديد عن الجلسات التي تريد تنفيذها. لا يُحسب التوقّف إخفاقًا.",
    keep:"في موعدها",paused:"توقّف مخطّط",total:"الجلسات المتوقفة",resume:"أول جلسة بعد الفترة",
    save:"اعتماد التغييرات",edit:"تعديل الفترة",cancel:"إلغاء",success:"حُفظت التغييرات",
    stale:"تغيّرت الجلسات أو مضى موعدها. راجع الفترة مجددًا.",blocked:"موعد الاستئناف مشغول. راجع التقويم قبل إعادة الجلسة.",
    failed:"تعذّر الحفظ. حاول مجددًا."},
  en:{title:"Reduce or pause activity",activity:"Activity",pick:"Choose an activity",first:"Break starts",last:"Break ends",
    help:"Choose a period, then select sessions to pause. Past and completed sessions stay unchanged.",
    preview:"Preview sessions",empty:"No upcoming sessions can be changed in this period.",
    invalid:"Choose up to 366 days starting today or later.",none:"No activities available yet.",
    hint:"Select all to pause the activity, or deselect sessions to keep them. Planned breaks do not count as failures.",
    keep:"Scheduled",paused:"Planned break",total:"Paused sessions",resume:"First session after this period",
    save:"Apply changes",edit:"Edit period",cancel:"Cancel",success:"Changes saved",
    stale:"Sessions changed or time passed. Review the period again.",blocked:"The time is occupied. Check the calendar before restoring this session.",
    failed:"Could not save. Try again."}
};
type Props={rows:Scheduled[];lang:Language;now:string;saved:(rows:Scheduled[],first:string)=>void};
export function ActivityBreak({rows,lang,now,saved}:Props){
  const t=words[lang],today=now.slice(0,10);
  const [open,setOpen]=useState(false);
  const [id,setId]=useState("");
  const [first,setFirst]=useState(today);
  const [last,setLast]=useState(today);
  const [preview,setPreview]=useState<BreakPreview>();
  const [paused,setPaused]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<"empty"|"invalid"|"stale"|"blocked"|"failed"|"pick">();
  const [success,setSuccess]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const options=rows.filter(s=>!s.university && !s.isPrivate && (s.weekly ||
    (!s.completedAt && (!s.skippedAt || s.activityBreak) && s.date+"T"+s.time>now)));
  const selected=options.find(s=>String(s.id)===id);
  const day=(date:string)=>dayLabel(date,lang,true);
  const num=(n:number)=>n.toLocaleString(locales[lang]);
  useEffect(()=>{heading.current?.focus();},[preview]);
  const next=preview && selected?.weekly && selected.id===preview.id?
    nextSession(selected,datesFrom(preview.last,1)):undefined;
  useEffect(()=>{
    if(preview && selected?.id!==preview.id){setPreview(undefined);setPaused([]);}
  },[selected?.id,preview]);
  function close(){
    setOpen(false);setPreview(undefined);setError(undefined);setId("");
    requestAnimationFrame(()=>toggle.current?.focus());
  }
  function review(){
    if(!selected) return setError("pick");
    const result=previewBreak(selected,first,last,now);
    if(!result) return setError("invalid");
    if(!result.slots.length) return setError("empty");
    setPreview(result);setError(undefined);
    const existing=result.slots.filter(s=>s.paused);
    setPaused((existing.length?existing:result.slots).map(s=>s.date));
  }
  async function approve(){
    if(!preview || selected?.id!==preview.id || busy) return;
    setBusy(true);setError(undefined);
    try{
      const latest=await saveBreak(preview,paused);
      saved(latest,first);setSuccess(true);close();
    }catch(e){
      if(e instanceof BreakChanged){setPreview(undefined);setError("stale");}
      else setError(e instanceof ResumeBlocked?"blocked":"failed");
    }finally{setBusy(false);}
  }
  const changed=preview?.slots.some(s=>!!s.paused!==paused.includes(s.date));
  return <section className="time-allocation activity-break">
    <button ref={toggle} className="availability-toggle" aria-expanded={open} disabled={busy} onClick={()=>{
      if(open) close();
      else{setOpen(true);setSuccess(false);setFirst(today);setLast(today);}
    }}><Icon name="repeat"/>{t.title}<Icon name="down"/></button>
    {success && <p className="planner" role="status">{t.success} · {t.total} {num(paused.length)}</p>}
    {open && <div className="planner">
      {!options.length?<small>{t.none}</small>:!preview || !selected || selected.id!==preview.id?<>
        <small>{t.help}</small>
        <fieldset onChange={()=>setError(undefined)}>
          <label>{t.activity}<select value={selected?id:""} onChange={e=>{
            setPreview(undefined);setPaused([]);setId(e.target.value);
            const row=options.find(s=>String(s.id)===e.target.value);
            if(row && !row.weekly){setFirst(row.date);setLast(row.date);}
          }}>
            <option value="">{t.pick}</option>
            {options.map(s=><option key={s.id} value={s.id}>{s.goal} · {s.action} · {timeLabel(s.time,lang)} · {dayLabel(s.date,lang)}</option>)}
          </select></label>
          <div className="slot">
            <label>{t.first}<DateInput aria-label={t.first} type="date" min={today} value={first} onChange={e=>{
              setFirst(e.target.value);if(last<e.target.value)setLast(e.target.value);
            }}/></label>
            <label>{t.last}<DateInput aria-label={t.last} type="date" min={first} value={last} onChange={e=>setLast(e.target.value)}/></label>
          </div>
        </fieldset>
        <button className="primary" onClick={review}><Icon name="calendar"/>{t.preview}</button>
      </>:<>
        <h2 tabIndex={-1} ref={heading}><bdi>{preview.goal} · {preview.action}</bdi></h2>
        <strong>{day(preview.first)} – {day(preview.last)}</strong>
        <small>{t.hint}</small>
        <div className="break-slots">{preview.slots.map(slot=>{
          const active=paused.includes(slot.date);
          return <button key={slot.date} disabled={busy} aria-pressed={active} onClick={()=>{
            setError(undefined);
            setPaused(active?paused.filter(d=>d!==slot.date):[...paused,slot.date]);
          }}>
            <Icon name={active?"check":"clock"}/>
            <span>{day(slot.date)}<br/>{timeLabel(slot.time,lang)} · {durationLabel(slot.duration,lang)}<br/>{active?t.paused:t.keep}</span>
          </button>;
        })}</div>
        <p aria-live="polite">{t.total} · <bdi dir="ltr">{num(paused.length)} / {num(preview.slots.length)}</bdi></p>
        {next && next.date>preview.last && <small>{t.resume} · {day(next.date)} · {timeLabel(next.time,lang)}</small>}
        <button className="primary" disabled={!changed || busy} onClick={approve}><Icon name="check"/>{t.save}</button>
        <button disabled={busy} onClick={()=>{setPreview(undefined);setError(undefined);}}>{t.edit}</button>
      </>}
      {error && <p role="alert">{t[error]}</p>}
      <button disabled={busy} onClick={close}>{t.cancel}</button>
    </div>}
  </section>;
}