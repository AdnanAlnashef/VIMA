import { useId, type ReactNode } from "react";
import { dayLabel, timeLabel, locales, type Language } from "./labels";
import { Icon } from "./icons";
import type { Scheduled } from "./steps";
import "./dream.css";

export function When({ step, lang }: { step: Scheduled; lang: Language }) {
  return <time dateTime={step.date + "T" + step.time}>
    {dayLabel(step.date, lang)} · {timeLabel(step.time, lang)}
  </time>;
}

const words = {
  ar: { link:"ربط بحلم", unlink:"فصل عن الحلم", name:"اسم الحلم", prompt:"اختر حلمًا أو اكتب اسمًا جديدًا",
    progress:"تقدّم الهدف", estimate:"تقديرك للنتيجة، اختياري ومستقل عن إنجاز الخطوة.", invalid:"أدخل عددًا صحيحًا من ٠ إلى ١٠٠ أو اتركه فارغًا.",
    missing:"أدخل اسم الحلم أو افصل الهدف عنه.", next:"الخطوة التالية", overdue:"موعد سابق بانتظار التأكيد", empty:"لا توجد خطوة مجدولة أخرى", unknown:"لم يُحدّد بعد" },
  en: { link:"Link to a dream", unlink:"Unlink dream", name:"Dream name", prompt:"Choose a dream or enter a new name",
    progress:"Goal progress", estimate:"Your optional estimate of the outcome, separate from the step.", invalid:"Use a whole number from 0 to 100 or leave it blank.",
    missing:"Enter a dream name or unlink this goal.", next:"Next step", overdue:"Past step awaiting confirmation", empty:"No further steps scheduled", unknown:"Not set" },
};

export function estimateValue(input: string) {
  const digits = input.trim().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
  if (!digits) return undefined;
  return /^\d+$/.test(digits) && Number(digits) <= 100 ? Number(digits) : NaN;
}

type Fields = {
  lang:Language; steps:Scheduled[]; name?:string; value?:string;
  onName:(name?:string)=>void; onValue:(value:string)=>void;
  error?:string;
};

export function DreamFields({lang, steps, name, value, onName, onValue, error}:Fields) {
  const id = useId();
  const t = words[lang];
  const options = [...new Set(steps.flatMap(item => item.dream ? [item.dream] : []))];
  const linked = name !== undefined;
  return <div className="dream-fields">
    <button className="dream-toggle" type="button" aria-expanded={linked}
      onClick={()=>onName(linked ? undefined : "")}><Icon name="link"/>{linked ? t.unlink : t.link}</button>
    {linked && <>
      <label htmlFor={id}>{t.name}</label>
      {options.length > 0 && <div className="dream-options">{options.map(option =>
        <button type="button" key={option} aria-pressed={name.trim() === option}
          onClick={()=>onName(option)} dir="auto">{option}</button>)}</div>}
      <div className="field"><Icon name="dream"/><input id={id} name="dream" dir="auto" value={name}
        onChange={e=>onName(e.target.value)} placeholder={t.prompt} aria-invalid={error==="dream"}
        aria-describedby={error==="dream" ? id+"-error" : undefined}/></div>
      {error==="dream" && <span role="alert" id={id+"-error"}>{t.missing}</span>}
    </>}
    {(linked || value !== undefined) && <>
      <label htmlFor={id+"-value"}>{t.progress}</label>
      <div className="field"><input id={id+"-value"} name="estimate" inputMode="numeric" value={value ?? ""}
        aria-invalid={error==="estimate"} aria-describedby={id+"-hint"+(error==="estimate"?" "+id+"-error":"")}
        onChange={e=>onValue(e.target.value)} placeholder="0 – 100"/>%</div>
      {error==="estimate" && <span role="alert" id={id+"-error"}>{t.invalid}</span>}
      <small id={id+"-hint"}>{t.estimate}</small>
    </>}
  </div>;
}

export function GoalProgress({step,lang}:{step:Scheduled;lang:Language}) {
  const amount = step.goalProgress;
  return <div className="goal-progress">
    <span>{words[lang].progress}</span>
    <strong>{amount === undefined ? words[lang].unknown :
      new Intl.NumberFormat(locales[lang],{style:"percent"}).format(amount/100)}</strong>
    {amount !== undefined && <div role="meter" aria-label={step.goal} aria-valuenow={amount}
      aria-valuemin={0} aria-valuemax={100}><div style={{width:amount+"%"}}/></div>}
  </div>;
}

// Input is already ordered by scheduled day and time. Keep the first occurrence of each group.
export function DreamList({steps, lang, now, children}:{
  steps:Scheduled[]; lang:Language; now:string; children:(step:Scheduled)=>ReactNode;
}) {
  const groups = new Map<string | number,Scheduled[]>();
  for (const step of steps) {
    const key = step.dream ?? step.id;
    const group = groups.get(key);
    if (group) group.push(step);
    else groups.set(key,[step]);
  }
  const t = words[lang];
  return Array.from(groups, ([key, goals])=>{
    if (typeof key === "number") return children(goals[0]);
    const pending = goals.filter(goal=>!goal.completedAt);
    const upcoming = pending.find(goal=>goal.date+"T"+goal.time >= now);
    const next = upcoming ?? pending.at(-1);
    const label = upcoming ? t.next : t.overdue;
    return <section className="dream-group" key={"dream-"+key} aria-label={key}>
      <h2><Icon name="dream"/><bdi>{key}</bdi></h2>
      <div className="dream-next" role="group" aria-label={next ? label : t.empty}>
        {next ? <><span>{label}</span><strong dir="auto">{next.action}</strong>
          <When step={next} lang={lang}/></> : t.empty}
      </div>
      {goals.map(goal=>children(goal))}
    </section>;
  });
}
