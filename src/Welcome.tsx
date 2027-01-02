import {useState} from "react";
import type {DisplayState} from "./Display";
import {Restore} from "./RestorePanel";
import {BackupForm} from "./BackupPanel";

export function Welcome({display}:{display:DisplayState}){
 const [restore,set]=useState(false);
 const ar=display.lang==="ar";
 return <section className="share-panel welcome" aria-label={ar?"مرحبًا بك في VIMA":"Welcome to VIMA"}>
 <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
 {!restore?<><button type="button" className="start-plan" onClick={()=>document.getElementById("goal")?.focus()}>{ar?"ابدأ خطتك":"Start your plan"}</button>
 <button type="button" className="recover" onClick={()=>set(true)}>{ar?"استعادة نسخة":"Restore backup"}</button></>:
 <button type="button" className="back" onClick={()=>set(false)}>{ar?"عودة للترحيب":"Back to welcome"}</button>}
 <button type="button" className="language" lang={ar?"en":"ar"} onClick={()=>{
  const next={...display.values,language:ar?"en" as const:"ar" as const};
  if(!display.persist(next))display.update(next);
 }}>{ar?"English":"العربية"}</button></div>
 {restore&&<><Restore ar={ar}/><details><summary>{ar?"حفظ الحالة الحالية":"Save current data"}</summary><BackupForm ar={ar}/></details></>}
 </section>;
}
