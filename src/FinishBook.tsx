import {useState,useRef,useId,useLayoutEffect} from "react";
import type {Language} from "./labels";
import {OutcomeConflict,setBookFinished,type Edition,type Scheduled} from "./steps";

const words={
  ar:{revert:"تأكيد التراجع",keep:"إبقاء الإنهاء",check:"إزالة الكتاب من عدد الكتب المنتهية؟",question:"أنهيت الكتاب؟",finish:"تأكيد إنهاء",later:"لاحقًا",undo:"تراجع عن إنهاء",done:"كتاب منتهٍ",
    note:"يتغيّر عدد الكتب فقط. تبقى الجلسات والصفحات كما هي.",saved:"تم تأكيد إنهاء الكتاب",removed:"تم التراجع عن إنهاء الكتاب",
    stale:"تغيّرت بيانات الكتاب. أعد فتح الهدف.",failed:"تعذّر الحفظ. أعد المحاولة."},
  en:{revert:"Confirm undo",keep:"Keep completion",check:"Remove this book from the finished count?",question:"Finished the book?",finish:"Confirm completion of",later:"Later",undo:"Undo completion of",done:"Finished",
    note:"Only the book count changes. Sessions and pages stay the same.",saved:"Book completion confirmed",removed:"Book completion undone",
    stale:"Book details changed. Reopen the goal.",failed:"Could not save. Try again."}
};
type Props={step:Scheduled;entry:Edition;lang:Language;ask:boolean;dismiss:()=>void;saved:(row:Scheduled)=>void};
export function FinishBook({step,entry,lang,ask,dismiss,saved}:Props){
  const t=words[lang],finished=!!entry.finishedAt;
  const [busy,lock]=useState(false);
  const [error,warn]=useState<"failed"|"stale">();
  const [result,report]=useState<"saved"|"removed">();
  const [undo,showUndo]=useState(false);
  const question=useId();
  const restore=useRef(false);
  const action=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    if((ask || restore.current) && !busy){
      restore.current=false;
      action.current?.focus();
    }
  },[ask,busy,undo]);
  async function change(){
    if(busy)return;
    lock(true);warn(undefined);report(undefined);
    try{
      saved(await setBookFinished(step,entry,!finished));
      showUndo(false);dismiss();report(finished?"removed":"saved");
    }catch(e){warn(e instanceof OutcomeConflict?"stale":"failed");}
    finally{restore.current=true;lock(false);}
  }
  const checking=finished && undo;
  const label=checking?t.keep:finished?t.undo:t.finish;
  function activate(){
    if(!finished)return change();
    restore.current=true;
    warn(undefined);report(undefined);showUndo(!undo);
  }
  return <div className="finish-book">
    <div aria-live="polite">{result && t[result]}</div>
    {checking?<strong id={question}>{t.check}</strong>:finished?<strong>{t.done}</strong>:
      ask && <strong id={question}>{t.question}</strong>}
    <small>{t.note}</small>
    {error && <p role="alert">{t[error]}</p>}
    <button ref={action} type="button" className={finished?undefined:"primary"} disabled={busy}
      aria-describedby={checking || (ask && !finished)?question:undefined}
      onClick={activate}>{label}{!checking && <> <bdi>{entry.title}</bdi></>}</button>
    {checking && <button type="button" disabled={busy} onClick={change}>{t.revert}</button>}
    {ask && !finished && <button type="button" disabled={busy} onClick={()=>{dismiss();action.current?.focus();}}>{t.later}</button>}
  </div>;
}
