import {useEffect,useLayoutEffect,useRef,useState,type FormEvent} from "react";
import {OutcomeConflict,recordPages,saveEdition,type Edition,type Scheduled} from "./steps";
import {locales,type Language} from "./labels";
import {Icon} from "./icons";
import "./editions.css";

const words={
  ar:{heading:"كتب القراءة",start:"بدء",edit:"تصحيح بداية",pages:"عدد صفحات الطبعة",last:"آخر صفحة أتممتها",
    hint:"العدد المقترح مثال. راجعه في نسختك قبل الحفظ.",help:"أدخل صفرًا إذا لم تبدأ. الصفحات السابقة لا تُحسب في الفترة.",
    save:"حفظ البداية",cancel:"إلغاء",total:"أدخل عددًا صحيحًا أكبر من صفر.",position:"أدخل آخر صفحة مكتملة أو صفرًا.",
    overflow:"لا يمكن أن تتجاوز الصفحة عدد صفحات الطبعة.",newPages:"صفحات جديدة في الفترة",of:"من",saved:"حُفظت البداية",
    reviewed:"حُفظت المراجعة",updated:"حُفظ التقدّم",undone:"تم التراجع عن آخر تسجيل",
    stale:"تغيّرت بيانات الكتاب. أعد فتح الهدف.",failed:"تعذّر الحفظ. أعد المحاولة.",empty:"اختر عنوانًا من تعديل الهدف لتبدأ القراءة."},
  en:{heading:"Reading list",start:"Start",edit:"Correct starting point",pages:"Pages in your edition",last:"Last page completed",
    hint:"This count is an example. Check your copy before saving.",help:"Enter zero if you haven’t started. Earlier pages do not count toward this period.",
    save:"Save starting point",cancel:"Cancel",total:"Enter a positive whole number.",position:"Enter the last completed page or zero.",
    overflow:"The page cannot exceed the length of your edition.",newPages:"New pages this period",of:"of",saved:"Starting point saved",
    reviewed:"Review saved",updated:"Progress saved",undone:"Last entry undone",
    stale:"Book details changed. Reopen the goal.",failed:"Could not save. Try again.",empty:"Edit the goal to choose a title and start reading."}
};
import {integer,editionPercent} from "./editionValues";
import {FinishBook} from "./FinishBook";
import {PageLog} from "./PageLog";
type Props={reminderTitle?:string;step:Scheduled;lang:Language;saved:(row:Scheduled)=>void};
export function Editions(props:Props){
  const {step,lang}=props;
  const reading=step.reading!;
  const only=props.reminderTitle && reading.titles.includes(props.reminderTitle)?props.reminderTitle:undefined;
  return <section className="editions" aria-label={words[lang].heading}>
    <h3><Icon name="books"/>{words[lang].heading}</h3>
    {!reading.titles.length && <small>{words[lang].empty}</small>}
    {reading.titles.filter(title=>!only || title===only).map(title=><Book key={title} {...props} title={title}
      entry={reading.editions?.find(e=>e.title===title)}/>)}
  </section>;
}
function Book({step,lang,saved,title,entry,reminderTitle}:Props & {title:string;entry?:Edition}){
  const t=words[lang],num=(n:number)=>n.toLocaleString(locales[lang]);
  const [logging,log]=useState<{step:Scheduled;entry:Edition}>();
  const reviews=entry?.log?.filter(item=>item.added===0).length??0;
  const undoLabel=lang==="ar"?"تراجع عن آخر تسجيل":"Undo last entry";
  const updateLabel=entry?.position===entry?.pages?(lang==="ar"?"إعادة قراءة":"Reread"):
    (lang==="ar"?"تحديث الصفحات":"Update pages");
  async function undo(){
    if(!entry || busy)return;
    lock(true);warn(undefined);notice(undefined);
    try{
      saved(await recordPages(step,entry,"undo"));
      notice("undone");
      restore.current=true;
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{lock(false);}
  }
  const [editing,edit]=useState(false);
  const [pages,setPages]=useState("");
  const [last,setLast]=useState("");
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"total"|"position"|"overflow"|"failed"|"stale">();
  const [done,notice]=useState<"saved"|"undone"|"reviewed"|"updated">();
  const progress=useRef<HTMLButtonElement>(null);
  const restore=useRef(false);
  useLayoutEffect(()=>{
    if(restore.current && !busy && !logging){
      restore.current=false;
      if(done!=="updated" || entry?.position!==entry?.pages)progress.current?.focus();
    }
  },[busy,logging,done,entry]);
  const trigger=useRef<HTMLButtonElement>(null);
  const first=useRef<HTMLInputElement>(null);
  const baseline=useRef<HTMLInputElement>(null);
  const original=useRef(step);
  useEffect(()=>{if(editing)first.current?.focus();},[editing]);
  function close(){
    edit(false);warn(undefined);
    requestAnimationFrame(()=>trigger.current?.focus());
  }
  async function submit(event:FormEvent){
    event.preventDefault();
    if(busy)return;
    const total=integer(pages),previous=integer(last);
    if(total<1){warn("total");first.current?.focus();return;}
    if(previous<0 || previous>total){
      warn(previous<0?"position":"overflow");baseline.current?.focus();return;
    }
    lock(true);
    try{
      saved(await saveEdition(original.current,title,total,previous));
      notice("saved");close();
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{lock(false);}
  }
  return <div className="edition">
    <strong><bdi>{title}</bdi></strong>
    {entry && <>
      <div className="edition-values">
        <span>{num(entry.position)} {t.of} {num(entry.pages)}</span>
        <b>{editionPercent(entry,lang)}</b>
      </div>
      <div role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={entry.pages} aria-valuenow={entry.position}
        aria-valuetext={num(entry.position)+" "+t.of+" "+num(entry.pages)}>
        <span style={{width:100*entry.position/entry.pages+"%"}}/>
      </div>
      <small>{t.newPages} · {num(entry.position-entry.baseline)}</small>
      <small>{lang==="ar"?"المتبقي":"Remaining"} · {num(entry.pages-entry.position)}</small>
      {reviews>0 && <small>{lang==="ar"?"المراجعات":"Reviews"} · {num(reviews)}</small>}
    </>}
    <div role="status">{done && <small>{t[done]}</small>}</div>
    {logging?<PageLog entry={logging.entry} reminderTitle={reminderTitle}
      step={logging.step} lang={lang} saved={saved} close={result=>{restore.current=true;notice(result);log(undefined);}}/>:
    !editing?<>
    {entry && entry.position===entry.pages && entry.position>entry.baseline &&
      <FinishBook step={step} entry={entry} lang={lang} ask={done==="updated"} dismiss={()=>notice(undefined)} saved={saved}/>}
    {entry && <button ref={progress} className="primary" type="button"
      disabled={busy} aria-label={updateLabel+" "+title}
      onClick={()=>{notice(undefined);warn(undefined);log({step,entry});}}>
      <Icon name="bookmark"/>{updateLabel}
    </button>}
    {!!entry?.log?.length && (!entry.finishedAt || entry.log[entry.log.length-1].added===0) && <button type="button" disabled={busy} aria-label={undoLabel+" "+title} onClick={undo}>{undoLabel}</button>}
    {error && <p role="alert">{t[error]}</p>}
    {!entry?.log?.length && <button type="button" ref={trigger} aria-label={(entry?t.edit:t.start)+" "+title}
      onClick={()=>{
        original.current=step;
        setPages(String(entry?.pages??200));setLast(entry?String(entry.baseline):"");
        notice(undefined);edit(true);
      }}>
      <Icon name={entry?"edit":"bookmark"}/>{entry?t.edit:t.start}
    </button>}</>:<form onSubmit={submit} noValidate>
      <fieldset disabled={busy} onChange={()=>warn(undefined)}>
        <label>{t.pages}<input ref={first} inputMode="numeric" value={pages} onChange={e=>setPages(e.target.value)}
          aria-invalid={error==="total"}/></label>
        {!entry && <small>{t.hint}</small>}
        <label>{t.last}<input ref={baseline} inputMode="numeric" placeholder="0" value={last} onChange={e=>setLast(e.target.value)}
          aria-invalid={error==="position" || error==="overflow"}/></label>
        <small>{t.help}</small>
        {error && <p role="alert">{t[error]}</p>}
        <button type="submit" className="primary"><Icon name="check"/>{t.save}</button>
        <button type="button" onClick={close}>{t.cancel}</button>
      </fieldset>
    </form>}
  </div>;
}