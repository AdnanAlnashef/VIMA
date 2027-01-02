import {latinDigits} from "./digits";
import type {Scheduled} from "./steps";
import {localMinuteOf} from "./steps";
import {defaultMinutes} from "./freeTime";
import {datesFrom,sessions,weekOf} from "./weeks";

export function appointments(rows:Scheduled[],first:string){
  const last=datesFrom(first,6);
  const week=weekOf(first);
  return rows.flatMap(row=>{
    const candidates=sessions(row,week);
    if(row.weekly && weekOf(last)!==week)candidates.push(...sessions(row,weekOf(last)));
    return candidates.filter(s=>s.date>=first && s.date<=last && !s.completedAt && !s.skippedAt);
  }).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}

// Reuse a random event identity on this device. No local row IDs or titles
// are written into the UID, and separate weekly occurrences are independent.
function identity(slot:Scheduled){
  const key="vima.ics.uid."+slot.id+"."+slot.date;
  try{
    const previous=localStorage.getItem(key);
    if(previous && /^[0-9a-f-]{36}$/i.test(previous))return previous;
    const id=crypto.randomUUID();
    localStorage.setItem(key,id);
    return id;
  }catch{return crypto.randomUUID();}
}

export function calendarEvent(slot:Scheduled,privateLabel:string,includeTitle:boolean){
  const local=slot.date+"T"+slot.time;
  const start=new Date(local);
  // A non-existent wall-clock time at the DST boundary must not be silently moved.
  if(!Number.isFinite(+start) || localMinuteOf(start.toISOString())!==local)return null;
  const end=new Date(+start+(slot.duration??defaultMinutes)*60000);
  if(+end<=+start || end.getFullYear()>9999)return null;
  const masked=slot.isPrivate && !includeTitle;
  return {start,end,uid:identity(slot),title:masked?privateLabel:slot.goal,description:masked?"":slot.action};
}
export type CalendarEvent=NonNullable<ReturnType<typeof calendarEvent>>;

const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
const escapeText=(s:string)=>latinDigits(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"")
  .replace(/[\\;,]/g,"\\$&").replace(/\r\n?|\n/g,"\\n");

// RFC 5545 §3.1 counts octets, including the space on continuation lines.
function fold(line:string){
  const encoder=new TextEncoder();
  let bytes=0,result="";
  for(const char of line){
    const size=encoder.encode(char).length;
    if(bytes+size>75){result+="\r\n ";bytes=1;}
    result+=char;
    bytes+=size;
  }
  return result;
}

export function calendarFile(events:CalendarEvent[]){
  const created=stamp(new Date());
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//VIMA//Appointments//EN","CALSCALE:GREGORIAN"];
  for(const event of events){
    lines.push("BEGIN:VEVENT","UID:"+event.uid+"@vima.invalid","DTSTAMP:"+created,
      "DTSTART:"+stamp(event.start),"DTEND:"+stamp(event.end),"SUMMARY:"+escapeText(event.title));
    if(event.description)lines.push("DESCRIPTION:"+escapeText(event.description));
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n")+"\r\n";
}
