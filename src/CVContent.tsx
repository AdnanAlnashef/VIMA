import {selectedValues,projectKey,validField} from "./DisclosureFields";
import type {Entry,Version} from "./careerStore";
import {categories,datesAndStatus} from "./careerFields";
import {sentence} from "./PhraseEditor";
import type {Language} from "./labels";

// Only fields intended for a recipient cross this boundary.
export function cvContent(version:Version,rows:Entry[],language:Language){
  const values=selectedValues(version);
  const visible=(key:string)=>values[key] && validField(key,values[key])?values[key]:undefined;
  const contact=["name","email","phone","website"].flatMap(key=>{
    const value=visible(key);
    return value?[{value,ltr:key!=="name",website:key==="website"}]:[];
  });
  const sections=version.sections.flatMap(({kind,ids})=>{
    const lines=rows.filter(r=>r.kind===kind && ids.includes(r.id)).map(r=>({
      demo:kind==="projects"?visible(projectKey(r.id)):undefined,title:r.title,place:r.place,dates:datesAndStatus(r,language==="ar"),
      statement:sentence(version.phrases?.[r.id]?.[language],language)
    }));
    return lines.length?[{heading:categories[kind][language==="ar"?0:1],lines}]:[];
  });
  return {sections,contact};
}

export function CVContent({version,rows,language}:{version:Version;rows:Entry[];language:Language}){
  const {sections,contact}=cvContent(version,rows,language);
  return <div className="cv-content" lang={language} dir={language==="ar"?"rtl":"ltr"}>
    {!!contact.length && <div className="cv-contact">
      {contact.map((item,index)=><bdi key={index} dir={item.ltr?"ltr":"auto"}>{item.value}</bdi>)}
    </div>}
    {sections.map(s=><div key={s.heading}>
      <h4>{s.heading}</h4>
      {s.lines.map((r,index)=><div key={index} className="cv-line">
        <strong dir="auto">{r.title}</strong>
        {r.place && <span dir="auto">{r.place}</span>}
        {r.dates && <small>{r.dates}</small>}
        {r.statement && <p className="cv-statement">{r.statement}</p>}
        {r.demo && <bdi dir="ltr">{r.demo}</bdi>}
      </div>)}
    </div>)}
  </div>;
}
