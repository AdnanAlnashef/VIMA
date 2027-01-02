import {useId,useRef,useState,type FormEvent} from "react";
import {dayLabel,timeLabel,locales,type Language} from "./labels";
import {languageTarget,localMinuteOf,OutcomeConflict,saveLanguageResult,type Scheduled} from "./steps";
import {integer} from "./editionValues";
import {durationLabel} from "./Weekly";
import "./languageResult.css";

const labels={
  ar:{link:"ربط بهدف اللغة",edit:"تعديل الربط",remove:"إلغاء الربط",target:"هدف اللغة",choose:"اختر هدفًا",
    words:"عدد الكلمات المراجَعة",total:"كلمات راجعتها أثناء القراءة",time:"وقت القراءة في هذا اليوم",
    save:"حفظ الربط",cancel:"إلغاء",done:"حُفظت نتيجة اللغة",removed:"أُلغي الربط",missing:"اختر هدف اللغة.",
    invalid:"أدخل عددًا صحيحًا أكبر من صفر.",failed:"تعذّر الحفظ. حاول مجددًا.",stale:"تغيّرت الجلسة أو الهدف. أعد فتح التطبيق.",
    empty:"أضف هدف اللغة أولًا من «إضافة» بنفس إعداد الخصوصية.",unavailable:"الهدف المرتبط غير متاح",
    hint:"تُحفظ الكلمات في هدف اللغة مستقلة عن الكمية اليدوية. تبقى الصفحات للكتاب ويُحسب الوقت مرة واحدة."},
  en:{link:"Link to a language goal",edit:"Edit link",remove:"Unlink",target:"Language goal",choose:"Choose a goal",
    words:"Words reviewed",total:"Words reviewed while reading",time:"Reading time on this day",
    save:"Save link",cancel:"Cancel",done:"Language result saved",removed:"Link removed",missing:"Choose a language goal.",
    invalid:"Enter a positive whole number.",failed:"Could not save. Try again.",stale:"The session or goal changed. Reopen the app.",
    empty:"Use Add to create a language goal with the same privacy setting first.",unavailable:"Linked goal unavailable",
    hint:"Words are separate from manually entered quantities. Pages stay with the book and time counts once."}
};

function readingDay(slot:{completedAt?:string;localTimes?:{actual:string}}){
  return (slot.localTimes?.actual??localMinuteOf(slot.completedAt!)).slice(0,10);
}

export function readingTotals(rows:Scheduled[]){
  const minutes=new Map<string,number>();
  const words=new Map<number,bigint>();
  const targets=rows.filter(languageTarget);
  for(const row of rows){
    if(!row.reading)continue;
    for(const record of Object.values(row.records??{})){
      if(!record.completedAt)continue;
      const day=readingDay(record);
      minutes.set(day,(minutes.get(day)??0)+record.duration);
      const result=record.languageResult;
      if(result)words.set(result.target,(words.get(result.target)??0n)+BigInt(result.words));
    }
  }
  return {minutes,words,targets};
}
type Props={step:Scheduled;lang:Language;totals:ReturnType<typeof readingTotals>;saved:(row:Scheduled)=>void};
export function LanguageResult(props:Props){
  const {step,lang,totals}=props;
  const total=totals.words.get(step.id);
  if(step.reading && step.completedAt)return <LinkForm {...props}/>;
  return total && languageTarget(step)?<small className="language-total">
    {labels[lang].total} · {total.toLocaleString(locales[lang])}
  </small>:null;
}

function LinkForm({step,lang,totals,saved}:Props){
  const t=labels[lang],id=useId(),result=step.languageResult;
  const day=readingDay(step);
  function targetName(target:Scheduled){
    const label=target.goal+" · "+target.action;
    const same=totals.targets.filter(r=>r.goal===target.goal && r.action===target.action);
    if(same.length===1)return label;
    const at=dayLabel(target.date,lang)+" · "+timeLabel(target.time,lang);
    const identical=same.filter(r=>r.date===target.date && r.time===target.time);
    return label+" · "+at+(identical.length>1?" · "+(identical.indexOf(target)+1).toLocaleString(locales[lang]):"");
  }
  const linked=totals.targets.find(r=>r.id===result?.target);
  const [draft,edit]=useState<{session:Scheduled;target?:Scheduled;value:string}>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"missing"|"invalid"|"failed"|"stale">();
  const [notice,report]=useState<"done"|"removed">();
  const trigger=useRef<HTMLButtonElement>(null);
  const select=useRef<HTMLSelectElement>(null);
  const input=useRef<HTMLInputElement>(null);
  function close(){
    edit(undefined);warn(undefined);
    requestAnimationFrame(()=>trigger.current?.focus());
  }
  async function submit(event:FormEvent,remove=false){
    event.preventDefault();
    if(!draft || busy)return;
    const count=integer(draft.value);
    if(!remove && !draft.target){warn("missing");select.current?.focus();return;}
    if(!remove && count<1){warn("invalid");input.current?.focus();return;}
    lock(true);warn(undefined);
    try{
      saved(await saveLanguageResult(draft.session,remove?undefined:draft.target,count));
      report(remove?"removed":"done");close();
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{lock(false);}
  }
  return <section className="language-link" aria-label={t.target+" · "+step.action}>
    <small>{t.time} · {durationLabel(totals.minutes.get(day)??0,lang)} · {dayLabel(day,lang)}</small>
    {result && <strong>{linked?<><bdi>{targetName(linked)}</bdi> · {t.words} · {result.words.toLocaleString(locales[lang])}</>:t.unavailable}</strong>}
    <div role="status">{notice && t[notice]}</div>
    {!draft?<button type="button" ref={trigger} onClick={()=>{
      report(undefined);edit({session:step,target:linked,value:result?String(result.words):""});
    }}>{result?t.edit:t.link}</button>:<form onSubmit={submit}>
      <fieldset disabled={busy} onChange={()=>warn(undefined)}>
        {totals.targets.length?<><small>{t.hint}</small>
          <label htmlFor={id}>{t.target}</label>
          <select id={id} autoFocus ref={select} value={draft.target?.id??""} aria-invalid={error==="missing"}
            onChange={e=>edit({...draft,target:totals.targets.find(r=>r.id===Number(e.target.value))})}>
            <option value="">{t.choose}</option>
            {totals.targets.map(r=><option key={r.id} value={r.id}>{targetName(r)}</option>)}
          </select>
          <label>{t.words}<input ref={input} inputMode="numeric" value={draft.value} aria-invalid={error==="invalid"}
            onChange={e=>edit({...draft,value:e.target.value})}/></label>
        </>:<small id={id+"-empty"}>{t.empty}</small>}
        {error && <small role="alert">{t[error]}</small>}
        {!!totals.targets.length && <button className="primary" type="submit">{t.save}</button>}
        {draft.session.languageResult && <button type="button" onClick={e=>submit(e,true)}>{t.remove}</button>}
        <button type="button" autoFocus={!totals.targets.length} aria-describedby={!totals.targets.length?id+"-empty":undefined} onClick={close}>{t.cancel}</button>
      </fieldset>
    </form>}
  </section>;
}
