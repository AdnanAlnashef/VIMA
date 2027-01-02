import type { Scheduled } from "./steps";

export type Slot={time:string;minutes:string};
export type Weekly={until?:string;days:number[];minutes:string;exceptions:Partial<Record<number,Slot>>};

export function minutes(input:string){
  const n=input.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
  return /^\d+$/.test(n) && Number(n)<=1440 ? Number(n) : 0;
}

export function datesFrom(start:string,offset:number){
  const date=new Date(start+"T12:00Z");
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
}
export function weekOf(date:string){
  return datesFrom(date,-new Date(date+"T12:00Z").getUTCDay());
}

export function sessions(row:Scheduled,week:string):Scheduled[]{
  const pattern=row.weekly;
  if(!pattern) return [row];
  const list:Scheduled[]=[];
  for(let day=0;day<7;day++){
    const date=datesFrom(week,day);
    const record=row.records?.[date];
    if(record) list.push({...row,date,...record});
    else if(!row.moved?.[date] && date>=row.date && (!pattern.until || date<=pattern.until) && pattern.days.includes(day)){
      const override=pattern.exceptions[day];
      list.push({...row,date,time:override?.time ?? row.time,duration:minutes(override?.minutes ?? pattern.minutes)});
    }
  }
  const plan=row.reading?.plan;
  if(row.reading){
    for(const slot of list){
      const recorded=row.records?.[slot.date]?.bookAction;
      if(recorded){slot.action=recorded;continue;}
      if(!plan || slot.date+"T"+slot.time<=plan.from)continue;
      const index=plan.dates.findIndex(d=>d>=slot.date);
      const book=index<0?plan.dates.length-1:index;
      slot.action=row.reading.titles[book]??plan.placeholder+" "+(book+1);
    }
  }
  return list;
}

export function nextSession(row:Scheduled,today:string){
  if(!row.weekly) return row;
  const first=Object.keys(row.records??{}).reduce((min,date)=>date<min?date:min,row.date);
  const start=weekOf(today<first?first:today);
  let week=start;
  const until=row.weekly.until;
  while(true){
    if(until && week>until){
      const recorded=Object.keys(row.records??{}).sort().find(d=>d>=today && !row.records![d].completedAt && !row.records![d].skippedAt);
      if(recorded)return sessions(row,weekOf(recorded)).find(s=>s.date===recorded)!;
      return sessions(row,weekOf(until)).at(-1)??sessions(row,weekOf(datesFrom(until,-7))).at(-1)??row;
    }
    const next=sessions(row,week).find(s=>s.date>=today && !s.completedAt && !s.skippedAt);
    if(next || !row.weekly.days.length) return next ?? row;
    week=datesFrom(week,7);
  }
}

export function stepKey(row:Scheduled){
  return row.weekly ? row.id+"-"+row.date : String(row.id);
}

export function history(rows:Scheduled[]){
  return rows.flatMap(row=>{
    if(!row.weekly) return [row];
    // Include pending sessions in every represented week, once per date.
    const weeks=new Set(Object.keys(row.records ?? {}).map(weekOf));
    return Array.from(weeks).flatMap(week=>sessions(row,week));
  });
}

export type WeekError="week-days"|"week-minutes"|`week-time-${number}`|`week-minutes-${number}`;
export function weekError(pattern?:Weekly):WeekError|undefined{
  if(!pattern) return;
  if(!pattern.days.length) return "week-days";
  if(!minutes(pattern.minutes)) return "week-minutes";
  for(const day of pattern.days){
    const slot=pattern.exceptions[day];
    if(!slot) continue;
    if(!slot.time) return `week-time-${day}`;
    if(!minutes(slot.minutes)) return `week-minutes-${day}`;
  }
}

export function stepActionId(row:Scheduled){
  return "step-action-"+stepKey(row);
}

export function hasRecords(row?:Scheduled){
  return !!(row?.originalAt || row?.completedAt || row?.skippedAt || row?.memory || Object.keys(row?.records ?? {}).length);
}

// Include unanswered weeks and retained dates from earlier schedules exactly once.
export function dueSteps(rows:Scheduled[],now:string,includeBreaks=false){
  const today=now.slice(0,10);
  const due:Scheduled[]=[];
  for(const row of rows){
    const cutoff=row.archivedAt && row.archivedAt<now?row.archivedAt:now;
    if(!row.weekly){
      if(row.date+"T"+row.time<=cutoff) due.push(row);
      continue;
    }
    const weeks=new Set(Object.keys(row.records??{}).filter(d=>d<=today).map(weekOf));
    for(let week=weekOf(row.date);week<=cutoff.slice(0,10);week=datesFrom(week,7)) weeks.add(week);
    for(const week of weeks){
      for(const slot of sessions(row,week)) if(slot.date+"T"+slot.time<=cutoff) due.push(slot);
    }
  }
  return due.filter(s=>includeBreaks || !s.planned || !s.skippedAt).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
}
