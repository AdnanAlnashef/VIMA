import type {Scheduled} from "./steps";
import {datesFrom,sessions,weekOf} from "./weeks";

export type BookPlan={dates:string[];end:string;pace?:number;from:string;placeholder:string};
type Slot={date:string;time:string;minutes:number};
export type Window={slots:Slot[];elapsed:string[];first:string;end:string;source:string;remaining:(number|undefined)[]};

export function readingWindow(row:Scheduled,now:string,end:string):Window|undefined{
  const reading=row.reading;
  const first=row.date>now.slice(0,10)?row.date:now.slice(0,10);
  const elapsed=reading?.plan?.dates.filter(date=>date<first)??[];
  if(!reading || !row.weekly?.until || end<first || end>row.weekly.until ||
    reading.target===elapsed.length || reading.target-elapsed.length>1+(Date.parse(end)-Date.parse(first))/86400000)return;
  const slots:Slot[]=[];
  for(let week=weekOf(first);week<=end;week=datesFrom(week,7)){
    for(const slot of sessions(row,week)){
      if(slot.date<first || slot.date>end || slot.date+"T"+slot.time<=now || slot.completedAt || slot.skippedAt)continue;
      slots.push({date:slot.date,time:slot.time,minutes:slot.duration!});
    }
  }
  const remaining=Array.from({length:reading.target-elapsed.length},(_,i)=>{
    const edition=reading.editions?.find(e=>e.title===reading.titles[i+elapsed.length]);
    return edition && edition.pages-edition.position;
  });
  const source=JSON.stringify([row.id,!!row.isPrivate,row.date,row.weekly,reading,first,end,slots]);
  return {slots,first,end,source,remaining,elapsed};
}

export function validDates(window:Window,dates:string[]){
  return dates.length===window.remaining.length && dates.every((d,i)=>
    d>=window.first && d<=window.end && (!i || d>dates[i-1]));
}

function required(pages?:number,pace?:number){
  return pages!==undefined && pace?Math.ceil(pages*60/pace):undefined;
}

// Work backwards to keep room for later books, then spend complete sessions
// in order. Unknown lengths share the spare sessions, including any remainder.
export function suggestDates(window:Window,pace?:number){
  const {slots,remaining}=window;
  if(slots.length<remaining.length)return;
  const needs=remaining.map(p=>required(p,pace));
  const latest:number[]=[];
  let cursor=slots.length;
  for(let i=needs.length-1;i>=0;i--){
    let needed=needs[i]??0;
    do{needed-=slots[--cursor].minutes;}while(needed>0 && cursor>i);
    latest[i]=cursor;
  }
  let unknown=needs.filter(n=>n===undefined).length;
  cursor=0;
  return needs.map((need,i)=>{
    const stop=i===needs.length-1?slots.length:latest[i+1];
    if(need===undefined){
      const available=latest[i]-cursor;
      cursor+=Math.min(stop-cursor,1+Math.ceil(available/unknown--));
    }else{
      do{need-=slots[cursor++].minutes;}while(need>0 && cursor<stop);
    }
    return slots[cursor-1].date;
  });
}

export function allocations(window:Window,dates:string[],pace?:number){
  let cursor=0;
  return dates.map((date,i)=>{
    const start=cursor;
    let minutes=0;
    while(cursor<window.slots.length && window.slots[cursor].date<=date){
      minutes+=window.slots[cursor++].minutes;
    }
    const pages=window.remaining[i];
    return {count:cursor-start,minutes,pages,needed:required(pages,pace)};
  });
}