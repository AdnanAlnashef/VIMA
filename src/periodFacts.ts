import {localMinuteOf,type Scheduled} from "./steps";
import {history,stepKey} from "./weeks";

export type Period={start:string;end:string};
export const within=(date:string,period:Period)=>date>=period.start && date<=period.end;
export const performed=(s:Scheduled)=>s.localTimes?.actual??localMinuteOf(s.completedAt!);

// A period is a view over the original occurrence. Never copy records when dates change.
export function completedIn(rows:Scheduled[],...ranges:Period[]){
  const unique=new Map<string,Scheduled>();
  for(const s of history(rows)){
    if(!s.completedAt)continue;
    const day=performed(s).slice(0,10);
    if(ranges.some(r=>within(day,r)))unique.set(stepKey(s),s);
  }
  return [...unique.values()].sort((a,b)=>performed(a).localeCompare(performed(b)));
}

export function duration(slots:Scheduled[]){
  return {minutes:slots.reduce((total,s)=>total+(s.duration??0),0),missing:slots.filter(s=>s.duration===undefined).length};
}

export function milestones(rows:Scheduled[]){
  return rows.flatMap(row=>[
    {name:row.goal,at:row.achievedAt},
    ...(row.stages??[]).map(s=>({name:s.name,at:s.doneAt})),
    ...(row.reading?.editions??[]).map(e=>({name:e.title,at:e.finishedAt}))
  ]).flatMap(item=>item.at?[{name:item.name,date:localMinuteOf(item.at).slice(0,10)}]:[]);
}
