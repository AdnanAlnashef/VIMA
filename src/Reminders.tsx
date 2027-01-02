import {advanceOn} from "./advance";
import {JobSites} from "./JobSearch";
import {useEffect,useRef,useState} from "react";
import {changeReminder,reviewStep,ReviewConflict,type Scheduled} from "./steps";
import {occurrence,reminderList,type AlertState} from "./reminderTimes";
import {copy,dayLabel,locales,timeLabel,type Language} from "./labels";
import {ReadingFollowups,followups} from "./ReadingFollowups";
import {durationLabel} from "./Weekly";
import {stepKey} from "./weeks";
import {Icon} from "./icons";
import "./reminders.css";

const words={
  ar:{title:"تذكيرات الآن",private:"تذكير خاص",open:"فتح الخطوة",done:"أنجزت",later:"ذكّرني لاحقًا",
    dismiss:"تجاهل التذكير",confirmed:"تم تأكيد الإنجاز",ignored:"تُركت الخطوة دون تأكيد",undo:"تراجع",
    hint:"التأجيل 15 دقيقة للتذكير فقط. يبقى الموعد كما هو.",next:"التذكير التالي",planned:"موعد الخطوة",
    hidden:"افتح الخطوة هنا لعرض التفاصيل وتأكيد الإنجاز.",back:"إخفاء التفاصيل",empty:"لا تذكيرات مستحقة الآن.",
    changed:"تغيّرت الخطوة. راجع التذكيرات مجددًا.",failed:"تعذّر الحفظ. حاول مجددًا.",restored:"تم التراجع"},
  en:{title:"Reminders due",private:"Private reminder",open:"Open step",done:"Done",later:"Remind me later",
    dismiss:"Dismiss reminder",confirmed:"Completion recorded",ignored:"Step left unconfirmed",undo:"Undo",
    hint:"Snooze for 15 minutes. The appointment stays unchanged.",next:"Next reminder",planned:"Scheduled for",
    hidden:"Open this step here to see details and confirm it.",back:"Hide details",empty:"No reminders due now.",
    changed:"The step changed. Review reminders again.",failed:"Could not save. Try again.",restored:"Undone"}
};
type Props={requested?:{slot:Scheduled;token:string;advance?:boolean};rows:Scheduled[];now:string;lang:Language;saved:(row:Scheduled)=>void;refresh:()=>void};
type Action="done"|"later"|"dismiss";
type Result={action:Action;slot:Scheduled;previous?:AlertState};

export function Reminders({requested,rows,now,lang,saved,refresh}:Props){
  const [open,setOpen]=useState(false);
  const [selection,select]=useState<Props["requested"]>();
  useEffect(()=>{
    if(!requested)return;
    select(requested);
    setOpen(true);
  },[requested]);
  const [,tick]=useState(0);
  const epoch=Date.now();
  const pending=followups(rows);
  const items=reminderList(rows,now,epoch);
  const advances=rows.flatMap(slot=>{
    const notice=advanceOn(slot,now.slice(0,10),lang);
    return notice && notice.at<=epoch && epoch<notice.expires?[{slot,body:notice.body}]:[];
  });
  const chosen=selection?.advance?undefined:selection?.slot;
  const source=chosen && rows.find(row=>row.id===chosen.id);
  const selected=source && chosen && occurrence(source,chosen.date);
  let target="";
  if(selected && chosen && selected.date===chosen.date && selected.time===chosen.time &&
     !selected.completedAt && !selected.skippedAt && !!selected.isPrivate===!!chosen.isPrivate){
    const index=items.findIndex(({slot})=>stepKey(slot)===stepKey(selected));
    if(index>=0)items.unshift(...items.splice(index,1));
    else if(selected.reminders?.[selected.date]?.revision===chosen.reminders?.[chosen.date]?.revision)
      items.unshift({slot:selected,at:selected.date+"T"+selected.time});
    if(!selected.isPrivate)target=stepKey(selected)+"-"+selected.time;
  }
  const wake=rows.reduce((next,row)=>Object.values(row.reminders??{}).reduce((min,state)=>
    state.wake && state.wake>epoch?Math.min(state.wake,min):min,next),Infinity);
  useEffect(()=>{
    if(!Number.isFinite(wake))return;
    const update=()=>tick(n=>n+1);
    const timer=window.setTimeout(update,Math.max(0,wake-Date.now()));
    window.addEventListener("focus",update);
    return ()=>{clearTimeout(timer);window.removeEventListener("focus",update);};
  },[wake]);
  const t=words[lang];
  return <>
    <div className="reminder-bar" aria-live="polite">
      {(!!items.length || !!pending.length || !!advances.length) && <button className="reminder-trigger" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
        <Icon name="bell"/>{items.length+advances.length?t.title+" · "+(items.length+advances.length).toLocaleString(locales[lang]):pending.some(p=>!p.step.isPrivate)?
          (lang==="ar"?"استكمال الصفحات":"Update reading"):t.private}<Icon name="arrow"/>
      </button>}
    </div>
    {open && <ReminderSheet advances={advances} rows={rows} pending={pending} key={selection?.token} target={target} items={items} lang={lang} saved={saved} refresh={refresh} close={()=>{setOpen(false);select(undefined);}}/>}
  </>;
}

function ReminderSheet({advances,rows,pending,target,items,lang,saved,refresh,close}:Pick<Props,"lang"|"saved"|"refresh"> & {
  advances:{slot:Scheduled;body:string}[];rows:Scheduled[];pending:ReturnType<typeof followups>;target:string;items:ReturnType<typeof reminderList>;close:()=>void
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [expanded,expand]=useState(target);
  const [result,setResult]=useState<Result>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<"changed"|"failed">();
  const [undone,setUndone]=useState(false);
  const feedback=useRef<HTMLDivElement>(null);
  const t=words[lang];
  useEffect(()=>{
    const sheet=dialog.current!;
    sheet.showModal();
    const hide=()=>{if(document.hidden)sheet.close();};
    const leave=()=>sheet.close();
    document.addEventListener("visibilitychange",hide);
    window.addEventListener("pagehide",leave);
    return ()=>{document.removeEventListener("visibilitychange",hide);window.removeEventListener("pagehide",leave);};
  },[]);
  useEffect(()=>{if(result || error || undone)feedback.current?.focus();},[result,error,undone]);
  async function act(slot:Scheduled,action:Action,undo=false){
    if(busy)return;
    setBusy(true);setError(undefined);setUndone(false);
    try{
      const updated=action==="done"?await reviewStep(slot,undo?"pending":"done",undefined,true):
        await changeReminder(slot,undo?"undo":action,result?.previous);
      const current=occurrence(updated,slot.date)!;
      saved(updated);expand("");
      setResult(undo?undefined:{action,slot:current,previous:slot.reminders?.[slot.date]});
      setUndone(undo);
    }catch(e){
      if(e instanceof ReviewConflict){expand("");setResult(undefined);setError("changed");refresh();}
      else setError("failed");
    }finally{setBusy(false);}
  }
  const until=result?.slot.reminders?.[result.slot.date]?.until;
  const stamp=(at:string)=>dayLabel(at.slice(0,10),lang)+" · "+timeLabel(at.slice(11),lang);
  return <dialog className="reminder-sheet" ref={dialog} onClose={close} aria-labelledby="reminder-title">
    <div className="reminder-heading">
      <h2 id="reminder-title"><Icon name="bell"/>{t.title}</h2>
      <button aria-label={copy[lang].close} onClick={()=>dialog.current?.close()}><Icon name="dismiss"/></button>
    </div>
    {!!items.length && <small>{t.hint}</small>}
    <div ref={feedback} tabIndex={-1} aria-live="polite">
      {error && <p role="alert">{t[error]}</p>}
      {undone && <p>{t.restored}</p>}
      {result && <div className="reminder-result">
        <strong>{result.action==="done"?t.confirmed:result.action==="dismiss"?t.ignored:
          t.next+" · "+stamp(until!)}</strong>
        <button disabled={busy} onClick={()=>act(result.slot,result.action,true)}><Icon name="undo"/>{t.undo}</button>
      </div>}
    </div>
    <ReadingFollowups rows={rows} pending={pending} lang={lang} saved={saved}/>
    {advances.map(({slot,body})=>{
      const key="advance-"+slot.id;
      const hidden=slot.isPrivate && expanded!==key;
      return <section className="reminder-due" key={key}>
        <h3 dir="auto">{hidden?t.private:slot.goal}</h3>
        {!hidden && <p>{body}</p>}
        {slot.isPrivate && <button className="privacy-control" onClick={()=>expand(hidden?key:"")}>{hidden?t.open:t.back}</button>}
        {!hidden && slot.university==="submission" && <button className="primary" disabled={busy} onClick={()=>act(slot,"done")}>
          {lang==="ar"?"تأكيد التسليم":"Confirm submission"}</button>}
      </section>;
    })}
    {!result && !pending.length && !items.length && !advances.length && <p>{t.empty}</p>}
    {items.map(({slot,at})=>{
      const key=stepKey(slot)+"-"+slot.time;
      const show=expanded===key;
      const privateSlot=!!slot.isPrivate;
      const masked=privateSlot && !show;
      return <section className="reminder-due" key={key} aria-labelledby={"reminder-"+key}>
        <h3 id={"reminder-"+key}>{masked?<><Icon name="concealed"/>{t.private}</>:<bdi>{slot.goal}</bdi>}</h3>
        {masked?<small>{t.hidden}</small>:<>
          <p dir="auto">{slot.action}</p>
          {slot.jobSites && <JobSites links={slot.jobSites} lang={lang}/> }
          <small>{timeLabel(at.slice(11),lang)}{slot.duration && slot.university!=="submission" && " · "+durationLabel(slot.duration,lang)}</small>
          {show && <div className="reminder-detail">
            {slot.dream && <strong dir="auto">{slot.dream}</strong>}
            <p>{t.planned} · {stamp(slot.date+"T"+slot.time)}</p>
          </div>}
        </>}
        <div className="reminder-actions">
          {!masked && <button disabled={busy} className="primary" onClick={()=>act(slot,"done")}><Icon name="check"/>{slot.university==="submission"?(lang==="ar"?"تأكيد التسليم":"Confirm submission"):t.done}</button>}
          <button disabled={busy} onClick={()=>act(slot,"later")}><Icon name="clock"/>{t.later}</button>
          <button disabled={busy} aria-expanded={show} onClick={()=>expand(show?"":key)}>
            <Icon name={show?"concealed":"reveal"}/>{show?t.back:t.open}
          </button>
          <button disabled={busy} onClick={()=>act(slot,"dismiss")}><Icon name="dismiss"/>{t.dismiss}</button>
        </div>
      </section>;
    })}
  </dialog>;
}