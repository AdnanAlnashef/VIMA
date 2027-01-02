import type {Scheduled} from "./steps";
import {datesFrom} from "./weeks";
import {locales,timeLabel,type Language} from "./labels";

export function advanceOn(row:Scheduled,day:string,lang:Language){
  if(!row.university || !row.advance || row.completedAt || row.skippedAt || row.archivedAt)return;
  // Calendar days, including across daylight-saving changes.
  const days=(Date.parse(row.date)-Date.parse(day))/86400000;
  if(days<0 || days>row.advance.days)return;
  const at=Date.parse(day+"T"+row.advance.time);
  const deadline=Date.parse(row.date+"T"+row.time);
  if(!(at<deadline))return;
  const exam=row.university==="exam";
  const time=timeLabel(row.time,lang);
  const event=lang==="ar"?(exam?"امتحان":"تسليم مشروع"):(exam?"exam":"project submission");
  const count=days.toLocaleString(locales[lang]);
  const body=lang==="ar"?
    days===0?"اليوم موعد "+event+" "+row.goal+" الساعة "+time:
    days===1?"غدًا موعد "+event+" "+row.goal+(exam?"، خصّص وقتًا للمراجعة.":"، تأكّد من جاهزيته."):
    "تبقّى "+(days===2?"يومان":count+(days<=10?" أيام":" يومًا"))+" على "+event+" "+row.goal+
      (exam?(days<=3?"، راجع النقاط الأساسية.":"، رتّب وقت الدراسة."):(days<=3?"، كيف يسير تقدّمك؟":"، خصّص وقتًا للعمل عليه.")):
    days===0?row.goal+" "+event+" today at "+time:
    days===1?row.goal+" "+event+" tomorrow. "+(exam?"Review the key topics.":"Check that everything is ready."):
    count+" days until your "+row.goal+" "+event+". "+(exam?(days<=3?"Review key topics.":"Plan your study time."):
      (days<=3?"How is it going?":"Set aside time to work on it."));
  return {at,body,expires:Math.min(deadline,Date.parse(datesFrom(day,1)+"T00:00"))};
}

export function advancePlan(row:Scheduled,today:string,lang:Language){
  if(!row.advance || !row.university || row.completedAt || row.skippedAt)return [];
  const result=[];
  for(let offset=Math.min(365,row.advance.days);offset>=0;offset--){
    const day=datesFrom(row.date,-offset);
    if(day<today)continue;
    const notice=advanceOn(row,day,lang);
    if(!notice || notice.expires<=Date.now())continue;
    result.push({key:[row.id,row.date,row.time,"advance",day].join("|"),alarm:false,advance:true,
      at:notice.at,expires:notice.expires,hidden:!!row.isPrivate,...(row.isPrivate?{}:{title:row.goal,body:notice.body})});
  }
  return result;
}
