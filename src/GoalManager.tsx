import {useCallback,useEffect,useRef,useState} from "react";
import {goalMembers,retireGoal,type Scheduled} from "./steps";
import {history,stepKey} from "./weeks";
import {DreamPhoto} from "./PhotoPicker";
import {numericDate,locales,type Language} from "./labels";
import {Icon} from "./icons";

type Props={rows:Scheduled[];lang:Language;changed:(rows:Scheduled[])=>void};

export function GoalManager(props:Props){
  const [open,setOpen]=useState(false);
  const close=useCallback(()=>setOpen(false),[]);
  return <>
    <button className="private-access" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Icon name="goal"/>{props.lang==="ar"?"إدارة الأهداف والأرشيف":"Manage goals and archive"}
    </button>
    {open && <Manager {...props} close={close}/>}
  </>;
}

function Manager({rows,lang,changed,close}:Props&{close:()=>void}){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang]);
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const [hidden,showHidden]=useState(false);
  const [preview,previewGoal]=useState<{target:Scheduled;members:Scheduled[]}>();
  const selected=preview?.target;
  function select(target?:Scheduled){
    previewGoal(target?{target,members:goalMembers(rows,target)}:undefined);
  }
  const [mode,choose]=useState<"archive"|"delete">();
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const shown=rows.filter(s=>!!s.isPrivate===hidden);
  const members=preview?.members??[];
  const records=history(members).filter(s=>s.completedAt || s.skippedAt || s.memory);
  const memories=records.filter(s=>s.memory);
  const removing=mode==="delete";
  useEffect(()=>{
    dialog.current?.showModal();
    const hide=()=>{if(document.hidden)close();};
    window.addEventListener("pagehide",close);
    document.addEventListener("visibilitychange",hide);
    return ()=>{
      window.removeEventListener("pagehide",close);
      document.removeEventListener("visibilitychange",hide);
    };
  },[close]);
  useEffect(()=>{heading.current?.focus();},[selected,mode]);
  async function commit(){
    if(!selected || !mode || busy)return;
    setBusy(true);setError(false);
    try{
      const latest=await retireGoal(members,selected,removing);
      changed(latest);choose(undefined);select(undefined);
      setNotice(removing?(ar?"حُذف الهدف نهائيًا.":"Goal permanently deleted."):(ar?"نُقل الهدف إلى الأرشيف.":"Goal archived."));
    }catch{setError(true);}
    finally{setBusy(false);}
  }
  return <dialog ref={dialog} className="private-shelf goal-manager" aria-labelledby="manager-title" onCancel={close}>
    <div className="shelf-bar">
      <h2 id="manager-title" tabIndex={-1} ref={heading}>{mode?(removing?(ar?"مراجعة الحذف":"Review deletion"):(ar?"مراجعة الأرشفة":"Review archive")):
        (ar?"الأهداف والأرشيف":"Goals and archive")}</h2>
      <button onClick={close} aria-label={ar?"إغلاق":"Close"}><Icon name="dismiss"/></button>
    </div>
    {!selected?<>
      <button className="privacy-control" onClick={()=>{showHidden(!hidden);setNotice("");}}>
        {hidden?(ar?"العودة للأهداف الظاهرة":"Back to public goals"):(ar?"فتح الأهداف الخاصة":"Open private goals")}
      </button>
      {notice && <p role="status">{notice}</p>}
      {!shown.length && <p>{ar?"لا أهداف هنا.":"No goals here."}</p>}
      {[false,true].map(archived=>{
        const list=shown.filter(s=>!!s.archivedAt===archived);
        return list.length?<section key={String(archived)}>
          <h3>{archived?(ar?"الأرشيف":"Archive"):(ar?"الأهداف النشطة":"Active goals")}</h3>
          {list.map(s=><button key={s.id} className="private-row" onClick={()=>{select(s);setNotice("");}}>
            <span><strong dir="auto">{s.goal}</strong><small dir="auto">{s.action} · {numericDate(s.date)}</small></span><Icon name="arrow"/>
          </button>)}
        </section>:null;
      })}
    </>:<>
      <h3 dir="auto">{selected.goal}</h3>
      {members.map(s=><div key={s.id}><bdi>{s.action}</bdi> · <bdi>{numericDate(s.date)} {s.time}</bdi></div>)}
      <p>{ar?"إجمالي السجلات ":"Session records "}{n(records.length)} · {ar?"الذكريات ":"Memories "}{n(memories.length)}</p>
      {mode && <p>{ar?"صور الهدف والذكريات ":"Goal and memory photos "}{n(members.filter(s=>s.photo).length+memories.filter(s=>s.memory?.image).length)}
        {" · "}{ar?"أهداف مساندة ":"Supporting goals "}{n(members.reduce((v,s)=>v+(s.supporting?.length??0),0))}</p>}
      {mode?<fieldset disabled={busy}>
        <p className="privacy-note">{removing?(ar?
          "سيُحذف نهائيًا كل ما عُرض أعلاه من هذا الجهاز مع مواعيده وسجلّه ونتائجه وصوره وذكرياته وأهدافه المساندة. لا يمكن التراجع. الملفات المصدّرة والنسخ القديمة لا تُسحب.":
          "This permanently removes the entries above, their appointments, history, results, photos, memories and supporting goals from this device. This cannot be undone. Exports and older backups are not recalled."):
          (ar?"تتوقف المواعيد والتنبيهات ويختفي الهدف من اليوم. يبقى السجل والذكريات في الأرشيف.":"Appointments and alerts stop. The goal leaves Today. History and memories remain in the archive.")}</p>
        {selected.finance && <p>{ar?"يبقى إعداد الميزانية المشترك مع الأهداف المالية النشطة الأخرى.":"Other active financial goals retain shared budget settings."}</p>}
        {error && <p role="alert">{ar?"تعذّر الحفظ أو تغيّر السجل. أعد فتح اللوحة للمراجعة.":"Save failed or records changed. Reopen the board to review."}</p>}
        <button className="privacy-control" onClick={()=>{choose(undefined);setError(false);}}>{ar?"إلغاء":"Cancel"}</button>
        <button className="privacy-control" data-removing={removing} onClick={commit}>{removing?(ar?"تأكيد الحذف النهائي":"Confirm permanent deletion"):(ar?"تأكيد الأرشفة":"Confirm archive")}</button>
      </fieldset>:<>
        <button className="privacy-control" onClick={()=>select(undefined)}>{ar?"العودة إلى القائمة":"Back to list"}</button>
        {!selected.archivedAt && <button className="privacy-control" onClick={()=>choose("archive")}>{ar?"أرشفة الهدف":"Archive goal"}</button>}
        <button className="privacy-control" data-removing="true" onClick={()=>choose("delete")}>{ar?"حذف نهائي":"Delete permanently"}</button>
        {selected.photo && <DreamPhoto image={selected.photo} lang={lang}/>}
        {records.map(s=><article key={stepKey(s)}>
          <bdi>{numericDate(s.date)} · {s.action}</bdi>
          <div>{s.completedAt?(ar?"منجزة":"Completed"):s.planned?(ar?"توقف مخطّط":"Planned break"):(ar?"لم تُنفّذ":"Missed")}</div>
          {s.memory?.note && <p dir="auto">{s.memory.note}</p>}
          {s.memory?.image && <DreamPhoto image={s.memory.image} lang={lang}/>}
        </article>)}
      </>}
    </>}
  </dialog>;
}
