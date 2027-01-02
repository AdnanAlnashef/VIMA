import type {Scheduled,Step} from "./steps";
import {datesFrom,sessions,weekOf} from "./weeks";
import {clock,defaultMinutes,gaps,minute,periodsFor,type Period} from "./freeTime";
import {signature} from "./clashes";

export type Draft={sound?:boolean;name:string;first:string;last:string;time:string;duration:number;action:string};
type Change={id:number;goal:string;action:string;before:string;after?:string;duration:number;source:string};
export type Preview={draft:Draft;days:{date:string;changes:Change[]}[]};
export type Problem="range"|"past"|"blocked"|"duration"|"name";
export function propose(draft:Draft,rows:Scheduled[],periods:Period[],now:string):Preview|Problem{
  const {name,first,last,time,duration}=draft;
  if(!name.trim()) return "name";
  if(first.length!==10 || last.length!==10 || last>="9998-12-31" || first>last || last>datesFrom(first,365)) return "range";
  if(!time || first+"T"+time<=now) return "past";
  const start=minute(time),end=start+duration;
  if(!duration || end>1440) return "duration";
  // Expand a recurring row once per week. Keep yesterday's spillover as occupied time.
  const byDay=new Map<string,Scheduled[]>();
  const begin=datesFrom(first,-1);
  function collect(slot:Scheduled){
    if(slot.skippedAt || slot.date<begin || slot.date>last) return;
    if(!byDay.has(slot.date)) byDay.set(slot.date,[]);
    byDay.get(slot.date)!.push(slot);
  }
  for(const row of rows){
    if(!row.weekly){collect(row);continue;}
    for(let week=weekOf(begin);week<=last;week=datesFrom(week,7)){
      sessions(row,week).forEach(collect);
    }
  }
  const days:Preview["days"]=[];
  let previous=byDay.get(begin)??[];
  for(let date=first;date<=last;date=datesFrom(date,1)){
    const rules=periodsFor(periods,date);
    if(rules.some(p=>p.busy && p.start<end && p.end>start)) return "blocked";
    const changes:Change[]=[];
    const occupied=[{start,end}];
    for(const slot of previous){
      const spill=minute(slot.time)+(slot.duration??defaultMinutes)-1440;
      if(spill>start) return "blocked";
      if(spill>0) occupied.push({start:0,end:spill});
    }
    previous=[];
    const conflicts:Scheduled[]=[];
    for(const slot of byDay.get(date)??[]){
      const from=minute(slot.time);
      const until=from+(slot.duration??defaultMinutes);
      if(from>=end || until<=start){
        occupied.push({start:from,end:until});
        if(until>1440) previous.push(slot);
        continue;
      }
      if(slot.university || slot.isPrivate || slot.completedAt || slot.temporary || date+"T"+slot.time<=now) return "blocked";
      conflicts.push(slot);
    }
    // All conflicting originals will be moved or paused. Only reserve their new times.
    for(const slot of conflicts){
      const size=slot.duration??defaultMinutes;
      const earliest=date===now.slice(0,10)?minute(now.slice(11))+1:0;
      let after:string|undefined;
      for(const gap of gaps(rules,occupied)){
        const at=Math.max(earliest,gap.start);
        if(at+size>gap.end) continue;
        after=clock(at);
        occupied.push({start:at,end:at+size});
        break;
      }
      changes.push({id:slot.id,goal:slot.goal,action:slot.action,before:slot.time,after,
        duration:size,source:signature(slot)});
    }
    days.push({date,changes});
  }
  return {draft,days};
}

export function newSession(draft:Draft,date:string):Step{
  return {soundAlarm:draft.sound,goal:draft.name.trim(),action:draft.action,date,time:draft.time,duration:draft.duration,
    temporary:{first:draft.first,last:draft.last}};
}
