import {useEffect,useRef,useState,type FormEvent} from "react";
import {OutcomeConflict,saveEdition,type Edition,type Scheduled} from "./steps";
import {locales,type Language} from "./labels";
import {Icon} from "./icons";
import "./editions.css";

const words={
  ar:{heading:"كتب القراءة",start:"بدء",edit:"تصحيح بداية",pages:"عدد صفحات الطبعة",last:"آخر صفحة أتممتها",
    hint:"العدد المقترح مثال. راجعه في نسختك قبل الحفظ.",help:"أدخل صفرًا إذا لم تبدأ. الصفحات السابقة لا تُحسب في الفترة.",
    save:"حفظ البداية",cancel:"إلغاء",total:"أدخل عددًا صحيحًا أكبر من صفر.",position:"أدخل آخر صفحة مكتملة أو صفرًا.",
    overflow:"لا يمكن أن تتجاوز الصفحة عدد صفحات الطبعة.",newPages:"صفحات جديدة في الفترة",of:"من",saved:"حُفظت البداية",
    stale:"تغيّرت بيانات الكتاب. أعد فتح الهدف.",failed:"تعذّر الحفظ. أعد المحاولة.",empty:"اختر عنوانًا من تعديل الهدف لتبدأ القراءة."},
  en:{heading:"Reading list",start:"Start",edit:"Correct starting point",pages:"Pages in your edition",last:"Last page completed",
    hint:"This count is an example. Check your copy before saving.",help:"Enter zero if you haven’t started. Earlier pages do not count toward this period.",
    save:"Save starting point",cancel:"Cancel",total:"Enter a positive whole number.",position:"Enter the last completed page or zero.",
    overflow:"The page cannot exceed the length of your edition.",newPages:"New pages this period",of:"of",saved:"Starting point saved",
    stale:"Book details changed. Reopen the goal.",failed:"Could not save. Try again.",empty:"Edit the goal to choose a title and start reading."}
};
function integer(value:string){
  const digits=value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
  return /^\d+$/.test(digits) && Number.isSafeInteger(Number(digits))?Number(digits):-1;
}
export function editionPercent(entry:Edition,lang:Language){
  const fraction=entry.position/entry.pages;
  return (entry.position<entry.pages?Math.min(fraction,0.9999):1).toLocaleString(locales[lang],{style:"percent",maximumFractionDigits:2});
}
type Props={step:Scheduled;lang:Language;saved:(row:Scheduled)=>void};
export function Editions(props:Props){
  const {step,lang}=props;
  const reading=step.reading!;
  return <section className="editions" aria-label={words[lang].heading}>
    <h3><Icon name="books"/>{words[lang].heading}</h3>
    {!reading.titles.length && <small>{words[lang].empty}</small>}
    {reading.titles.map(title=><Book key={title} {...props} title={title}
      entry={reading.editions?.find(e=>e.title===title)}/>)}
  </section>;
}
function Book({step,lang,saved,title,entry}:Props & {title:string;entry?:Edition}){
  const t=words[lang],num=(n:number)=>n.toLocaleString(locales[lang]);
  const [editing,edit]=useState(false);
  const [pages,setPages]=useState("");
  const [last,setLast]=useState("");
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"total"|"position"|"overflow"|"failed"|"stale">();
  const [done,notice]=useState(false);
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
      notice(true);close();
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
    </>}
    {done && <small role="status">{t.saved}</small>}
    {!editing?<button type="button" ref={trigger} aria-label={(entry?t.edit:t.start)+" "+title}
      onClick={()=>{
        original.current=step;
        setPages(String(entry?.pages??200));setLast(entry?String(entry.baseline):"");
        notice(false);edit(true);
      }}>
      <Icon name={entry?"edit":"bookmark"}/>{entry?t.edit:t.start}
    </button>:<form onSubmit={submit} noValidate>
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