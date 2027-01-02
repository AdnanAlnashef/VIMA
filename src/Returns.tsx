import {localMinuteOf,type Scheduled} from "./steps";
import {numericDate,locales,type Language} from "./labels";

export function Returns({history,slots,lang}:{history:Scheduled[];slots:Scheduled[];lang:Language}){
  const ar=lang==="ar";
  const restart=slots.length>0 && slots.every(s=>s.skippedAt && !s.planned);
  const returns=[];
  for(const action of new Set(history.map(s=>s.action))){
    const events=history.filter(s=>s.action===action).reverse();
    let first:string|undefined;
    const intervals=[];
    for(const s of events){
      if(s.planned || s.activityBreak || (!s.skippedAt && !s.completedAt)){first=undefined;continue;}
      if(s.skippedAt){first??=s.date;continue;}
      if(first && s.completedAt){
        const date=(s.localTimes?.actual??localMinuteOf(s.completedAt)).slice(0,10);
        if(date>=first)intervals.push({first,date,days:(Date.parse(date)-Date.parse(first))/86400000});
        first=undefined;
      }
    }
    if(!intervals.length)continue;
    const recent=intervals.slice(-2);
    returns.push(<div key={action}>
      <strong>{ar?"العودة إلى ":"Returned to "}<bdi>{action}</bdi></strong>
      <small>{ar?"من أول جلسة مؤكّدة لم تُنفّذ إلى التنفيذ الفعلي التالي. نعرض المدة بعد عودتين للفعل نفسه.":"First confirmed miss to next actual completion. Durations appear after two returns to the same action."}</small>
      {recent.map(({first,date,days},i)=><div key={i}>
        <bdi>{numericDate(first)} → {numericDate(date)}</bdi>
        {recent.length===2 && " · "+(ar?"عدد الأيام "+days.toLocaleString(locales.ar):days+(days===1?" day":" days"))}
      </div>)}
    </div>);
  }
  return <>
    {restart && <p>{ar?"يمكن البدء بخمس دقائق في الجلسة المقبلة.":"Start with five minutes at your next session."}</p>}
    {returns}
  </>;
}
