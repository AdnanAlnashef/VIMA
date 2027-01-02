import type {Scheduled} from "./steps";
import {clock,defaultMinutes,readPeriods,gaps,minute,periodsFor,reservations,type Period} from "./freeTime";
import {datesFrom,sessions,weekOf} from "./weeks";

export function clashes(visible:Scheduled[],now:string){
  const upcoming=visible.filter(s=>!s.completedAt && !s.skippedAt && s.date+"T"+s.time>now);
  return upcoming.flatMap((first,i)=>{
    const end=minute(first.time)+(first.duration??defaultMinutes);
    return upcoming.slice(i+1).filter(second=>{
      if(second.date===first.date) return minute(second.time)<end;
      return end>1440 && second.date===datesFrom(first.date,1) && minute(second.time)<end-1440;
    }).map(second=>[first,second]);
  });
}

// Include overnight neighbours without rendering unrelated conflicts outside this week.
export function calendarClashes(visible:Scheduled[],rows:Scheduled[],now:string,week:string){
  const before=datesFrom(week,-1),after=datesFrom(week,7);
  const adjacent=[before,after].flatMap(date=>rows.filter(r=>!r.isPrivate)
    .flatMap(row=>sessions(row,weekOf(date)).filter(s=>s.date===date)));
  const sorted=[...visible,...adjacent].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  return clashes(sorted,now).filter(pair=>pair.some(s=>visible.includes(s)));
}

export function alternative(step:Scheduled,rows:Scheduled[],periods:Period[],now:string){
  if(step.university)return;
  const length=step.duration??defaultMinutes;
  for(let offset=0;offset<7;offset++){
    const date=datesFrom(step.date,offset);
    if(offset && step.weekly && sessions(rows.find(r=>r.id===step.id)!,weekOf(date)).some(s=>s.date===date)) continue;
    const earliest=date===now.slice(0,10)?minute(now.slice(11))+1:0;
    const blocks=reservations(rows,date,undefined,undefined,step);
    for(const gap of gaps(periodsFor(periods,date),blocks)){
      const start=Math.max(earliest,gap.start);
      if(start+length<=gap.end) return date+"T"+clock(start);
    }
  }
}

export function signature(step:Scheduled){
  return JSON.stringify([step.id,step.date,step.time,step.duration,step.goal,step.university??step.action,step.originalAt,
    step.weekly,step.isPrivate,step.pinned,step.completedAt,step.skippedAt]);
}

export function reviewTimes(step:Scheduled,rows:Scheduled[],now:string){
  const times:string[]=[];
  if(step.university)return times;
  const exam=rows.find(r=>r.id===step.studyFor);
  if(step.studyFor && !exam)return times;
  const length=step.duration??defaultMinutes;
  const rules=readPeriods();
  for(let offset=0;offset<7;offset++){
    const date=datesFrom(weekOf(step.date),offset);
    if(date<=now.slice(0,10) || (step.temporary && (date<step.temporary.first || date>step.temporary.last)))continue;
    if(step.weekly && date!==step.date && sessions(rows.find(r=>r.id===step.id)!,weekOf(date)).some(s=>s.date===date))continue;
    for(const span of gaps(periodsFor(rules,date),reservations(rows,date,undefined,undefined,step))){
      for(let t=span.start;t+length<=span.end;t+=15){
        if(exam && (date>exam.date || date===exam.date && t+length>minute(exam.time)))continue;
        times.push(date+"T"+clock(t));
      }
    }
  }
  return times;
}
