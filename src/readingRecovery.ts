import type {Scheduled} from "./steps";
import {datesFrom,sessions,weekOf} from "./weeks";
import {applies,gaps,minute,readPeriods,reservations,type Period} from "./freeTime";

type Change={date:string;time:string;before:number;extra:number};
export type ReadingRecovery={
  id:number;date:string;skippedAt:string;hidden:boolean;title:string;minutes:number;
  end:string;pages?:number;changes:Change[];left:number;
};

function room(slot:Scheduled,rows:Scheduled[],periods:Period[]){
  const rules=periods.filter(p=>applies(p,slot.date));
  const start=minute(slot.time);
  const busy=reservations(rows,slot.date,undefined,undefined,slot);
  // Without an explicit free window, only busy periods, other appointments and midnight limit the session.
  if(!rules.some(p=>!p.busy))rules.push({id:"day",date:slot.date,start:0,end:1440,busy:false,weekly:false});
  const window=gaps(rules,busy).find(g=>g.start<=start && g.end>start);
  return window?Math.max(0,window.end-start-slot.duration!):0;
}

export function suggestRecovery(rows:Scheduled[],id:number,date:string,now:string):ReadingRecovery|undefined{
  const row=rows.find(r=>r.id===id);
  const missed=row?.records?.[date];
  if(!row?.reading || !row.weekly?.until || !missed?.skippedAt || missed.completedAt || missed.recovery ||
    missed.planned || missed.activityBreak || date+"T"+missed.time>now)return;
  const title=missed.bookAction??sessions(row,weekOf(date)).find(s=>s.date===date)?.action;
  if(!title)return;
  const {plan,titles,editions}=row.reading;
  const edition=editions?.find(e=>e.title===title);
  const pages=edition && edition.pages-edition.position;
  const index=titles.indexOf(title);
  const end=plan?.dates[index]??plan?.end??row.weekly.until;
  const changes:Change[]=[];
  const retained=Object.values(row.records??{}).reduce((sum,r)=>sum+(r.extras?.[date]??0),0);
  let left=Math.max(0,missed.duration-retained);
  const preview={id,date,skippedAt:missed.skippedAt,hidden:!!row.isPrivate,title,minutes:left,end,pages,changes,left};
  if(!left || pages===0 || edition?.finishedAt || end<now.slice(0,10))return preview;
  const periods=readPeriods();
  const candidates=[];
  for(let week=weekOf(now.slice(0,10));week<=end && candidates.length<left;week=datesFrom(week,7)){
    for(const slot of sessions(row,week)){
      if(slot.date>end || slot.date+"T"+slot.time<=now || slot.action!==title || slot.completedAt || slot.skippedAt)continue;
      const capacity=room(slot,rows,periods);
      if(capacity)candidates.push({date:slot.date,time:slot.time,before:slot.duration!,capacity,extra:0});
      if(candidates.length===left)break;
    }
  }
  // Round robin in whole minutes; the earliest available dates take the remainder.
  while(left){
    const previous=left;
    for(const slot of candidates){
      if(slot.extra<slot.capacity){slot.extra++;left--;}
      if(!left)break;
    }
    if(left===previous)break;
  }
  for(const {date,time,before,extra} of candidates)changes.push({date,time,before,extra});
  return {...preview,left};
}

// A correction must not shorten past or already resolved sessions, or remove
// extra minutes approved for a different missed date.
export function removeExtensions(row:Scheduled,source:string,now:string,only?:string){
  const records={...row.records};
  for(const [date,record] of Object.entries(records)){
    if(only && only!==date)continue;
    const extra=record.extras?.[source];
    if(!extra || record.completedAt || record.skippedAt || date+"T"+record.time<=now)continue;
    const extras={...record.extras};
    delete extras[source];
    const duration=record.duration-extra;
    const base=sessions({...row,records:undefined},weekOf(date)).find(s=>s.date===date);
    if(!Object.keys(extras).length && !record.originalAt && !record.memory &&
      base?.time===record.time && base.duration===duration)delete records[date];
    else records[date]={...record,duration,extras};
  }
  return records;
}

// A new book deadline or a title edit cannot transfer make-up time to another book.
export function reconcileExtensions(row:Scheduled,now:string){
  if(!row.reading || !row.records)return row;
  let records=row.records;
  for(const [date,record] of Object.entries(row.records)){
    if(!record.extras || record.completedAt || record.skippedAt || date+"T"+record.time<=now)continue;
    const slot=sessions(row,weekOf(date)).find(s=>s.date===date);
    for(const source of Object.keys(record.extras)){
      const missed=records[source];
      const title=missed?.bookAction;
      const index=title?row.reading.titles.indexOf(title):-1;
      const end=row.reading.plan?.dates[index]??row.reading.plan?.end??row.weekly?.until;
      if(title && slot?.action===title && end && date<=end)continue;
      records=removeExtensions({...row,records},source,now,date);
      if(missed?.recovery && !Object.values(records).some(r=>r.extras?.[source])){
        records[source]={...missed,recovery:undefined};
      }
    }
  }
  return records===row.records?row:{...row,records};
}
