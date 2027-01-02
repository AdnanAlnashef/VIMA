import {currencyOptions,normalize} from "./money";
import {useId,useMemo,useState} from "react";
import type {Finance} from "./money";
import type {Language} from "./labels";
import "./money.css";

export function MoneyFields({lang,value,change,error}:{lang:Language;value:Finance;change:(value:Finance)=>void;error?:"income"|"currency"}){
  const ar=lang==="ar",id=useId();
  const [query,search]=useState("");
  const [prior,remember]=useState<Finance>();
  function select(currency:string){
    const before=value.currency?value:prior;
    if(value.currency)remember(value);
    change({...value,currency,income:currency && currency===before?.currency?before.income:""});
  }
  const options=useMemo(()=>currencyOptions(lang),[lang]);
  const matches=options.filter(option=>option.search.includes(normalize(query)));
  const invalid=error==="income";
  return <section className="money">
    <p>{ar?"تُحفظ بياناتك المالية على هذا الجهاز فقط، دون رفع تلقائي.":"Your financial data stays on this device. No automatic uploads."}</p>
    <label htmlFor={id+"-query"}>{ar?"بحث بالاسم أو الرمز":"Search by name or code"}</label>
    <input id={id+"-query"} type="search" dir="auto" autoComplete="off" placeholder={ar?"مثال · يورو أو EUR":"Euro or EUR"} value={query}
      onChange={e=>{search(e.target.value);select("");}}/>
    <label htmlFor={id+"-currency"}>{ar?"العملة الأساسية":"Base currency"}</label>
    <select id={id+"-currency"} name="currency" required value={value.currency} aria-invalid={error==="currency"}
      aria-describedby={error==="currency"?id+"-required":undefined}
      onChange={e=>{select(e.target.value);search("");}}>
      <option value="">{matches.length?(ar?"اختر العملة":"Choose currency"):(ar?"لا توجد نتائج":"No matches")}</option>
      {matches.map(o=><option key={o.code} value={o.code}>{o.label}</option>)}
    </select>
    {error==="currency" && <p role="alert" id={id+"-required"}>{ar?"اختر عملة من القائمة.":"Select a currency from the list."}</p>}
    <label htmlFor={id+"-type"}>{ar?"نوع الدخل":"Income type"}</label>
    <select id={id+"-type"} value={value.variable?"variable":"fixed"} onChange={e=>change({...value,variable:e.target.value==="variable"})}>
      <option value="fixed">{ar?"ثابت":"Fixed"}</option>
      <option value="variable">{ar?"متغيّر":"Variable"}</option>
    </select>
    <label htmlFor={id}>{ar?"الدخل الشهري":"Monthly income"}</label>
    {value.currency && <bdi className="income-unit">{value.currency}</bdi>}
    <input id={id} name="income" disabled={!value.currency} inputMode="decimal" autoComplete="off" required dir="ltr" value={value.income}
      aria-invalid={invalid} aria-describedby={invalid?id+"-error":id+"-hint"}
      onChange={e=>change({...value,income:e.target.value})}/>
    {prior && prior.currency!==value.currency && value.currency && <small>{ar?"اكتب دخلك بالعملة الجديدة. لا تحويل تلقائيًا.":"Enter your income in the new currency. No automatic conversion."}</small>}
    {value.variable && <small>{ar?"اكتب تقديرك لهذا الشهر، ويمكن تعديله لاحقًا.":"Estimate this month’s income. You can revise it later."}</small>}
    <small id={id+"-hint"}>{ar?"أدخل صفرًا إذا لم يكن لديك دخل.":"Enter zero if you have no income."}</small>
    {invalid && <p id={id+"-error"} role="alert">{ar?"أدخل من خانة إلى ١٥ خانة و٤ منازل عشرية كحد أقصى، دون إشارة أو فواصل آلاف.":"Enter 1–15 digits and up to 4 decimals, without a sign or thousands separators."}</p>}
    <small>{ar?"عند الحفظ تُستخدم هذه الإعدادات للأهداف المالية التالية.":"Saving applies these settings to future financial goals."}</small>
  </section>;
}