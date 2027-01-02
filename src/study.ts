import type {Scheduled,Step} from "./steps";
import type {Preview} from "./temporary";
import {clock,defaultMinutes,gaps,minute,periodsFor,type Period,type Span} from "./freeTime";
import {signature} from "./clashes";
import {datesFrom,sessions,weekOf} from "./weeks";

export type Estimate={id:number;source:string;days:number;duration:number;total:number;margin:number;allowChanges:boolean;action:string};
type StudyDay=Preview["days"][number] & {slots:Step[]};
export type StudyPreview={estimate:Estimate;days:StudyDay[];remaining:number;until:string};

function interval(row:Step){
  const start=minute(row.time);
  return {start,end:start+(row.duration??defaultMinutes)};
}
const overlaps=(a:Span,b:Span)=>a.start<b.end && b.start<a.end;
function usable(date:string,span:Span){
  const start=new Date(date+"T"+clock(span.start));
  const finish=new Date(span.end===1440?datesFrom(date,1)+"T00:00":date+"T"+clock(span.end));
  return start.getHours()*60+start.getMinutes()===span.start &&
    finish.getHours()*60+finish.getMinutes()===span.end%1440 &&
    finish.getTime()-start.getTime()===(span.end-span.start)*60000;
}

export function studyPlan(estimate:Estimate,rows:Scheduled[],periods:Period[],now:string):StudyPreview|undefined{
  const {id,source,days,duration,total,margin,allowChanges,action}=estimate;
  const exam=rows.find(r=>r.id===id);
  if(!exam?.university || exam.isPrivate || exam.completedAt || exam.skippedAt || signature(exam)!==source ||
    exam.date+"T"+exam.time<=now || rows.some(r=>!r.isPrivate && r.studyFor===id && !r.skippedAt))return;
  const subject=exam.goal;
  const deadline=new Date(exam.date+"T"+exam.time);
  deadline.setTime(deadline.getTime()-margin*60000);
  const last=[deadline.getFullYear(),String(deadline.getMonth()+1).padStart(2,"0"),String(deadline.getDate()).padStart(2,"0")].join("-");
  const until=last+"T"+deadline.toTimeString().slice(0,5);
  const first=now.slice(0,10);
  const plan:StudyPreview={estimate,days:[],remaining:days||total,until};
  if(until<=now || !periods.some(p=>!p.busy))return plan;
  // Reserve genuinely free minutes across all dates before proposing any exceptions.
  function allocate(date:string,fixed:Span[],flexible:Scheduled[]){
    const rules=periodsFor(periods,date);
    const existing=plan.days.find(d=>d.date===date);
    if(days && existing)return;
    const occupied=[...fixed,...(existing?.slots.map(interval)??[])];
    const slots:Step[]=[];
    for(const gap of gaps(rules,occupied)){
      const length=days?duration:Math.min(plan.remaining,gap.end-gap.start);
      const span={start:gap.start,end:gap.start+length};
      if(span.end>gap.end || !usable(date,span))continue;
      slots.push({studyFor:id,action,goal:subject,date,time:clock(span.start),duration:length,
        temporary:{first,last}});
      occupied.push(span);
      plan.remaining-=days?1:length;
      if(days || !plan.remaining)break;
    }
    if(!slots.length)return;
    const day=existing??{date,slots:[],changes:[]};
    day.slots.push(...slots);
    if(!existing)plan.days.push(day);
    const displaced=flexible.filter(s=>slots.some(slot=>overlaps(interval(s),interval(slot))));
    for(const s of flexible)if(!displaced.includes(s))occupied.push(interval(s));
    for(const s of displaced){
      const size=s.duration??defaultMinutes;
      const replacement=gaps(rules,occupied).map(g=>({start:g.start,end:g.start+size,limit:g.end}))
        .find(g=>g.end<=g.limit && usable(date,g));
      if(replacement)occupied.push(replacement);
      day.changes.push({id:s.id,source:signature(s),goal:s.goal,action:s.action,before:s.time,
        duration:size,after:replacement && clock(replacement.start)});
    }
  }
  // Between recorded exceptions the timetable repeats weekly. Jump over empty
  // weeks only after testing two full weeks (including overnight carry-over).
  const boundaries=new Set([first,last,...periods.map(p=>p.date),
    ...rows.flatMap(r=>[r.date,...Object.keys(r.records??{}),...Object.keys(r.moved??{})])]);
  function occurrences(date:string){
    const week=weekOf(date);
    return rows.flatMap(row=>sessions(row,week).filter(s=>s.date===date && !s.skippedAt));
  }
  function search(withChanges:boolean){
    const events=[...boundaries,...plan.days.map(d=>d.date)].sort();
    let idle=0;
    for(let date=first;date<=last && plan.remaining;date=datesFrom(date,1)){
      if(boundaries.has(date))idle=0;
      if(idle>14){
        const next=events.find(d=>d>=date);
        if(!next)break;
        date=next;idle=0;
      }
      idle++;
      if(!periodsFor(periods,date).some(p=>!p.busy))continue;
      const fixed:Span[]=occurrences(datesFrom(date,-1)).map(interval)
        .filter(s=>s.end>1440).map(s=>({start:0,end:s.end-1440}));
      if(date===first)fixed.push({start:0,end:minute(now.slice(11))+1});
      if(date===last)fixed.push({start:minute(until.slice(11)),end:1440});
      const flexible:Scheduled[]=[];
      for(const row of occurrences(date)){
        if(!withChanges || row.isPrivate || row.university || row.temporary || row.completedAt ||
           date+"T"+row.time<=now || interval(row).end>1440)fixed.push(interval(row));
        else flexible.push(row);
      }
      if(withChanges && !flexible.length)continue;
      const before=plan.remaining;
      allocate(date,fixed,flexible);
      if(plan.remaining<before)idle=0;
    }
  }
  search(false);
  if(allowChanges && plan.remaining)search(true);
  plan.days.sort((a,b)=>a.date.localeCompare(b.date));
  for(const day of plan.days)day.slots.sort((a,b)=>a.time.localeCompare(b.time));
  return plan;
}