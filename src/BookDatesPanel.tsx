import {DateInput} from "./DateInput";
import {useEffect,useRef,useState} from "react";
import {approveBookDates,localMinuteOf,OutcomeConflict,type Scheduled} from "./steps";
import {reconcileExtensions} from "./readingRecovery";
import {allocations,readingWindow,suggestDates,validDates,type Window} from "./bookDates";
import {dayLabel,locales,type Language} from "./labels";
import {durationLabel} from "./Weekly";
import {Icon} from "./icons";
import "./bookDates.css";

const words={
  ar:{title:"مواعيد الكتب",end:"أجل الخطة",pace:"صفحات في الساعة",optional:"الوتيرة اختيارية. نستخدم الصفحات المتبقية في الطبعات التي بدأتَها.",
    manual:"تحديد المواعيد يدويًا",suggest:"اقتراح المواعيد",preview:"معاينة المواعيد",save:"اعتماد المواعيد",
    cancel:"إلغاء الاقتراح",book:"كتاب",sessions:"الجلسات",pages:"صفحة متبقية",need:"تحتاج نحو",short:"الوقت المتاح لا يكفي.",
    equal:"نوزّع الجلسات بالتساوي عند غياب الحجم أو الوتيرة، ونمنح الجلسات الزائدة للكتب الأولى.",
    precise:"نحسب الوقت من الصفحات المتبقية ووتيرتك، ونراعي مدة كل جلسة. تتقاسم الكتب غير المقدّرة الجلسات المتاحة.",
    note:"المواعيد لا تؤكّد إنهاء الكتب. تبقى أوقات الجلسات كما هي، وتستمر الجلسات اللاحقة على آخر كتاب.",
    invalid:"اختر تواريخ متتابعة دون تكرار ضمن الفترة.",rate:"أدخل وتيرة موجبة أو اتركها فارغة.",
    range:"اختر أجلًا ضمن فترة القراءة يتيح يومًا لكل كتاب.",few:"الجلسات أقل من عدد الكتب. عدّل الجدول أو حدّد المواعيد يدويًا.",
    stale:"تغيّرت الخطة أو الجلسات. أعد فتح الهدف وراجع المواعيد.",failed:"تعذّر الحفظ. حاول مجددًا.",
    done:"اعتُمدت المواعيد",edit:"تعديل التقدير",empty:"لا توجد جلسة في هذه الفترة."},
  en:{title:"Book deadlines",end:"Plan deadline",pace:"Pages per hour",optional:"Pace is optional. We use the pages left in editions you have started.",
    manual:"Set dates manually",suggest:"Suggest dates",preview:"Preview dates",save:"Approve dates",
    cancel:"Discard proposal",book:"Book",sessions:"Sessions",pages:"pages left",need:"About",short:"Not enough time.",
    equal:"Sessions are shared equally when length or pace is unknown. Earlier books get any extra sessions.",
    precise:"We use remaining pages, your pace and each session’s length. Books without estimates share the available sessions.",
    note:"Deadlines do not finish books. Session times stay unchanged. Later sessions keep the last book.",
    invalid:"Choose distinct dates in order within the period.",rate:"Enter a positive pace or leave it blank.",
    range:"Choose a deadline within your reading period allowing one day per book.",few:"Fewer sessions than books. Edit the schedule or set dates manually.",
    stale:"Plan or sessions changed. Reopen the goal and review the dates.",failed:"Could not save. Retry.",
    done:"Dates approved",edit:"Edit estimate",empty:"No session in this period."}
};
type Preview={window:Window;dates:string[];pace?:number;manual:boolean;labels:string[]};
type Props={step:Scheduled;lang:Language;saved:(row:Scheduled)=>void};
export function BookDates({step,lang,saved}:Props){
  const t=words[lang],reading=step.reading!,plan=reading.plan;
  const [open,toggle]=useState(false);
  const [end,setEnd]=useState(step.weekly!.until!);
  const [speed,setSpeed]=useState("");
  const [draft,show]=useState<Preview>();
  const [error,warn]=useState<"invalid"|"rate"|"range"|"few"|"stale"|"failed">();
  const [busy,lock]=useState(false);
  const [done,notice]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const num=(n:number)=>n.toLocaleString(locales[lang]);
  const label=(index:number)=>reading.titles[index]??t.book+" "+num(index+1);
  function reset(){
    warn(undefined);show(undefined);notice(false);
  }
  useEffect(()=>{if(draft)heading.current?.focus();},[!!draft]);
  function preview(manual:boolean){
    reset();
    const raw=speed.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/[٫,]/,".");
    const pace=raw?Number(raw):undefined;
    if(raw && (!/^\d+(\.\d+)?$/.test(raw) || !pace || !Number.isFinite(pace) || !Number.isFinite(Number.MAX_SAFE_INTEGER*60/pace)))return warn("rate");
    const window=readingWindow(step,localMinuteOf(new Date().toISOString()),end);
    if(!window)return warn("range");
    const dates=manual?window.remaining.map((_,i)=>plan?.dates[i+window.elapsed.length]??""):suggestDates(window,pace);
    if(!dates)return warn("few");
    show({window,dates,pace,manual,labels:dates.map((_,i)=>label(i+window.elapsed.length))});
  }
  async function approve(){
    if(!draft || busy)return;
    const {window,dates,pace}=draft;
    if(!validDates(window,dates))return warn("invalid");
    lock(true);
    try{
      saved(await approveBookDates(step.id,window.source,{end:window.end,dates,pace,placeholder:t.book}));
      reset();notice(true);trigger.current?.focus();
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{lock(false);}
  }
  const hasExtras=Object.values(step.records??{}).some(r=>r.extras);
  let projected=draft?.window;
  if(draft && hasExtras && validDates(draft.window,draft.dates)){
    const now=localMinuteOf(new Date().toISOString());
    const revised=reconcileExtensions({...step,reading:{...reading,plan:{
      from:plan?.from??now,end:draft.window.end,dates:[...draft.window.elapsed,...draft.dates],placeholder:t.book
    }}},now);
    projected=readingWindow(revised,now,draft.window.end)??draft.window;
  }
  const lines=draft && projected && allocations(projected,draft.dates,draft.pace);
  return <section className="reading-deadlines">
    <button className="date-toggle" type="button" ref={trigger} disabled={busy} aria-expanded={open} onClick={()=>{
      reset();setSpeed(plan?.pace?.toString()??"");setEnd(plan?.end??step.weekly!.until!);toggle(!open);
    }}><Icon name="calendar"/>{t.title}<Icon name="down"/></button>
    {open && <div>
      {done && <p role="status">{t.done}</p>}
      {!draft?<fieldset>
        {plan?.dates.map((date,i)=><div className="approved-date" key={date}><bdi>{label(i)}</bdi> · {dayLabel(date,lang)}</div>)}
        <label>{t.end}<DateInput aria-label={t.end} type="date" min={step.date} max={step.weekly?.until} value={end} onChange={e=>{setEnd(e.target.value);reset();}}/></label>
        <label>{t.pace}<input inputMode="decimal" value={speed} onChange={e=>{setSpeed(e.target.value);reset();}}/></label>
        <small>{t.optional}</small>
        <button type="button" className="primary" onClick={()=>preview(false)}>{t.suggest}</button>
        <button type="button" onClick={()=>preview(true)}>{t.manual}</button>
      </fieldset>:<fieldset disabled={busy}>
        <h3 ref={heading} tabIndex={-1}>{t.preview}</h3>
        {!!draft.window.elapsed.length && <small>{lang==="ar"?"تبقى المواعيد السابقة كما هي.":"Earlier deadlines stay unchanged."}</small>}
        {!draft.manual && <small>{lines?.some(l=>l.needed!==undefined)?t.precise:t.equal}</small>}
        {draft.pace && <small>{t.pace} · {num(draft.pace)}</small>}
        {lines?.map((line,i)=><div className="book-deadline" key={i}>
          <label><bdi>{draft.labels[i]}</bdi><DateInput aria-label={draft.labels[i]} type="date" min={draft.window.first} max={draft.window.end}
            value={draft.dates[i]} onChange={e=>{
              warn(undefined);show({...draft,dates:draft.dates.map((date,j)=>j===i?e.target.value:date)});
            }}/></label>
          <small>{t.sessions} · {num(line.count)} · {durationLabel(line.minutes,lang)}</small>
          {line.needed!==undefined && <small>{num(line.pages!)} {t.pages} · {t.need} {durationLabel(line.needed,lang)}</small>}
          {!line.count?<strong>{t.empty}</strong>:line.needed!==undefined && line.minutes<line.needed && <strong>{t.short}</strong>}
        </div>)}
        {hasExtras && <small>{lang==="ar"?"تُلغى دقائق التعويض المقبلة إذا انتقلت الجلسة إلى كتاب آخر أو تجاوزت الأجل.":"Future make-up minutes are removed when a session changes books or falls outside the deadline."}</small>}
        <small>{t.note}</small>
        <button type="button" className="primary" onClick={approve}><Icon name="check"/>{t.save}</button>
        <button type="button" onClick={reset}>{t.edit}</button>
        <button type="button" onClick={()=>{reset();toggle(false);trigger.current?.focus();}}>{t.cancel}</button>
      </fieldset>}
      {error && <p role="alert">{t[error]}</p>}
    </div>}
  </section>;
}