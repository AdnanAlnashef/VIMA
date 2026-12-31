import { useId,useState } from "react";
import { copy,dayLabel,locales,type Language } from "./labels";
import { Icon } from "./icons";
import { localDay,OutcomeConflict,setOutcome,setStage,type Scheduled,type Stage,type Step } from "./steps";
import { MeasureSummary } from "./Quantity";
import "./measurement.css";

const modes=["single","quantity","stages","weekly"] as const;
export type Mode=typeof modes[number];
const icons={single:"seal",quantity:"ruler",stages:"stages",weekly:"repeat"} as const;
const words={
  ar:{title:"كيف تقيس هدفك؟",single:"إنجاز واحد",quantity:"كمية",stages:"مراحل",weekly:"تكرار أسبوعي",
    examples:["استلام جواز السفر","قراءة ١٢ كتابًا","إطلاق مشروع","المشي ٣ مرات"],
    locked:"يبقى نوع الجدول ثابتًا لحماية الجلسات والذكريات المسجّلة."},
  en:{title:"How will you track your goal?",single:"One outcome",quantity:"Quantity",stages:"Stages",weekly:"Repeat weekly",
    examples:["Get a passport","Read 12 books","Launch a project","Walk 3 times"],
    locked:"The schedule type is fixed to keep recorded sessions and memories."}
};

export function modeOf(step:Step):Mode{
  return step.weekly?"weekly":step.stages?"stages":step.measure?"quantity":"single";
}

export function Choice({lang,mode,locked,resolving,select}:{
  lang:Language;mode:Mode;locked:boolean;resolving:boolean;select:(mode:Mode)=>void;
}){
  const t=words[lang];
  const id=useId();
  return <fieldset className="method" disabled={resolving}>
    <legend>{t.title}</legend>
    <div className="method-options">{modes.map((key,i)=>
      <div className="method-tile" key={key}>
      <button type="button" aria-pressed={key===mode} aria-describedby={id+i}
        disabled={locked && (mode==="weekly")!==(key==="weekly")} onClick={()=>select(key)}>
        <span><Icon name={icons[key]}/>{key===mode && <Icon name="check"/>}</span>
        <strong>{t[key]}</strong>
      </button>
      <small id={id+i}>{t.examples[i]}</small>
      </div>)}</div>
    {mode==="single" && <small>{lang==="ar"?"أكّد تحقّق الهدف من «لوحتي» عند بلوغه، حتى لو أنجزت الخطوة قبله.":"Confirm the outcome on My board when you reach it, independently of the step."}</small>}
    {locked && <small>{t.locked}</small>}
  </fieldset>;
}

export function blankStage():Stage{
  return {id:crypto.randomUUID(),name:""};
}
export function invalidStage(stages?:Stage[]){
  const i=stages?.findIndex(stage=>!stage.name.trim());
  if(i!==undefined && i>=0) return `stage-${i}` as const;
}

export function StageFields({stages,lang,error,change}:{
  stages:Stage[];lang:Language;error?:string;change:(stages:Stage[])=>void;
}){
  const id=useId();
  const ar=lang==="ar";
  return <div className="stage-fields">
    {stages.map((stage,i)=>{
      const label=(ar?"المرحلة ":"Stage ")+(i+1).toLocaleString(locales[lang]);
      const invalid=error==="stage-"+i;
      return <div key={stage.id}>
        <label htmlFor={id+stage.id}>{label}</label>
        <div className="stage-line">
          <div className="field">
            <input id={id+stage.id} dir="auto" name={"stage-"+i} value={stage.name}
              aria-invalid={invalid} aria-describedby={invalid?id+"-error":undefined}
              onChange={event=>change(stages.map(item=>item===stage?{...stage,name:event.target.value}:item))}/>
          </div>
          {stages.length>1 && !stage.doneAt && <button type="button" aria-label={(ar?"إزالة ":"Remove ")+label}
            onClick={()=>change(stages.filter(item=>item!==stage))}><Icon name="dismiss"/></button>}
        </div>
        {invalid && <span role="alert" id={id+"-error"}>{ar?"اكتب اسم المرحلة أو أزل الحقل الزائد.":"Name the stage or remove the extra field."}</span>}
      </div>;
    })}
    <button className="stage-add" type="button" onClick={()=>{
      const stage=blankStage();
      change([...stages,stage]);
      requestAnimationFrame(()=>document.getElementById(id+stage.id)?.focus());
    }}><Icon name="add"/>{ar?"إضافة مرحلة":"Add stage"}</button>
  </div>;
}

export function Outcome({step,lang,saved}:{step:Scheduled;lang:Language;saved:(row:Scheduled)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<"changed"|"failed">();
  const ar=lang==="ar";
  async function toggle(stage?:Stage){
    if(busy) return;
    setBusy(true);
    setError(undefined);
    try{saved(await (stage?setStage(step,stage):setOutcome(step)));}
    catch(reason){setError(reason instanceof OutcomeConflict?"changed":"failed");}
    finally{setBusy(false);}
  }
  const warning=error && <span role="alert">{error==="failed"?copy[lang].failed:
    ar?"تغيّرت النتيجة. أعد فتح التطبيق لمراجعتها.":"Outcome changed. Reopen the app to review it."}</span>;
  if(!step.stages){
    if(step.measure || step.weekly) return null;
    const label=step.achievedAt?(ar?"التراجع عن تحقّق الهدف":"Undo goal achievement"):(ar?"تأكيد تحقّق الهدف":"Confirm goal achieved");
    return <div className="one-outcome">
      {step.achievedAt && <small role="status">{ar?"تحقّق الهدف":"Goal achieved"} · {dayLabel(localDay(new Date(step.achievedAt)),lang)}</small>}
      <button aria-disabled={busy} onClick={()=>toggle()}><Icon name={step.achievedAt?"undo":"seal"}/>{label}</button>
      {warning}
    </div>;
  }

  return <div className="stage-list">
    <strong aria-live="polite"><Icon name="stages"/>{stageCount(step.stages,lang)}</strong>
    {step.stages.map(stage=>{
      const verb=stage.doneAt?(ar?"إعادة فتح":"Reopen"):(ar?"إتمام":"Complete");
      return <div key={stage.id} className={stage.doneAt?"stage-done":undefined}>
        <button aria-disabled={busy} onClick={()=>toggle(stage)}>
          <Icon name={stage.doneAt?"confirmed":"orbit"}/>
          <b>{verb}</b> <span><bdi>{stage.name}</bdi></span>
        </button>
        {stage.doneAt && <small>{dayLabel(localDay(new Date(stage.doneAt)),lang)}</small>}
      </div>;
    })}
    {warning}
  </div>;
}

function stageCount(stages:Stage[],lang:Language){
  const done=stages.filter(s=>s.doneAt).length;
  const completed=done.toLocaleString(locales[lang]);
  const remaining=(stages.length-done).toLocaleString(locales[lang]);
  return lang==="ar"?`مكتملة ${completed} · متبقية ${remaining}`:`${completed} complete · ${remaining} remaining`;
}

export function Impact({lang,initial,draft}:{lang:Language;initial:Scheduled;draft:Step}){
  const before=modeOf(initial);
  const after=modeOf(draft);
  const switched=before!==after;
  const ar=lang==="ar";
  const t=words[lang];
  const title=ar?"أثر تغيير القياس":"Impact on history";
  if(!switched && JSON.stringify(initial.measure)===JSON.stringify(draft.measure) &&
      JSON.stringify(initial.stages)===JSON.stringify(draft.stages) &&
      JSON.stringify(initial.weekly)===JSON.stringify(draft.weekly) &&
      !(initial.weekly && (initial.time!==draft.time || initial.date!==draft.date))) return null;
  return <section className="impact-method" aria-label={title} aria-live="polite">
    <strong><Icon name="orbit"/>{title}</strong>
    {switched && <p>{ar?`من ${t[before]} إلى ${t[after]}`:`From ${t[before]} to ${t[after]}`}</p>}
    {initial.stages && <p>{ar?"قبل التعديل":"Before"} · {stageCount(initial.stages,lang)}</p>}
    {draft.stages && <p>{ar?"بعد الحفظ":"After saving"} · {stageCount(draft.stages,lang)}</p>}
    {initial.measure && <p>{ar?"قبل التعديل":"Before"} · <MeasureSummary m={initial.measure} lang={lang}/></p>}
    {after==="quantity" && draft.measure && <p>{ar?"بعد الحفظ":"After saving"} · <MeasureSummary m={draft.measure} lang={lang}/></p>}
    {(before==="single" || after==="single") && initial.achievedAt && <p>{ar?"تحقّق الهدف":"Goal achieved"} · {dayLabel(localDay(new Date(initial.achievedAt)),lang)}</p>}
    <p>{switched?
      ar?"ستعود آخر نتيجة محفوظة عند الرجوع لطريقتها. لا تتحوّل النتائج بين الطرق.":"Switching back restores the last saved result. Results are not converted between methods.":
      before==="stages"?
        ar?"تُحفظ تواريخ المراحل المكتملة عند تعديل أسمائها. المراحل الجديدة مفتوحة.":"Renaming keeps completion dates. New stages start open.":
      before==="weekly"?
        ar?"تبقى الجلسات المسجّلة وتواريخها. ستتبع المواعيد المفتوحة الجدول المعدّل.":"Recorded sessions keep their dates. Open sessions follow the revised schedule.":
        initial.measure?.amount===draft.measure?.amount?(ar?"تغيير المستهدف لا يغيّر الكمية.":"Changing the target keeps the quantity."):
        ar?"يستبدل المجموع الجديد السابق دون تحويل بين الوحدات.":"The new total replaces the previous one without unit conversion."}</p>
    <p>{ar?"يبقى سجل الخطوة وذكرياتها محفوظًا.":"Step history and memories are kept."}</p>
  </section>;
}
