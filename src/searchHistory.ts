import type {Scheduled} from "./steps";

export type SearchHistory={zeros:number;latest:string;waitingSince?:string};
function group(row:Scheduled){
  return JSON.stringify([!!row.isPrivate,row.jobWeek?.link??[row.dream,row.goal]]);
}

export function searchHistory(rows:Scheduled[]){
  const groups=new Map<string,SearchHistory>();
  const attempts=rows.flatMap(row=>{
    if(!row.jobSites || row.achievedAt)return [];
    const key=group(row);
    const records=row.weekly?Object.entries(row.records??{}):[[row.date,row] as const];
    return records.flatMap(([date,r])=>r.completedAt && (r.jobResult || r.application?.waiting)?
      [{key,date,at:r.completedAt,count:r.jobResult?.count,waiting:r.application?.waiting}]:[]);
  });
  for(const attempt of attempts.sort((a,b)=>a.at.localeCompare(b.at))){
    const state:SearchHistory=groups.get(attempt.key)??{zeros:0,latest:attempt.at};
    state.latest=attempt.at;
    if(attempt.count!==undefined)state.zeros=attempt.count===0?state.zeros+1:0;
    if(attempt.waiting)state.waitingSince??=attempt.date;
    groups.set(attempt.key,state);
  }
  return (step:Scheduled)=>{
    const state=groups.get(group(step));
    // A historical card should not attribute later outcomes to an earlier session.
    if(!state || (step.completedAt && step.completedAt<state.latest))return;
    return state;
  };
}
