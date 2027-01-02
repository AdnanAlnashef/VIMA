import {useState} from "react";
import {allocate,raw,type Goal,type Wallet} from "./wallet";
import {applyAnnualChoice,goalMembers,type Scheduled,type Transition} from "./steps";
import type {Language} from "./labels";

type Props={rows:Scheduled[];wallet?:Wallet;period:string;today:string;lang:Language;refresh:()=>void};
export function Rollover({rows,wallet,period,today,lang,refresh}:Props){
 const ar=lang==="ar";
 const [pending,set]=useState<{item:Scheduled|Goal;choice:Transition["choice"]}>();
 const [busy,lock]=useState(false),[error,fail]=useState(false);
 const labels={keep:ar?"متابعة":"Continue",edit:ar?"تعديل":"Edit",archive:ar?"أرشفة":"Archive"};
 const goals=[...(wallet?.goals??[]),...(wallet?.archive??[])];
 const active=rows.filter(s=>!goals.some(g=>g.legacy===s.id || (g.support && g.support===s.jobWeek?.link)) && !s.archivedAt && !s.achievedAt && !(s.stages?.length && s.stages.every(x=>x.doneAt)) &&
   !(s.completedAt && !s.weekly && !s.reading && !s.goalCurrency && !s.measure) && !s.studyFor);
 const list=[...active,...goals.filter(g=>!g.done && (!wallet?.archive?.includes(g) || g.years?.[period]))];
 if(!list.length)return null;
 const slots=wallet?allocate(wallet,today):[];
 return <details className="rollover">
  <summary>{ar?"قرارات العام المقبل":"Next year’s goals"}</summary>
  <p>{ar?"لا يُسجّل القرار نجاحًا أو إخفاقًا. يحتفظ كل هدف بسجله.":"Choices preserve history without marking success or failure."}</p>
  {error && <p role="alert">{ar?"تعذر الحفظ. راجع البيانات ثم أعد المحاولة.":"Could not save. Review the data and retry."}</p>}
  {list.map(item=>{
   const goal="name" in item, name=goal?item.name:item.goal;
   const previous=item.years?.[period];
   const current=pending?.item.id===item.id?pending:undefined;
   const choice=current?.choice;
   const locked=goal && !!item.locked;
   const slot=slots.find(s=>s.goal===item);
   return <fieldset key={item.id} disabled={busy}>
    <legend dir="auto">{name}</legend>
    {previous?<p role="status">{labels[previous.choice]} · {previous.before}
     {previous.fund && <span> · {ar?"رصيد نهاية الفترة":"Closing balance"} <bdi>{previous.fund.balance} {previous.fund.currency}</bdi> · {ar?"المضاف":"Added"} <bdi>{previous.fund.added} {previous.fund.currency}</bdi></span>}</p>:!choice?
     (Object.keys(labels) as Transition["choice"][]).map(c=><button key={c} onClick={()=>{fail(false);set({item,choice:c});}}>{labels[c]}</button>):
     <form onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const title=String(new FormData(e.currentTarget).get("title")??name).trim();
      if(!title || (choice==="edit" && title===name)){fail(true);return;}
      lock(true);fail(false);
      try{
       await applyAnnualChoice(current.item,rows,wallet,period,{choice,before:name,title,day:today});
       set(undefined);refresh();
      }catch{fail(true);}finally{lock(false);}
     }}>
      <strong>{labels[choice]}</strong>
      {choice==="edit" && <label>{ar?"اسم الهدف الجديد":"New goal name"}<input name="title" dir="auto" defaultValue={name} required maxLength={140}/></label>}
      {choice==="archive" && <p>{goal?locked?(ar?"فك الحجز من المحفظة أولًا.":"Unlock funds in Wallet first."):
       (ar?"ستتوقف المواعيد المرتبطة ويعاد توزيع المخصص دون سحب":"Stop linked appointments and reallocate without spending")+" · "+raw(slot?.funded??0n)+" "+wallet?.base:
       (ar?"تتوقف المواعيد والتنبيهات للأهداف المرتبطة":"Stop appointments and reminders for linked goals")+" · "+goalMembers(rows,item).length}</p>}
      <button disabled={choice==="archive" && locked}>{ar?"تأكيد القرار":"Confirm choice"}</button>
      <button type="button" onClick={()=>{set(undefined);fail(false);}}>{ar?"إلغاء":"Cancel"}</button>
     </form>}
   </fieldset>;
  })}
 </details>;
}
