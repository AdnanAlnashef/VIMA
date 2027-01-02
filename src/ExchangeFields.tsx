import {DateInput} from "./DateInput";
import {useId} from "react";
import {currencyOptions} from "./money";
import {cleanFunding,fundingError,type Funding} from "./funding";
import {displayMoney,equivalent,exchangeError,precision,rateText} from "./exchange";
import {numericDate,type Language} from "./labels";
import type {Scheduled} from "./steps";
import "./exchange.css";

type Item={lang:Language;value:Funding;currency:string;base:string};
function rounding(base:string,lang:Language){
  const places=precision(base);
  return lang==="ar"?
    `عدد المنازل العشرية لعملة ${base} هو ${places}. نقرّب كل تكلفة قبل الجمع، والنصف إلى الأعلى. نحذف الأصفار العشرية النهائية عند العرض.`:
    `Each cost is rounded to ${places} decimal places in ${base} before addition. Ties round up. Trailing decimal zeros are hidden.`;
}
export function Equivalent({lang,value,currency,base}:Item){
  if(!base || currency===base)return null;
  const result=equivalent(value,currency,base);
  const ar=lang==="ar";
  return <div className="equivalent">
    {result===undefined?(ar?"المجموع غير مكتمل. أضف سعرًا مؤرّخًا من تعديل الخطوة.":"Incomplete total. Edit the step to add a dated rate."):
      <>
        <strong>{ar?"التكلفة المكافئة":"Equivalent cost"} · <bdi dir="ltr">{displayMoney(result,base,lang)}</bdi></strong>
        <bdi dir="ltr">1 {currency} = {rateText(value.exchange!.rate)} {base}</bdi>
        <small>{ar?"سعر يدوي":"Manual rate"} · <bdi>{numericDate(value.exchange!.date)}</bdi></small>
      </>}
  </div>;
}

export function ExchangeFields(props:Item & {locked:boolean;error?:string;change:(v:Funding,currency?:string)=>void}){
  const {lang,value,currency,base,locked,error,change}=props;
  const id=useId(),ar=lang==="ar";
  const quote=value.exchange?.base===base?value.exchange:{base,rate:"",date:""};
  const preview={...value,exchange:quote};
  return <>
    {!locked && !value.cost && !value.previous && !value.extra && !quote.rate && !quote.date && <><label htmlFor={id}>{ar?"عملة الهدف":"Goal currency"}</label>
      <select id={id} value={currency}
        onChange={e=>change({...value,exchange:e.target.value===base?undefined:{base,rate:"",date:""}},e.target.value)}>
        {currencyOptions(lang).map(o=><option key={o.code} value={o.code}>{o.label}</option>)}
      </select></>}
    {base && currency!==base && <div className="exchange-fields">
      <small>{ar?"أدخل قيمة وحدة واحدة يدويًا أو اترك الحقلين فارغين لإكمال السعر لاحقًا.":"Enter the value of one unit manually, or leave both fields empty to add a rate later."}</small>
      <strong dir="ltr">1 {currency} = ? {base}</strong>
      <label htmlFor={id+"rate"}>{ar?"سعر الصرف":"Exchange rate"}</label>
      <input id={id+"rate"} name="rate" dir="ltr" inputMode="decimal" autoComplete="off"
        aria-invalid={error==="rate"} aria-describedby={error==="rate"?id+"rate-error":undefined}
        value={quote.rate} onChange={e=>change({...value,exchange:{...quote,rate:e.target.value}})}/>
      {error==="rate" && <p role="alert" id={id+"rate-error"}>{ar?"أدخل سعرًا موجبًا حتى 15 خانة و12 منزلة عشرية.":"Use a positive rate with up to 15 digits and 12 decimals."}</p>}
      <label htmlFor={id+"date"}>{ar?"تاريخ السعر":"Rate date"}</label>
      <DateInput id={id+"date"} type="date" name="rateDate" max="9999-12-31" value={quote.date}
        aria-invalid={error==="rateDate"} aria-describedby={error==="rateDate"?id+"date-error":undefined}
        onChange={e=>change({...value,exchange:{...quote,date:e.target.value}})}/>
      {error==="rateDate" && <p role="alert" id={id+"date-error"}>{ar?"حدّد تاريخ السعر.":"Choose the rate date."}</p>}
      <small>{ar?"دقة العرض المعتادة":"Standard precision"} · {currency} ({precision(currency)}) · {base} ({precision(base)})</small>
      <small>{rounding(base,lang)}</small>
      {!fundingError(preview) && !exchangeError(quote) && quote.date && <Equivalent {...props} value={cleanFunding(preview)}/>}
    </div>}
  </>;
}

export function CostTotal({rows,lang,base,privateView=false}:{rows:Scheduled[];lang:Language;base:string;privateView?:boolean}){
  const goals=rows.filter(row=>row.goalCurrency);
  if(!base || !goals.some(row=>row.funding))return null;
  const ar=lang==="ar";
  const costs=goals.map(row=>row.funding && equivalent(row.funding,row.goalCurrency!,base));
  const missing=costs.some(c=>c===undefined);
  const hasCost=costs.some(c=>c!==undefined);
  const sum=costs.reduce<bigint>((total,c)=>total+(c??0n),0n);
  return <section className="exchange-total">
    <strong>{privateView?(ar?"تكاليف هذا الحلم":"Costs in this dream"):(ar?"مجموع تكاليف الأهداف العامة":"Total public goal costs")}{hasCost && <> · <bdi dir="ltr">{displayMoney(sum,base,lang)}</bdi></>}</strong>
    {missing && <p>{ar?"المجموع غير مكتمل. استُبعدت الأهداف التي ينقصها سعر مؤرّخ أو تكلفة.":"Incomplete total. Goals missing a dated rate or cost are excluded."}</p>}
    <details><summary>{ar?"كيف حُسبت؟":"How was this calculated?"}</summary>
      <p>{ar?"نجمع تكلفة كل هدف مرة واحدة قبل طرح المدّخرات. نستخدم التكلفة الأصلية حتى 4 منازل والسعر اليدوي حتى 12 منزلة.":"Each goal cost counts once before savings. We use up to 4 decimals for original amounts and 12 for manual rates."}</p>
      <p>{rounding(base,lang)}</p>
      <small>{ar?"المنازل العشرية المعتادة لكل عملة":"Standard decimal places per currency"}</small>
      <p dir="ltr">{[...new Set([base,...goals.map(row=>row.goalCurrency!)])].map(code=>code+" ("+precision(code)+")").join(" · ")}</p>
      <ul>{goals.map((row,i)=><li key={row.id}>
        <bdi>{row.goal}</bdi><br/>
        {costs[i]===undefined?(row.funding?<><bdi dir="ltr">{row.funding.cost} {row.goalCurrency}</bdi>{ar?" · ينقصه سعر":" · Missing rate"}</>:(ar?"تنقصه التكلفة":"Missing cost")):
          <bdi dir="ltr">{row.funding!.cost} {row.goalCurrency}{row.goalCurrency!==base && <> × {rateText(row.funding!.exchange!.rate)}</>} = {displayMoney(costs[i],base,lang)}{row.goalCurrency!==base && <> · {numericDate(row.funding!.exchange!.date)}</>}</bdi>}
      </li>)}</ul>
    </details>
  </section>;
}
