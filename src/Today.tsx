import { useState, type RefObject } from "react";
import { copy, type Language } from "./labels";
import { skipText } from "./labels";
import { Icon } from "./icons";
import { DreamPhoto } from "./PhotoPicker";
import { pinDream, sameDream, type Scheduled } from "./steps";
import "./today.css";

const words = {
  ar: {
    cover:"غلاف اليوم", board:"فتح لوحتي", pin:"تثبيت على غلاف اليوم", remove:"إلغاء التثبيت",
    pinned:"الحلم المثبّت", failed:"تعذّر حفظ اختيار الغلاف. حاول مجددًا.",
    priority:"أولوية المراجعة", next:"الخطوة التالية", later:"لاحقًا اليوم", review:"بانتظار المراجعة", done:"منجزة",
    line:"خطوة أخرى نحو حلمك", rest:"أهلًا بك. يوم هادئ.", clear:"اكتملت خطوات اليوم",
    reflect:"راجع ما أنجزته على مهل",
  },
  en: {
    cover:"Today’s cover", board:"Open my board", pin:"Pin to today’s cover", remove:"Unpin",
    pinned:"Pinned dream", failed:"Couldn’t save the cover preference. Try again.",
    priority:"Review first", next:"Up next", later:"Later today", review:"Awaiting review", done:"Done today",
    line:"One step closer to your dream", rest:"Welcome. Enjoy a quiet day.", clear:"Today’s steps are complete",
    reflect:"Take a moment to review your day",
  },
};
export function PinControl({step,lang,update}:{step:Scheduled;lang:Language;update:(rows:Scheduled[])=>void}) {
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const t = words[lang];
  const pinned = step.pinned;
  return <>
    <button className="privacy-control pin-control" disabled={busy} onClick={async()=>{
      setBusy(true);
      try {
        update(await pinDream(step,!pinned));
        setFailed(false);
      } catch { setFailed(true); }
      finally { setBusy(false); }
    }}><Icon name={pinned?"marked":"bookmark"}/>{pinned?t.remove:t.pin}</button>
    {failed && <p role="alert">{t.failed}</p>}
  </>;
}

// Keep the cards in chronological order so confirming a step never swaps touch targets.
export function todayPlan(rows:Scheduled[], now:string, lang:Language) {
  const pending = rows.filter(row=>!row.completedAt && !row.skippedAt);
  const past = (row:Scheduled)=>row.date+"T"+row.time<now;
  const upcoming = pending.find(row=>!past(row));
  const priority = upcoming ?? pending.at(-1);
  function label(row:Scheduled) {
    const t = words[lang];
    if(row.skippedAt) return skipText(row.planned,lang);
    if (row.completedAt) return t.done;
    if (past(row)) return row===priority ? t.priority : t.review;
    return row===upcoming ? t.next : t.later;
  }
  return {priority,review:!!priority && !upcoming,empty:!rows.length,skipped:rows.some(row=>row.skippedAt),label};
}

type Props = {
  lang:Language; plan:ReturnType<typeof todayPlan>; pin?:Scheduled; steps:Scheduled[];
  heading:RefObject<HTMLHeadingElement|null>; openBoard:()=>void;
};

export function TodayCover({lang,plan,pin,steps,heading,openBoard}:Props) {
  const t = words[lang];
  const dream = plan.priority && (pin ?? plan.priority);
  const art = dream && (dream.photo ? dream : steps.find(s=>s.photo && sameDream(s,dream)));
  const title = dream ? dream.dream ?? dream.goal : plan.empty ? t.rest : plan.skipped ? (lang==="ar"?"راجعت خطوات اليوم":"All steps reviewed today") : t.clear;
  return <section className={"day-cover"+(!dream?" quiet":"")} aria-label={t.cover}>
    {art?.photo && <DreamPhoto key={art.id} image={art.photo} lang={lang}/>}
    <div className="day-top">
      <h1 tabIndex={-1} ref={heading}><Icon name={plan.empty?"breeze":"dawn"}/>{copy[lang].today}</h1>
      <button onClick={openBoard} aria-label={t.board}><Icon name="board"/></button>
    </div>
    <div className="day-caption">
      {dream && <p><Icon name={pin?"marked":plan.review?"orbit":"dream"}/>
        {pin?t.pinned:plan.review?t.reflect:t.line}</p>}
      <h2 dir="auto">{title}</h2>
    </div>
  </section>;
}
