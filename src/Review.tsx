import {ReadingRecoveryPanel} from "./ReadingRecoveryPanel";
import {GoalProgress} from "./Dream";
import {useMemo,useState} from "react";
import {skippedLabel,dayLabel,timeLabel,locales,type Language} from "./labels";
import {onTime,reviewStep,ReviewConflict,type Decision,type Scheduled} from "./steps";
import {stepKey,dueSteps} from "./weeks";
import {Icon} from "./icons";
import "./review.css";

const decisions:Decision[]=["done","skipped","pending"];
const icons={done:"confirmed",skipped:"skipped",pending:"orbit"} as const;
const words={
  ar:{title:"مراجعة الخطوات",empty:"لا توجد خطوات مستحقة حتى الآن",done:"منجزة",skipped:skippedLabel.ar,pending:"بانتظار الرد",
    waiting:"نسبة الالتزام معلّقة",rate:"نسبة الالتزام",hint:"يبقى تقدّم أهدافك ظاهرًا. راجع ما ينتظر ردّك لحساب النسبة.",
    failed:"تعذّر الحفظ. حاول مجددًا.",changed:"تغيّرت الخطوة. أعد فتح التطبيق لمراجعتها.",more:"عرض المزيد",due:"المستحق حتى الآن"},
  en:{title:"Step review",empty:"No steps due yet",done:"Completed",skipped:skippedLabel.en,pending:"Awaiting reply",
    waiting:"Adherence pending",rate:"Adherence",hint:"Goal progress stays visible. Review unanswered steps to calculate adherence.",
    failed:"Could not save. Try again.",changed:"Step changed. Reopen the app to review it.",more:"Show more",due:"Due so far"}
};
function state(row:Scheduled):Decision{
  return row.completedAt?"done":row.skippedAt?"skipped":"pending";
}
type Props={all:Scheduled[];rows:Scheduled[];now:string;lang:Language;saved:(row:Scheduled)=>void};
export function Review({all,rows,now,lang,saved}:Props){
  const [open,setOpen]=useState(false);
  const [suggest,setSuggest]=useState<string>();
  const [limit,setLimit]=useState(12);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<{key:string;changed:boolean}>();
  const t=words[lang];
  const num=(n:number)=>n.toLocaleString(locales[lang]);
  const due=useMemo(()=>dueSteps(rows,now),[rows,now]);
  const counts={done:0,skipped:0,pending:0};
  for(const row of due) counts[state(row)]++;
  async function mark(row:Scheduled,decision:Decision){
    if(busy || state(row)===decision) return;
    setBusy(true);
    setError(undefined);
    try{
      saved(await reviewStep(row,decision));
      setSuggest(row.reading && decision==="skipped"?stepKey(row):undefined);
    }
    catch(reason){setError({key:stepKey(row),changed:reason instanceof ReviewConflict});}
    finally{setBusy(false);}
  }
  return <section className="review" aria-label={t.title}>
    {!due.length?<p><Icon name="clock"/>{t.empty}</p>:<>
      <button className="review-toggle" aria-expanded={open} onClick={()=>{setSuggest(undefined);setOpen(!open);}}>
        <Icon name="checklist"/>{t.title}<Icon name="down"/>
      </button>
      <div aria-live="polite" aria-atomic="true">
        <small>{t.due} · {num(due.length)}</small>
        <div className="review-counts">{decisions.map(key=>
          <span key={key}><Icon name={icons[key]}/>{t[key]} <b>{num(counts[key])}</b></span>)}</div>
        <strong>{counts.pending?t.waiting:t.rate+" · "+num(Math.round(100*counts.done/due.length))+(lang==="ar"?"٪":"%")}</strong>
        {counts.done>0 && <small className="punctuality"><Icon name="punctual"/>{lang==="ar"?
          "الالتزام بالمواعيد · "+num(due.filter(onTime).length)+" من "+num(counts.done):
          "On time · "+num(due.filter(onTime).length)+" of "+num(counts.done)}</small>}
        {!!counts.pending && <small>{t.hint}</small>}
      </div>
      {open && <>
        {due.slice(0,limit).map(row=>{
          const when=dayLabel(row.date,lang)+" · "+timeLabel(row.time,lang);
          return <div key={stepKey(row)} className="review-item" role="group" aria-label={row.goal+" · "+row.action+" · "+when}>
            <small><bdi>{row.goal}</bdi> · {when}</small>
            <strong dir="auto">{row.action}</strong>
            {row.goalProgress!==undefined && <GoalProgress step={row} lang={lang}/>}
            <div className="review-options">{decisions.map(key=>
              <button key={key} aria-pressed={state(row)===key} aria-disabled={busy} onClick={()=>mark(row,key)}>
                <Icon name={icons[key]}/>{t[key]}{state(row)===key && <Icon name="check"/>}
              </button>)}</div>
            {row.reading && row.skippedAt && !row.planned && !row.activityBreak &&
              <ReadingRecoveryPanel key={row.skippedAt} rows={all} slot={row} now={now} lang={lang} saved={saved} initial={suggest===stepKey(row)}/>}
            {error?.key===stepKey(row) && <p role="alert">{error.changed?t.changed:t.failed}</p>}
          </div>;
        })}
        {due.length>limit && <button className="review-toggle" onClick={()=>setLimit(limit+12)}>{t.more}</button>}
      </>}
    </>}
  </section>;
}
