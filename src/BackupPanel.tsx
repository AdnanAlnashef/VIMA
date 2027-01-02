import {useState,useEffect} from "react";
import {Restore} from "./RestorePanel";
import {collect,pack,encrypt} from "./backup";
import {save} from "./CVExport";
import {numericDate} from "./labels";

function read(key:string){try{return localStorage.getItem("vima."+key)??"";}catch{return "";}}
export function Backup({ar}:{ar:boolean}){
 const [open,set]=useState(false),[due,remind]=useState(false);
 useEffect(()=>{
  const check=()=>remind(read("remind")==="yes"&&Number(read("writes"))>=5);
  check();window.addEventListener("backup-change",check);window.addEventListener("storage",check);
  return ()=>{window.removeEventListener("backup-change",check);window.removeEventListener("storage",check);};
 },[]);
 return <details className="share-panel backup" onToggle={e=>set(e.currentTarget.open)}>
 <summary>{ar?"النسخ الاحتياطي":"Backup"}{due&&(ar?" · حان وقت نسخة جديدة":" · New backup due")}</summary>
 {open&&<><BackupForm ar={ar}/><Restore ar={ar}/></>}</details>;
}
export function BackupForm({ar}:{ar:boolean}){
 const [size,estimate]=useState(0),[pass,secret]=useState(""),[again,repeat]=useState("");
 const [status,show]=useState(""),[busy,lock]=useState(false),[enabled,toggle]=useState(read("remind")==="yes");
 const [date,stamp]=useState(read("lastBackup"));
 useEffect(()=>{collect().then(s=>estimate(Math.ceil((pack(s).length+50)/1024))).catch(()=>show("error"));},[]);
 function confirmed(){
  try{
   const now=new Date().toISOString();
   localStorage.setItem("vima.lastBackup",now);stamp(now);
   localStorage.setItem("vima.writes","0");window.dispatchEvent(new Event("backup-change"));show("saved");
  }catch{show("error");}
 }
 async function create(){
  lock(true);show("");
  try{
   const file=await encrypt(pass);
   secret("");repeat("");
   const result=await save(file);
   if(result==="saved")confirmed();else show(result);
  }catch{show("error");}finally{lock(false);}
 }
 const last=new Date(date);
 return <section>
 <p>{ar?"آخر حفظ مؤكّد":"Last confirmed save"} · {date?numericDate([last.getFullYear(),String(last.getMonth()+1).padStart(2,"0"),String(last.getDate()).padStart(2,"0")].join("-")):"—"} · {size?"≈ "+size+" KB":"…"}</p>
 <p>{ar?"تشمل النسخة كل السجل الخاص والصور والمال. احتفظ بها خارج الهاتف حتى لا تفقدها معه. لا يمكن استرجاع كلمة المرور.":"Includes private records, photos and finances. Keep a copy off your phone in case it is lost. Passwords cannot be recovered."}</p>
 <label><input type="checkbox" checked={enabled} onChange={()=>{
  try{localStorage.setItem("vima.remind",enabled?"no":"yes");toggle(!enabled);window.dispatchEvent(new Event("backup-change"));}catch{show("error");}
 }}/> {ar?"ذكّرني هنا بعد 5 عمليات حفظ للسجل":"Remind me here after 5 record saves"}</label>
 <label>{ar?"كلمة مرور قوية من 12 حرفًا على الأقل":"Strong password, at least 12 characters"}<input type="password" autoComplete="new-password" value={pass} onChange={e=>secret(e.target.value)}/></label>
 <label>{ar?"تأكيد كلمة المرور":"Confirm password"}<input type="password" autoComplete="new-password" value={again} onChange={e=>repeat(e.target.value)}/></label>
 {again&&pass!==again&&<p>{ar?"الكلمتان مختلفتان":"Passwords differ"}</p>}
 <button type="button" className="primary encrypt" disabled={!size||busy||pass.trim().length<12||pass!==again} onClick={create}>{ar?"حفظ نسخة مشفّرة":"Save encrypted backup"}</button>
 {status==="download"&&<><p>{ar?"اختر حفظ في الملفات أو راجع التنزيلات ثم أكد وجود الملف.":"Choose Save to Files or check Downloads, then confirm the file exists."}</p>
 <button type="button" className="confirm-file" onClick={confirmed}>{ar?"تحققت من حفظ الملف":"I verified the saved file"}</button>
 <button type="button" onClick={()=>show("cancel")}>{ar?"إلغاء":"Cancel"}</button></>}
 {status==="error"&&<p role="alert">{ar?"تعذّر إتمام العملية. راجع المساحة وأعد المحاولة.":"Operation failed. Check space and retry."}</p>}
 {status==="saved"&&<p role="status">{ar?"تم الحفظ":"Saved"}</p>}
 {status==="cancel"&&<p role="status">{ar?"أُلغي الحفظ":"Save cancelled"}</p>}
 </section>;
}
