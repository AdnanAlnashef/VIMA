import {useId} from "react";
import type {Disclosure,Version} from "./careerStore";
import type {Language} from "./labels";

const contacts={
  name:["الاسم","Name"],email:["البريد الإلكتروني","Email"],phone:["الهاتف","Phone"],
  website:["الموقع المهني","Portfolio URL"]
};
export const projectKey=(id:string)=>"project:"+id;
export function selectedValues(version:Version){
  const values:Disclosure={};
  const source=version.disclosure??{};
  const keys=[...Object.keys(contacts),...version.sections.filter(s=>s.kind==="projects").flatMap(s=>s.ids.map(projectKey))];
  for(const key of keys){
    const value=source[key]?.trim();
    if(value!==undefined)values[key]=value;
  }
  return values;
}
export function validField(key:string,value:string){
  if(!value || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))return false;
  if(key==="name")return true;
  if(key==="email")return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  if(key==="phone")return /^\+?[0-9٠-٩۰-۹ ().-]+$/.test(value) && /[0-9٠-٩۰-۹]/.test(value);
  try{
    const url=new URL(value);
    return /^https:\/\/[^/]/i.test(value) && !/[\s\\]/.test(value) && !!url.hostname && !url.username && !url.password;
  }catch{return false;}
}
export function DisclosureFields({lang,project,values={},change}:{
  lang:Language;project?:{id:string;title:string};values?:Disclosure;change:(v:Disclosure)=>void
}){
  const id=useId(),ar=lang==="ar";
  const fields=project?{[projectKey(project.id)]:["رابط العرض","Demo URL"]}:contacts;
  return <div className="cv-disclosure">
    {!project && <strong>{ar?"بيانات التواصل الاختيارية":"Optional contact details"}</strong>}
    {Object.entries(fields).map(([key,labels])=>{
      const label=project?(ar?"رابط العرض لمشروع ":"Demo URL for ")+project.title:labels[ar?0:1];
      const checked=values[key]!==undefined;
      const name=project && !ar?"Show demo URL for "+project.title:(ar?"إظهار ":"Show ")+label;
      const invalid=checked && !validField(key,values[key].trim());
      const hint=key==="website" || project?(ar?"رابط HTTPS دون بيانات دخول":"HTTPS URL without credentials"):
        (ar?"أدخل قيمة صالحة أو ألغِ الاختيار.":"Enter a valid value or deselect this field.");
      const input=id+key;
      return <div key={key}>
        <label><input type="checkbox" checked={checked} onChange={()=>{
          const next={...values};
          if(checked)delete next[key];else next[key]="";
          change(next);
        }}/>{name}</label>
        {checked && <>
          <label htmlFor={input}>{label}</label>
          <input id={input} dir={key==="name"?"auto":"ltr"} value={values[key]} autoComplete="off"
            aria-invalid={invalid} aria-describedby={invalid?input+"-hint":undefined}
            inputMode={key==="name"?"text":key==="email"?"email":key==="phone"?"tel":"url"}
            placeholder={key==="website" || project?"https://…":undefined}
            onChange={e=>change({...values,[key]:e.target.value})}/>
          {invalid && <small id={input+"-hint"}>{hint}</small>}
        </>}
      </div>;
    })}
  </div>;
}
