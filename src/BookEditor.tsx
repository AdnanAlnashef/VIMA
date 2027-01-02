import {DateInput} from "./DateInput";
import {editionPercent} from "./editionValues";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {localDay,OutcomeConflict,schedule,WeeklyConflict,type Scheduled,type Step} from "./steps";
import {Availability} from "./Availability";
import {TimeTaken,minute} from "./freeTime";
import {dueSteps,datesFrom,minutes,weekError,type Weekly} from "./weeks";
import {AlertType} from "./AlertType";
import {WeeklyFields} from "./Weekly";
import {locales,copy,type Language} from "./labels";
import {Icon} from "./icons";
import "./books.css";

const words={
  ar:{title:"قراءة كتب",count:"عدد الكتب",pick:"اختيار العناوين",open:"عناوين مفتوحة",done:"كتب منتهية",of:"من",
    hint:"اختر ما تعرفه الآن وأكمل القائمة لاحقًا. إنجاز الجلسة لا يعني إنهاء الكتاب.",
    shelf:"مكتبتي",list:"عناوين مقترحة",add:"إضافة إلى مكتبتي",new:"عنوان جديد",local:"العناوين المضافة تبقى في مكتبة هذا الجهاز حتى إن ألغيت الهدف أو أخفيته.",
    start:"بداية القراءة",end:"نهاية القراءة",time:"وقت القراءة",session:"جلسة قراءة",save:"حفظ هدف القراءة",
    duplicate:"العنوان موجود بالفعل. اختره من القائمة.",blank:"أدخل عنوان الكتاب.",library:"تعذّر الوصول إلى المكتبة. أعد المحاولة.",
    invalid:"اختر عددًا صحيحًا موجبًا لا يقل عن عدد العناوين المختارة.",range:"اختر فترة تشمل جميع أيام القراءة المحدّدة.",
    late:"اختر وقتًا ومدة ينتهيان في اليوم نفسه.",taken:"يتعارض وقت القراءة مع موعد محجوز. راجع توزيع الوقت.",
    changed:"تغيّر الهدف في نافذة أخرى. أعد فتحه قبل التعديل.",privateAdd:"إضافة إلى الهدف الخاص",back:"العودة للهدف المخصّص"},
  en:{title:"Read books",count:"Number of books",pick:"Choose titles",open:"Open slots",done:"Books finished",of:"of",
    hint:"Choose what you know now and fill the rest later. Completing a session does not finish a book.",
    shelf:"My library",list:"Suggested titles",add:"Add to my library",new:"New title",local:"Added titles stay in this device’s library even if you cancel or hide the goal.",
    start:"Reading starts",end:"Reading ends",time:"Reading time",session:"Reading session",save:"Save reading goal",
    duplicate:"Title already exists. Select it from the list.",blank:"Enter a book title.",library:"Cannot access your library. Retry.",
    invalid:"Use a positive whole number at least as large as your selection.",range:"Select a period that includes every chosen weekday.",
    late:"Choose a time and duration that fit in one day.",taken:"Reading time conflicts with a booking. Check time allocation.",
    changed:"Goal changed elsewhere. Reopen it before editing.",privateAdd:"Add to private goal",back:"Back to custom goal"}
};
const catalogue=["كليلة ودمنة","الأيام","حي بن يقظان","مقدمة ابن خلدون","Pride and Prejudice","Little Women","The Time Machine","Treasure Island"];
const key="vima.books.v1";
const clean=(s:string)=>s.normalize().trim().replace(/\s+/gu," ");
const identity=(s:string)=>clean(s).toLowerCase();
function library():string[]{
  const saved=JSON.parse(localStorage.getItem(key)??"[]");
  if(!Array.isArray(saved) || !saved.every(s=>typeof s==="string" && clean(s)))throw Error("Invalid library");
  return saved;
}
type Reading=NonNullable<Step["reading"]>;
export function BookProgress({lang,reading,details,title}:{lang:Language;reading:Reading;details?:{step:Scheduled;now:string};title?:string}){
  const t=words[lang],num=(n:number)=>n.toLocaleString(locales[lang]);
  const current=reading.editions?.find(e=>e.title===(title??reading.titles[0]));
  const finished=reading.editions?.filter(e=>e.finishedAt && reading.titles.includes(e.title)).length??0;
  // Count early confirmations too, without including future unanswered sessions.
  const confirmed=Object.values(details?.step.records??{}).filter(r=>r.completedAt).length;
  const pending=details?dueSteps([details.step],details.now).filter(s=>!s.completedAt).length:0;
  return <small className="book-progress">
    {!details && current && <span>{lang==="ar"?"تقدّم الكتاب":"Book progress"} · {editionPercent(current,lang)}</span>}
    {t.done} · {num(finished)} {t.of} {num(reading.target)}
    {details && <>
      <span>{lang==="ar"?"الجلسات المؤكدة":"Confirmed sessions"} · {num(confirmed)} {t.of} {num(confirmed+pending)}</span>
      <span>{lang==="ar"?"تشمل الجلسات المستحقة وما أكّدته مبكرًا.":"Includes sessions due and those confirmed early."}</span>
      <span>{t.open} · {num(reading.target-reading.titles.length)}</span>
      <span>{finished<reading.target?(lang==="ar"?"هدف القراءة مستمر":"Reading goal in progress"):
        (lang==="ar"?"اكتمل عدد الكتب المطلوب":"Book target reached")}</span>
    </>}
  </small>;
}

type Props={lang:Language;initial?:Scheduled;appointments:Scheduled[];cancel:()=>void;onSave:(step:Scheduled,rows:Scheduled[])=>void};
export function BookEditor({lang,initial,appointments,onSave,cancel}:Props){
  const t=words[lang],text=copy[lang];
  const [count,setCount]=useState(String(initial?.reading?.target??6));
  const [titles,select]=useState(initial?.reading?.titles??[]);
  const [expanded,toggle]=useState(false);
  const [custom,setCustom]=useState("");
  const [shelf,setShelf]=useState<string[]>([]);
  const [first,start]=useState(initial?.date??localDay());
  const [time,setTime]=useState(initial?.time??"18:00");
  const [sound,setSound]=useState(!!initial?.soundAlarm);
  const [pattern,change]=useState<Weekly>(()=>initial?.weekly??{days:[new Date(first).getUTCDay()],
    until:datesFrom(first,364),minutes:"30",exceptions:{}});
  const [chosen,book]=useState<string[]>([]);
  const [error,warn]=useState("");
  const [busy,lock]=useState(false);
  const alert=useRef<HTMLParagraphElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  useEffect(()=>{alert.current?.focus();},[error]);
  useEffect(()=>{
    function refresh(){try{setShelf(library());}catch{warn("library");}}
    if(!expanded)return;
    refresh();
    window.addEventListener("storage",refresh);
    return ()=>window.removeEventListener("storage",refresh);
  },[expanded]);
  const normalized=count.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
  const target=/^\d+$/.test(normalized)?Number(normalized):0;
  const valid=Number.isSafeInteger(target) && target>0 && target>=titles.length;
  const personal=[...new Set([...titles,...shelf])].filter(s=>!catalogue.includes(s));
  function add(){
    const title=clean(custom);
    if(!title)return warn("blank");
    try{
      const latest=library();
      setShelf(latest);
      if([...latest,...catalogue,...titles].some(s=>identity(s)===identity(title)))return warn("duplicate");
      if(!initial?.isPrivate){
        const next=[title,...latest];
        localStorage.setItem(key,JSON.stringify(next));setShelf(next);
      }
      select([...titles,title]);setCustom("");warn("");
    }catch{warn("library");}
  }
  function options(list:string[]){
    return list.map(title=><label className="book-choice" key={title}>
      <input type="checkbox" checked={titles.includes(title)}
        disabled={initial?.reading?.editions?.some(e=>e.title===title && !!e.finishedAt)}
        onChange={e=>select(e.target.checked?[...titles,title]:titles.filter(s=>s!==title))}/>
      <bdi>{title}</bdi>
    </label>);
  }
  const plan=initial?.reading?.plan;
  const resetPlan=plan && (plan.dates.length!==target || first>plan.dates[0] ||
    (pattern.until??"")<plan.end || initial.reading!.titles.some((title,i)=>titles[i]!==title));
  async function submit(event:FormEvent){
    event.preventDefault();
    if(busy)return;
    if(!valid)return warn("invalid");
    const problem=weekError(pattern);
    if(problem)return warn(problem);
    if(!first || !pattern.until || pattern.until>="9998-12-31" || first>pattern.until ||
      pattern.days.some(d=>datesFrom(first,(d-new Date(first).getUTCDay()+7)%7)>pattern.until!))return warn("range");
    if(!time || pattern.days.some(d=>{
      const slot=pattern.exceptions[d];
      return minute(slot?.time??time)+minutes(slot?.minutes??pattern.minutes)>1440;
    }))return warn("late");
    lock(true);
    try{
      const result=await schedule({goal:t.title,action:titles[0]??t.session,reading:{...initial?.reading,target,titles,plan:resetPlan?undefined:plan},date:first,time,
        weekly:pattern,soundAlarm:sound,isPrivate:initial?.isPrivate},initial,chosen);
      onSave(result.step,result.rows);
    }catch(e){
      warn(e instanceof TimeTaken?"taken":e instanceof OutcomeConflict || e instanceof WeeklyConflict?"changed":"failed");
    }finally{lock(false);}
  }
  const problem=error.startsWith("week-");
  return <form className="books" onSubmit={submit} noValidate>
    <fieldset disabled={busy} onChange={()=>warn("")}>
      <h2 tabIndex={-1} ref={heading}><Icon name="books"/>{t.title}</h2>
      <label>{t.count}<input inputMode="numeric" value={count} onChange={e=>setCount(e.target.value)}/></label>
      <div className="book-presets">{[3,6,12].map(n=><button type="button" key={n} aria-pressed={target===n}
        onClick={()=>{setCount(String(n));warn("");}}>{n.toLocaleString(locales[lang])}</button>)}</div>
      <div className="book-summary">
        <strong>{t.open} · {(valid?target-titles.length:0).toLocaleString(locales[lang])}</strong>
        <small>{t.hint}</small>
        {!!titles.length && <div>{titles.map(title=><bdi key={title}>{title}</bdi>)}</div>}
        <button type="button" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>{t.pick}<Icon name="down"/></button>
      </div>
      {expanded && <div className="book-list">
        {initial?.reading?.editions?.some(e=>e.finishedAt) && <small>{lang==="ar"?
          "لإزالة عنوان منتهٍ، تراجع عن إنهائه من بطاقة الكتاب أولًا.":"Undo completion on the book card before removing a finished title."}</small>}
        <label>{t.new}<input dir="auto" value={custom} onChange={e=>setCustom(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();add();}}}/></label>
        {!initial?.isPrivate && <small>{t.local}</small>}
        <button type="button" onClick={add}><Icon name="add"/>{initial?.isPrivate?t.privateAdd:t.add}</button>
        {!!personal.length && <fieldset><legend>{t.shelf}</legend>{options(personal)}</fieldset>}
        <fieldset><legend>{t.list}</legend>{options(catalogue)}</fieldset>
      </div>}
      <div className="book-dates">
        <label>{t.start}<DateInput aria-label={t.start} type="date" value={first} onChange={e=>{start(e.target.value);book([]);}}/></label>
        <label>{t.end}<DateInput aria-label={t.end} type="date" min={first} value={pattern.until} onChange={e=>{change({...pattern,until:e.target.value});book([]);}}/></label>
        <label>{t.time}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      </div>
      <AlertType lang={lang} sound={sound} set={setSound}/>
      <WeeklyFields lang={lang} weekly={pattern} time={time} error={error} change={next=>{
        if(next){change(next);book(chosen.filter(date=>next.exceptions[new Date(date).getUTCDay()]));warn("");}
      }}/>
      {first && <Availability key={first} date={first} lang={lang} weekly={pattern} appointments={appointments}
        duration={minutes(pattern.minutes)} exclude={initial?.id} chosen={chosen} time={time} choose={(date,time,size)=>{
          const day=new Date(date).getUTCDay();
          book([...chosen.filter(d=>new Date(d).getUTCDay()!==day),date]);
          change({...pattern,days:[...new Set([...pattern.days,day])].sort(),
            exceptions:{...pattern.exceptions,[day]:{time,minutes:String(size)}}});warn("");
        }}/>}
      {error && !problem && <p role="alert" tabIndex={-1} ref={alert}>{error==="failed"?text.failed:t[error as keyof typeof t]}</p>}
      {initial && Object.values(initial.records??{}).some(r=>r.extras) && <small>{lang==="ar"?
        "تُلغى دقائق التعويض المقبلة إذا انتقلت الجلسة إلى كتاب آخر أو تجاوزت الأجل.":"Future make-up minutes are removed when a session changes books or falls outside the deadline."}</small>}
      {resetPlan && <p role="alert">{lang==="ar"?"سيُلغي الحفظ مواعيد الكتب غير المتوافقة. يمكنك اقتراح مواعيد جديدة بعد الحفظ.":"Saving clears incompatible book deadlines. You can propose new ones after saving."}</p>}
      <button type="submit" className="primary"><Icon name="check"/>{initial?text.saveEdit:t.save}</button>
      <button className="cancel" type="button" onClick={cancel}>{initial?text.cancel:t.back}</button>
    </fieldset>
  </form>;
}