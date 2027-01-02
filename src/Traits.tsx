import {useState} from "react";
import {setTrait,type Scheduled} from "./steps";
import type {Language} from "./labels";
import {Growth} from "./Growth";

export function Traits({history,goals,start,lang,saved}:{history:Scheduled[];goals:Scheduled[];start:string;lang:Language;saved:(row:Scheduled)=>void}){
  const ar=lang==="ar";
  const actions=[...new Set(history.map(s=>s.action))];
  const [action,choose]=useState(actions[0]);
  const [name,edit]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const selected=actions.includes(action)?action:actions[0];
  const owner=goals.find(g=>g.id===history.find(s=>s.action===selected)?.id);
  async function save(row:Scheduled,action:string,value?:string){
    setBusy(true);setError(false);
    try{saved(await setTrait(row,action,value));edit("");}
    catch{setError(true);}
    finally{setBusy(false);}
  }
  return <>
    {goals.flatMap(g=>(g.traits??[]).map(t=><div key={JSON.stringify([g.id,t.action])}>
      <Growth title={t.name+" · "+t.action} history={history.filter(s=>s.action===t.action)} start={start} lang={lang}/>
      <button disabled={busy} onClick={()=>save(g,t.action)}>{ar?"إزالة الربط":"Remove link"} · {t.name}</button>
    </div>))}
    {owner && <details>
      <summary>{ar?"ربط صفة":"Link a trait"}</summary>
      <small>{ar?"يتتبع المؤشر هذا الفعل ضمن الهدف فقط.":"Tracks only this action within the goal."}</small>
      <label>{ar?"الفعل المسجّل":"Recorded action"}<select value={selected} onChange={e=>choose(e.target.value)}>
        {actions.map(a=><option key={a} value={a}>{a}</option>)}</select></label>
      <label>{ar?"اسم الصفة":"Trait name"}<input maxLength={70} dir="auto" value={name} onChange={e=>edit(e.target.value)}/></label>
      <button disabled={busy || !name.trim()} onClick={()=>save(owner,selected,name.trim())}>{ar?"حفظ الربط":"Save link"}</button>
    </details>}
    {error && <p role="alert">{ar?"تعذّر الحفظ. أعد فتح السجل.":"Save failed. Reopen the log."}</p>}
  </>;
}
