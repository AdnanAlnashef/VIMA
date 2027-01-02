import {useState} from "react";
import {clashes,reviewTimes,signature} from "./clashes";
import {sessions,datesFrom,weekOf} from "./weeks";
import {resolveClash,type Scheduled} from "./steps";
import {numericDate,numericStamp,type Language} from "./labels";

type Props={rows:Scheduled[];all:Scheduled[];now:string;lang:Language;update:(rows:Scheduled[])=>void};
export function NextDecision({rows,all,now,lang,update}:Props){
  const ar=lang==="ar";
  const [ignored,ignore]=useState(false);
  const [selected,select]=useState("");
  const [time,setTime]=useState("");
  const [preview,show]=useState(false);
  const [status,setStatus]=useState("");
  const first=datesFrom(weekOf(now.slice(0,10)),7);
  const slots=rows.flatMap(r=>sessions(r,first)).filter(s=>s.date>=first && s.date<=datesFrom(first,6))
    .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const pair=clashes(slots,now).find(p=>p.some(s=>!s.university));
  if(status==="done")return <p role="status">{ar?"حُفظ النقل":"Move saved"}</p>;
  if(!pair)return <small>{ar?"اقتراح الأسبوع المقبل · حافظ على الجدول إذ لا تعارض ظاهر.":"Next week · Keep your schedule. No visible conflict."}</small>;
  if(ignored)return <button onClick={()=>ignore(false)}>{ar?"إعادة النظر":"Reconsider"}</button>;
  let options;
  try{options=pair.map(s=>({s,times:reviewTimes(s,all,now)})).filter(o=>o.times.length);}
  catch{return <p role="alert">{ar?"تعذّرت قراءة الفراغ":"Cannot read availability"}</p>;}
  const choice=options.find(o=>signature(o.s)===selected);
  const target=choice?.times.includes(time)?time:choice?.times[0];
  const busy=status==="busy";
  async function approve(){
    if(!choice || !target || !pair || busy || target!==time)return;
    setStatus("busy");
    try{update(await resolveClash(pair,choice.s,target,true));setStatus("done");}
    catch{setStatus("error");show(false);}
  }
  return <section className="review-item">
    <strong>{ar?"قرار الأسبوع المقبل · أول تعارض":"Next week · First conflict"}</strong>
    {pair.map(s=><div key={signature(s)}><bdi>{s.goal} · {s.action}</bdi> <bdi>{numericDate(s.date)} {s.time}</bdi></div>)}
    <small>{options.length?(ar?"اختر ما تنقله. يبقى الموعد الآخر ثابتًا.":"Choose which to move. The other stays fixed."):(ar?"راجع أوقات الفراغ في التقويم.":"Review availability in Calendar.")}</small>
    {options.map(({s,times})=><button key={signature(s)} disabled={busy} onClick={()=>{select(signature(s));setTime(times[0]);show(false);}}>
      {ar?"نقل ":"Move "}{s.action}</button>)}
    {choice && target && <div>
      <label>{ar?"وقت متاح":"Open time"}<select style={{maxWidth:"100%",minHeight:48}} disabled={busy} value={target} onChange={e=>{setTime(e.target.value);show(false);}}>
        {choice.times.map(t=><option key={t} value={t}>{numericStamp(t)}</option>)}</select></label>
      {preview && target===time?<><strong dir="ltr">{numericDate(choice.s.date)} {choice.s.time} → {numericStamp(time)}</strong>
        <button disabled={busy} onClick={approve}>{ar?"تأكيد النقل":"Confirm move"}</button></>:
        <button onClick={()=>{setTime(target);show(true);}}>{ar?"معاينة النقل":"Preview move"}</button>}
    </div>}
    {status==="error" && <p role="alert">{ar?"تعذّر النقل. راجع الجدول.":"Move failed. Review the schedule."}</p>}
    <button disabled={busy} onClick={()=>{ignore(true);select("");show(false);}}>{ar?"تجاهل":"Ignore"}</button>
  </section>;
}
