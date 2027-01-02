import {Rollover} from "./Rollover";
import type {Wallet} from "./wallet";
import {useEffect,useRef,useState} from "react";
import {completedIn,duration,performed} from "./periodFacts";
import {AnnualRates,ConfirmSession} from "./AnnualReview";
import {readYear} from "./PlanningYear";
import {localMinuteOf,type Scheduled} from "./steps";
import {dueSteps,stepKey} from "./weeks";
import {DreamPhoto} from "./PhotoPicker";
import {numericDate,numericStamp,locales,type Language} from "./labels";

type Props={saved:(s:Scheduled)=>void;rows:Scheduled[];now:string;lang:Language};
export function YearStory({saved,rows,now,lang,wallet,refreshGoals}:Props&{wallet?:Wallet;refreshGoals:()=>void}){
  const [period,change]=useState(readYear);
  const [open,setOpen]=useState(false);
  const [textOnly,setText]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const ar=lang==="ar";
  const title=ar?"عامك في VIMA":"Your year in VIMA";
  useEffect(()=>{
    function refresh(){setOpen(false);change(readYear());}
    function hide(){if(document.hidden)setOpen(false);}
    window.addEventListener("year-change",refresh);
    window.addEventListener("storage",refresh);
    window.addEventListener("pagehide",refresh);
    document.addEventListener("visibilitychange",hide);
    return ()=>{
      window.removeEventListener("year-change",refresh);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("pagehide",refresh);
      document.removeEventListener("visibilitychange",hide);
    };
  },[]);
  useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
  if(!period || now.slice(0,10)<period.end)return null;
  const {start,end}=period;
  return <>
    <button className="private-access" aria-haspopup="dialog" onClick={()=>{setText(false);setOpen(true);}}>
      {title} · {ar?"خاص، يشمل الأحلام المخفية":"Private, includes hidden dreams"}
    </button>
    {open && <dialog ref={dialog} className="private-shelf annual" aria-labelledby="annual-title" onCancel={()=>setOpen(false)}>
      <div className="shelf-bar"><h2 id="annual-title">{title}</h2>
        <button onClick={()=>setOpen(false)}>{ar?"إغلاق":"Close"}</button></div>
      <bdi>{numericDate(start)} – {numericDate(end)}</bdi>
      <button className="privacy-control" aria-pressed={textOnly} onClick={()=>setText(!textOnly)}>
        {ar?"النص فقط":"Text only"} {textOnly?"✓":""}
      </button>
      <Timeline saved={saved} rows={rows.map(s=>s.years?.[end]?{...s,goal:s.years[end].before}:s)} now={now} lang={lang} start={start} end={end} textOnly={textOnly}/>
      <Rollover rows={rows} wallet={wallet} today={now.slice(0,10)} period={end} lang={lang} refresh={refreshGoals}/>
    </dialog>}
  </>;
}

function Timeline({saved,rows,now,lang,start,end,textOnly}:Props&{start:string;end:string;textOnly:boolean}){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang]);
  const within=(day:string)=>day>=start && day<=end;
  const inPeriod=(stamp?:string)=>!!stamp && within(localMinuteOf(stamp).slice(0,10));
  const actual=(s:Scheduled)=>numericStamp(performed(s));
  const slots=dueSteps(rows,now);
  const due=slots.filter(s=>within(s.date));
  const done=completedIn(rows,{start,end});
  const total=duration(done);
  const groups=new Map<string|number,Scheduled[]>();
  for(const row of rows){
    const key=row.dream??row.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  const stories=Array.from(groups,([key,goals])=>{
    const ids=new Set(goals.map(g=>g.id));
    const trail=done.filter(s=>ids.has(s.id));
    const reached=goals.filter(g=>inPeriod(g.achievedAt) ||
      (g.stages?.length && g.stages.every(s=>s.doneAt && localMinuteOf(s.doneAt).slice(0,10)<=end) && g.stages.some(s=>inPeriod(s.doneAt))));
    const books=goals.flatMap(g=>g.reading?.editions?.filter(e=>inPeriod(e.finishedAt))??[]);
    if(!trail.length && !reached.length && !books.length)return null;
    const photo=goals.filter(g=>g.originalPhoto || g.photo).sort((a,b)=>(a.photoOrder??a.id)-(b.photoOrder??b.id))[0];
    const image=photo?.originalPhoto??photo?.photo;
    return <article key={key}>
      <h3>{ar?"ما تخيّلته":"What I imagined"}</h3>
      <strong dir="auto">{goals[0].dream??goals[0].goal}</strong>
      {!textOnly && image && <DreamPhoto image={image} lang={lang} alt={ar?"صورة البداية":"Starting photo"}/>}
      <ol>{trail.map(s=><li key={stepKey(s)}>
        <time>{actual(s)}</time>
        <bdi>{s.goal} · {s.action}</bdi>
        {s.memory?.note && <p dir="auto">{s.memory.note}</p>}
        {!textOnly && s.memory?.image && <DreamPhoto image={s.memory.image} lang={lang} alt={ar?"ذكرى الإنجاز":"Achievement memory"}/>}
      </li>)}</ol>
      {!!(reached.length || books.length) && <h3>{ar?"ما حقّقته":"What I achieved"}</h3>}
      {reached.map(g=><div key={g.id} dir="auto">{g.goal}</div>)}
      {books.map((b,i)=><div key={i} dir="auto">{b.title}</div>)}
    </article>;
  });
  return <>
    {!stories.some(Boolean) && <p>{ar?"لا إنجازات مسجّلة للفترة.":"No achievements recorded for this period."}</p>}
    {stories}
    <details>
      <summary>{ar?"التقرير التفصيلي":"Detailed report"}</summary>
      <strong>{ar?"التنفيذ الفعلي خلال الفترة ":"Executed during the period "}{n(done.length)}</strong>
      <div>{ar?"الدقائق المسجّلة ":"Recorded minutes "}{n(total.minutes)}
        {!!total.missing && (ar?" · جلسات دون مدة ":" · Sessions without duration ")+n(total.missing)}</div>
      <p>{ar?"بحسب الموعد · المنجز من المستحق ":"By schedule · completed / due "}{n(due.filter(s=>s.completedAt).length)} / {n(due.length)}</p>
      <AnnualRates due={due} start={start} end={end} lang={lang}/>
      {due.map(s=><div key={stepKey(s)} className="review-item">
        <bdi>{s.goal} · {s.action}</bdi> <bdi>{numericDate(s.date)} {s.time}</bdi>
        <div>{s.completedAt?(ar?"نُفّذت ":"Executed ")+actual(s):s.skippedAt?(ar?"لم تُنفّذ":"Missed"):(ar?"غير مؤكدة":"Unconfirmed")}</div>
        <ConfirmSession slot={s} lang={lang} saved={saved}/>
      </div>)}
    </details>
  </>;
}
