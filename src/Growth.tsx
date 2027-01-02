import {datesFrom} from "./weeks";
import type {Scheduled} from "./steps";
import {numericDate,locales,type Language} from "./labels";

type Props={history:Scheduled[];start:string;lang:Language;title?:string};
export function Growth({history,start,lang,title}:Props){
  const ar=lang==="ar";
  const n=(v:number)=>v.toLocaleString(locales[lang],{maximumFractionDigits:1});
  const periods=[-56,-28].map(offset=>{
    const first=datesFrom(start,offset),last=datesFrom(first,27);
    const slots=history.filter(s=>s.date>=first && s.date<=last);
    const done=slots.filter(s=>s.completedAt).length;
    const pending=slots.filter(s=>!s.completedAt && !s.skippedAt).length;
    const schedule=slots.map(s=>JSON.stringify([Date.parse(s.date)-Date.parse(first),s.time,s.duration,s.action])).sort();
    return {first,last,done,pending,total:slots.length,rate:slots.length?100*done/slots.length:0,schedule};
  });
  const [before,after]=periods;
  const comparable=before.total>=4 && !before.pending && !after.pending &&
    JSON.stringify(before.schedule)===JSON.stringify(after.schedule);
  return <details>
    <summary>{title??(ar?"نمو الالتزام":"Growth in adherence")}</summary>
    <small>{ar?"نقارن آخر فترتين كاملتين من أربعة أسابيع. يلزم تطابق الأفعال والأيام والأوقات والمدد وأربع جلسات محسومة على الأقل في كل فترة.":"Two complete four-week periods. Matching actions, days, times and durations, at least four sessions each and all replies required."}</small>
    {periods.map(p=><div key={p.first}>
      <bdi>{numericDate(p.first)} – {numericDate(p.last)}</bdi>
      <strong>{ar?"المنجز من المقرّر ":"Completed / scheduled "}{n(p.done)} / {n(p.total)}
        {p.pending?(ar?" · معلّق ":" · Pending ")+n(p.pending):p.total?" · "+n(p.rate)+"%":""}</strong>
    </div>)}
    {comparable?<p>{ar?"فرق الالتزام بهذا الفعل ":"Adherence change for this activity "}{n(after.rate-before.rate)}{ar?" نقطة مئوية":" percentage points"}</p>:
      <small>{ar?"السجل غير كافٍ أو الجدول مختلف.":"Insufficient records or different schedules."}</small>}
  </details>;
}
