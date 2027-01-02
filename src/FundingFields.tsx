import {DateInput} from "./DateInput";
import {ExchangeFields} from "./ExchangeFields";
import {useId,useEffect,useRef} from "react";
import {dayLabel,locales,type Language} from "./labels";
import {needsSource,cleanFunding,emptyFunding,fundingError,totals,type Funding,type FundingError} from "./funding";
import "./funding.css";

const copy={
  ar:{title:"تمويل الهدف",cost:"تكلفة الهدف",previous:"الرصيد السابق",source:"اسم الرصيد",
    extra:"مجموع ما ادّخرته لاحقًا",priority:"الأولوية",high:"عالية",normal:"متوسطة",low:"منخفضة",
    deadline:"أجل التمويل (اختياري)",none:"دون أجل",saved:"جمعت",left:"المتبقي",
    sourceHint:"سمِّ الرصيد المخصّص لهذا الهدف وحده، مثل ظرف السفر. اترك الرصيد فارغًا إن لم يكن لديك مدّخرات سابقة.",
    extraHint:"أدخل مجموع الإضافات منذ البداية دون الرصيد السابق. يحلّ الرقم الجديد محلّ القديم.",
    full:"اكتمل التمويل. لم يُسجّل شراء.",invalid:"أدخل مبلغًا غير سالب حتى 4 منازل عشرية.",
    positive:"أدخل تكلفة أكبر من صفر.",name:"اكتب اسمًا مميّزًا لهذا الرصيد."},
  en:{title:"Goal funding",cost:"Goal cost",previous:"Opening balance",source:"Balance name",
    extra:"Total saved since then",priority:"Priority",high:"High",normal:"Medium",low:"Low",
    deadline:"Funding deadline (optional)",none:"No deadline",saved:"Saved",left:"Remaining",
    sourceHint:"Name a balance reserved for this goal alone, such as a travel envelope. Leave the amount blank if you have no prior savings.",
    extraHint:"Enter all additions excluding the opening balance. The new total replaces the old one.",
    full:"Fully funded. No purchase recorded.",invalid:"Enter zero or more with up to 4 decimal places.",
    positive:"Enter a cost greater than zero.",name:"Give this balance a unique name."}
};

export function FundingSummary({value,currency,lang}:{value:Funding;currency:string;lang:Language}){
  const t=copy[lang],{cost,saved,remaining}=totals(value);
  function format(n:bigint){
    const whole=(n/10000n).toLocaleString(locales[lang]);
    const fraction=Number(n%10000n)/10000;
    return whole+fraction.toLocaleString(locales[lang],{maximumFractionDigits:4}).slice(1)+" "+currency;
  }
  return <div className="funding-summary">
    <strong>{t.left} · <bdi dir="ltr">{format(remaining)}</bdi></strong>
    <span>{t.cost} · <bdi dir="ltr">{format(cost)}</bdi></span>
    <span>{t.saved} · <bdi dir="ltr">{format(saved)}</bdi></span>
    <small>{t.priority} · {t[value.priority]} · {value.deadline?dayLabel(value.deadline,lang):t.none}</small>
    {remaining===0n && <strong>{t.full}</strong>}
  </div>;
}

type Props={lang:Language;value?:Funding;currency:string;error:FundingError;base:string;locked:boolean;existing:boolean;change:(next?:Funding,currency?:string)=>void};
export function FundingFields({lang,value,currency,base,locked,error,existing,change}:Props){
  const id=useId(),t=copy[lang];
  const source=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(error==="allocated")source.current?.focus();},[error]);
  if(!value)return <button type="button" className="dream-toggle money-toggle" disabled={!currency}
    onClick={()=>change(emptyFunding)}>{t.title}</button>;
  const draft=value;
  function input(key:"cost"|"previous"|"source"|"extra"){
    const name=id+key;
    const invalid=error===key || (key==="source" && error==="allocated");
    const hint=key==="previous"?t.sourceHint:key==="extra"?t.extraHint:undefined;
    return <div>
      <label htmlFor={name}>{t[key]}</label>
      <input ref={key==="source"?source:undefined} id={name} name={key} dir={key==="source"?"auto":"ltr"} autoComplete="off"
        inputMode={key==="source"?"text":"decimal"} required={key==="cost" || key==="source"}
        aria-invalid={invalid || (key==="cost" && error==="fundingCurrency")}
        aria-describedby={key==="cost" && error==="fundingCurrency"?id+"-currency":invalid?name+"-error":hint?name+"-hint":undefined}
        value={draft[key]} onChange={e=>change({...draft,[key]:e.target.value})}/>
      {invalid && <p role="alert" id={name+"-error"}>{error==="allocated"?(lang==="ar"?"هذا الرصيد مخصّص لهدف آخر. استخدم رصيدًا مستقلًا.":"This balance is already allocated. Use a separate balance."):key==="cost"?t.positive:key==="source"?t.name:t.invalid}</p>}
      {hint && <small id={name+"-hint"}>{hint}</small>}
    </div>;
  }
  return <section className="money funding">
    <strong>{t.title} · <bdi>{currency}</bdi></strong>
    <ExchangeFields lang={lang} value={value} base={base} currency={currency} locked={locked} error={error} change={change}/>
    {error==="fundingCurrency" && <p role="alert" id={id+"-currency"}>
      {lang==="ar"?"أعد اختيار عملة المسودة أو ألغِ إعداد التمويل لإدخال مبالغ جديدة.":"Restore the draft currency or cancel funding setup to enter new amounts."} <bdi>{currency}</bdi>
    </p>}
    {input("cost")}{input("previous")}
    {needsSource(value.previous) && input("source")}
    {input("extra")}
    <label htmlFor={id+"priority"}>{t.priority}</label>
    <select id={id+"priority"} value={value.priority} onChange={e=>change({...value,priority:e.target.value as Funding["priority"]})}>
      {(["high","normal","low"] as const).map(p=><option key={p} value={p}>{t[p]}</option>)}
    </select>
    <label htmlFor={id+"date"}>{t.deadline}</label>
    <DateInput type="date" id={id+"date"} value={value.deadline} onChange={e=>change({...value,deadline:e.target.value})}/>
    {!fundingError(value) && <FundingSummary value={cleanFunding(value)} lang={lang} currency={currency}/>}
    {!existing && <button type="button" className="dream-toggle" onClick={()=>change()}>{lang==="ar"?"إلغاء إعداد التمويل":"Cancel funding setup"}</button>}
  </section>;
}
