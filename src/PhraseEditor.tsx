import {useId,useState} from "react";
import type {Phrase} from "./careerStore";
import type {Language} from "./labels";

const fields={
  work:["العمل","Work performed"],tool:["الأداة","Tool"],role:["الدور أو السياق","Role or context"],
  verb:["فعل النتيجة","Result verb"],count:["العدد الاختياري","Optional count"],result:["النتيجة","Result"]
};
export function sentence(p:Phrase|undefined,language:Language){
  if(!p)return "";
  if(p.custom!==undefined)return p.custom.trim();
  const ar=language==="ar";
  const work=[p.work?.trim(),p.tool?.trim() && (ar?"باستخدام ":"using ")+p.tool.trim(),p.role?.trim()].filter(Boolean).join(" ");
  const result=[p.verb?.trim(),p.result?.trim() && p.count?.trim(),p.result?.trim()].filter(Boolean).join(" ");
  return [work,result].filter(Boolean).join(ar?"، و":", and ");
}

type Props={lang:Language;language:Language;title:string;value:Phrase;change:(p:Phrase)=>void};
export function PhraseEditor({lang,language,title,value,change}:Props){
  const [open,toggle]=useState(false);
  const id=useId(),i=lang==="ar"?0:1,ar=language==="ar";
  const dir=ar?"rtl":"ltr";
  const manual=value.custom!==undefined;
  return <div className="cv-phrase">
    <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}>
      {i?"Write about ":"صياغة "}<bdi>{title}</bdi>
    </button>
    {open && <>
      <small>{i?"Example inputs":"مثال للحقول"}</small>
      <small lang={language} dir={dir}>{ar?"طوّرتُ خدمة حجز المواعيد · ASP.NET Core · ضمن فريق جامعي · كتبتُ · 12 · اختبارًا آليًا":
        "Developed a booking service · ASP.NET Core · on a student team · wrote · 12 · automated tests"}</small>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(key=><div key={key}>
        <label htmlFor={id+key}>{fields[key][i]}</label>
        <input id={id+key} dir={dir} lang={language} value={value[key]??""} disabled={manual}
          inputMode={key==="count"?"numeric":"text"} onChange={e=>{
            const input=e.target.value;
            if(key!=="count" || /^[0-9٠-٩۰-۹]*$/.test(input))change({...value,[key]:input});
          }}/>
      </div>)}
      <label htmlFor={id}>{i?"Statement":"العبارة"}</label>
      <small>{i?"Editing the statement pauses automatic wording.":"التعديل اليدوي يوقف الصياغة التلقائية."}</small>
      <textarea id={id} dir={dir} lang={language} rows={4} value={value.custom??sentence(value,language)}
        onChange={e=>change({...value,custom:e.target.value})}/>
      {manual && <button type="button" onClick={()=>{
        const next={...value};delete next.custom;change(next);
      }}>{i?"Discard manual edit and use fields":"إلغاء التعديل اليدوي والعودة إلى الحقول"}</button>}
    </>}
  </div>;
}
