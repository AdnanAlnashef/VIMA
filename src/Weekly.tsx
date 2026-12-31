import { useId,useRef } from "react";
import { Icon } from "./icons";
import { dayLabel,locales,timeLabel,type Language } from "./labels";
import type { Scheduled } from "./steps";
import { weekError,datesFrom,minutes,sessions,type Weekly } from "./weeks";
import "./weekly.css";

const words={
  ar:{repeat:"تكرار أسبوعي",days:"أيام الجلسات",duration:"مدة الجلسة بالدقائق",edit:"تخصيص",reset:"إعادة الوقت والمدة المشتركين",
    minute:"دقيقة",prev:"الأسبوع السابق",next:"الأسبوع التالي",today:"هذا الأسبوع",hint:"يبدأ التكرار من التاريخ أعلاه. يسري الوقت والمدة على كل يوم تختاره ما لم تخصّصه."},
  en:{repeat:"Repeat weekly",days:"Session days",duration:"Session minutes",edit:"Customize",reset:"Restore shared time and duration",
    minute:"min",prev:"Previous week",next:"Next week",today:"This week",hint:"Repeats from the date above. Selected days share the time and duration unless customized."}
};
function num(n:number,lang:Language){return n.toLocaleString(locales[lang]);}
export function durationLabel(n:number,lang:Language){return num(n,lang)+" "+words[lang].minute;}

export function WeeklyFields({lang,weekly,time,change,error,locked}:{
  error?:string;locked:boolean;lang:Language;weekly?:Weekly;time:string;change:(value?:Weekly)=>void;
}){
  const t=words[lang];
  const id=useId();
  const last=useRef<Weekly>({days:[],minutes:"20",exceptions:{}});
  const total=weekly?.days.reduce((sum,d)=>sum+minutes(weekly.exceptions[d]?.minutes ?? weekly.minutes),0);
  const warning=(key:string)=>error===key && <span id={id+"-error"} role="alert">
    {key==="week-days"?(lang==="ar"?"اختر يومًا واحدًا على الأقل.":"Select at least one day."):
      key.startsWith("week-time")?(lang==="ar"?"حدّد وقت الجلسة.":"Choose a session time."):
      (lang==="ar"?"أدخل مدة صحيحة من ١ إلى ١٤٤٠ دقيقة.":"Enter 1 to 1440 whole minutes.")}
  </span>;
  const attrs=(name:string)=>({name,"aria-invalid":error===name,"aria-describedby":error===name?id+"-error":undefined});
  const names=Array.from({length:7},(_,i)=>new Date(2023,0,1+i).toLocaleDateString(locales[lang],{weekday:"long"}));
  function toggle(day:number){
    if(!weekly) return;
    const days=weekly.days.includes(day)?weekly.days.filter(x=>x!==day):[...weekly.days,day].sort();
    const exceptions={...weekly.exceptions};
    delete exceptions[day];
    change({...weekly,days,exceptions});
  }
  return <div className="weekly">
    <button className="weekly-switch" type="button" aria-expanded={!!weekly} disabled={locked}
      onClick={()=>{if(weekly) last.current=weekly;change(weekly?undefined:last.current);}}>
      <Icon name="repeat"/>{t.repeat}<Icon name="down"/>
    </button>
    {locked && <small>{lang==="ar"?"نوع التكرار ثابت للحفاظ على الإنجازات والذكريات.":"Repeat mode is fixed to keep recorded sessions and memories."}</small>}
    {weekly && <div className="weekly-body">
      <small>{t.hint}</small>
      <div className="weekdays" role="group" aria-label={t.days}>
        {names.map((name,day)=><button type="button" key={day} {...(day===0?attrs("week-days"):{})} aria-pressed={weekly.days.includes(day)} onClick={()=>toggle(day)}>
          {weekly.days.includes(day) && <Icon name="check"/>}{name}
        </button>)}
      </div>
      {warning("week-days")}
      <label htmlFor={id}>{t.duration}</label>
      <div className="field"><Icon name="clock"/><input id={id} {...attrs("week-minutes")} inputMode="numeric" value={weekly.minutes}
        onChange={e=>change({...weekly,minutes:e.target.value})}/></div>
      {warning("week-minutes")}
      {!weekError(weekly) && <div className="weekly-total">
        <span>{lang==="ar"?"أسبوع كامل":"Full week"}</span>
        <strong>{lang==="ar"?"الجلسات "+num(weekly.days.length,lang):weekly.days.length+(weekly.days.length===1?" session":" sessions")} · {durationLabel(total!,lang)}</strong>
      </div>}
      {weekly.days.map(day=>{
        const slot=weekly.exceptions[day];
        const name=names[day];
        const update=(value?:typeof slot)=>change({...weekly,exceptions:{...weekly.exceptions,[day]:value}});
        return <div className="weekday-row" key={day}>
          <button type="button" aria-expanded={!!slot} aria-describedby={slot?undefined:id+"-shared-"+day}
            onClick={()=>update(slot?undefined:{minutes:weekly.minutes,time})}>
            <Icon name={slot?"undo":"adjust"}/>{(slot?t.reset:t.edit)+" "+name}
          </button>
          {!slot && <small id={id+"-shared-"+day}>{time && timeLabel(time,lang)+" · "+durationLabel(minutes(weekly.minutes),lang)}</small>}
          {slot && <div className="slot">
            <label>{lang==="ar"?"وقت "+name:name+" time"}<input type="time" {...attrs("week-time-"+day)} value={slot.time} onChange={e=>update({...slot,time:e.target.value})}/></label>
            <label>{lang==="ar"?"دقائق "+name:name+" minutes"}<input {...attrs("week-minutes-"+day)} inputMode="numeric" value={slot.minutes} onChange={e=>update({...slot,minutes:e.target.value})}/></label>
            {warning("week-time-"+day)}{warning("week-minutes-"+day)}
          </div>}
        </div>;
      })}
    </div>}
  </div>;
}

export function WeekStrip({rows,week,lang,move}:{rows:Scheduled[];week:string;lang:Language;move?:(delta:number)=>void}){
  const t=words[lang];
  return <div className="week-strip">
    {move && <div className="week-nav">
      <button aria-label={t.prev} onClick={()=>move(-7)}><Icon name="arrow"/></button>
      <button onClick={()=>move(0)}>{t.today}</button>
      <button aria-label={t.next} onClick={()=>move(7)}><Icon name="arrow"/></button>
    </div>}
    <small>{dayLabel(week,lang)} – {dayLabel(datesFrom(week,6),lang)}</small>
    {rows.filter(row=>row.weekly).map(row=>{
      const list=sessions(row,week);
      const done=num(list.filter(s=>s.completedAt).length,lang);
      const count=num(list.length,lang);
      return <div key={row.id} className="week-summary">
        <strong><Icon name="repeat"/><bdi>{row.goal}</bdi></strong>
        {move && list.length>0 && <ul className="week-rail">
          {list.map(session=>{
            const day=new Date(session.date+"T12:00").toLocaleDateString(locales[lang],{weekday:"short"});
            const label=lang==="ar"?session.completedAt?"مكتملة":"بانتظار التأكيد":session.completedAt?"Completed":"Awaiting confirmation";
            return <li key={session.date} className={session.completedAt?"checked":undefined}>
              <Icon name={session.completedAt?"check":"clock"}/>{day}
              <span className="sr-complete">{label}</span>
            </li>;
          })}
        </ul>}
        <span>{lang==="ar"?`المنجز · ${done} من ${count}`:`Completed · ${done} of ${count}`}</span>
        <span>{durationLabel(list.reduce((sum,s)=>sum+s.duration!,0),lang)}</span>
      </div>;
    })}
  </div>;
}
