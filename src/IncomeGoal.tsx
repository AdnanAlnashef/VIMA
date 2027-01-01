import {JobWeek} from './JobWeek';
import {useId,useState} from "react";
import {moneyText} from "./budget";
import {dayLabel,type Language} from "./labels";
import {latestFinance,scaled,type Finance} from "./money";
import {gapGoals} from "./gap";
import {target} from "./priority";
import {EvidenceChanged} from "./timeEvidence";
import {changeIncomeGoal,localDay,type Scheduled} from "./steps";
import "./income-goal.css";

type Saved=(rows:Scheduled[])=>void;
type Props={gap:bigint;finance:Finance;due:string;today:string;lang:Language;goals:Scheduled[];all:boolean;saved:Saved};

function contributors(rows:Scheduled[]){
  return JSON.stringify(rows.map(r=>[r.id,r.goal,r.goalCurrency,r.isPrivate,r.funding]));
}

export function JobOffer({gap,finance,due,today,lang,goals,all,saved}:Props){
  const [hidden,hide]=useState(false);
  const [selection,select]=useState("");
  const [notice,report]=useState("");
  const [error,warn]=useState("");
  const [busy,lock]=useState(false);
  const ar=lang==="ar",id=useId(),currency=finance.currency;
  const linked=goals.find(r=>r.incomeGoal?.id===notice);
  function label(r:Scheduled){
    if(!goals.some(other=>other.id!==r.id && other.goal===r.goal))return r.goal;
    return r.goal+" · "+moneyText(scaled(r.funding!.cost),r.goalCurrency!,lang)+" · #"+r.id;
  }
  const candidates=goals.filter(r=>!r.incomeGoal && target(r,currency)?.need);
  const parent=candidates.find(r=>String(r.id)===selection);
  async function accept(){
    if(!parent || busy)return;
    lock(true);warn("");report("");
    try{
      const linkId=crypto.randomUUID();
      const rows=await changeIncomeGoal(parent,current=>{
        const latest=latestFinance(current);
        const relevant=gapGoals(current,all,due);
        if(localDay()!==today || latest?.currency!==currency || latest.version!==finance.version ||
          contributors(relevant)!==contributors(goals))throw new EvidenceChanged();
        return {id:linkId,createdAt:new Date().toISOString(),parent:parent.id,
          reason:{gap:gap.toString(),currency,due,all}};
      });
      saved(rows);select("");
      report(linkId);
    }catch(e){
      warn(e instanceof EvidenceChanged?(ar?"تغيّرت البيانات. أعد فتح التطبيق وراجع الفجوة.":"Data changed. Reopen the app and review the gap."):
        (ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again."));
    }finally{lock(false);}
  }
  return <div className="job-offer">
    {linked && <p role="status">{ar?"رُبط هدف زيادة الدخل دون مواعيد أو تذكيرات":"Income goal linked without scheduling or reminders"} · <bdi>{label(linked)}</bdi></p>}
    {!candidates.length?<small>{ar?"الأهداف المعنية مرتبطة بالفعل. راجعها في لوحتي.":"These goals are already linked. Review them on My board."}</small>:
      hidden?<button type="button" className="dream-toggle" onClick={()=>hide(false)}>
        {ar?"إعادة عرض اقتراح العمل":"Show job suggestion again"}
      </button>:<>
      <strong>{ar?"البحث عن عمل لزيادة الدخل":"Look for work to increase income"}</strong>
      <p>{ar?"فجوة التمويل حتى":"Funding gap by"} {dayLabel(due,lang)} · <bdi dir="ltr">{moneyText(gap,currency,lang)}</bdi></p>
      <small>{ar?"يمكنك ربط هدف مساند دون تسجيل وظيفة أو دخل أو حجز وقت أو إضافة تذكير.":"Link a supporting goal without recording a job, income, appointment or reminder."}</small>
      <label htmlFor={id}>{ar?"الهدف المالي المعني":"Financial goal to support"}</label>
      <select id={id} disabled={busy} value={parent?selection:""} onChange={e=>{select(e.target.value);warn("");report("");}}>
        <option value="">{ar?"اختر هدفًا":"Choose a goal"}</option>
        {candidates.map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}
      </select>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="dream-toggle" disabled={!parent || busy} onClick={accept}>{ar?"ربط هدف زيادة الدخل":"Link income goal"}</button>
      <button type="button" className="cancel" disabled={busy} onClick={()=>{hide(true);select("");warn("");report("");}}>{ar?"تجاهل اقتراح العمل":"Dismiss job suggestion"}</button>
    </>}
  </div>;
}

export function IncomeGoalCard({row,lang,saved,rows}:{rows:Scheduled[];row:Scheduled;lang:Language;saved:Saved}){
  const [confirm,ask]=useState(false);
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const goal=row.incomeGoal;
  if(!goal)return null;
  const {reason}=goal,ar=lang==="ar";
  async function remove(){
    if(busy)return;
    lock(true);warn("");
    try{saved(await changeIncomeGoal(row,()=>undefined));ask(false);}
    catch(e){warn(e instanceof EvidenceChanged?(ar?"تغيّر الهدف. أعد فتح اللوحة.":"Goal changed. Reopen the board."):
      (ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again."));}
    finally{lock(false);}
  }
  return <div className="income-goal">
    <strong>{ar?"هدف مساند · زيادة الدخل بالبحث عن عمل":"Supporting goal · Increase income by looking for work"}</strong>
    <small>{ar?"الهدف المالي":"Financial goal"} · <bdi>{row.goal}</bdi></small>
    {(!reason.all || row.isPrivate) && <small>{ar?"الفجوة عند الربط":"Gap when linked"} · <bdi dir="ltr">{moneyText(BigInt(reason.gap),reason.currency,lang)}</bdi> · {dayLabel(reason.due,lang)}</small>}
    {!row.achievedAt && <div hidden={confirm}><JobWeek key={goal.id} parent={row} rows={rows} lang={lang} saved={saved}/></div>}
    {confirm?<div>
      <p>{ar?"هل تريد إزالة الهدف المساند؟ سيبقى الهدف المالي ومدّخراته.":"Remove the supporting goal? The financial goal and savings will stay."}</p>
      <button type="button" className="dream-toggle" disabled={busy} onClick={remove}>{ar?"تأكيد فك الارتباط":"Confirm unlink"}</button>
      <button type="button" className="cancel" disabled={busy} onClick={()=>{ask(false);warn("");}}>{ar?"إلغاء":"Cancel"}</button>
    </div>:<button type="button" className="dream-toggle" onClick={()=>ask(true)}>{ar?"فك ارتباط هدف زيادة الدخل":"Unlink income goal"}</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
