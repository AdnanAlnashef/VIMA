import {saveJobResult,type Scheduled} from "./steps";
import {useEffect,useRef,useState} from "react";
import type {Language} from "./labels";
import "./job-search.css";

function parseSite(raw:string){
  try{
    if(!/^https:\/\//i.test(raw) || /[\s\\]/.test(raw))return;
    const url=new URL(raw);
    if(url.username || url.password || url.origin===location.origin || url.hostname==="appassets.androidplatform.net")return;
    return url.href;
  }catch{return;}
}
export function cleanSites(lines:string[]){
  const links=new Set<string>();
  for(const raw of lines){
    if(!raw.trim())continue;
    const url=parseSite(raw.trim());
    if(!url)return;
    links.add(url);
  }
  return [...links];
}
export function JobSites({links,lang}:{links:string[];lang:Language}){
  const ar=lang==="ar";
  const [blocked,warn]=useState(false);
  const bundled=location.origin==="https://appassets.androidplatform.net";
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!bundled)return;
    const fail=()=>{if(panel.current?.querySelector("[data-opening]"))warn(true);};
    window.addEventListener("job-site-unavailable",fail);
    return ()=>window.removeEventListener("job-site-unavailable",fail);
  },[bundled]);
  const sites=cleanSites(links);
  if(!sites?.length)return null;
  return <div ref={panel} className="job-sites">
    <strong>{ar?"مواقع البحث":"Search sites"}</strong>
    {sites.map(url=><a key={url} href={url} dir="ltr" rel="noopener noreferrer" target={bundled?"_self":"_blank"}
      onClick={event=>{
        if(bundled){
          document.querySelector("[data-opening]")?.removeAttribute("data-opening");
          event.currentTarget.dataset.opening="true";
        }
        if(!navigator.onLine)event.preventDefault();
        warn(!navigator.onLine);
      }}>{url}</a>)}
    <small>{ar?"فتح الموقع لا يؤكد جلسة أو تقديم طلب.":"Opening a site confirms neither a session nor an application."}</small>
    {blocked && <p role="alert">{ar?"تعذّر فتح الموقع. تحقق من الاتصال. يمكنك تسجيل الحصيلة هنا.":"Could not open the site. Check your connection. You can still record results here."}</p>}
  </div>;
}

export function JobResult({step,lang,saved}:{step:Scheduled;lang:Language;saved:(updated:Scheduled)=>void}){
  const ar=lang==="ar";
  const count=step.jobResult?.count;
  const [draft,edit]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [failed,fail]=useState(false);
  const digits=draft?.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));
  const valid=digits && /^\d{1,9}$/.test(digits);
  async function commit(value?:number){
    if(busy)return;
    setBusy(true);
    try{
      saved(await saveJobResult(step,value));
      edit(undefined);
    }catch{fail(true);}
    finally{setBusy(false);}
  }
  return <section className="job-result">
    <strong>{step.achievedAt?(ar?"تحقق هدف التوظيف":"Employment goal achieved"):(ar?"هدف التوظيف مفتوح":"Employment goal open")}</strong>
    <p role="status">{step.completedAt?(ar?"جلسة منجزة":"Session completed"):(ar?"جلسة غير مؤكدة":"Session unconfirmed")} · {" "}
      {count===undefined?(ar?"الحصيلة مجهولة":"Result unknown"):
        (ar?"الفرص المناسبة · ":"Suitable openings · ")+count.toLocaleString(ar?"ar-EG":"en")}
    </p>
    {count===0 && <p>{ar?"أنجزت جلسة البحث. جرّب مسمّى آخر في المرة القادمة.":"You completed your search. Try another job title next time."}</p>}
    {count!==undefined && <small>{ar?"التراجع عن الإنجاز يمسح حصيلة هذه الجلسة.":"Undoing completion clears this session’s result."}</small>}
    {step.completedAt && (draft===undefined?
      <button type="button" onClick={()=>{fail(false);edit(count?.toString()??"");}}>
        {count===undefined?(ar?"تسجيل الحصيلة":"Record result"):(ar?"تعديل الحصيلة":"Edit result")}
      </button>:
      <form onSubmit={e=>{e.preventDefault();if(valid)void commit(Number(digits));}}>
        <label>{ar?"عدد الفرص المناسبة":"Suitable openings"}
          <input autoFocus inputMode="numeric" disabled={busy} value={draft} onChange={e=>edit(e.target.value)}/>
        </label>
        {!valid && <small>{ar?"أدخل عددًا صحيحًا من ٠ إلى ٩٩٩٩٩٩٩٩٩.":"Enter a whole number from 0 to 999999999."}</small>}
        {failed && <p role="alert">{ar?"تعذّر الحفظ. أعد فتح الجلسة وحاول مجددًا.":"Could not save. Reopen the session and retry."}</p>}
        <button disabled={busy || !valid}>{ar?"حفظ الحصيلة":"Save result"}</button>
        {count!==undefined && <button type="button" disabled={busy} onClick={()=>void commit()}>{ar?"مسح الحصيلة":"Clear result"}</button>}
        <button type="button" disabled={busy} onClick={()=>edit(undefined)}>{ar?"إلغاء":"Cancel"}</button>
      </form>)}
  </section>;
}
