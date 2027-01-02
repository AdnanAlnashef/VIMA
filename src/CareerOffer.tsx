import {useEffect,useState} from "react";
import {loadSteps,localDay,type Scheduled} from "./steps";
import {occurrence} from "./reminderTimes";
import {stepKey} from "./weeks";
import type {Language} from "./labels";
import {EntryEditor} from "./Career";
import {CareerConflict,careerEntries,type Entry} from "./careerStore";

export function CareerOffer({step,lang}:{step:Scheduled;lang:Language}){
  const ar=lang==="ar";
  const [draft,edit]=useState<Entry>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const [state,set]=useState<"ready"|"skipped"|"saved">("ready");
  const id="achievement-"+stepKey(step);
  useEffect(()=>{
    function refresh(e:Event){
      const ids=(e as CustomEvent<string[]>).detail;
      if(ids.includes(id)){set("saved");edit(undefined);warn("");}
      else set(previous=>previous==="saved"?"ready":previous);
    }
    window.addEventListener("career-changed",refresh);
    return ()=>window.removeEventListener("career-changed",refresh);
  },[id]);
  if(state==="skipped" || !step.completedAt)return null;
  async function review(){
    lock(true);warn("");
    try{
      const entries=await careerEntries();
      if(entries.some(r=>r.id===id)){set("saved");return;}
      // Deliberately allow only a title and completion year from the source.
      edit({id,revision:"",kind:"projects",title:step.goal,place:"",from:"",
        to:(step.localTimes?.actual??localDay(new Date(step.completedAt!))).slice(0,4),notes:""});
    }catch{warn(ar?"تعذّر فتح الملف. حاول مجددًا.":"Could not open profile. Try again.");}
    finally{lock(false);}
  }
  async function save(after:Entry){
    if(busy)return;
    lock(true);warn("");
    try{
      const source=(await loadSteps()).find(r=>r.id===step.id);
      const current=source && occurrence(source,step.date);
      if(!current || current.completedAt!==step.completedAt || current.goal!==step.goal ||
        current.action!==step.action || !!current.isPrivate!==!!step.isPrivate || stepKey(current)!==stepKey(step)){
        warn(ar?"تغيّر الإنجاز. أعد فتحه قبل الإضافة.":"Achievement changed. Reopen it before adding.");return;
      }
      const entries=await careerEntries({after});
      window.dispatchEvent(new CustomEvent("career-added",{detail:entries.find(r=>r.id===id)}));
      set("saved");edit(undefined);
    }catch(e){
      if(e instanceof CareerConflict){set("saved");edit(undefined);}
      else warn(ar?"تعذّر حفظ الخبرة. حاول مجددًا.":"Could not save entry. Try again.");
    }finally{lock(false);}
  }
  return <div className="career-offer">
    {state==="saved"?<p role="status">{ar?"الإنجاز موجود في ملفي المهني":"Already in my career profile"}</p>:
      draft?<div className="career career-panel">
        <strong>{ar?"راجع الخبرة قبل إضافتها":"Review before adding"}</strong>
        <small>{ar?"سينتقل العنوان وسنة الإنجاز فقط مع ما تكتبه هنا. يظهر السجل في الملف المهني خارج الأحلام الخاصة.":"Only the title, completion year and your edits go into your profile, outside private dreams."}</small>
        <EntryEditor lang={lang} draft={draft} busy={busy} warn={warn} edit={d=>{edit(d);warn("");}} save={save}/>
      </div>:<>
        <button type="button" disabled={busy} className="dream-toggle" onClick={review}>{ar?"إضافة إلى ملفي المهني":"Add to my career profile"}</button>
        <button type="button" disabled={busy} onClick={()=>set("skipped")}>{ar?"تخطي الإضافة":"Skip adding"}</button>
      </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
