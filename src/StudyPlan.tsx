import {useEffect,useRef,useState} from "react";
import {approvePlan,loadSteps,localMinuteOf,ReviewConflict,type Scheduled} from "./steps";
import {studyPlan,type StudyPreview} from "./study";
import {readPeriods} from "./freeTime";
import {signature} from "./clashes";
import {minutes} from "./weeks";
import {dayLabel,timeLabel,type Language} from "./labels";
import {durationLabel} from "./Weekly";
import {Icon} from "./icons";

const words={
  ar:{title:"خطة التحضير",choose:"الموعد الجامعي",mode:"كيف تقدّر التحضير؟",days:"أيام عمل",hours:"إجمالي الساعات",
    count:"عدد الأيام",length:"دقائق كل يوم",total:"الساعات المطلوبة",margin:"هامش المراجعة بالساعات",
    hint:"نستخدم أوقات الفراغ المسجّلة من اليوم حتى الموعد. اترك الهامش صفرًا أو احجز وقتًا قبل الموعد للمراجعة.",
    preview:"معاينة التحضير",save:"اعتماد التحضير",partial:"اعتماد المتاح فقط",cancel:"إلغاء",edit:"تعديل التقدير",
    short:"الوقت غير كافٍ",fits:"يكفي الوقت",unit:"دقائق",until:"نهاية وقت التحضير",available:"المتاح من المطلوب",
    try:"عرض بدائل الأنشطة",keep:"إبقاء الأنشطة كما هي",skip:"تخطّي هذه الجلسة فقط",move:"نقل الجلسة إلى",
    help:"يمكنك تعديل التقدير أو إضافة وقت فراغ. لن يتغيّر الموعد الجامعي.",none:"لا يوجد بديل مناسب.",
    invalid:"أدخل من 1 إلى 366 يومًا ومدة من 1 إلى 1440 دقيقة، أو ساعات موجبة. استخدم هامشًا غير سالب بالدقائق الكاملة.",
    failed:"تعذّر قراءة الخطة أو حفظها. حاول مجددًا.",stale:"تغيّر الجدول أو مضى الوقت. عاين مجددًا.",
    saved:"اعتُمد التحضير",action:"تحضير للامتحان",project:"تطوير المشروع",planned:"للموعد خطة تحضير محفوظة."},
  en:{title:"Study plan",choose:"University appointment",mode:"Estimate by",days:"Work days",hours:"Total hours",
    count:"Number of days",length:"Minutes per day",total:"Hours needed",margin:"Review buffer in hours",
    hint:"Uses your recorded free time from today until the appointment. Set zero or reserve time before the appointment for review.",
    preview:"Preview preparation",save:"Approve preparation",partial:"Approve available time only",cancel:"Cancel",edit:"Edit estimate",
    short:"Not enough time",fits:"Enough time",unit:"Minutes",until:"Preparation ends by",available:"Available / requested",
    try:"Show activity alternatives",keep:"Keep activities unchanged",skip:"Skip this session only",move:"Move session to",
    help:"Adjust your estimate or add free time. The appointment stays fixed.",none:"No suitable alternative.",
    invalid:"Enter 1–366 days and 1–1440 minutes per day, or positive hours. Use a nonnegative buffer and whole minutes.",
    failed:"Could not read or save your plan. Retry.",stale:"Schedule changed or time passed. Preview again.",
    saved:"Preparation approved",action:"Exam preparation",project:"Project work",planned:"This appointment already has a study plan."}
};
function hours(text:string){
  const value=text.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/[٫,]/,".");
  const n=Number(value)*60;
  return /^\d+(\.\d+)?$/.test(value) && n<=366*1440 && Math.abs(n-Math.round(n))<1e-8?Math.round(n):-1;
}
type Props={rows:Scheduled[];lang:Language;now:string;saved:(rows:Scheduled[],first:string)=>void};
export function StudyPlan({rows,lang,now,saved}:Props){
  const t=words[lang];
  const exams=rows.filter(s=>s.university && !s.completedAt && !s.skippedAt && s.date+"T"+s.time>now);
  const [open,toggle]=useState(false);
  const [success,notice]=useState("");
  const [busy,lock]=useState(false);
  const [selected,select]=useState<number>();
  const [daily,mode]=useState(true);
  const [count,setCount]=useState("5"),[length,setLength]=useState("60");
  const [total,setTotal]=useState("5"),[buffer,setBuffer]=useState("0");
  const [plan,show]=useState<StudyPreview>();
  const [error,warn]=useState<"failed"|"invalid"|"stale">();
  const button=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(open)heading.current?.focus();},[open,plan]);
  const exam=exams.find(s=>s.id===(plan?.estimate.id??selected))??exams[0];
  const expired=!!plan && (!exam || signature(exam)!==plan.estimate.source);
  useEffect(()=>{
    if(expired){show(undefined);warn("stale");}
  },[expired]);
  const day=(date:string)=>dayLabel(date,lang,true);
  const time=(value:string)=>timeLabel(value,lang);
  const reset=()=>{show(undefined);warn(undefined);};
  function close(){reset();toggle(false);requestAnimationFrame(()=>button.current?.focus());}
  async function submit(save=false,allowChanges=false){
    if(busy || !exam)return;
    warn(undefined);lock(true);
    try{
      if(save && plan){
        const updated=await approvePlan(plan);
        saved(updated,plan.days[0].date);
        notice(exam.goal);close();return;
      }
      const days=daily?minutes(count):0,duration=minutes(length),margin=hours(buffer);
      if((daily?(!days || days>366 || !duration):hours(total)<=0) || margin<0){warn("invalid");return;}
      const estimate=plan?.estimate??{id:exam.id,source:signature(exam),days,duration,total:daily?0:hours(total),
        margin,action:exam.university==="exam"?t.action:t.project};
      const latest=await loadSteps();
      const next=studyPlan({...estimate,allowChanges},latest,readPeriods(),localMinuteOf(new Date().toISOString()));
      if(!next)throw new ReviewConflict();
      show(next);
    }catch(e){
      if(e instanceof ReviewConflict){show(undefined);warn("stale");}
      else warn("failed");
    }finally{lock(false);}
  }
  if(!exam || expired)return null;
  const requested=plan?(plan.estimate.days||plan.estimate.total):0;
  const changed=plan?.days.some(d=>d.changes.length);
  const planned=rows.some(s=>s.studyFor===exam.id && !s.skippedAt);
  return <section className="time-allocation study">
    <button className="availability-toggle" ref={button} disabled={busy} aria-expanded={open}
      onClick={()=>{notice("");if(open)close();else toggle(true);}}>
      <Icon name="university"/>{t.title}<Icon name="down"/>
    </button>
    {success && <p className="planner" role="status">{t.saved} · <bdi>{success}</bdi></p>}
    {open && <div className="planner university-form">
      <h2 style={{fontSize:"1.05rem"}} tabIndex={-1} ref={heading}>{plan?t.preview:t.choose}</h2>
      {!plan?<fieldset disabled={busy} onChange={()=>warn(undefined)}>
        <div className="university-kind">{exams.map(s=><label key={s.id}>
          <input type="radio" name="study-exam" checked={s.id===exam.id} onChange={()=>select(s.id)}/>
          <span><bdi>{s.goal}</bdi> · {s.action}<small>{day(s.date)} · {time(s.time)}</small></span>
        </label>)}</div>
        {planned?<p>{t.planned}</p>:<>
          <fieldset className="university-kind"><legend>{t.mode}</legend>
            <label><input type="radio" name="estimate" checked={daily} onChange={()=>mode(true)}/>{t.days}</label>
            <label><input type="radio" name="estimate" checked={!daily} onChange={()=>mode(false)}/>{t.hours}</label>
          </fieldset>
          {daily?<div className="university-slot">
            <label>{t.count}<input inputMode="numeric" value={count} onChange={e=>setCount(e.target.value)}/></label>
            <label>{t.length}<input inputMode="numeric" value={length} onChange={e=>setLength(e.target.value)}/></label>
          </div>:<label>{t.total}<input inputMode="decimal" value={total} onChange={e=>setTotal(e.target.value)}/></label>}
          <label>{t.margin}<input inputMode="decimal" value={buffer} onChange={e=>setBuffer(e.target.value)}/></label>
          <small>{t.hint}</small>
        </>}
      </fieldset>:<div className="plan-preview">
        <bdi>{exam.goal}</bdi> · {exam.action} · {day(exam.date)} · {time(exam.time)}
        <small>{t.until} · {day(plan.until.slice(0,10))} · {time(plan.until.slice(11))}</small>
        <div className="free-list study-total" role={plan.remaining?"alert":"status"}>
          <strong>{plan.remaining?t.short:t.fits}</strong>
          {t.available} · {daily?t.days:t.unit} <bdi dir="ltr">{requested-plan.remaining} / {requested}</bdi>
          {!!plan.remaining && <small>{t.help}</small>}
        </div>
        {plan.estimate.allowChanges && !changed && <p>{t.none}</p>}
        {(!!plan.remaining || changed) && <button disabled={busy} onClick={()=>submit(false,!plan.estimate.allowChanges)}>
          {plan.estimate.allowChanges?t.keep:t.try}</button>}
        {plan.days.map(d=><div className="free-list study-day" key={d.date}>
          <strong><Icon name="calendar"/>{day(d.date)}</strong>
          {d.slots.map(s=><div key={s.time}>{time(s.time)} · {durationLabel(s.duration!,lang)}</div>)}
          {d.changes.map(c=><p key={c.id}><bdi>{c.goal} · {c.action}</bdi> · {time(c.before)} · {durationLabel(c.duration,lang)}
            <br/><b>{c.after?t.move+" "+time(c.after):t.skip}</b></p>)}
        </div>)}
      </div>}
      {error && <p role="alert">{t[error]}</p>}
      {(plan?plan.days.length>0:!planned) && <button className="primary" disabled={busy} onClick={()=>submit(!!plan)}>
        <Icon name={plan?"check":"calendar"}/>{!plan?t.preview:plan.remaining?t.partial:t.save}</button>}
      {plan && <button disabled={busy} onClick={reset}>{t.edit}</button>}
      <button disabled={busy} onClick={close}>{t.cancel}</button>
    </div>}
  </section>;
}