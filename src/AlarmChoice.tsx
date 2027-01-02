import {useId,useState} from "react";
import type {Language} from "./labels";
import {ScreenPermission} from "./AlertType";
import {audible,setAlarm,type Scheduled} from "./steps";
import {Icon} from "./icons";
import "./alarm.css";

type Props={slot:Scheduled;now:string;lang:Language;saved:(row:Scheduled)=>void};
export function AlarmChoice({slot,now,lang,saved}:Props){
  const [busy,setBusy]=useState(false);
  const [failed,fail]=useState(false);
  const description=useId();
  const bridge=window.VimaAlerts;
  if(!bridge?.alarmStatus || slot.completedAt || slot.skippedAt || slot.date+"T"+slot.time<=now)return null;
  const ar=lang==="ar";
  const selected=audible(slot);
  const status=bridge.status();
  const regular=bridge.regularEnabled?.()!==false;
  const sound=selected && status==="on"?bridge.alarmStatus(ar):null;
  const label=ar?"منبّه صوتي لهذا الموعد":"Sound alarm for this appointment";
  async function change(){
    setBusy(true);fail(false);
    try{saved(await setAlarm(slot,!selected));}
    catch{fail(true);}
    finally{setBusy(false);}
  }
  return <section className="alarm-choice">
    <button type="button" role="switch" aria-checked={selected} aria-label={label}
      aria-describedby={description} disabled={busy} onClick={change}>
      <Icon name="bell"/>{label}<span aria-hidden="true"/>
    </button>
    <div id={description} role="status">
      {!selected && (ar?"إشعار عادي لهذا الموعد.":"Regular notification for this appointment.")}
      {selected && (ar?"الإيقاف والغفوة لهذه الجلسة فقط. يعتمد الصوت على إعدادات الهاتف ووضع عدم الإزعاج.":"Stop and snooze apply only to this session. Sound depends on phone settings and Do Not Disturb.")}
      {status!=="on" && <p>{ar?"الإشعارات متوقفة. يبقى التذكير داخل التطبيق.":"Notifications are off. In-app reminders remain available."}</p>}
      {status==="on" && !regular && <p>{ar?"الإشعارات العادية محجوبة. يبقى التذكير داخل التطبيق.":"Regular notifications are blocked. In-app reminders remain available."}</p>}
      {sound==="blocked" && !regular && <p>{ar?"قناة المنبّه محجوبة أيضًا.":"The alarm channel is also blocked."}</p>}
      {sound==="blocked" && regular && <p>{ar?"قناة المنبّه محجوبة. سيُستخدم الإشعار العادي.":"Alarm channel blocked. A regular notification will be used."}</p>}
      {sound==="muted" && <p>{ar?"الصوت مكتوم. يبقى الإشعار المرئي.":"Sound is muted. Visual notifications remain available."}</p>}
      {sound && !bridge.exact() && <p>{ar?"التوقيت تقريبي وقد يتأخر التنبيه.":"Timing is approximate. Alerts may arrive late."}</p>}
    </div>
    {selected && status==="on" && <ScreenPermission lang={lang}/>}
    {selected && status==="off" && <button onClick={()=>bridge.enable(ar)}>{ar?"السماح بالإشعارات بعد الإغلاق":"Allow notifications after closing"}</button>}
    {(status==="blocked" || (status==="on" && !regular)) && <button onClick={()=>bridge.settings()}>{ar?"إعدادات الإشعارات":"Notification settings"}</button>}
    {sound && sound!=="ready" && <button onClick={()=>bridge.alarmSettings()}>{ar?"إعدادات صوت المنبّه":"Alarm sound settings"}</button>}
    {sound && !bridge.exact() && <button onClick={()=>bridge.timing()}>{ar?"إعدادات التوقيت الدقيق":"Exact alarm settings"}</button>}
    {failed && <p role="alert">{ar?"لم يُحفظ التغيير. راجع الموعد وأعد المحاولة.":"Change not saved. Check the appointment and retry."}</p>}
  </section>;
}
