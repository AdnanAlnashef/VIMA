import {useEffect,useId,useState} from "react";
import {Icon} from "./icons";
import {dayLabel,timeLabel,type Language} from "./labels";
import {durationLabel} from "./Weekly";
import {loadSteps,type Scheduled} from "./steps";
import {minutes,type Weekly} from "./weeks";
import {defaultMinutes,periodsFor,reservations,applies,clock,gaps,minute,periodsKey,readPeriods,type Period,type Span} from "./freeTime";
import "./availability.css";

type Props={date:string;lang:Language;appointments:Scheduled[];exclude?:number;duration?:number;weekly?:Weekly;chosen?:string[];time?:string;
  choose?:(day:string,time:string,duration:number)=>void};
export function Availability(props:Props){
  const {lang}=props;
  const [open,setOpen]=useState(false);
  return <div className="time-allocation">
    <button type="button" className="availability-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Icon name="allocate"/>{lang==="ar"?"توزيع الوقت":"Time allocation"}<Icon name="down"/>
    </button>
    {open && <Planner {...props}/>}
  </div>;
}

function Planner({date,lang,appointments,exclude,duration,weekly:pattern,chosen,time,choose}:Props){
  const [length,setLength]=useState(String(duration??pattern?.minutes??defaultMinutes));
  const size=minutes(length);
  const ar=lang==="ar";
  const id=useId();
  const [undo,setUndo]=useState<Period>();
  const [latest,setLatest]=useState(appointments);
  useEffect(()=>{
    let live=true;
    const update=()=>loadSteps().then(rows=>{if(live)setLatest(rows);},()=>{if(live)setError(true);});
    update();
    window.addEventListener("focus",update);
    return ()=>{live=false;window.removeEventListener("focus",update);};
  },[appointments]);
  const [day,setDay]=useState(date);
  const [rows,setRows]=useState<Period[]>([]);
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [weekly,setWeekly]=useState(false);
  const [from,setFrom]=useState("10:00");
  const [to,setTo]=useState("12:00");
  const [error,setError]=useState(false);
  function refresh(){
    try{setRows(readPeriods());setError(false);}catch{setError(true);}
  }
  useEffect(()=>{
    refresh();
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[]);
  function duplicate(list:Period[],candidate={busy,start:minute(from),end:minute(to),date:day,weekly}){
    const {busy,start,end,date,weekly}=candidate;
    return list.some(p=>p.busy===busy && p.start===start && p.end===end &&
      (applies(p,date) || (weekly && applies({...p,date,weekly},p.date))));
  }
  function store(remove?:string,restore?:Period){
    try{
      const latest=readPeriods();
      if(restore && duplicate(latest,restore)){setRows(latest);setUndo(undefined);return;}
      if(!remove && !restore && duplicate(latest)){setRows(latest);setError(false);return;}
      const next=restore?[...latest.filter(p=>p.id!==restore.id),restore]:remove?latest.filter(p=>p.id!==remove):[...latest,{id:crypto.randomUUID(),date:day,busy,weekly,start:minute(from),end:minute(to)}];
      localStorage.setItem(periodsKey,JSON.stringify(next));
      window.dispatchEvent(new Event("periods"));
      setUndo(latest.find(p=>p.id===remove));
      setRows(next);setEditing(false);setError(false);
    }catch{setError(true);}
  }
  const visible=rows.filter(p=>applies(p,day));
  const repeatFrom=pattern?date:undefined;
  const blocks=reservations(latest,day,exclude,repeatFrom,undefined,pattern?.until);
  const free=gaps(periodsFor(rows,day,repeatFrom,pattern?.until),blocks);
  const special=pattern?.exceptions[new Date(day).getUTCDay()];
  const selected=chosen?.includes(day) && (pattern?special?.time:time);
  const total=free.reduce((n,p)=>n+p.end-p.start,0);
  const capacity=gaps(visible).reduce((n,p)=>n+p.end-p.start,0);
  const range=(p:Span)=>timeLabel(clock(p.start),lang)+(ar?" إلى ":" to ")+timeLabel(clock(p.end),lang);
  const invalid=!from || !to || minute(to)<=minute(from);
  return <div className="planner">
    <small>{ar?"احفظ أوقاتك مرة واحدة لكل أهدافك.":"Save your hours once for all goals."}</small>
    <label htmlFor={id}>{ar?"يوم التخطيط":"Planning date"}</label>
    <div className="when"><div className="field"><Icon name="calendar"/>
      <span aria-hidden="true">{dayLabel(day,lang,true)}</span>
      <input id={id} type="date" value={day} disabled={editing} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/>
    </div></div>
    {pattern && <small>{ar?"يخصّص الاختيار هذا اليوم من كل أسبوع، بدءًا من تاريخ الخطة. نستبعد الحجوزات المتعارضة في الأسابيع الأخرى أيضًا.":"Sets this weekday from the schedule start. Conflicting appointments in other weeks are excluded too."}</small>}
    {!choose && <small>{ar?"لحجز وقت لهدف اختر «توزيع الوقت» عند إضافة الهدف أو تعديله.":"To book time, open Time allocation when adding or editing a goal."}</small>}
    {choose && <>
      <label htmlFor={id+"length"}>{ar?"مدة الحجز بالدقائق":"Booking minutes"}</label>
      <div className="field"><Icon name="clock"/><input id={id+"length"} inputMode="numeric" value={length} onChange={e=>setLength(e.target.value)}/></div>
      <small>{ar?"اختر بداية من الفترات المتاحة ثم احفظ الخطوة لتثبيت الحجز.":"Choose a start below, then save the step to book it."}</small>
      {!size && <span role="alert">{ar?"اختر مدة من 1 إلى 1440 دقيقة.":"Enter 1 to 1440 minutes."}</span>}
    </>}
    {!error && <div className="free-list" aria-live="polite">
      <strong><Icon name="windowFree"/>{ar?"المتاح":"Available"} {durationLabel(total,lang)}</strong>
      {capacity>0 && <div className="allocation-overview">
        <div aria-hidden="true"><span style={{width:(total/capacity*100)+"%"}}/></div>
        <small>{ar?"للمواعيد":"Appointments"} · {durationLabel(capacity-total,lang)}</small>
      </div>}
      {free.map(slot=><div key={slot.start} className="gap-row">
        <div>{range(slot)}<small>{durationLabel(slot.end-slot.start,lang)}</small></div>
        {choose && (size && slot.end-slot.start>=size && (!pattern || (day>=date && (!pattern.until || day<=pattern.until)))?
          <button type="button" onClick={()=>choose(day,clock(slot.start),size)}>
            <Icon name="add"/>{ar?"اختيار":"Choose"} {timeLabel(clock(slot.start),lang)}
          </button>:<small>{pattern?.until && day>pattern.until?(ar?"بعد نهاية التكرار":"After schedule end"):pattern && day<date?(ar?"قبل بداية التكرار":"Before schedule start"):(ar?"الفترة أقصر من الحجز.":"Shorter than booking.")}</small>)}
      </div>)}
      {!free.length && <small>{visible.some(p=>!p.busy)?(ar?"لا يوجد وقت شاغر.":"No time left."):(ar?"أضف فترة فراغ لهذا اليوم.":"Add free time for this day.")}</small>}
    </div>}
    {selected && <div className="picked-time" role="status"><Icon name="confirmed"/>
      <div><strong>{ar?"اختيارك":"Your selection"}</strong>
      <small>{timeLabel(selected,lang)} · {durationLabel(special?minutes(special.minutes):duration??defaultMinutes,lang)}</small></div>
    </div>}
    {blocks.length>0 && <small>{ar?"خُصمت المواعيد المسجّلة. نحسب ساعة للموعد دون مدة.":"Appointments deducted. Appointments without a duration reserve one hour."}</small>}
    {visible.map(p=><div className="period-row" key={p.id}>
      <Icon name={p.busy?"reserved":"clock"}/>
      <div>{p.busy?(ar?"التزام ثابت":"Fixed commitment"):(ar?"فراغ":"Free time")} · {p.weekly?(ar?"أسبوعيًا":"Weekly"):(ar?"هذا اليوم":"This day")}
        <small>{range(p)}</small></div>
      <button type="button" disabled={editing} aria-label={(ar?"إزالة ":"Remove ")+(p.busy?(ar?"التزام ":"commitment "):(ar?"فراغ ":"free time "))+range(p)+(p.weekly?(ar?" أسبوعيًا":" weekly"):"")} onClick={()=>store(p.id)}><Icon name="dismiss"/></button>
    </div>)}
    {undo && <button type="button" onClick={()=>store(undefined,undo)}><Icon name="undo"/>{ar?"استعادة الفترة":"Restore period"}</button>}
    {editing?<fieldset>
      <div className="period-types">{[false,true].map(fixed=>
        <button type="button" key={String(fixed)} aria-pressed={busy===fixed} onClick={()=>setBusy(fixed)}>
          {busy===fixed && <Icon name="check"/>}<Icon name={fixed?"reserved":"windowFree"}/>{fixed?(ar?"التزام ثابت":"Fixed commitment"):(ar?"فترة فراغ":"Free time")}
        </button>)}</div>
      <div className="when">{[from,to].map((time,i)=><div key={i}>
        <label htmlFor={id+i}>{i?(ar?"إلى الساعة":"Until"):(ar?"من الساعة":"From")}</label>
        <div className="field"><Icon name="clock"/><span aria-hidden="true">{time?timeLabel(time,lang):"—"}</span>
          <input id={id+i} type="time" value={time} onChange={e=>(i?setTo:setFrom)(e.target.value)}/>
        </div>
      </div>)}</div>
      {!invalid && duplicate(rows) && <span role="alert">{ar?"هذه الفترة مسجّلة بالفعل. غيّر الوقت أو التكرار.":"Period already saved. Change the time or recurrence."}</span>}
      {invalid && <span role="alert">{ar?"اختر نهاية بعد البداية في اليوم نفسه.":"End later on the same day."}</span>}
      <button type="button" aria-pressed={weekly} onClick={()=>setWeekly(!weekly)}><Icon name="repeat"/>{ar?"تكرار كل أسبوع":"Repeat every week"}{weekly && <Icon name="check"/>}</button>
      <button type="button" className="primary" disabled={invalid} onClick={()=>store()}><Icon name="check"/>{ar?"حفظ الفترة":"Save period"}</button>
      <button type="button" onClick={()=>setEditing(false)}>{ar?"إلغاء الفترة":"Cancel period"}</button>
    </fieldset>:<button type="button" className="period-add" onClick={()=>{setBusy(false);setWeekly(false);setEditing(true);}}><Icon name="add"/>{ar?"إضافة فترة":"Add period"}</button>}
    {error && <div role="alert">{ar?"تعذّر الوصول إلى الفترات.":"Could not access periods."}<button type="button" onClick={refresh}>{ar?"إعادة المحاولة":"Retry"}</button></div>}
  </div>;
}
