import {useState} from "react";
import {save} from "./CVExport";
export function LocalFile({ar,label,file}:{ar:boolean;label:string;file:()=>File|Promise<File>}){
 const [busy,lock]=useState(false),[result,show]=useState("");
 return <><button type="button" className="primary" disabled={busy} onClick={async()=>{
  lock(true);show("");
  try{show(await save(await file()));}catch{show("error");}finally{lock(false);}
 }}>{label}</button>
 {result && <p role={result==="error"?"alert":"status"}>{result==="saved"?(ar?"حُفظ الملف.":"File saved."):
 result==="download"?(ar?"راجع التنزيلات أو اختر حفظ في الملفات.":"Check Downloads or choose Save to Files."):
 result==="cancel"?(ar?"أُلغي الحفظ.":"Save cancelled."):(ar?"تعذّر الحفظ. حاول مجددًا.":"Save failed. Retry.")}</p>}</>;
}
