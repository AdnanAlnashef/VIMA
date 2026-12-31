import { useId, useRef, useState } from "react";
import { copy, type Language } from "./labels";
import { stepActionId } from "./weeks";
import { Icon } from "./icons";
import { saveAmount, MeasureChanged, type Scheduled, type Measure } from "./steps";
import "./quantity.css";

const words={
  ar:{update:"تحديث الكمية",save:"حفظ الكمية",newTotal:"المجموع الجديد",saved:"حُفظت الكمية",replace:"يحلّ هذا الرقم محلّ المجموع السابق.",
    conflict:"تغيّر الهدف في نافذة أخرى. انسخ الرقم وأعد فتح التطبيق قبل التحديث.",custom:"هدف مخصّص",name:"اسم القياس",unit:"الوحدة",amount:"الكمية المنجزة",required:"اكتب اسمًا لهذا الحقل.",
    invalid:"أدخل صفرًا أو عددًا موجبًا، مثل ٢٫٥.",target:"الكمية المستهدفة",targetName:"اسم المستهدف",
    positive:"أدخل عددًا أكبر من صفر، مثل ١٠.",add:"إضافة مستهدف",remove:"إزالة المستهدف",goal:"المستهدف",
    hint:"سجّل المجموع حتى الآن. تبقى الخطوة مستقلة عن الكمية.",example:"مثل الأكواب",units:["قطعة","صفحة","ساعة"]},
  en:{update:"Update quantity",save:"Save quantity",newTotal:"New total",saved:"Quantity saved",replace:"This replaces the previous total.",
    conflict:"This goal changed elsewhere. Copy the number and reopen the app before updating.",custom:"Custom goal",name:"Measure name",unit:"Unit",amount:"Completed quantity",required:"Enter a name for this field.",
    invalid:"Enter zero or a positive number, such as 2.5.",target:"Target quantity",targetName:"Target name",
    positive:"Enter a number greater than zero, such as 10.",add:"Add target",remove:"Remove target",goal:"Target",
    hint:"Enter the total so far. Step completion is separate.",example:"e.g. Cups",units:["pieces","pages","hours"]}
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
  if(!isNonNegativeDecimal(value.amount)) return "measure-amount";
  if(value.target!==undefined){
    if(!value.targetName?.trim()) return "measure-targetName";
    if(!isNonNegativeDecimal(value.target) || !Number(decimal(value.target))) return "measure-target";
  }
}

function display(input:string,lang:Language){
  const digits=decimal(input).replace(/^0+(?=\d)/,"");
  return lang==="ar"?digits.replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[Number(d)]).replace(".","٫"):digits;
}

export function MeasureFields({lang,value,change,error}:{lang:Language;error?:string;value?:Measure;change:(m?:Measure)=>void}){
  const t=words[lang];
  const id=useId();
  const previous=useRef<Measure>({name:"",unit:"",amount:"0"});
  const targeted=value?.target!==undefined;
  function field(key:keyof Measure){
    if(!value) return null;
    const numeric=key==="amount" || key==="target";
    const invalid=error==="measure-"+key;
    return <div className="measure-field">
      <label htmlFor={id+key}>{t[key]}</label>
      <div className="field">
        <input id={id+key} name={"measure-"+key} aria-invalid={invalid} aria-describedby={invalid?id+"-error":undefined}
          dir={numeric?"ltr":"auto"} value={value[key] ?? ""} placeholder={key==="name"?t.example:undefined}
          inputMode={numeric?"decimal":"text"} onChange={e=>change({...value,[key]:e.target.value})}/>
        {numeric && value.unit.trim() && <bdi>{value.unit}</bdi>}
      </div>
      {invalid && <span id={id+"-error"} role="alert">{key==="amount"?t.invalid:key==="target"?t.positive:t.required}</span>}
    </div>;
  }
  return <div className="measure">
    <button type="button" className="measure-toggle" aria-pressed={!!value} onClick={()=>{
      if(value) previous.current=value;
      change(value?undefined:previous.current);
    }}>
      <Icon name="ruler"/>{t.custom}<Icon name="check"/>
    </button>
    {value && <div className="measure-body">
      {field("name")}
      {field("unit")}
      <div className="unit-choices">{t.units.map(unit=>
        <button type="button" key={unit} aria-pressed={value.unit===unit} onClick={()=>change({...value,unit})}>{unit}</button>)}</div>
      {field("amount")}
      <small>{t.hint}</small>
      <button type="button" className="measure-target" aria-expanded={targeted}
        onClick={()=>change({...value,target:targeted?undefined:"",targetName:targeted?undefined:t.goal})}>
        <Icon name="bullseye"/>{targeted?t.remove:t.add}
      </button>
      {targeted && <div className="target-fields">{field("targetName")}{field("target")}</div>}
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
    <strong>{display(amount,lang)} <bdi>{unit}</bdi></strong>
    {target && <>
      <div role="meter" aria-label={targetName} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(total,max)}
        aria-valuetext={display(amount,lang)+" "+unit+" / "+display(target,lang)}>
        <span style={{width:Math.min(100,total/max*100)+"%"}}/>
      </div>
      <small><bdi>{targetName}</bdi> · {display(target,lang)} <bdi>{unit}</bdi></small>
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
