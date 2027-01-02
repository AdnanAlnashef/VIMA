import {useEffect,useId,useState} from "react";
import {careerEntries,CareerConflict,type Entry} from "./careerStore";
import type {Language} from "./labels";
import "./career.css";

const categories={
  education:["التعليم","Education"],work:["العمل","Work"],projects:["المشاريع","Projects"],
  certificates:["الشهادات","Certificates"],skills:["المهارات","Skills"],
  volunteering:["التطوع","Volunteering"],research:["الأبحاث","Research"]
};
const year=(s:string)=>s.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));

export function Career({lang}:{lang:Language}){
  const ar=lang==="ar";
  const [folded,fold]=useState(false);
  const [rows,setRows]=useState<Entry[]>();
  const [draft,edit]=useState<Entry>();
  const [removed,remember]=useState<Entry>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const [notice,report]=useState("");
  const text=(a:string,b:string)=>ar?a:b;
  useEffect(()=>{
    function refresh(e:Event){
      const added=(e as CustomEvent<Entry>).detail;
      setRows(current=>current && !current.some(row=>row.id===added.id)?[...current,added]:current);
    }
    window.addEventListener("career-added",refresh);
    return ()=>window.removeEventListener("career-added",refresh);
  },[]);
  async function run(change?:Parameters<typeof careerEntries>[0]){
    if(busy)return;
    lock(true);warn("");report("");
    try{
      const updated=await careerEntries(change);
      setRows(updated);
      if(change)window.dispatchEvent(new CustomEvent("career-changed",{detail:updated.map(r=>r.id)}));
      edit(undefined);
      remember(change?.after?undefined:change?.before);
      if(change)report(change.after?text("حُفظت الخبرة","Entry saved"):text("حُذفت الخبرة","Entry deleted"));
    }catch(e){
      warn(e instanceof CareerConflict?text("تغيّر السجل. أعد تحميل الصفحة لمراجعة أحدث نسخة.","Entry changed. Reload the page to review the latest version."):
        text("تعذّر الوصول إلى التخزين المحلي. حاول مجددًا.","Could not access local storage. Try again."));
    }finally{lock(false);}
  }
  function begin(value?:Entry){
    warn("");report("");
    edit(value??{id:crypto.randomUUID(),revision:"",kind:"education",title:"",place:"",from:"",to:"",notes:""});
  }
  return <section className="career">
    <button className="dream-toggle" disabled={busy} aria-expanded={!!rows && !folded} onClick={()=>{
      if(draft)fold(!folded);
      else if(!rows)void run();
      else{setRows(undefined);edit(undefined);warn("");report("");remember(undefined);}
    }}>{text("ملفي المهني","Career profile")}</button>
    {rows && !folded && <div className="career-panel">
      <small>{text("ملف اختياري على هذا الجهاز. يمكنك إضافة خبرات سبقت استخدام VIMA.","Optional and stored on this device. Include experience from before VIMA.")}</small>
      {draft?<EntryEditor lang={lang} draft={draft} edit={edit} busy={busy} warn={warn}
        save={after=>void run({before:rows.find(r=>r.id===after.id),after})}/>:<>
        <button disabled={busy} className="dream-toggle" onClick={()=>begin()}>{text("إضافة خبرة","Add entry")}</button>
        {removed && <button disabled={busy} onClick={()=>run({after:removed})}>{text("استعادة الخبرة","Restore entry")}</button>}
        {Object.entries(categories).map(([key,n])=>{
          const items=rows.filter(r=>r.kind===key).sort((a,b)=>b.from.localeCompare(a.from)||a.title.localeCompare(b.title));
          return items.length>0 && <div key={key}>
            <h3>{n[ar?0:1]}</h3>
            {items.map(r=><article key={r.id}>
              <strong dir="auto">{r.title}</strong>
              {r.place && <span dir="auto">{r.place}</span>}
              {(r.from||r.to) && <small>{r.from && text("من ","From ")+r.from} {r.to && text("إلى ","To ")+r.to}</small>}
              {r.notes && <p dir="auto">{r.notes}</p>}
              <button disabled={busy} onClick={()=>begin(r)}>{text("تعديل ","Edit ")}<bdi>{r.title}</bdi></button>
              <button disabled={busy} onClick={()=>run({before:r})}>{text("حذف ","Delete ")}<bdi>{r.title}</bdi></button>
            </article>)}
          </div>;
        })}
      </>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {!folded && error && <p role="alert">{error}</p>}
  </section>;
}
export function EntryEditor({lang,draft,edit,busy,warn,save}:{
  lang:Language;draft:Entry;edit:(d?:Entry)=>void;busy:boolean;warn:(s:string)=>void;save:(entry:Entry)=>void
}){
  const ar=lang==="ar",id=useId();
  const text=(a:string,b:string)=>ar?a:b;
  function submit(d:Entry){
    const from=year(d.from),to=year(d.to);
    if(!d.title.trim())return warn(text("أدخل عنوانًا للخبرة.","Enter a title."));
    if([from,to].some(v=>v && !/^[1-9]\d{3}$/.test(v)) || (from && to && from>to))
      return warn(text("استخدم سنة من أربعة أرقام وتأكد أن النهاية لا تسبق البداية.","Use four-digit years and check the end is not before the start."));
    save({...d,from,to,title:d.title.trim(),place:d.place.trim(),notes:d.notes.trim()});
  }
  return <form autoComplete="off" onSubmit={e=>{e.preventDefault();submit(draft);}}>
        <fieldset disabled={busy}>
          <label htmlFor={id}>{text("القسم","Category")}</label>
          <select id={id} value={draft.kind} onChange={e=>edit({...draft,kind:e.target.value})}>
            {Object.entries(categories).map(([key,n])=><option key={key} value={key}>{n[ar?0:1]}</option>)}
          </select>
          {(["title","place","from","to","notes"] as const).map(key=>{
            const name={title:text("العنوان","Title"),place:text("الجهة","Organization"),from:text("من سنة","Start year"),to:text("إلى سنة","End year"),notes:text("التفاصيل","Details")}[key];
            const props={id:id+key,value:draft[key],dir:"auto",onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>edit({...draft,[key]:e.target.value})};
            return <div key={key}>
              <label htmlFor={props.id}>{name}</label>
              {key==="notes"?<textarea {...props} rows={3}/>:<input {...props} inputMode={key==="from"||key==="to"?"numeric":"text"}/>}
            </div>;
          })}
          <small>{text("العنوان وحده مطلوب. يمكنك ترك السنوات فارغة.","Only the title is required. Years are optional.")}</small>
          <button className="dream-toggle">{text("حفظ الخبرة","Save entry")}</button>
          <button type="button" onClick={()=>{edit(undefined);warn("");}}>{text("إلغاء التعديل","Cancel editing")}</button>
        </fieldset>
      </form>;
}
