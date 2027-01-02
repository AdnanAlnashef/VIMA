import {useEffect,useRef,useState} from "react";
import {approveRevision,loadSteps,localMinuteOf,ReviewConflict,type Scheduled} from "./steps";
import {revise,type Revision} from "./examChange";
import {dayLabel,timeLabel,type Language} from "./labels";
import {readPeriods} from "./freeTime";
import {durationLabel} from "./Weekly";
import {Icon} from "./icons";

const words={
  ar:{title:"مراجعة فروق التحضير",saved:"حُفظ الموعد الجديد وتحدّث تذكيره. لن تتغيّر الخطة إلا بموافقتك.",
    move:"نقل التحضير",restore:"استرجاع النشاط",skip:"لا يتّسع الوقت قبل الموعد. ستُتخطّى هذه الجلسة.",
    old:"السابق",next:"المقترح",paused:"متخطّاة",accept:"اعتماد الفروق",keep:"إبقاء الخطة الحالية",
    done:"اعتُمدت الفروق",same:"لا توجد تغييرات مقترحة.",failed:"تعذّر قراءة الخطة أو حفظها.",
    stale:"تغيّر الجدول. راجع الفروق مجددًا.",retry:"إعادة المعاينة"},
  en:{title:"Review study changes",saved:"New appointment and reminder saved. Your plan stays unchanged until approval.",
    move:"Move preparation",restore:"Restore activity",skip:"No time before the deadline. This session will be skipped.",
    old:"Previous",next:"Proposed",paused:"Skipped",accept:"Approve changes",keep:"Keep current plan",
    done:"Changes approved",same:"No changes proposed.",failed:"Could not read or save your plan.",
    stale:"Schedule changed. Review the differences again.",retry:"Refresh preview"}
};
type Props={rows:Scheduled[];lang:Language;now:string;selected?:number;select:(id?:number)=>void;saved:(rows:Scheduled[])=>void};
export function ExamChange({rows,lang,now,selected,select,saved}:Props){
  const t=words[lang];
  const pending=rows.filter(s=>s.university && s.reviewFrom && !s.isPrivate && !s.completedAt && !s.skippedAt &&
    s.date+"T"+s.time>now);
  const exam=pending.find(s=>s.id===selected);
  const [preview,show]=useState<Revision>();
  const [error,warn]=useState<"failed"|"stale">();
  const [done,notice]=useState(false);
  const [busy,lock]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  const when=(value:string)=>dayLabel(value.slice(0,10),lang,true)+" · "+timeLabel(value.slice(11),lang);
  useEffect(()=>{
    if(exam)notice(false);
    warn(undefined);show(undefined);
    if(!exam)return;
    try{
      const instant=new Date().toISOString();
      show(revise(exam.id,rows,readPeriods(),localMinuteOf(instant),instant)?.revision);
    }catch{warn("failed");}
  },[rows,exam]);
  useEffect(()=>{
    if(!selected)return;
    const frame=requestAnimationFrame(()=>title.current?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[selected]);
  async function accept(){
    if(!preview || busy)return;
    lock(true);
    try{
      const updated=await approveRevision(preview);
      saved(updated);select();notice(true);
    }catch(e){warn(e instanceof ReviewConflict?"stale":"failed");}
    finally{lock(false);}
  }
  if(!pending.length && !done)return null;
  return <section className="time-allocation exam-change">
    {done && <p className="planner" role="status">{t.done}</p>}
    {!exam?pending.map(s=><button key={s.id} className="availability-toggle" onClick={()=>select(s.id)}>
      <Icon name="university"/><span>{t.title}{pending.length>1 && <> · <bdi>{s.goal}</bdi> · {when(s.date+"T"+s.time)}</>}</span>
      <Icon name="down"/></button>):<div className="planner university-form">
      <h2 ref={title} tabIndex={-1} style={{fontSize:"1.05rem"}}>{t.title}</h2>
      <strong><bdi>{exam.goal}</bdi> · {exam.action}</strong>
      <p>{when(exam.date+"T"+exam.time)}</p>
      <small>{t.saved}</small>
      {preview?.changes.map(c=><div key={c.id+c.from} className="free-list study-diff">
        <strong>{c.restore?t.restore:c.to?t.move:t.skip}</strong>
        <bdi>{c.label}</bdi> · {durationLabel(c.duration,lang)}
        <small>{t.old} · {when(c.from)} {c.skipped && t.paused}</small>
        {c.to && <div>{t.next} · {when(c.to)}</div>}
      </div>)}
      {preview && !preview.changes.length && <p>{t.same}</p>}
      {error?<><p role="alert">{t[error]}</p>
        <button onClick={()=>loadSteps().then(saved,()=>warn("failed"))}>{t.retry}</button></>:
        !!preview?.changes.length && <button className="primary" disabled={busy} onClick={accept}><Icon name="check"/>{t.accept}</button>}
      <button disabled={busy} onClick={()=>select()}>{t.keep}</button>
    </div>}
  </section>;
}