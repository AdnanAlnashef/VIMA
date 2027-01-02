import {Returns} from "./Returns";
import {Traits} from "./Traits";
import {Growth} from "./Growth";
import {Supporting,LinkedGoals} from "./Supporting";
import {NextDecision} from "./NextDecision";
import {useState} from "react";
import {reviewStep,type Decision,localMinuteOf,onTime,type Scheduled} from "./steps";
import {datesFrom,dueSteps,weekOf,stepKey} from "./weeks";
import {numericDate,numericStamp,locales,type Language} from "./labels";

type Props={tone:string;all:Scheduled[];update:(rows:Scheduled[])=>void;saved:(row:Scheduled)=>void;rows:Scheduled[];now:string;lang:Language};
function Audit({rows,lang,saved,start,end}:Omit<Props,"tone"|"now"|"all"|"update">&{start:string;end:string}){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang]);
  const done=rows.filter(s=>s.completedAt).length;
  const missed=rows.filter(s=>s.skippedAt).length;
  const pending=rows.length-done-missed;
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  async function correct(row:Scheduled,decision:Decision){
    setBusy(true);setFailed(false);
    try{saved(await reviewStep(row,decision));}
    catch{setFailed(true);}
    finally{setBusy(false);}
  }
  return <details>
    <summary>{ar?"كيف حُسبت؟":"How was this calculated?"}</summary>
    <bdi>{numericDate(start)} – {numericDate(end)}</bdi>
    <small>{ar?"نقسم المنجز على المستحق ونستبعد التوقف المخطط. ننتظر كل الردود. لا يغيّر التصحيح الكتب المنتهية.":"Completed divided by due, excluding planned breaks. All replies are needed. Corrections leave finished books unchanged."}</small>
    <strong aria-live="polite">{ar?"تم ":"Done "}{n(done)} · {ar?"لم يتم ":"Missed "}{n(missed)} · {ar?"معلّق ":"Pending "}{n(pending)}
      {!!rows.length && !pending && " · "+n(Math.round(done*100/rows.length))+"%"}</strong>
    {failed && <p role="alert">{ar?"تعذّر التصحيح. أعد فتح السجل.":"Correction failed. Reopen the log."}</p>}
    {rows.map(s=><div role="group" key={stepKey(s)} aria-label={s.action+" "+numericDate(s.date)+" "+s.time}>
      <bdi>{s.goal} · {s.action}</bdi> <bdi>{numericDate(s.date)} {s.time}</bdi>
      <div className="review-options">{(["done","skipped","pending"] as const).map((value,i)=>
        <button key={value} disabled={busy} aria-pressed={value===(s.completedAt?"done":s.skippedAt?"skipped":"pending")}
          onClick={()=>correct(s,value)}>{(ar?["تم","لم يتم","غير مؤكد"]:["Done","Missed","Pending"])[i]}</button>)}</div>
    </div>)}
  </details>;
}
function Encouragement({history,start,lang,tone,jobs}:{history:Scheduled[];start:string;lang:Language;tone:string;jobs:number[]}){
  const ar=lang==="ar";
  const weeks=Array.from({length:4},(_,i)=>history.filter(s=>weekOf(s.date)===datesFrom(start,-7*(i+1))));
  const regular=weeks.every(w=>w.length && w.every(s=>s.completedAt));
  const count=weeks.flat().length.toLocaleString(locales[lang]);
  const lead=tone==="warm"?(ar?"تستحق جهودك التقدير. ":"Your effort matters. "):tone==="firm"?(ar?"من السجل. ":"From the log. "):"";
  return <>
    {regular && <p>{lead}{ar?"انتظام واضح في إتمام "+count+" جلسة خلال أربعة أسابيع كاملة. يمكن الحفاظ على هذا الإيقاع.":count+" sessions across 4 full weeks of consistent completion. You can keep this pace."}</p>}
    {!!jobs.length && jobs.every(v=>v===0) && <p>{lead}{ar?
      (jobs.length===2?"اكتملت جلستا بحث": "جلسات البحث المكتملة "+jobs.length.toLocaleString(locales.ar))+" دون العثور على فرصة. يبقى هدف التوظيف مفتوحًا. يمكن تجربة مسمّى مهني آخر.":
      jobs.length+" search sessions completed with no openings found. The goal stays open. Try another job title."}</p>}
  </>;
}
function actual(s:Scheduled){
  return s.localTimes?.actual??localMinuteOf(s.completedAt!);
}
export function Insights({rows,now,lang,saved,all,update,tone}:Props){
  const [open,setOpen]=useState(false);
  return <details className="insights" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{lang==="ar"?"حصيلة الأسبوع":"Weekly review"}</summary>
    {open && <PeriodReview tone={tone} all={all} update={update} saved={saved} rows={rows} now={now} lang={lang}/>}
  </details>;
}
function PeriodReview({rows,now,lang,saved,all,update,tone}:Props){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang]);
  const [offset,setOffset]=useState(0);
  const [monthly,setMonthly]=useState(false);
  const month=(shift:number)=>{
    const date=new Date(now.slice(0,7)+"-01T12:00Z");
    date.setUTCMonth(date.getUTCMonth()+shift);
    return date.toISOString().slice(0,10);
  };
  const start=monthly?month(offset):datesFrom(weekOf(now.slice(0,10)),offset*7);
  const end=monthly?datesFrom(month(offset+1),-1):datesFrom(start,6);
  const timeline=dueSteps(rows,now,true);
  const history=timeline.filter(s=>!s.planned || !s.skippedAt);
  const due=history.filter(s=>s.date>=start && s.date<=end);
  const groups=new Map<string,Scheduled[]>();
  for(const row of rows){
    const key=JSON.stringify([row.dream,row.goal]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return <>
    <button aria-pressed={monthly} onClick={()=>{setMonthly(!monthly);setOffset(0);}}>
      {monthly?(ar?"العودة للأسبوع":"Back to week"):(ar?"مراجعة الشهر":"Monthly review")}
    </button>
    <strong dir="ltr">{numericDate(start)} – {numericDate(end)}</strong>
    <div className="review-options">
      <button onClick={()=>setOffset(offset-1)}>{monthly?(ar?"شهر أسبق":"Earlier month"):(ar?"أسبوع أسبق":"Earlier week")}</button>
      <button disabled={!offset} onClick={()=>setOffset(offset+1)}>{monthly?(ar?"شهر أحدث":"Later month"):(ar?"أسبوع أحدث":"Later week")}</button>
    </div>
    <small>{ar?"حسب الموعد المقرّر حتى الآن. وقت التنفيذ الفعلي بجانب كل جلسة.":"By due date so far. Each session shows its actual execution time."}</small>
    <Audit rows={due} start={start} end={end} lang={lang} saved={saved}/>
    {[...groups].map(([key,goals])=>{
      const ids=new Set(goals.map(g=>g.id));
      const records=history.filter(s=>ids.has(s.id));
      const slots=due.filter(s=>ids.has(s.id));
      const done=slots.filter(s=>s.completedAt);
      const late=done.filter(s=>!onTime(s)).length;
      const missed=slots.filter(s=>s.skippedAt).length;
      const jobs=done.flatMap(s=>s.jobResult?[s.jobResult.count]:[]);
      const words=done.reduce((sum,s)=>sum+(s.languageResult?.words??0),0);
      return <article className="review-item" key={key}>
        <strong dir="auto">{goals[0].goal}</strong>
        <div>{ar?"الجلسات المنجزة ":"Completed sessions "}{n(done.length)} · {ar?"متأخرة ":"Late "}{n(late)}</div>
        {!!missed && <small>{ar?"جلسات لم تُنفّذ ":"Missed sessions "}{n(missed)}</small>}
        {done.map(s=><small key={stepKey(s)}><bdi>{s.action}</bdi> · <bdi>{numericStamp(actual(s))}</bdi> {!onTime(s) && (ar?"بعد الموعد":"After schedule")}</small>)}
        <strong>{ar?"النتيجة الحالية":"Current outcome"}</strong>
        {goals.map(g=><div key={g.id}>
          {g.reading && <div>{ar?"الكتب المنتهية ":"Books finished "}{n(g.reading.editions?.filter(e=>e.finishedAt).length??0)} / {n(g.reading.target)}</div>}
          {monthly && g.reading?.editions?.map(e=>{
            const pages=e.log?.reduce((total,entry)=>{
              const day=localMinuteOf(entry.at).slice(0,10);
              return total+(day>=start && day<=end?entry.added:0);
            },0)??0;
            return <div key={e.title}><bdi>{e.title}</bdi> · {ar?"صفحات جديدة ":"New pages "}{n(pages)}
              <small>{ar?"الموضع الحالي ":"Current position "}{n(e.position)} / {n(e.pages)}</small></div>;
          })}
          {g.stages && <div>{ar?"المراحل ":"Stages "}{n(g.stages.filter(s=>s.doneAt).length)} / {n(g.stages.length)}</div>}
          {g.measure && <div>{g.measure.name} · {g.measure.amount} {g.measure.unit}</div>}
          {g.funding && <div>{ar?"التكلفة ":"Cost "}{g.funding.cost} {g.goalCurrency}</div>}
          {g.goalProgress!==undefined && <div>{n(g.goalProgress)}%</div>}
          {g.achievedAt && <div>{ar?"تحقق الهدف":"Goal reached"}</div>}
          {!g.achievedAt && !g.measure && !g.reading && !g.stages && g.goalProgress===undefined && <small>{ar?"الهدف مفتوح":"Goal open"}</small>}
        </div>)}
        {!monthly && <Encouragement history={records} jobs={jobs} lang={lang} start={start} tone={tone}/>}
        {!!jobs.length && <div>{ar?"فرص مسجلة ":"Recorded opportunities "}{n(jobs.reduce((a,b)=>a+b,0))}</div>}
        {!monthly && !offset && <>
          <Returns history={timeline.filter(s=>ids.has(s.id))} slots={slots} lang={lang}/>
          <Growth history={records} start={start} lang={lang}/>
          <Traits goals={goals} history={records} start={start} lang={lang} saved={saved}/>
          <LinkedGoals parent={goals[0]} lang={lang} update={saved}/>
          <Supporting parent={goals[0]} lang={lang} today={now.slice(0,10)} saved={saved}/>
        </>}
        {!!words && <div>{ar?"كلمات ":"Words "}{n(words)}</div>}
      </article>;
    })}
    {!monthly && !offset && <NextDecision rows={rows} all={all} now={now} lang={lang} update={update}/>}
  </>;
}
