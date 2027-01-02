import {useState} from "react";
import {localMinuteOf,onTime,type Scheduled} from "./steps";
import {datesFrom,dueSteps,weekOf,stepKey} from "./weeks";
import {locales,type Language} from "./labels";

type Props={rows:Scheduled[];now:string;lang:Language};
function actual(s:Scheduled){
  return s.localTimes?.actual??localMinuteOf(s.completedAt!);
}
export function Insights({rows,now,lang}:Props){
  const [open,setOpen]=useState(false);
  return <details className="insights" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{lang==="ar"?"حصيلة الأسبوع":"Weekly review"}</summary>
    {open && <PeriodReview rows={rows} now={now} lang={lang}/>}
  </details>;
}
function PeriodReview({rows,now,lang}:Props){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang]);
  const [offset,setOffset]=useState(0);
  const start=datesFrom(weekOf(now.slice(0,10)),offset*7);
  const end=datesFrom(start,6);
  const due=dueSteps(rows,now).filter(s=>s.date>=start && s.date<=end);
  const groups=new Map<string,Scheduled[]>();
  for(const row of rows){
    const key=JSON.stringify([row.dream,row.goal]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return <>
    <strong dir="ltr">{start} – {end}</strong>
    <div className="review-options">
      <button onClick={()=>setOffset(offset-1)}>{ar?"أسبوع أسبق":"Earlier week"}</button>
      <button disabled={!offset} onClick={()=>setOffset(offset+1)}>{ar?"أسبوع أحدث":"Later week"}</button>
    </div>
    <small>{ar?"حسب الموعد المقرّر حتى الآن. وقت التنفيذ الفعلي بجانب كل جلسة.":"By due date so far. Each session shows its actual execution time."}</small>
    {[...groups].map(([key,goals])=>{
      const slots=due.filter(s=>goals.some(g=>g.id===s.id));
      const done=slots.filter(s=>s.completedAt);
      const late=done.filter(s=>!onTime(s)).length;
      const missed=slots.filter(s=>s.skippedAt).length;
      const jobs=done.flatMap(s=>s.jobResult?[s.jobResult.count]:[]);
      const words=done.reduce((sum,s)=>sum+(s.languageResult?.words??0),0);
      return <article className="review-item" key={key}>
        <strong dir="auto">{goals[0].goal}</strong>
        <div>{ar?"الجلسات المنجزة ":"Completed sessions "}{n(done.length)} · {ar?"متأخرة ":"Late "}{n(late)}</div>
        {!!missed && <small>{ar?"جلسات لم تُنفّذ ":"Missed sessions "}{n(missed)}</small>}
        {done.map(s=><small key={stepKey(s)}><bdi>{s.action}</bdi> · <bdi>{actual(s)}</bdi> {!onTime(s) && (ar?"بعد الموعد":"After schedule")}</small>)}
        <strong>{ar?"النتيجة الحالية":"Current outcome"}</strong>
        {goals.map(g=><div key={g.id}>
          {g.reading && <div>{ar?"الكتب المنتهية ":"Books finished "}{n(g.reading.editions?.filter(e=>e.finishedAt).length??0)} / {n(g.reading.target)}</div>}
          {g.stages && <div>{ar?"المراحل ":"Stages "}{n(g.stages.filter(s=>s.doneAt).length)} / {n(g.stages.length)}</div>}
          {g.measure && <div>{g.measure.name} · {g.measure.amount} {g.measure.unit}</div>}
          {g.funding && <div>{ar?"التكلفة ":"Cost "}{g.funding.cost} {g.goalCurrency}</div>}
          {g.goalProgress!==undefined && <div>{n(g.goalProgress)}%</div>}
          {g.achievedAt && <div>{ar?"تحقق الهدف":"Goal reached"}</div>}
          {!g.achievedAt && !g.measure && !g.reading && !g.stages && g.goalProgress===undefined && <small>{ar?"الهدف مفتوح":"Goal open"}</small>}
        </div>)}
        {!!jobs.length && <div>{ar?"فرص مسجلة ":"Recorded opportunities "}{n(jobs.reduce((a,b)=>a+b,0))}</div>}
        {!!words && <div>{ar?"كلمات ":"Words "}{n(words)}</div>}
      </article>;
    })}
  </>;
}
