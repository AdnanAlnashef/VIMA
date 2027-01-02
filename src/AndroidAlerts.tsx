import {payments,dueIncome,type Wallet} from "./wallet";
import {monthAt} from "./income";
import {advancePlan} from "./advance";
import {durationLabel} from "./Weekly";
import {QuietHours,readOptions,notificationPlan} from "./QuietHours";
import {useEffect,useRef,useState} from "react";
import {audible,changeReminder,loadSteps,reviewStep,type Scheduled} from "./steps";
import {datesFrom,sessions,weekOf} from "./weeks";
import {occurrence} from "./reminderTimes";
import {Icon} from "./icons";
import type {Language} from "./labels";

type Mode="off"|"on"|"blocked";
type Action={book?:string;minutes?:number;university?:string;subject?:string;key:string;type:"done"|"later"|"dismiss"|"open";when:number;token:string;hidden:boolean};
declare global {
  interface Window {
    VimaAlerts?:{
      fullScreenAllowed?():boolean;fullScreenSettings?():void;
      regularEnabled():boolean;
      alarmStatus(ar:boolean):"ready"|"muted"|"blocked";alarmSettings():void;
      status():Mode;enable(ar:boolean):void;disable():void;settings():void;exact():boolean;timing():void;hasStartupSettings():boolean;startup():void;
      sync(payload:string):boolean;events():string;ack(token:string):void;
    }
  }
}

export function payAlerts(w:Wallet,today:string,lang:Language){
  const months=Array.from({length:12},(_,i)=>monthAt(today.slice(0,7),i));
  const pending=[...dueIncome(w,today).filter(p=>p.date<today),...months.flatMap(m=>payments(w,m).filter(p=>p.date>=today))];
  const dates=new Set<string>();
  for(const p of pending)if(!p.name)dates.add(w.defer[p.key] && w.defer[p.key]>p.date?w.defer[p.key]:p.date);
  for(const date of Object.values(w.defer))if(date>=today && Object.entries(w.defer).some(([k,v])=>v===date && k.includes(":salary:") && !w.entries.some(e=>e.key===k)))dates.add(date);
  return [...dates].filter(d=>d>=today).map(date=>({key:"wallet|"+date+"|09:00",alarm:false,advance:true,hidden:false,
    title:lang==="ar"?"هل استلمت راتبك هذا الشهر؟":"Have you received your salary this month?",
    body:lang==="ar"?"افتح المحفظة للمراجعة":"Open your wallet to review",at:Date.parse(date+"T09:00"),expires:Date.parse(datesFrom(date,1)+"T00:00")}));
}
function schedule(rows:Scheduled[],today:string,lang:Language,wallet?:Wallet){
  const counts=new Map<string,number>();
  const slots=rows.flatMap(row=>{
    const weeks=new Set<string>();
    const start=weekOf(row.date>today?row.date:today);
    for(let i=0;i<(row.weekly?14:1);i++) weeks.add(datesFrom(start,i*7));
    let tail="";
    if(row.weekly){
      for(const date of Object.keys(row.moved??{}))if(date>=today)weeks.add(weekOf(date));
      for(const date of Object.keys(row.alarms??{}))if(date>=today)weeks.add(weekOf(date));
      for(const date of Object.keys(row.records??{}))if(date>=today)weeks.add(weekOf(date));
      for(const date of Object.keys(row.reminders??{}))weeks.add(weekOf(date));
      // Seed one ordinary week after the concrete window. Android advances
      // each weekday independently, skipping all explicitly planned weeks.
      if(row.soundAlarm){
        tail=datesFrom(start,14*7);
        while(weeks.has(tail))tail=datesFrom(tail,7);
        if(!row.weekly.until || tail<=row.weekly.until)weeks.add(tail);
      }
    }
    return [...weeks].flatMap(week=>sessions(row,week))
      .flatMap(slot=>{
        const {date,time,isPrivate,goal,action}=slot;
        if(slot.completedAt || slot.skippedAt)return [];
        if(date>=today)counts.set(date,(counts.get(date)??0)+1);
        const state=row.reminders?.[date];
        const delayed=state?.time===time;
        const at=delayed?state.wake:Date.parse(date+"T"+time);
        if(!at || (date<today && (!delayed || (state.until??"")<today)))return [];
        const body=slot.reading && slot.duration?action+" · "+durationLabel(slot.duration,lang):action;
        const roll=tail && weekOf(date)===tail?
          {until:row.weekly?.until,except:[...weeks].filter(w=>w>tail)}:undefined;
        return [{roll,key:[slot.id,date,time].join("|"),at,alarm:audible(slot),hidden:!!isPrivate,...(isPrivate?{}:{title:goal,body,university:slot.university,
          ...(slot.reading?{book:action,minutes:slot.duration}:{})})}];
      });
  });
  return {slots:[...slots,...(wallet?payAlerts(wallet,today,lang):[]),...rows.flatMap(row=>advancePlan(row,today,lang))],counts};
}

export function useAndroidAlerts(rows:Scheduled[]|undefined,lang:Language,today:string,update:(rows:Scheduled[])=>void,wallet?:Wallet,open?:(page:"home")=>void){
  const bridge=window.VimaAlerts;
  const [options,save]=useState(readOptions);
  const [summary,showSummary]=useState("");
  const [applied,acknowledge]=useState(options);
  const [mode,setMode]=useState<Mode>("off");
  const [expanded,toggle]=useState(false);
  const [requested,request]=useState<{slot:Scheduled;token:string;advance?:boolean}>();
  const [failed,fail]=useState(false);
  const [revision,refresh]=useState(0);
  const running=useRef(false);
  const ar=lang==="ar";
  const regular=bridge?.regularEnabled?.()!==false;
  useEffect(()=>{
    if(!bridge)return;
    const signal=()=>refresh(n=>n+1);
    window.addEventListener("vima-alerts",signal);
    return ()=>window.removeEventListener("vima-alerts",signal);
  },[bridge]);
  useEffect(()=>{
    if(!rows || !bridge || running.current)return;
    const status=bridge.status();
    setMode(status);
    fail(false);
    const events:Action[]=JSON.parse(bridge.events());
    if(!events.length){
      if(status==="on" && !bridge.sync(JSON.stringify({ar,...notificationPlan(options,schedule(rows,today,lang,wallet),regular)}))){
        if(bridge.events()!=="[]")refresh(n=>n+1);
        else fail(true);
      }else acknowledge(options);
      return;
    }
    running.current=true;
    async function consume(){
      let fresh=await loadSteps();
      for(const event of events){
        const [id,date,time]=event.key.split("|");
        if(id==="wallet" && event.type==="open")open?.("home");
        if(id==="summary" && event.type==="open")showSummary(event.token);
        const row=fresh.find(r=>r.id===Number(id));
        const slot=row && occurrence(row,date);
        const matchesBook=event.book===undefined?
          !(slot?.reading && event.type==="done"):
          slot?.reading && slot.action===event.book && slot.duration===event.minutes;
        const advance=event.key.includes("|advance|");
        const matches=advance?event.type==="open" && slot?.university && slot.advance:
          slot?.isPrivate || (matchesBook && slot?.university===event.university &&
          (!slot?.university || slot.goal===event.subject));
        if(matches && slot && slot.date===date && slot.time===time && !!slot.isPrivate===event.hidden &&
           !slot.completedAt && !slot.skippedAt && slot.reminders?.[date]?.revision!==event.token){
          if(event.type==="open")request({slot,token:event.token,advance});
          else if(event.type==="done"){
            if(!slot.isPrivate)await reviewStep(slot,"done",new Date(event.when).toISOString(),true,event.when);
          }else await changeReminder(slot,event.type,undefined,event);
          fresh=await loadSteps();
        }
        bridge!.ack(event.token);
      }
      update(fresh);
      refresh(n=>n+1);
    }
    void consume().catch(()=>fail(true)).finally(()=>{running.current=false;});
  },[bridge,rows,revision,ar,today,update,regular,options,wallet,open]);
  const panel=bridge && <div className="time-allocation android-alerts">
    <button className="availability-toggle" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      <Icon name="bell"/>{ar?"إشعارات أندرويد":"Android notifications"}<Icon name="down"/>
    </button>
    {expanded && <div className="planner">
      <p>{ar?"اسمح بالإشعارات لتلقّي تذكير محلي بعد إغلاق التطبيق ودون شبكة. قد يؤخّره النظام. يمكنك التأجيل 15 دقيقة.":"Allow local reminders offline after closing the app. Android may delay them. You can snooze for 15 minutes."}</p>
      <p role="status">{mode==="blocked"?(ar?"الإشعارات محجوبة. تبقى مواعيدك في اليوم والتقويم. يمكنك السماح بها من الإعدادات.":"Notifications blocked. Your appointments stay in Today and Calendar. Allow notifications in Settings."):
        mode==="on" && regular?(ar?"الإشعارات مفعّلة":"Notifications enabled"):""}</p>
      {mode==="on" && (bridge.exact()?
        <small>{ar?"التوقيت الدقيق متاح":"Precise timing available"}</small>:
        <><small>{ar?"التوقيت تقريبي. يمكنك السماح بالمنبّهات والتذكيرات لتحسين الدقّة.":"Timing is approximate. Allow alarms and reminders for more precise timing."}</small>
          <button onClick={()=>bridge.timing()}>{ar?"إعدادات المنبّهات والتذكيرات":"Alarm and reminder settings"}</button></>)}
      {mode==="on" && bridge.hasStartupSettings() && <>
        <p>{ar?"إذا لم تصلك التذكيرات إلا عند فتح التطبيق، اسمح له بالتشغيل التلقائي في Phone Master.":"If reminders only arrive when you open the app, allow it to start automatically in Phone Master."}</p>
        <button onClick={()=>bridge.startup()}>{ar?"إعدادات التشغيل التلقائي":"Auto-start settings"}</button>
      </>}
      {mode==="on" && !regular && <p>{ar?"الإشعارات العادية محجوبة. تبقى التذكيرات داخل التطبيق.":"Regular notifications are blocked. In-app reminders remain available."}</p>}
      {(mode==="blocked" || (mode==="on" && !regular)) && <button onClick={()=>bridge.settings()}>{ar?"فتح الإعدادات":"Open settings"}</button>}
      {mode==="off"?<button onClick={()=>bridge.enable(ar)}>{ar?"تفعيل الإشعارات":"Enable notifications"}</button>:
        <button onClick={()=>bridge.disable()}>{ar?"إيقاف الإشعارات":"Disable notifications"}</button>}
    </div>}
    {failed && <button onClick={()=>refresh(n=>n+1)}>{ar?"تعذّرت مزامنة الإشعارات. أعد المحاولة":"Notification sync failed. Retry"}</button>}
  </div>;
  const quiet=bridge && <QuietHours lang={lang} options={options} save={save} failed={failed} applied={applied===options} available={mode==="on" && regular}/>;
  return {panel,requested,quiet,summary};
}
