import {DateInput} from "./DateInput";
import {useEffect,useRef,useState} from "react";
import {appointments,calendarEvent,calendarFile,type CalendarEvent} from "./ical";
import {occurrence,sameReminder} from "./reminderTimes";
import {defaultMinutes,clock} from "./freeTime";
import {durationLabel} from "./Weekly";
import {localDay,loadSteps,type Scheduled} from "./steps";

import {dayLabel,timeLabel,locales,type Language} from "./labels";
import {Icon} from "./icons";
import "./export.css";

type Props={refresh:(rows:Scheduled[])=>void;rows:Scheduled[];today:string;lang:Language};
type Choice={slot:Scheduled;include:boolean};
type Preview={events:CalendarEvent[];invalid?:Choice[];file?:File};
const words={
  ar:{title:"تصدير المواعيد",from:"سبعة أيام بدءًا من",choose:"اختر المواعيد. يمكنك تغيير الفترة وإضافة مواعيد أخرى.",
    empty:"لا مواعيد معلّقة في هذه الفترة.",private:"موعد خاص",reveal:"إظهار العنوان والخطوة وتضمينهما في الملف",
    preview:"معاينة الملف",count:"المحدّد",clear:"مسح الاختيارات",edit:"تعديل الاختيار",save:"حفظ ملف التقويم",
    share:"مشاركة الملف",manual:"للإدخال يدويًا، أنشئ حدثًا في التقويم لكل موعد أدناه. الأوقات بتوقيت هذا الجهاز.",
    warning:"أضف الأحداث إلى التقويم واضبط التنبيه لكل حدث. قد تتم مزامنة الأحداث مع حساباتك. لن تتحدّث النسخة تلقائيًا عند تعديل VIMA.",
    limits:"عند العودة إلى VIMA تجد تذكيراتك هنا. بعد الإغلاق يعتمد التنبيه على تقويم الهاتف.",
    missing:"اختر موعدًا واحدًا على الأقل.",invalid:"تحقّق من وقت الموعد وتاريخ الفترة.",
    failed:"تعذّر تجهيز الملف أو حفظه. استخدم التفاصيل للإدخال اليدوي.",cancel:"أُلغيت المشاركة. يمكنك المحاولة مجددًا.",
    changed:"تغيّرت المواعيد. راجع اختياراتك مجددًا.",start:"البداية",end:"النهاية"},
  en:{title:"Export appointments",from:"Seven days starting",choose:"Choose appointments. Change the dates to add more.",
    empty:"No pending appointments in this period.",private:"Private appointment",reveal:"Show and include the title and step in the file",
    preview:"Preview file",count:"Selected",clear:"Clear selection",edit:"Edit selection",save:"Save calendar file",
    share:"Share file",manual:"For manual entry, create a calendar event for each appointment below. Times use this device’s time zone.",
    warning:"Add the events to Calendar and set an alert for each one. Your calendar may sync them to your accounts. Changes in VIMA won’t update the copy.",
    limits:"Return to VIMA for in-app reminders. After closing, alerts depend on your phone’s calendar.",
    missing:"Select at least one appointment.",invalid:"Check the appointment time and date range.",
    failed:"Could not create or save the file. Use the details for manual entry.",cancel:"Sharing cancelled. You can try again.",
    changed:"Appointments changed. Review your selection again.",start:"Start",end:"End"}
};

function supportsSharing(file:File){
  try{return typeof navigator.share==="function" && navigator.canShare?.({files:[file]});}
  catch{return false;}
}

export function CalendarExport(props:Props){
  const [open,toggle]=useState(false);
  return <section className="time-allocation calendar-export">
    <button className="availability-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      <Icon name="calendar"/>{words[props.lang].title}<Icon name="down"/>
    </button>
    {open && <Picker {...props}/>}
  </section>;
}

function Picker({rows,today,lang,refresh}:Props){
  const t=words[lang];
  const [first,setFirst]=useState(today);
  const [choices,setChoices]=useState<Choice[]>([]);
  const [preview,setPreview]=useState<Preview>();
  const [error,warn]=useState<"missing"|"invalid"|"failed"|"cancel"|"changed">();
  const heading=useRef<HTMLHeadingElement>(null);
  const [source,setSource]=useState(rows);
  const [checking,check]=useState(false);
  const revision=useRef(0);
  const [sharing,busy]=useState(false);
  const key=(slot:Scheduled)=>slot.id+"-"+slot.date+"-"+slot.time;
  function reset(){
    setChoices([]);setPreview(undefined);warn(undefined);
  }
  // Invalidate a stale preview before rendering it after a privacy or schedule change.
  if(source!==rows){
    setSource(rows);
    if(choices.length){reset();warn("changed");}
  }
  useEffect(()=>{
    function mask(){
      revision.current++;
      if(choices.some(c=>c.include)){
        setPreview(undefined);
        setChoices(list=>list.map(c=>({...c,include:false})));
      }
    }
    const hide=()=>{if(document.hidden)mask();};
    window.addEventListener("pagehide",mask);
    document.addEventListener("visibilitychange",hide);
    return ()=>{window.removeEventListener("pagehide",mask);document.removeEventListener("visibilitychange",hide);};
  },[choices]);
  useEffect(()=>{if(preview)heading.current?.focus();},[preview]);
  const valid=first.length===10 && first>="0001-01-01" && first<="9999-12-25";
  const slots=valid?appointments(rows,first):[];
  function select(slot:Scheduled,checked:boolean){
    warn(undefined);
    setChoices(list=>checked?[...list,{slot,include:false}]:list.filter(c=>key(c.slot)!==key(slot)));
  }
  async function verify(){
    const current=revision.current;
    try{
      const latest=await loadSteps();
      if(current!==revision.current)return false;
      for(const {slot} of choices){
        const row=latest.find(r=>r.id===slot.id);
        const live=row && occurrence(row,slot.date);
        if(!live || !sameReminder(live,slot)){
          reset();warn("changed");refresh(latest);
          return false;
        }
      }
      return true;
    }catch{
      if(current===revision.current){setPreview(undefined);warn("changed");}
      return false;
    }
  }
  useEffect(()=>{
    function recheck(){if(choices.length)void verify();}
    window.addEventListener("focus",recheck);
    return ()=>{revision.current++;window.removeEventListener("focus",recheck);};
  },[choices,rows,lang]);
  async function prepare(){
    if(!choices.length){warn("missing");return;}
    check(true);
    const validSelection=await verify();
    check(false);
    if(!validSelection)return;
    const events:CalendarEvent[]=[];
    const invalid:Choice[]=[];
    for(const choice of choices){
      const event=calendarEvent(choice.slot,t.private,choice.include);
      if(!event)invalid.push(choice);
      else events.push(event);
    }
    events.sort((a,b)=>+a.start-+b.start);
    if(invalid.length){setPreview({events,invalid});warn("invalid");return;}
    warn(undefined);
    try{
      const file=new File([calendarFile(events)],"VIMA.ics",{type:"text/calendar"});
      setPreview({events,file});
    }catch{setPreview({events});warn("failed");}
  }

  function download(file:File){
    warn(undefined);
    try{
      const url=URL.createObjectURL(file);
      const link=document.createElement("a");
      link.href=url;link.download=file.name;
      document.body.append(link);
      try{link.click();}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);}
    }catch{warn("failed");}
  }
  async function share(file:File){
    busy(true);warn(undefined);
    try{await navigator.share({files:[file]});}
    catch(e){warn(e instanceof Error && e.name==="AbortError"?"cancel":"failed");}
    finally{busy(false);}
  }
  const file=preview?.file;
  function stamp(date:Date,offset:boolean){
    const value=dayLabel(localDay(date),lang,true)+" · "+timeLabel(date.toTimeString().slice(0,5),lang);
    const minutes=-date.getTimezoneOffset();
    return offset?<>{value} · <bdi dir="ltr">UTC{minutes<0?"-":"+"}{clock(Math.abs(minutes))}</bdi></>:value;
  }
  const count=choices.length.toLocaleString(locales[lang]);
  return <div className="planner">
    {!preview?<>
      <p>{t.limits}</p>
      <small>{t.choose}</small>
      <label>{t.from}<DateInput aria-label={t.from} type="date" min="0001-01-01" max="9999-12-25" value={first}
        onChange={e=>{setFirst(e.target.value);warn(undefined);}}/></label>
      {!valid?<p role="alert">{t.invalid}</p>:!slots.length && <p>{t.empty}</p>}
      {slots.map(slot=>{
        const choice=choices.find(c=>key(c.slot)===key(slot));
        const masked=slot.isPrivate && !choice?.include;
        return <div className="export-row" key={key(slot)}>
          <label><input type="checkbox" checked={!!choice} onChange={e=>select(slot,e.target.checked)}/>
            <span><strong><bdi>{masked?t.private:slot.goal}</bdi></strong>
              {!masked && <bdi>{slot.action}</bdi>}
              <small>{dayLabel(slot.date,lang,true)} · {timeLabel(slot.time,lang)}</small>
            </span>
          </label>
          {choice && slot.isPrivate && <label><input type="checkbox" checked={choice.include}
            onChange={()=>setChoices(list=>list.map(c=>c===choice?{...c,include:!c.include}:c))}/>{t.reveal}</label>}
        </div>;
      })}
      <strong role="status">{t.count} · {count}</strong>
      {choices.length>0 && <button onClick={reset}>{t.clear}</button>}
      <button className="export-primary" disabled={checking} onClick={prepare}>{t.preview}</button>
    </>:<>
      <h2 tabIndex={-1} ref={heading}>{t.preview} · {count}</h2>
      <p>{t.warning}</p>
      <small>{t.manual}</small>
      {preview.events.map((event,index)=><article key={index} className="export-row">
        <strong><bdi>{event.title}</bdi></strong>
        {event.description && <bdi>{event.description}</bdi>}
        <small>{t.start} · {stamp(event.start,event.start.getTimezoneOffset()!==event.end.getTimezoneOffset())}</small>
        <small>{t.end} · {stamp(event.end,event.start.getTimezoneOffset()!==event.end.getTimezoneOffset())}</small>
        <small>{durationLabel((+event.end-+event.start)/60000,lang)}</small>
      </article>)}
      {preview.invalid?.map(({slot,include})=><article key={key(slot)} className="export-row">
        <strong><bdi>{slot.isPrivate && !include?t.private:slot.goal}</bdi></strong>
        {(!slot.isPrivate || include) && <bdi>{slot.action}</bdi>}
        <small>{dayLabel(slot.date,lang)} · {timeLabel(slot.time,lang)} · {durationLabel(slot.duration??defaultMinutes,lang)}</small>
        <p>{t.invalid}</p>
      </article>)}
      {file && <button disabled={sharing} className="export-primary" onClick={()=>download(file)}>{t.save}</button>}
      {file && supportsSharing(file) && <button disabled={sharing} onClick={()=>share(file)}>{t.share}</button>}
      <button disabled={sharing} onClick={()=>{setPreview(undefined);warn(undefined);}}>{t.edit}</button>
    </>}
    {error && <p role="alert">{t[error]}</p>}
  </div>;
}
