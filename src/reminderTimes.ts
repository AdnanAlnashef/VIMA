import type {Scheduled} from "./steps";
import {sessions,weekOf} from "./weeks";

export type AlertState={time:string;until?:string;wake?:number;revision:string};
export type Reminder={slot:Scheduled;at:string};

export function occurrence(row:Scheduled,date:string){
  return sessions(row,weekOf(date)).find(s=>s.date===date);
}

export function reminderList(rows:Scheduled[],now:string,epoch:number){
  const today=now.slice(0,10);
  const items:Reminder[]=[];
  for(const row of rows){
    const dates=new Set([today]);
    // A snooze can cross midnight without becoming tomorrow's occurrence.
    for(const [date,state] of Object.entries(row.reminders??{})){
      if(state.until?.slice(0,10)===today) dates.add(date);
    }
    for(const date of dates){
      const slot=occurrence(row,date);
      if(!slot || slot.skippedAt || slot.completedAt) continue;
      const state=row.reminders?.[date];
      const at=state?.time===slot.time?state.until:date+"T"+slot.time;
      const due=state?.time===slot.time?state.wake!==undefined && state.wake<=epoch:!!at && at<=now;
      if(at && at.slice(0,10)===today && due) items.push({slot,at});
    }
  }
  return items.sort((a,b)=>a.at.localeCompare(b.at));
}

export function sameReminder(current:Scheduled,shown:Scheduled){
  return current.id===shown.id && current.date===shown.date && current.time===shown.time &&
    current.university===shown.university && (current.university!==undefined || current.action===shown.action) &&
    current.goal===shown.goal && current.duration===shown.duration &&
    !!current.isPrivate===!!shown.isPrivate && current.skippedAt===shown.skippedAt &&
    current.completedAt===shown.completedAt &&
    current.reminders?.[shown.date]?.revision===shown.reminders?.[shown.date]?.revision;
}
