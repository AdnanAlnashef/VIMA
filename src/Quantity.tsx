import { useId, useRef, useState } from "react";
import { copy, type Language } from "./labels";
import { stepActionId } from "./weeks";
import { Icon } from "./icons";
import { saveAmount, MeasureChanged, type Scheduled, type Measure } from "./steps";
import "./quantity.css";

const words={
  ar:{interval:"بين قيمتين",upper:"الحد الأقصى",low:"الحد الأدنى",order:"لا يمكن أن يكون الحد الأقصى أصغر من الحد الأدنى.",minimum:"على الأقل",maximum:"على الأكثر",choose:"كيف تُقاس الغاية؟",update:"تحديث الكمية",save:"حفظ الكمية",newTotal:"المجموع الجديد",saved:"حُفظت الكمية",replace:"يحلّ هذا الرقم محلّ المجموع السابق.",
    conflict:"تغيّر الهدف في نافذة أخرى. انسخ الرقم وأعد فتح التطبيق قبل التحديث.",name:"اسم القياس",unit:"الوحدة",amount:"الكمية المنجزة",required:"اكتب اسمًا لهذا الحقل.",
    invalid:"أدخل صفرًا أو عددًا موجبًا، مثل ٢٫٥.",target:"الكمية المستهدفة",targetName:"اسم المستهدف",
    positive:"أدخل عددًا أكبر من صفر، مثل ١٠.",add:"إضافة مستهدف",remove:"إزالة المستهدف",goal:"المستهدف",
    hint:"اتركها فارغة إن لم تسجّل بعد، أو اكتب ٠ لتأكيد الصفر. تبقى الخطوة مستقلة عن الكمية.",example:"مثل الأكواب",units:["قطعة","صفحة","ساعة"]},
  en:{interval:"Between",upper:"Maximum",low:"Minimum",order:"Maximum cannot be less than minimum.",minimum:"At least",maximum:"At most",choose:"Target rule",update:"Update quantity",save:"Save quantity",newTotal:"New total",saved:"Quantity saved",replace:"This replaces the previous total.",
    conflict:"This goal changed elsewhere. Copy the number and reopen the app before updating.",name:"Measure name",unit:"Unit",amount:"Completed quantity",required:"Enter a name for this field.",
    invalid:"Enter zero or a positive number, such as 2.5.",target:"Target quantity",targetName:"Target name",
    positive:"Enter a number greater than zero, such as 10.",add:"Add target",remove:"Remove target",goal:"Target",
    hint:"Leave blank if unknown or enter 0 to confirm zero. Step completion is separate.",example:"e.g. Cups",units:["pieces","pages","hours"]}
};

function decimal(input:string){
  return input.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace("٫",".").replace(/^\./,"0.");
}

export type MeasureError = `measure-${keyof Measure}`;

function isNonNegativeDecimal(input:string){
  const n=decimal(input);
  return /^\d+(\.\d+)?$/.test(n) && Number.isFinite(Number(n)) && (Number(n)>0 || !/[1-9]/.test(n));
}

export function measureError(value?:Measure):MeasureError|undefined{
  if(!value) return;
  if(!value.name.trim()) return "measure-name";
  if(!value.unit.trim()) return "measure-unit";
  if(value.amount.trim() && !isNonNegativeDecimal(value.amount)) return "measure-amount";
  if(value.target!==undefined){
    if(!value.targetName?.trim()) return "measure-targetName";
    if(!isNonNegativeDecimal(value.target) || ((value.rule??"minimum")==="minimum" && !Number(decimal(value.target)))) return "measure-target";
    if(value.rule==="interval" && (!isNonNegativeDecimal(value.upper??"") || difference(value.upper!,value.target).delta<0n)) return "measure-upper";
  }
}

function display(input:string,lang:Language){
  const digits=decimal(input).replace(/^0+(?=\d)/,"");
  return lang==="ar"?digits.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[Number(d)]).replace(".","٫"):digits;
}

// Compare at the entered decimal precision so 0.3 − 0.1 reads as 0.2.
function difference(a:string,b:string){
  const [wholeA,fractionA=""]=decimal(a).split(".");
  const [wholeB,fractionB=""]=decimal(b).split(".");
  const scale=Math.max(fractionA.length,fractionB.length);
  const delta=BigInt(wholeA+fractionA.padEnd(scale,"0"))-BigInt(wholeB+fractionB.padEnd(scale,"0"));
  const digits=String(delta<0n?-delta:delta).padStart(scale+1,"0");
  const distance=scale?(digits.slice(0,-scale)+"."+digits.slice(-scale)).replace(/\.?0+$/,""):digits;
  return {delta,distance};
}

function verdict(m:Measure,lang:Language){
  const ar=lang==="ar";
  const {delta,distance}=difference(m.amount,m.target!);
  const gap=display(distance,lang)+" "+m.unit;
  if(m.rule==="interval"){
    if(delta<0n) return (ar?"دون النطاق بمقدار ":"Below range by ")+gap;
    const high=difference(m.amount,m.upper!);
    if(high.delta>0n) return (ar?"فوق النطاق بمقدار ":"Above range by ")+display(high.distance,lang)+" "+m.unit;
    return ar?"داخل النطاق":"Within range";
  }
  if(m.rule==="maximum") return delta>0n?(ar?"تجاوزت الحد بمقدار ":"Over by ")+gap:(ar?"ضمن الحد الأقصى":"Within maximum");
  return delta<0n?(ar?"المتبقي ":"Remaining ")+gap:(ar?"بلغت الحد الأدنى":"Minimum reached");
}

function unknown(lang:Language){
  return lang==="ar"?"لم تُسجّل كمية بعد":"No quantity recorded yet";
}

function limitText(m:Measure,lang:Language){
  const first=display(m.target!,lang);
  if(m.rule!=="interval") return words[lang][m.rule??"minimum"]+" "+first;
  const last=display(m.upper!,lang);
  return lang==="ar"?"من "+first+" إلى "+last:first+" to "+last;
}

export function MeasureSummary({m,lang}:{m:Measure;lang:Language}){
  return <><bdi>{m.name}</bdi> · <bdi>{m.amount.trim()?display(m.amount,lang)+" "+m.unit:unknown(lang)}</bdi>
    {m.target && !measureError(m) && <> · {limitText(m,lang)} <bdi>{m.unit}</bdi></>}</>;
}

export function MeasureFields({lang,value,change,error}:{lang:Language;error?:string;value?:Measure;change:(m?:Measure)=>void}){
  const t=words[lang];
  const id=useId();
  const targeted=value?.target!==undefined;
  function field(key:Exclude<keyof Measure,"rule">){
    if(!value) return null;
    const numeric=key==="amount" || key==="target" || key==="upper";
    const invalid=error==="measure-"+key;
    const label=key!=="target"?t[key]:value.rule==="maximum"?t.upper:value.rule==="interval"?t.low:t.target;
    let message=numeric?t.invalid:t.required;
    if(key==="target" && (value.rule??"minimum")==="minimum") message=t.positive;
    if(key==="upper" && isNonNegativeDecimal(value.upper??"")) message=t.order;
    return <div className="measure-field">
      <label htmlFor={id+key}>{label}</label>
      <div className="field">
        <input id={id+key} name={"measure-"+key} aria-invalid={invalid} aria-describedby={invalid?id+"-error":undefined}
          dir={numeric?"ltr":"auto"} value={value[key] ?? ""} placeholder={key==="name"?t.example:undefined}
          inputMode={numeric?"decimal":"text"} onChange={e=>change({...value,[key]:e.target.value})}/>
        {numeric && value.unit.trim() && <bdi>{value.unit}</bdi>}
      </div>
      {invalid && <span id={id+"-error"} role="alert">{message}</span>}
    </div>;
  }
  return <div className="measure">
    {value && <div className="measure-body">
      {field("name")}
      {field("unit")}
      <div className="unit-choices">{t.units.map(unit=>
        <button type="button" key={unit} aria-pressed={value.unit===unit} onClick={()=>change({...value,unit})}>{unit}</button>)}</div>
      {field("amount")}
      <small>{t.hint}</small>
      <button type="button" className="measure-target" aria-expanded={targeted}
        onClick={()=>change({...value,rule:undefined,upper:undefined,target:targeted?undefined:"",targetName:targeted?undefined:t.goal})}>
        <Icon name="bullseye"/>{targeted?t.remove:t.add}
      </button>
      {targeted && <>
        <fieldset className="limits">
          <legend>{t.choose}</legend>
          <div>{(["minimum","maximum","interval"] as const).map(rule=>
            <button type="button" key={rule} aria-pressed={(value.rule??"minimum")===rule}
              onClick={()=>change({...value,rule,upper:rule==="interval"?value.upper:undefined})}>
              <Icon name={rule}/>{t[rule]}{(value.rule??"minimum")===rule && <Icon name="check"/>}
            </button>)}</div>
        </fieldset>
        {field("targetName")}
        <div className="target-fields">{field("target")}{value.rule==="interval" && field("upper")}</div>
        {!measureError(value) && <div className="limit-preview" aria-live="polite">
          <Icon name={value.rule??"minimum"}/>
          <div>{limitText(value,lang)} <bdi>{value.unit}</bdi>
            <strong>{value.amount.trim()?verdict(value,lang):unknown(lang)}</strong>
          </div>
        </div>}
      </>}
    </div>}
  </div>;
}

type Props={step:Scheduled;lang:Language;saved:(row:Scheduled)=>void};

export function Quantity({step,lang,saved}:Props){
  const measure=step.measure;
  if(!measure) return null;
  const {name,unit,amount,target,targetName}=measure;
  const total=Number(decimal(amount));
  const max=target?Number(decimal(target)):0;
  return <div className="quantity">
    <div><Icon name="blocks"/><bdi>{name}</bdi></div>
    {amount.trim()?<strong>{display(amount,lang)} <bdi>{unit}</bdi></strong>:
      <small>{unknown(lang)}</small>}
    {target && <>
      {(measure.rule??"minimum")==="minimum" && amount.trim() && <div role="meter" aria-label={targetName} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(total,max)}
        aria-valuetext={display(amount,lang)+" "+unit+" / "+display(target,lang)}>
        <span style={{width:Math.min(100,total/max*100)+"%"}}/>
      </div>}
      {amount.trim() && <b aria-live="polite"><Icon name={measure.rule??"minimum"}/>{verdict(measure,lang)}</b>}
      <small><bdi>{targetName}</bdi> · {limitText(measure,lang)} <bdi>{unit}</bdi></small>
    </>}
    <UpdateTotal step={step} lang={lang} saved={saved}/>
  </div>;
}

function UpdateTotal({step,lang,saved}:Props){
  const id=useId();
  const t=words[lang];
  const [draft,setDraft]=useState<string>();
  const [error,setError]=useState<"invalid"|"failed"|"conflict">();
  const [busy,setBusy]=useState(false);
  const [stored,setStored]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const input=useRef<HTMLInputElement>(null);
  function close(){
    setDraft(undefined);
    setError(undefined);
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  }
  if(draft===undefined) return <>
    <button className="update-total" ref={trigger} aria-describedby={stepActionId(step)}
      onClick={()=>{setStored(false);setDraft(display(step.measure!.amount,lang));}}>
      <Icon name="edit"/>{t.update}
    </button>
    {stored && <small role="status">{t.saved}</small>}
  </>;
  return <form onSubmit={async e=>{
    e.preventDefault();
    if(busy || error==="conflict") return;
    if(!isNonNegativeDecimal(draft)){setError("invalid");input.current?.focus();return;}
    setBusy(true);
    try{
      saved(await saveAmount(step,decimal(draft)));
      setStored(true);
      close();
    }catch(err){
      setError(err instanceof MeasureChanged?"conflict":"failed");
    }finally{setBusy(false);}
  }}>
    <fieldset disabled={busy}>
      <label htmlFor={id}>{t.newTotal}</label>
      <div className="field">
        <input dir="ltr" ref={input} autoFocus onFocus={e=>e.target.select()} id={id} inputMode="decimal" value={draft}
          aria-invalid={error==="invalid"} aria-describedby={id+"-hint"+(error?" "+id+"-error":"")}
          onChange={e=>{setDraft(e.target.value);if(error!=="conflict") setError(undefined);}}/>
      </div>
      <small id={id+"-hint"}>{t.replace}</small>
      {error && <span role="alert" id={id+"-error"}>{error==="failed"?copy[lang].failed:t[error]}</span>}
      <button className="primary" disabled={error==="conflict"}><Icon name="check"/>{t.save}</button>
      <button type="button" className="cancel" onClick={close}>{copy[lang].cancel}</button>
    </fieldset>
  </form>;
}
