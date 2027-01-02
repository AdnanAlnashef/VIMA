import {useState} from "react";
import {minute} from "./freeTime";
import {Icon} from "./icons";
import type {Language} from "./labels";
import "./quiet.css";

const key="vima.quiet.v1";
const defaults={quiet:false,start:"22:00",end:"07:00",summary:false,morning:"07:00"};
type Options=typeof defaults;
const time=(s:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
function invalid(o:Options){
  if(o.quiet && (!time(o.start)||!time(o.end)||o.start===o.end))return "range";
  if(o.summary){
    if(!time(o.morning)||o.morning>="12:00")return "morning";
    const {start,end,morning}=o;
    if(o.quiet && (start<end?morning>=start && morning<end:morning>=start || morning<end))return "overlap";
  }
}
export function readOptions():Options{
  try{
    const value=JSON.parse(localStorage.getItem(key)??"null");
    if(value && typeof value.quiet==="boolean" && typeof value.summary==="boolean" &&
       time(value.start) && time(value.end) && time(value.morning) && !invalid(value))return value;
  }catch{/* Storage may be disabled. Keep the controls usable. */}
  return defaults;
}

type Schedule={slots:{alarm:boolean}[];counts:Map<string,number>};
export function notificationPlan(options:Options,{slots,counts}:Schedule,regular:boolean){
  const quiet=options.quiet?{start:minute(options.start),end:minute(options.end)}:undefined;
  const items=slots.filter(item=>regular || item.alarm);
  if(!regular || !options.summary)return {quiet,items};
  const summaries=Array.from(counts,([date,summary])=>({
    key:"summary|"+date,at:Date.parse(date+"T"+options.morning),summary,hidden:true,alarm:false
  }));
  return {quiet,items:[...items,...summaries]};
}

const errors={
  ar:{range:"اختر وقتين مختلفين لبداية الهدوء ونهايته.",morning:"اختر وقتًا قبل الظهر.",overlap:"اختر وقت الملخص خارج ساعات الهدوء.",storage:"لم تُحفظ الإعدادات. أعد المحاولة."},
  en:{range:"Choose different start and end times.",morning:"Choose a time before noon.",overlap:"Choose a summary time outside quiet hours.",storage:"Settings not saved. Retry."}
};
type Props={lang:Language;options:Options;save:(o:Options)=>void;available:boolean;failed:boolean;applied:boolean};
export function QuietHours({lang,options,save,available,failed,applied}:Props){
  const ar=lang==="ar";
  const [open,toggle]=useState(false);
  const [draft,set]=useState(options);
  const [error,warn]=useState<keyof typeof errors.ar>();
  const [saved,confirm]=useState(false);
  function change(patch:Partial<Options>){set({...draft,...patch});warn(undefined);confirm(false);}
  function commit(){
    const issue=invalid(draft);
    if(issue){warn(issue);return;}
    const value={...draft,...(!draft.quiet && {start:options.start,end:options.end}),
      ...(!draft.summary && {morning:options.morning})};
    try{localStorage.setItem(key,JSON.stringify(value));}
    catch{warn("storage");return;}
    save(value);set(value);warn(undefined);confirm(true);
  }
  function field(name:"start"|"end"|"morning",label:string){
    return <label>{label}<input type="time" value={draft[name]} onChange={e=>change({[name]:e.target.value})}/></label>;
  }
  function option(name:"quiet"|"summary",label:string){
    return <button role="switch" aria-checked={draft[name]} onClick={()=>change({[name]:!draft[name]})}>
      {label}<span aria-hidden="true"/>
    </button>;
  }
  return <div className="time-allocation quiet-hours">
    <button className="availability-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      <Icon name="clock"/>{ar?"الهدوء والملخص الصباحي":"Quiet hours and morning summary"}<Icon name="down"/>
    </button>
    {open && <div className="planner">
      <small>{ar?"تجتمع التذكيرات العادية المتزامنة في إشعار واحد دون عناوين.":"Simultaneous reminders share one notification without titles."}</small>
      {!available && <p>{ar?"فعّل الإشعارات العادية لتلقّي الملخص.":"Enable regular notifications to receive the summary."}</p>}
      {option("quiet",ar?"ساعات الهدوء":"Quiet hours")}
      {draft.quiet && <>
        <small>{ar?"تتوقف التذكيرات العادية حتى نهاية الهدوء وتبقى داخل التطبيق. يُستثنى المنبّه المختار إذا سمح الهاتف.":"Regular reminders during quiet hours stay in the app. Only selected alarms can sound if your phone allows."}</small>
        <div className="quiet-times">{field("start",ar?"بداية الهدوء":"Quiet from")}{field("end",ar?"نهاية الهدوء":"Quiet until")}</div>
        {draft.start>draft.end && <small>{ar?"ينتهي الهدوء في اليوم التالي.":"Quiet hours end the next day."}</small>}
      </>}
      {option("summary",ar?"ملخص صباحي":"Morning summary")}
      {draft.summary && <>
        <small>{ar?"إشعار بعدد مواعيد اليوم المتبقية في الأيام التي فيها مواعيد.":"Get the number of pending appointments on days with plans."}</small>
        {field("morning",ar?"وقت الملخص":"Summary time")}
      </>}
      {error && <p role="alert">{errors[lang][error]}</p>}
      <button className="quiet-save" onClick={commit}>{ar?"حفظ الإعدادات":"Save settings"}</button>
      {failed && <p role="alert">{ar?"تعذّر تطبيق الإعدادات على الهاتف. احفظ مجددًا للمحاولة.":"Phone sync failed. Save again to retry."}</p>}
      {saved && applied && !failed && <p role="status">{ar?"حُفظت الإعدادات":"Settings saved"}</p>}
    </div>}
  </div>;
}
