import {useId} from "react";
import type {Language} from "./labels";
import "./alarm.css";

export function alertLabel(lang:Language,sound:boolean){
  return lang==="ar"?(sound?"منبّه صوتي":"إشعار عادي"):(sound?"Sound alarm":"Regular notification");
}

export function AlertType({lang,sound,set}:{lang:Language;sound:boolean;set:(sound:boolean)=>void}){
  const group=useId();
  const ar=lang==="ar";
  const bridge=window.VimaAlerts;
  if(!bridge?.alarmStatus)return null;
  const enabled=bridge.status()==="on";
  const channel=enabled && sound?bridge.alarmStatus(ar):null;
  return <fieldset className="alert-type">
    <legend>{ar?"نوع التنبيه لكل الجلسات":"Alert for all sessions"}</legend>
    {[false,true].map(value=><label key={String(value)}>
      <input type="radio" name={group} checked={value===sound} onChange={()=>set(value)}/>
      {alertLabel(lang,value)}
    </label>)}
    <small>{ar?"يمكن تعديل تنبيه جلسة واحدة من تفاصيلها.":"You can change a single alert in its appointment details."}</small>
    {!enabled && <button type="button" onClick={()=>bridge.status()==="off"?bridge.enable(ar):bridge.settings()}>
      {ar?"تفعيل إشعارات أندرويد":"Enable Android notifications"}</button>}
    {channel && channel!=="ready" && <>
      <small role="status">{channel==="muted"?(ar?"صوت المنبّه مكتوم.":"Alarm sound is muted."):
        (ar?"قناة المنبّه محجوبة.":"Alarm channel is blocked.")}</small>
      <button type="button" onClick={()=>bridge.alarmSettings()}>{ar?"إعدادات صوت المنبّه":"Alarm sound settings"}</button>
    </>}
    {enabled && sound && <ScreenPermission lang={lang}/>}
    {enabled && sound && !bridge.exact() && <button type="button" onClick={()=>bridge.timing()}>
      {ar?"قد يتأخر الرنين. افتح إعدادات التوقيت الدقيق":"Alarms may be late. Open exact alarm settings"}</button>}
  </fieldset>;
}

export function ScreenPermission({lang}:{lang:Language}){
  const bridge=window.VimaAlerts;
  const ar=lang==="ar";
  if(bridge?.fullScreenAllowed?.()!==false)return null;
  return <>
    <small>{ar?"العرض فوق شاشة القفل غير مسموح. استخدم أزرار الإشعار أو غيّر الإذن.":"Full-screen alarms are off. Use the notification controls or change permission."}</small>
    <button type="button" onClick={()=>bridge.fullScreenSettings?.()}>{ar?"إعدادات شاشة المنبّه":"Alarm screen settings"}</button>
  </>;
}
