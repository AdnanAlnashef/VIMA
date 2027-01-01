import {useEffect,useRef,useState,type FormEvent} from "react";
import {OutcomeConflict,recordPages,type Edition,type Scheduled} from "./steps";
import {locales,type Language} from "./labels";
import {editionPercent,integer} from "./editionValues";

const copy={
  ar:{review:"إعادة قراءة",saveReview:"حفظ المراجعة",hint:"تُسجّل مراجعة واحدة دون تغيير الموضع أو إضافة صفحات.",last:"آخر صفحة أتممتها",count:"عدد الصفحات الجديدة",delta:"صفحات جديدة",position:"موضع الوصول",
    remaining:"المتبقي",of:"من",save:"حفظ التقدّم",cancel:"إلغاء",invalid:"أدخل عددًا صحيحًا ضمن النطاق الموضّح.",
    stale:"تغيّرت بيانات الكتاب. أغلق الهدف وأعد فتحه.",failed:"تعذّر الحفظ. أعد المحاولة."},
  en:{review:"Reread",saveReview:"Save review",hint:"Record one review without changing your position or adding pages.",last:"Last page completed",count:"Number of new pages",delta:"New pages",position:"Page reached",
    remaining:"Remaining",of:"of",save:"Save progress",cancel:"Cancel",invalid:"Enter a whole number in the range shown.",
    stale:"Book details changed. Reopen the goal.",failed:"Could not save. Try again."}
};
type Props={reminderTitle?:string;step:Scheduled;entry:Edition;lang:Language;saved:(row:Scheduled)=>void;close:(result?:"reviewed"|"updated")=>void};
export function PageLog({step,entry,lang,saved,close,reminderTitle}:Props){
  const t=copy[lang],num=(n:number)=>n.toLocaleString(locales[lang]);
  const full=entry.position===entry.pages;
  const [mode,choose]=useState<"delta"|"position"|"review">(full?"review":"position");
  const delta=mode==="delta",review=mode==="review";
  const [value,set]=useState("");
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"invalid"|"stale"|"failed">();
  const input=useRef<HTMLInputElement>(null);
  const save=useRef<HTMLButtonElement>(null);
  useEffect(()=>{(input.current??save.current)?.focus();},[]);
  const raw=integer(value);
  const added=review?0:delta?raw:raw-entry.position;
  const position=entry.position+added;
  const valid=added>0 && position<=entry.pages;
  function change(next:boolean){
    if(!review && next===delta)return;
    choose(next?"delta":"position");set(valid?String(next?added:position):"");warn(undefined);
  }
  async function submit(event:FormEvent){
    event.preventDefault();
    if(busy)return;
    if(!valid && !review){warn("invalid");input.current?.focus();return;}
    lock(true);
    try{
      saved(await recordPages(step,entry,review?"review":added,reminderTitle));
      close(review?"reviewed":"updated");
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{lock(false);}
  }
  return <form className="page-log" onSubmit={submit}>
    <fieldset disabled={busy}>
      {!full && <div className="page-modes">
        <button type="button" aria-pressed={mode==="position"} onClick={()=>change(false)}>{t.position}</button>
        <button type="button" aria-pressed={delta} onClick={()=>change(true)}>{t.delta}</button>
        {entry.position>0 && <button type="button" aria-pressed={review}
          onClick={()=>{choose("review");warn(undefined);}}>{t.review}</button>}
      </div>}
      {review?<small>{t.hint}</small>:<>
      <label>{delta?t.count:t.last}
        <input ref={input} inputMode="numeric" value={value} aria-invalid={error==="invalid"}
          onChange={e=>{set(e.target.value);warn(undefined);}}/>
      </label>
      <small><bdi dir="ltr">{num(delta?1:entry.position+1)} – {num(delta?entry.pages-entry.position:entry.pages)}</bdi></small>
      <div role="status">
        {valid && <>
          <div className="edition-values"><span>{num(position)} {t.of} {num(entry.pages)}</span>
            <b>{editionPercent({...entry,position},lang)}</b></div>
          <small>{t.delta} · {num(added)} · {t.remaining} · {num(entry.pages-position)}</small>
        </>}
      </div>
      </>}
      {error && <p role="alert">{t[error]}</p>}
      <button ref={save} className="primary" type="submit">{review?t.saveReview:t.save}</button>
      <button type="button" onClick={()=>close()}>{t.cancel}</button>
    </fieldset>
  </form>;
}
