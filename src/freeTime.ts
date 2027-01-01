import type {Scheduled,Step} from "./steps";
import {datesFrom,minutes,sessions,weekOf} from "./weeks";

export type Span={start:number;end:number};
export type Period=Span & {id:string;date:string;busy:boolean;weekly:boolean};
export const periodsKey="vima.availability.v1";
export function readPeriods():Period[]{
  const rows=JSON.parse(localStorage.getItem(periodsKey)??"[]");
  if(!Array.isArray(rows) || !rows.every(p=>p && typeof p.id==="string" && typeof p.date==="string" &&
    Number.isInteger(p.start) && Number.isInteger(p.end) && p.start>=0 && p.start<p.end && p.end<=1440)) throw Error("Invalid periods");
  return rows;
}
export function applies(p:Period,date:string){
  return p.date===date || (p.weekly && p.date<=date && new Date(p.date).getUTCDay()===new Date(date).getUTCDay());
}
export function minute(time:string){
  const [h,m]=time.split(":").map(Number);
  return h*60+m;
}
export function clock(n:number){
  return String(Math.floor(n/60)%24).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
}
export function gaps(periods:Period[],occupied:Span[]=[]){
  const free:Span[]=[];
  for(const p of periods.filter(p=>!p.busy).sort((a,b)=>a.start-b.start)){
    const last=free.at(-1);
    if(last && last.end>=p.start) last.end=Math.max(p.end,last.end);
    else free.push({start:p.start,end:p.end});
  }
  return [...periods.filter(p=>p.busy),...occupied].reduce<Span[]>((list,block)=>list.flatMap(slot=>{
    if(block.end<=slot.start || block.start>=slot.end) return [slot];
    return [{start:slot.start,end:block.start},{start:block.end,end:slot.end}].filter(s=>s.start<s.end);
  }),free);
}

export const defaultMinutes=60;
export function reservations(rows:Scheduled[],day:string,exclude?:number,repeatFrom?:string,omit?:Scheduled,until?:string){
  if(repeatFrom) return weeklyBlocks(rows,day,repeatFrom,exclude,until);
  const blocks:Span[]=[];
  for(const row of rows){
    if(row.id===exclude) continue;
    for(const offset of [-1,0]){
      const date=datesFrom(day,offset);
      const slot=sessions(row,weekOf(date)).find(s=>s.date===date);
      if(!slot || slot.skippedAt || (omit?.id===row.id && omit.date===date)) continue;
      const start=minute(slot.time)+offset*1440;
      const end=start+(slot.duration??defaultMinutes);
      if(end>0) blocks.push({start:Math.max(0,start),end:Math.min(1440,end)});
    }
  }
  return blocks;
}

export class TimeTaken extends Error {
  constructor(readonly latest:Scheduled[]){super("Selected time is unavailable");}
}

export function stillFree(value:Step,dates:string[],rows:Scheduled[],exclude?:number){
  const previous=rows.find(row=>row.id===exclude);
  if(!dates.length && previous && previous.date===value.date && previous.time===value.time &&
     previous.duration===value.duration && JSON.stringify(previous.weekly)===JSON.stringify(value.weekly)) return true;
  let periods:Period[];
  try{periods=readPeriods();}catch(error){if(value.reading)throw error;return !dates.length;}
  if(!periods.length && !dates.length && !value.reading) return true;
  // Respect existing bookings even when the time is typed instead of chosen.
  const weekday=new Date(value.date).getUTCDay();
  const checks=value.weekly?value.weekly.days.map(d=>
    dates.find(date=>new Date(date).getUTCDay()===d)??datesFrom(value.date,(d-weekday+7)%7)
  ):[value.date];
  return checks.every(day=>{
    const slot=sessions({...value,id:exclude??-1},weekOf(day)).find(s=>s.date===day);
    if(!slot) return true;
    const start=minute(slot.time);
    const end=start+(slot.duration??defaultMinutes);
    const repeatFrom=value.weekly?value.date:undefined;
    const rules=periodsFor(periods,day,repeatFrom,value.weekly?.until);
    const blocks=reservations(rows,day,exclude,repeatFrom,undefined,value.weekly?.until);
    if(!dates.includes(day)){
      return ![...blocks,...rules.filter(p=>p.busy)].some(b=>b.start<end && b.end>start);
    }
    return gaps(rules,blocks).some(g=>g.start<=start && end<=g.end);
  });
}

// A repeating choice must fit every occurrence. Project weekly rules and individual
// appointments onto this weekday, including spillover from the previous evening.
function weeklyBlocks(rows:Scheduled[],day:string,from:string,exclude?:number,until?:string){
  const blocks:Span[]=[];
  const weekday=new Date(day).getUTCDay();
  function add(time:string,length:number,d:number){
    const start=minute(time)+(weekday===d?0:-1440);
    if((d===weekday || (d+1)%7===weekday) && start+length>0)
      blocks.push({start:Math.max(0,start),end:Math.min(1440,start+length)});
  }
  for(const row of rows){
    if(row.id===exclude) continue;
    if(row.weekly){
      for(const d of row.weekly.days){
        if(row.weekly.until || until){
          const spill=d===weekday?0:1;
          const earliest=datesFrom(from,-spill);
          const start=row.date>earliest?row.date:earliest;
          const first=datesFrom(start,(d-new Date(start).getUTCDay()+7)%7);
          if((row.weekly.until && first>row.weekly.until) || (until && datesFrom(first,spill)>until))continue;
        }
        const special=row.weekly.exceptions[d];
        add(special?.time??row.time,minutes(special?.minutes??row.weekly.minutes),d);
      }
    }
    const records=row.weekly?row.records??{}:{[row.date]:row};
    for(const [date,slot] of Object.entries(records)){
      const d=new Date(date).getUTCDay();
      if(until && datesFrom(date,d===weekday?0:1)>until)continue;
      if(!slot.skippedAt && (date>=from || (d!==weekday && datesFrom(date,1)===from)))
        add(slot.time,slot.duration??defaultMinutes,d);
    }
  }
  return blocks;
}

export function periodsFor(periods:Period[],day:string,repeatFrom?:string,until?:string){
  return periods.filter(p=>applies(p,day) || (p.busy && repeatFrom && (!until || p.date<=until) && p.date>=repeatFrom &&
    new Date(p.date).getUTCDay()===new Date(day).getUTCDay()));
}
