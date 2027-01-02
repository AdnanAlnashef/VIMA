import type {Scheduled} from "./steps";
import {datesFrom,sessions,weekOf} from "./weeks";
import {defaultMinutes,minute,periodsFor,readPeriods,reservations} from "./freeTime";

type Slot={date:string;time:string;duration:number;originalAt?:string;paused?:string};
export type BreakPreview={
  id:number;goal:string;action:string;first:string;last:string;weekly:boolean;slots:Slot[];
};

export function previewBreak(row:Scheduled,first:string,last:string,now:string):BreakPreview|undefined{
  if(row.university || row.isPrivate || first.length!==10 || last.length!==10 || first<now.slice(0,10) ||
     last<first || last>="9998-12-31" || last>datesFrom(first,365)) return;
  const slots:Slot[]=[];
  for(let week=weekOf(first);week<=last;week=datesFrom(week,7)){
    for(const s of sessions(row,week)){
      if(s.date<first || s.date>last || s.date+"T"+s.time<=now || s.completedAt ||
         (s.skippedAt && !s.activityBreak)) continue;
      slots.push({date:s.date,time:s.time,duration:s.duration??defaultMinutes,
        originalAt:s.originalAt,paused:s.skippedAt});
    }
    if(!row.weekly) break;
  }
  return {id:row.id,goal:row.goal,action:row.action,first,last,weekly:!!row.weekly,slots};
}

export class BreakChanged extends Error {}
export class ResumeBlocked extends Error {}

// Only add exceptions to the dates in the approved preview. Restore the original
// pattern on early return unless the occurrence already had its own saved timing.
export function applyBreak(rows:Scheduled[],preview:BreakPreview,paused:string[],now:string,instant:string){
  const index=rows.findIndex(r=>r.id===preview.id);
  const row=rows[index];
  if(!row || JSON.stringify(previewBreak(row,preview.first,preview.last,now))!==JSON.stringify(preview))
    throw new BreakChanged();
  const updated={...row,records:row.weekly?{...row.records}:row.records};
  const restored:Slot[]=[];
  for(const slot of preview.slots){
    const pause=paused.includes(slot.date);
    if(pause===!!slot.paused) continue;
    if(!pause) restored.push(slot);
    const flags=pause?{activityBreak:true,planned:instant,skippedAt:instant}:
      {activityBreak:undefined,planned:undefined,skippedAt:undefined};
    if(!updated.weekly){Object.assign(updated,flags);continue;}
    const records=updated.records!;
    const record=records[slot.date];
    const original=sessions({...row,records:undefined},weekOf(slot.date)).find(s=>s.date===slot.date);
    if(!pause && !record.originalAt && !record.memory && original?.time===slot.time && original.duration===slot.duration)
      delete records[slot.date];
    else records[slot.date]={...record,time:slot.time,duration:slot.duration,...flags};
  }
  // Another goal may have occupied the released time, including after midnight.
  const periods=restored.length?readPeriods():[];
  const result=rows.map(r=>r.id===row.id?updated:r);
  for(const slot of restored){
    const start=minute(slot.time);
    for(const offset of [0,1]){
      const day=datesFrom(slot.date,offset);
      const from=start-1440*offset,end=from+slot.duration;
      if(end<=0) break;
      const blocks=reservations(result,day,undefined,undefined,{...row,...slot});
      if([...blocks,...periodsFor(periods,day).filter(p=>p.busy)].some(b=>b.start<end && b.end>from))
        throw new ResumeBlocked();
    }
  }
  return updated;
}
