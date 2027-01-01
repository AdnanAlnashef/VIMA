import {useLayoutEffect,useRef,useState} from "react";
import {dayLabel,timeLabel,locales,type Language} from "./labels";
import {durationLabel} from "./Weekly";
import {suggestRecovery} from "./readingRecovery";
import {acceptReadingRecovery,undoReadingRecovery,ReviewConflict,type Scheduled} from "./steps";

const labels={
  ar:{covered:"وُزّع الوقت كاملًا على جلسات سابقة.",done:"اعتُمد التعويض",undo:"تراجع عن التعويض",future:"يُلغى الوقت المضاف للجلسات التي لم تبدأ فقط.",saveError:"تعذّر الحفظ. حاول مجددًا.",stale:"تغيّر الجدول. أعد فتح الحصاد وراجع الاقتراح.",title:"تعويض جلسة القراءة",again:"معاينة التعويض",keep:"إبقاء الجدول",approve:"اعتماد التعويض",
    hint:"نوزّع وقت الجلسة الفائتة على جلسات الكتاب المقبلة دون تغيير بدايتها أو تسجيل صفحات.",
    pages:"الصفحات المتبقية",until:"حتى",to:"تصبح",left:"وقت لم يتّسع له الجدول",none:"لا توجد جلسات قابلة للتمديد ضمن الأجل.",
    complete:"بلغت آخر صفحة. لا تحتاج إلى تعويض وقت إضافي.",failed:"تعذّر التحقق من الجدول.",retry:"إعادة المحاولة"},
  en:{covered:"Earlier sessions already cover this time.",done:"Changes applied",undo:"Undo changes",future:"Only added time on sessions that have not started will be removed.",saveError:"Could not save. Try again.",stale:"The schedule changed. Reopen Highlights and review the proposal.",title:"Make up a reading session",again:"Preview changes",keep:"Keep schedule",approve:"Apply changes",
    hint:"Share the missed time across upcoming sessions for this book. Start times and recorded pages stay unchanged.",
    pages:"Pages remaining",until:"Through",to:"becomes",left:"Time that did not fit",none:"No sessions can be extended before the deadline.",
    complete:"You reached the last page. No extra time is needed.",failed:"Could not check the schedule.",retry:"Retry"}
};
type Props={saved:(row:Scheduled)=>void;rows:Scheduled[];slot:Scheduled;now:string;lang:Language;initial:boolean};
export function ReadingRecoveryPanel({saved,rows,slot,now,lang,initial}:Props){
  const t=labels[lang];
  function preview(){
    try{return suggestRecovery(rows,slot.id,slot.date,now);}
    catch{return undefined;}
  }
  const [draft,setDraft]=useState(()=>initial && !slot.recovery?preview():undefined);
  const [open,toggle]=useState(initial);
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"saveError"|"stale">();
  const heading=useRef<HTMLElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const restore=useRef(initial);
  useLayoutEffect(()=>{
    if(!busy && restore.current){
      restore.current=false;
      (heading.current??opener.current)?.focus();
    }
  },[busy,open,slot.recovery]);
  function show(){restore.current=true;warn(undefined);setDraft(preview());toggle(true);}
  async function apply(){
    if(busy || (!slot.recovery && !draft))return;
    lock(true);warn(undefined);
    try{
      const updated=slot.recovery?await undoReadingRecovery(slot):await acceptReadingRecovery(draft!);
      restore.current=true;saved(updated);toggle(false);
    }catch(e){warn(e instanceof ReviewConflict?"stale":"saveError");}
    finally{lock(false);}
  }
  const failure=error && <small role="alert">{t[error]}</small>;
  if(slot.recovery)return <section className="reading-recovery" aria-label={t.title}>
    <strong tabIndex={-1} ref={heading} role="status">{t.done}</strong>
    <small>{t.future}</small>
    {failure}
    <button disabled={busy} onClick={apply}>{t.undo}</button>
  </section>;
  if(!open)return <button ref={opener} className="recovery-open" onClick={show}>{t.again}</button>;
  return <section className="reading-recovery" aria-label={t.title}>
    <strong tabIndex={-1} ref={heading}>{t.title}</strong>
    {!draft?<><small role="alert">{t.failed}</small><button onClick={show}>{t.retry}</button></>:<>
      <small>{durationLabel(draft.minutes,lang)} · {t.until} {dayLabel(draft.end,lang)}</small>
      {draft.pages!==undefined && <small>{t.pages} · {draft.pages.toLocaleString(locales[lang])}</small>}
      {!draft.changes.length?<small>{!draft.minutes?t.covered:draft.pages===0?t.complete:t.none}</small>:<>
        <small>{t.hint}</small>
        <ul tabIndex={0} aria-label={t.title}>{draft.changes.map(c=><li key={c.date}>
          <b>{dayLabel(c.date,lang)} · {timeLabel(c.time,lang)}</b>
          <small>{durationLabel(c.before,lang)} {t.to} {durationLabel(c.before+c.extra,lang)}</small>
        </li>)}</ul>
        {!!draft.left && <small>{t.left} · {durationLabel(draft.left,lang)}</small>}
      </>}
    </>}
    {failure}
    {!!draft?.changes.length && <button className="primary" disabled={busy} onClick={apply}>{t.approve}</button>}
    <button disabled={busy} onClick={()=>{restore.current=true;toggle(false);}}>{t.keep}</button>
  </section>;
}
