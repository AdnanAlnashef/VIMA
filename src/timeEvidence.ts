import type {Scheduled} from "./steps";
import {gaps,minute,periodsFor,readPeriods,reservations,type Span} from "./freeTime";
import {datesFrom} from "./weeks";

export type Path="scope"|"deadline"|"release";
export type Request={first:string;last:string;needed:number};
export type Evidence=Request & {capacity:number;available:number;booked:number};
export type LinkedGoal={id:string;parent:number;path:Path;title:string;reason:Evidence;createdAt:string;doneAt?:string};

export function hoursInMinutes(input:string){
  const value=input.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/[٫,]/,".");
  if(!/^\d+(\.\d{1,2})?$/.test(value)) return 0;
  const n=Math.round(Number(value)*60);
  return Number.isSafeInteger(n)?n:0;
}
const total=(spans:Span[])=>spans.reduce((sum,s)=>sum+s.end-s.start,0);

// No recorded hours is unknown. A fully booked window is a known zero.
export function compareTime(request:Request,rows:Scheduled[],now:string){
  const {first,last,needed}=request;
  if(!needed) return "hours" as const;
  if(first.length!==10 || last.length!==10 || first<now.slice(0,10) || last<first ||
    last>="9998-12-31" || last>datesFrom(first,365)) return "range" as const;
  const periods=readPeriods();
  let capacity=0,available=0,booked=0;
  for(let day=first;day<=last;day=datesFrom(day,1)){
    const rules=periodsFor(periods,day);
    const free=rules.filter(p=>!p.busy);
    if(!free.length) return "missing" as const;
    const past=day===now.slice(0,10)?[{start:0,end:minute(now.slice(11))}]:[];
    const remaining=total(gaps(rules,[...past,...reservations(rows,day)]));
    capacity+=total(gaps(free,past));
    available+=remaining;
    booked+=total(gaps(rules,past))-remaining;
  }
  return {...request,capacity,available,booked};
}

export class EvidenceChanged extends Error {}
export class AlreadyLinked extends Error {}
