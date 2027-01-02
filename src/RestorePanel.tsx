import {useState} from "react";
import {inspect,replace} from "./restore";
import type {Snapshot} from "./backup";
import {numericDate} from "./labels";

export function Restore({ar}:{ar:boolean}){
 const [file,pick]=useState<File>(),[password,set]=useState(""),[snapshot,view]=useState<Snapshot>();
 const [busy,lock]=useState(false),[error,fail]=useState(false),[ok,confirm]=useState(false);
 async function run(){
  lock(true);fail(false);
  try{
   if(snapshot&&ok)await replace(snapshot);
   else if(file)view(await inspect(file,password));
  }catch{fail(true);}finally{lock(false);set("");}
 }
 return <section className="restore">
 <h3>{ar?"استعادة نسخة":"Restore backup"}</h3>
 {!snapshot?<><label>{ar?"ملف النسخة":"Backup file"}<input disabled={busy} type="file" accept="application/octet-stream,.vima" onChange={e=>{pick(e.target.files?.[0]);fail(false);}}/></label>
 <label>{ar?"كلمة مرور النسخة":"Backup password"}<input disabled={busy} type="password" autoComplete="off" value={password} onChange={e=>set(e.target.value)}/></label>
 <button type="button" className="inspect" disabled={!password||!file||busy} onClick={run}>{ar?"فحص النسخة":"Inspect backup"}</button></>:<>
 <p>{numericDate(snapshot.created.slice(0,10))} · {snapshot.created.slice(11,16)} UTC</p>
 <p>{ar?"سجلات الخطة والمحفظة":"Plan and wallet records"} · {snapshot.steps.length} · {ar?"المهنة":"Career"} · {snapshot.career.length} · {ar?"السير":"CVs"} · {snapshot.cv.length}</p>
 <p>{ar?"أغلق النوافذ الأخرى واحفظ نسخة من سجلك الحالي أولًا. لا يمكن التراجع بعد الاستبدال.":"Close other tabs and save your current backup first. Replacement cannot be undone."}</p>
 <label><input type="checkbox" disabled={busy} checked={ok} onChange={()=>confirm(!ok)}/> {ar?"أوافق على استبدال السجل بالكامل دون دمج":"Replace my entire record without merging"}</label>
 <button type="button" className="primary replace" disabled={!ok||busy} onClick={run}>{ar?"استبدال نهائي":"Replace permanently"}</button>
 <button type="button" className="cancel" disabled={busy} onClick={()=>{view(undefined);confirm(false);pick(undefined);fail(false);}}>{ar?"إلغاء":"Cancel"}</button></>}
 {error&&<p role="alert">{ar?"تعذّرت العملية. تحقق من الملف وكلمة المرور والمساحة.":"Operation failed. Check file, password and available space."}</p>}
 </section>;
}
