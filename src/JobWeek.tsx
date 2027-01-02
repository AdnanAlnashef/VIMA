import {useState} from "react";
import {TimeTaken,clock,gaps,minute,periodsFor,readPeriods,reservations} from "./freeTime";
import {dayLabel,timeLabel,type Language} from "./labels";
import {undoJobWeek,approveJobWeek,localDay,type Scheduled,type WorkSlot,type WorkPath as Route} from "./steps";
import {datesFrom,minutes} from "./weeks";

const routes={
  better:["وظيفة أفضل","Better job"],
  side:["عمل جانبي","Side job"],
  freelance:["عمل مستقل","Freelance work"]
};

type Choice=WorkSlot & {key:string};
type Props={lang:Language;parent:Scheduled;rows:Scheduled[];saved:(rows:Scheduled[])=>void};

function windows(rows:Scheduled[],today:string){
  const periods=readPeriods(),now=new Date();
  return Array.from({length:7},(_,i)=>{
    const date=datesFrom(today,i);
    const blocks=reservations(rows,date);
    if(!i)blocks.push({start:0,end:now.getHours()*60+now.getMinutes()+1});
    return {date,free:gaps(periodsFor(periods,date),blocks)};
  }).flatMap(({date,free})=>free.map(span=>({date,key:date+"T"+clock(span.start),span})));
}

export function JobWeek({lang,parent,rows,saved}:Props){
  const ar=lang==="ar";
  const [days,setDays]=useState<ReturnType<typeof windows>>();
  const [route,select]=useState<Route|"">("");
  const [length,resize]=useState("30");
  const [choices,choose]=useState<Choice[]>([]);
  const [preview,review]=useState(false);
  const [error,warn]=useState("");
  const [busy,lock]=useState(false);
  const [added,remember]=useState<Scheduled[]>();
  async function undo(){
    if(!added || busy)return;
    lock(true);warn("");
    try{
      saved(await undoJobWeek(added));
      remember(undefined);setDays(undefined);
    }catch(e){
      if(e instanceof TimeTaken){
        saved(e.latest);remember(undefined);
        warn(ar?"بدأ الأسبوع أو تغيّرت الجلسات. راجع التقويم.":"Week started or sessions changed. Check Calendar.");
      }else warn(ar?"تعذّر التراجع. حاول مجددًا.":"Could not undo. Try again.");
    }finally{lock(false);}
  }
  const plan=rows.find(r=>r.jobWeek?.link===parent.incomeGoal!.id);
  if(plan?.isPrivate && !parent.isPrivate)return <small>{ar?"سبق إعداد خطة لهذا الهدف.":"A plan already exists for this goal."}</small>;
  if(plan)return <div className="job-week">
    <p role="status">{ar?"اعتُمد الأسبوع الأول":"First week approved"} · {routes[plan.jobWeek!.path][ar?0:1]}</p>
    <small>{ar?"راجع الجلسات في التقويم. فك الارتباط لا يحذف الجلسات.":"Review sessions in Calendar. Unlinking keeps scheduled sessions."}</small>
    {added && added.some(r=>r.id===plan.id) && <button type="button" disabled={busy} onClick={undo}>{ar?"التراجع عن اعتماد الأسبوع":"Undo week approval"}</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
  async function approve(){
    if(!route || busy)return;
    lock(true);warn("");
    try{
      const title=routes[route][ar?0:1];
      const result=await approveJobWeek(parent,route,title,ar?"مراجعة الفرص المناسبة":"Review suitable opportunities",choices);
      remember(result.added);saved(result.rows);
    }catch(e){
      if(e instanceof TimeTaken){
        saved(e.latest);review(false);choose([]);setDays(undefined);
        warn(ar?"تغيّر الوقت أو الهدف. راجع الفراغ مجددًا.":"Availability or goal changed. Review again.");
      }else warn(ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again.");
    }finally{lock(false);}
  }
  function start(){
    try{setDays(windows(rows,localDay()));warn("");choose([]);review(false);}
    catch{warn(ar?"تعذّرت قراءة وقت الفراغ.":"Could not read availability.");}
  }
  function update(key:string,value?:Choice){
    const rest=choices.filter(c=>c.key!==key);
    choose(value?[...rest,value].sort((a,b)=>a.key.localeCompare(b.key)):rest);
  }
  function fits(c:Choice){
    const start=minute(c.time),size=minutes(c.length);
    const span=days?.find(d=>d.key===c.key)?.span;
    return !!span && size>0 && span.start<=start && start+size<=span.end;
  }
  if(!days)return <>
    <button type="button" className="dream-toggle" onClick={start}>{ar?"خطّط للأسبوع الأول":"Plan first week"}</button>
    {error && <p role="alert">{error}</p>}
  </>;
  return <div className="job-week">
    {preview && route?<div>
      <strong>{routes[route][ar?0:1]}</strong>
      <ol>{choices.map(c=><li key={c.key}>
        <time dateTime={c.date+"T"+c.time}>{dayLabel(c.date,lang,true)} · {timeLabel(c.time,lang)}</time>
        <small>{minutes(c.length)} {ar?"دقيقة · تذكير عند البداية":"minutes · Reminder at start"}</small>
      </li>)}</ol>
      <p>{ar?"الأيام السبعة القادمة فقط. لم تُضف الجلسات أو التذكيرات بعد.":"First week only. No sessions or reminders added yet."}</p>
      <button type="button" className="dream-toggle" disabled={busy} onClick={approve}>{ar?"اعتماد الجلسات والتذكيرات":"Approve sessions and reminders"}</button>
      <button type="button" disabled={busy} onClick={()=>review(false)}>{ar?"تعديل الاختيار":"Change selection"}</button>
    </div>:<>
      <label>{ar?"مسار العمل":"Work path"}
        <select value={route} onChange={e=>select(e.target.value as Route)}>
          <option value="">{ar?"اختر المسار":"Choose a path"}</option>
          {Object.entries(routes).map(([key,names])=><option key={key} value={key}>{names[ar?0:1]}</option>)}
        </select>
      </label>
      <p>{ar?"اختر فترات خلال الأيام السبعة القادمة. استبعدنا الالتزامات والمواعيد المشغولة.":"Choose time slots in the next seven days. Commitments and bookings are excluded."}</p>
      <label>{ar?"المدة المشتركة بالدقائق":"Default minutes"}
        <input inputMode="numeric" value={length} onChange={e=>{
          resize(e.target.value);choose(choices.map(c=>({...c,length:e.target.value})));
        }}/>
      </label>
      {!days.length && <p role="status">{ar?"لا يوجد فراغ مسجّل متاح خلال الأيام السبعة القادمة.":"No free time available in the next seven days."}</p>}
      {days.map(({date,key,span})=>{
        const c=choices.find(s=>s.key===key);
        const label=dayLabel(date,lang,true);
        const range=timeLabel(clock(span.start),lang)+" – "+timeLabel(clock(span.end),lang);
        return <div key={key} className="job-day">
          <label><input type="checkbox" checked={!!c} onChange={()=>update(key,c?undefined:{key,date,time:clock(span.start),length})}/>{label}<small>{range}</small></label>
          {c && <>
            <label>{ar?"البداية":"Start"} <input type="time" aria-label={(ar?"بداية ":"Start ")+label+" "+range} value={c.time} onChange={e=>update(key,{...c,time:e.target.value})}/></label>
            <label>{ar?"الدقائق":"Minutes"} <input inputMode="numeric" aria-label={(ar?"دقائق ":"Minutes ")+label+" "+range} value={c.length} onChange={e=>update(key,{...c,length:e.target.value})}/></label>
            {!fits(c) && <small role="alert">{ar?"اختر بداية ومدة ضمن الفراغ المعروض.":"Choose a start and duration within an available window."}</small>}
          </>}
        </div>;
      })}
      <small>{ar?"لتغيير الفراغ، افتح «توزيع الوقت» في التقويم.":"To change availability, open Time allocation in Calendar."}</small>
      <button type="button" disabled={!route || !choices.length || !choices.every(fits)} onClick={()=>review(true)}>{ar?"معاينة الجلسات والتذكيرات":"Preview sessions and reminders"}</button>
    </>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} className="cancel" onClick={()=>setDays(undefined)}>{ar?"إلغاء التخطيط":"Cancel planning"}</button>
  </div>;
}
