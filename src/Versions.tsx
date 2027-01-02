import {DisclosureFields,selectedValues,validField} from "./DisclosureFields";
import {CVExport} from './CVExport';
import {CVContent,cvContent} from "./CVContent";
import {PhraseEditor} from "./PhraseEditor";
import {useEffect,useId,useState} from "react";
import type {Language} from "./labels";
import {categories} from "./careerFields";
import {CareerConflict,versions,type Version,type Entry} from "./careerStore";
import "./versions.css";

const purposes:Record<string,string[]>={
  work:["عمل","Work"],internship:["تدريب","Internship"],study:["دراسة","Study"],scholarship:["منحة","Scholarship"]
};

export function Versions({rows,lang,hidden,retain}:{rows:Entry[];lang:Language;hidden:boolean;retain:(keep:boolean)=>void}){
  const [list,setList]=useState<Version[]>();
  const [draft,edit]=useState<Version>();
  const [preview,show]=useState<Version>();
  const [removed,remember]=useState<Version>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const id=useId(),ar=lang==="ar",i=ar?0:1;
  const text=(a:string,b:string)=>ar?a:b;
  useEffect(()=>{void run();},[]);
  useEffect(()=>retain(!!draft || !!removed || busy),[retain,draft,removed,busy]);
  const items=(kind:string)=>rows.filter(r=>r.kind===kind);
  async function run(change?:Parameters<typeof versions>[0]){
    if(busy)return;
    lock(true);warn("");
    try{
      const latest=await versions(change);
      setList(latest);edit(undefined);
      show(latest.find(v=>v.id===change?.after?.id));
      remember(change?.after?undefined:change?.before);
    }catch(e){
      warn(e instanceof CareerConflict?text("تغيّرت النسخة. أعد فتح الملف.","Version changed. Reopen the profile."):
        e instanceof DOMException && e.name==="ConstraintError"?text("اختر اسمًا آخر.","Choose another name."):
        text("تعذّر الوصول إلى النسخ. حاول مجددًا.","Could not access CVs. Try again."));
    }finally{lock(false);}
  }
  function begin(value?:Version){
    warn("");show(undefined);
    edit(value?{...value,language:value.language??lang}:{language:lang,name:"",purpose:"work",id:crypto.randomUUID(),revision:"",sections:[]});
  }
  function save(v:Version){
    const name=v.name.trim().normalize();
    if(!name || list?.some(other=>other.id!==v.id && other.name===name))
      return warn(text("اختر اسمًا مميزًا للنسخة.","Choose a distinct CV name."));
    if(!v.sections.length || v.sections.some(s=>!items(s.kind).some(r=>s.ids.includes(r.id))))
      return warn(text("اختر قسمًا وخبرة واحدة على الأقل في كل قسم.","Choose a section and at least one entry per section."));
    const selected=v.sections.map(s=>({...s,ids:s.ids.filter(id=>items(s.kind).some(r=>r.id===id))}));
    const included=new Set(selected.flatMap(s=>s.ids));
    const phrases=Object.fromEntries(Object.entries(v.phrases??{}).filter(([id])=>included.has(id)));
    const disclosure=selectedValues({...v,sections:selected});
    const invalid=Object.entries(disclosure).find(([key,value])=>!validField(key,value));
    if(invalid)return warn(["email","name","phone"].includes(invalid[0])?
      text("تحقق من بيانات التواصل المحددة أو ألغِ اختيارها.","Check selected contact details or deselect them."):
      text("استخدم رابط HTTPS صالحًا دون بيانات دخول أو ألغِ اختياره.","Use a valid HTTPS URL without credentials or deselect it."));
    void run({before:list?.find(other=>other.id===v.id),after:{...v,name,language,disclosure,phrases,sections:selected}});
  }
  const language=draft?.language??preview?.language??lang;
  const cvIndex=language==="ar"?0:1;
  const sections=draft?.sections??[];
  const droppingLinks=draft && Object.keys(draft.disclosure??{}).some(key=>key.startsWith("project:") &&
    !items("projects").some(r=>"project:"+r.id===key && sections.some(s=>s.kind==="projects" && s.ids.includes(r.id))));
  const dropping=Object.keys(draft?.phrases??{}).some(key=>
    !sections.some(s=>s.ids.includes(key) && items(s.kind).some(r=>r.id===key)));
  function update(next:Version["sections"]){
    if(draft)edit({...draft,sections:next});
    warn("");
  }
  function move(index:number,delta:number){
    const next=[...sections];
    next.splice(index+delta,0,...next.splice(index,1));update(next);
  }
  if(hidden)return null;
  const content=preview && cvContent(preview,rows,language);
  return <section className="cv">
    <strong>{text("نسخ السيرة الذاتية","CV versions")}</strong>
    {draft?<form onSubmit={e=>{e.preventDefault();save(draft);}}>
      <fieldset disabled={busy}>
        <label htmlFor={id}>{text("اسم النسخة","CV name")}</label>
        <input id={id} dir="auto" value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/>
        <label htmlFor={id+"purpose"}>{text("الغرض","Purpose")}</label>
        <select id={id+"purpose"} value={draft.purpose} onChange={e=>edit({...draft,purpose:e.target.value})}>
          {Object.entries(purposes).map(([key,n])=><option key={key} value={key}>{n[i]}</option>)}
        </select>
        <label htmlFor={id+"language"}>{text("لغة السيرة","CV language")}</label>
        <select id={id+"language"} value={language} onChange={e=>edit({...draft,language:e.target.value as Language})}>
          <option value="ar">العربية</option><option value="en">English</option>
        </select>
        <small>{text("لكل لغة عباراتها. تبقى بيانات الملف كما كتبتها دون ترجمة.","Statements are separate for each language. Profile details stay as entered.")}</small>
        <DisclosureFields lang={lang} values={draft.disclosure} change={disclosure=>{edit({...draft,disclosure});warn("");}}/>
        <small>{text("تُحفظ البيانات والروابط المحددة فقط لهذه النسخة.","Only selected details and links are saved for this CV.")}</small>
        <small>{text("اختر الأقسام ورتّبها. حدّد الخبرات التي تريد عرضها فقط.","Add and order sections. Select only the entries to show.")}</small>
        {Object.keys(categories).filter(k=>items(k).length && !sections.some(s=>s.kind===k)).map(k=>
          <button type="button" className="dream-toggle" key={k} onClick={()=>update([...sections,{kind:k,ids:items(k).map(r=>r.id)}])}>
            {text("إدراج ","Include ")+categories[k][i]}
          </button>)}
        {sections.map(({kind,ids},index)=>{
          const name=categories[kind][i];
          return <div className="cv-part" key={kind}>
            <strong>{index+1} · {name}</strong>
            {items(kind).map(r=><div key={r.id}><label>
              <input type="checkbox" checked={ids.includes(r.id)} onChange={()=>update(sections.map(s=>s.kind!==kind?s:
                {kind,ids:ids.includes(r.id)?ids.filter(x=>x!==r.id):[...ids,r.id]}))}/>
              <bdi>{r.title}</bdi> <bdi>{r.place}</bdi> {r.from}
            </label>
              {kind==="projects" && ids.includes(r.id) &&
                <DisclosureFields lang={lang} project={r} values={draft.disclosure}
                  change={disclosure=>{edit({...draft,disclosure});warn("");}}/>}
              {ids.includes(r.id) && <PhraseEditor lang={lang} language={language} title={r.title}
                value={draft.phrases?.[r.id]?.[language]??{}}
                change={value=>edit({...draft,phrases:{...draft.phrases,
                  [r.id]:{...draft.phrases?.[r.id],[language]:value}}})}/>}
            </div>)}
            <button type="button" disabled={!index} onClick={()=>move(index,-1)}>{text("تقديم ","Move up ")+name}</button>
            <button type="button" disabled={index===sections.length-1} onClick={()=>move(index,1)}>{text("تأخير ","Move down ")+name}</button>
            <button type="button" onClick={()=>update(sections.filter(s=>s.kind!==kind))}>{text("استبعاد ","Exclude ")+name}</button>
          </div>;
        })}
        <div className="cv-proof">
          <strong>{text("ما سيظهر في السيرة","What your CV will show")}</strong>
          <small>{text("اسم النسخة والغرض وتفاصيل الملف الخاصة لا تظهر هنا. راجع نصوصك قبل الحفظ.","The CV name, purpose and private details are excluded. Review your text before saving.")}</small>
          <CVContent version={draft} rows={rows} language={language}/>
        </div>
        {droppingLinks && <p role="status">{text("الحفظ سيحذف روابط المشاريع المستبعدة من هذه النسخة. أعد تحديد المشروع للاحتفاظ برابطه.","Saving removes excluded project links from this CV. Reselect a project to keep its link.")}</p>}
        {dropping && <p role="status">{text("حفظ النسخة سيحذف عبارات الخبرات المستبعدة باللغتين من هذه النسخة. أعد تحديد الخبرة للاحتفاظ بها.","Saving removes excluded entries’ statements in both languages from this CV. Reselect them to keep the wording.")}</p>}
        <button className="dream-toggle">{text("حفظ النسخة","Save CV")}</button>
        <button type="button" onClick={()=>{edit(undefined);warn("");}}>{text("إلغاء النسخة","Cancel CV editing")}</button>
      </fieldset>
    </form>:preview?<div className="cv-preview" dir={language==="ar"?"rtl":"ltr"} lang={language}>
      <h3 dir="auto">{preview.name}</h3>
      <small>{purposes[preview.purpose][cvIndex]}</small>
      {preview.sections.some(s=>s.ids.some(id=>!items(s.kind).some(r=>r.id===id))) &&
        <p lang={lang} role="status">{text("لم تعد بعض الخبرات في أقسامها. راجع اختيارات النسخة.","Some entries are no longer in their sections. Review the selection.")}</p>}
      <CVContent version={preview} rows={rows} language={language}/>
      {content && <CVExport key={JSON.stringify([language,content])}
        content={content} language={language} lang={lang}/>}
      <button lang={lang} onClick={()=>begin(preview)}>{text("تعديل النسخة","Edit CV")}</button>
      <button lang={lang} onClick={()=>show(undefined)}>{text("إغلاق المعاينة","Close preview")}</button>
    </div>:<>
      {!rows.length && <small>{text("أضف خبرة لإنشاء سيرة ذاتية.","Add an entry to create a CV.")}</small>}
      {list && <button className="dream-toggle" disabled={busy || !rows.length} onClick={()=>begin()}>{text("نسخة جديدة","New CV")}</button>}
      {removed && <button disabled={busy} onClick={()=>run({after:removed})}>{text("استعادة النسخة","Restore CV")}</button>}
      {list?.map(v=><div key={v.id} className="cv-part">
        <small>{purposes[v.purpose][i]}</small>
        <button onClick={()=>show(v)} disabled={busy}>{text("معاينة ","Preview ")}<bdi>{v.name}</bdi></button>
        <button onClick={()=>run({before:v})} disabled={busy}>{text("حذف النسخة ","Delete CV ")}<bdi>{v.name}</bdi></button>
      </div>)}
    </>}
    {error && <p role="alert">{error}</p>}
    {!list && error && <button onClick={()=>run()}>{text("إعادة المحاولة","Retry")}</button>}
  </section>;
}
