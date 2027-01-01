import type {Scheduled} from "./steps";
import {signature} from "./clashes";
import {defaultMinutes,gaps,minute,periodsFor,reservations,type Period} from "./freeTime";
import {sessions,weekOf} from "./weeks";
import {studyPlan} from "./study";

export type StudyEffect={exam:number;before:string;originalAt?:string;hadRecord:boolean;expected:string};
type Difference={id:number;source:string;label:string;from:string;to?:string;restore:boolean;skipped?:boolean;duration:number};
export type Revision={exam:number;source:string;changes:Difference[]};

const at=(s:Scheduled)=>s.date+"T"+s.time;
const length=(s:Scheduled)=>s.duration??defaultMinutes;
export function effectKey(s:Scheduled){
  return JSON.stringify([signature(s),s.planned,s.activityBreak,s.reminders?.[s.date],s.alarms?.[s.date]]);
}

// Rebuild just the occurrence overridden by the study plan, retaining later
// unrelated exceptions on the same weekly activity.
function restore(row:Scheduled,date:string,effect:StudyEffect):Scheduled{
  const studyEffects={...row.studyEffects};
  delete studyEffects[date];
  const timing={time:effect.before,originalAt:effect.originalAt,skippedAt:undefined,planned:undefined};
  if(!row.weekly)return {...row,...timing,studyEffects};
  const records={...row.records};
  if(effect.hadRecord)records[date]={...records[date],...timing};
  else delete records[date];
  return {...row,records,studyEffects};
}

function move(row:Scheduled,target:string):Scheduled{
  const [date,time]=target.split("T");
  const alarms={...row.alarms};
  if(alarms[row.date]){delete alarms[row.date];alarms[date]=true;}
  return {...row,date,time,alarms,reminders:undefined,originalAt:row.originalAt??at(row)};
}

// Work on a private copy. Only a second identical calculation inside the write
// transaction can commit these rows.
export function revise(id:number,rows:Scheduled[],periods:Period[],now:string,instant:string){
  const exam=rows.find(s=>s.id===id);
  if(!exam?.university || !exam.reviewFrom || exam.isPrivate || exam.completedAt || exam.skippedAt || at(exam)<=now)return;
  const margin=exam.studySettings?.margin??0;
  const cutoff=+new Date(at(exam))-margin*60000;
  const source=signature(exam);
  const revision:Revision={exam:id,source,changes:[]};
  const updates=new Map<number,Scheduled>();
  const work=()=>rows.map(r=>updates.get(r.id)??r);
  const preparation=rows.filter(s=>s.studyFor===id && !s.weekly && !s.isPrivate && !s.completedAt &&
    !s.skippedAt && at(s)>now).sort((a,b)=>at(a).localeCompare(at(b)));
  const displaced=preparation.filter(s=>+new Date(at(s))+length(s)*60000>cutoff);
  for(const s of displaced)updates.set(s.id,{...s,skippedAt:instant,planned:instant,studyPaused:instant});
  function replacement(s:Scheduled,calendar:Scheduled[]){
    const rules=periods.slice();
    if(exam?.studySettings?.daily!==false){
      for(const row of calendar)if(row.studyFor===id && !row.skippedAt)
        rules.push({id:"reserved",date:row.date,start:0,end:1440,weekly:false,busy:true});
    }
    const available=calendar.map(r=>r.studyFor===id?{...r,studyFor:undefined}:r);
    const plan=studyPlan({id,source,margin,days:1,total:0,duration:length(s),allowChanges:false,action:s.action},
      available,rules,now);
    const slot=plan?.days[0]?.slots[0];
    return slot && move(s,slot.date+"T"+slot.time);
  }
  function record(s:Scheduled,next:Scheduled|undefined,restore:boolean){
    revision.changes.push({id:s.id,source:effectKey(s),label:s.goal+" · "+s.action,from:at(s),to:next && at(next),
      restore,skipped:!!s.skippedAt,duration:length(s)});
  }
  for(const s of displaced){
    const next=replacement(s,work());
    if(next)updates.set(s.id,next);
    record(s,next,false);
  }
  for(const activity of rows){
    if(activity.isPrivate || activity.university)continue;
    for(const [date,effect] of Object.entries(activity.studyEffects??{})){
      if(effect.exam!==id || date+"T"+effect.before<=now)continue;
      const row=updates.get(activity.id)??activity;
      const slot=sessions(row,weekOf(date)).find(s=>s.date===date);
      if(!slot || slot.completedAt || at(slot)<=now || effectKey(slot)!==effect.expected)continue;
      const restored=restore(row,date,effect);
      const original=sessions(restored,weekOf(date)).find(s=>s.date===date);
      if(!original || original.time!==effect.before || length(original)!==length(slot))continue;
      const start=minute(original.time),end=start+length(original);
      const calendar=work().filter(s=>s.id!==row.id || s.weekly);
      const blockers=calendar.filter(s=>s.studyFor===id && !s.skippedAt && s.date===date &&
        minute(s.time)<end && minute(s.time)+length(s)>start);
      const movable=blockers.filter(s=>preparation.some(p=>p.id===s.id) && !updates.has(s.id));
      const remaining=calendar.filter(s=>!movable.includes(s));
      const free=gaps(periodsFor(periods,date),reservations(remaining,date,undefined,undefined,slot));
      if(!free.some(g=>g.start<=start && g.end>=end))continue;
      const trial=[...remaining.filter(s=>s.id!==row.id),restored];
      const transfers:Scheduled[]=[];
      for(const s of movable){
        const next=replacement(s,trial);
        if(!next)break;
        trial.push(next);transfers.push(next);
      }
      if(transfers.length!==movable.length)continue;
      transfers.forEach((s,i)=>{updates.set(s.id,s);record(movable[i],s,false);});
      updates.set(row.id,restored);
      record(slot,original,true);
    }
  }
  // A later postponement may make a previously displaced session possible again.
  // Never revive a manual skip or another plan's exception.
  for(const s of rows){
    if(s.studyFor!==id || !s.studyPaused || s.studyPaused!==s.skippedAt || s.studyPaused!==s.planned ||
      s.completedAt || s.isPrivate || s.weekly || at(s)<=now)continue;
    const next=replacement({...s,studyPaused:undefined,skippedAt:undefined,planned:undefined},work());
    if(!next)continue;
    updates.set(s.id,next);
    record(s,next,true);
  }
  updates.set(id,{...exam,reviewFrom:undefined});
  return {revision,updates};
}