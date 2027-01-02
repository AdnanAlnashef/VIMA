import {useEffect,useState} from "react";
import {workbook} from "./workbook";
import {LocalFile} from "./LocalFile";
import {PlanPdf} from "./PlanPdf";
import {latinDigits} from "./digits";
import {numericDate,type Language} from "./labels";
import type {Scheduled} from "./steps";
import type {Wallet} from "./wallet";

export type Item={title:string;lines:string[];photos:ArrayBuffer[]};
type Props={rows:Scheduled[];wallet?:Wallet;lang:Language};
function Picture({bytes,alt}:{bytes:ArrayBuffer;alt:string}){
 const [url,set]=useState<string>();
 useEffect(()=>{const u=URL.createObjectURL(new Blob([bytes]));set(u);return ()=>URL.revokeObjectURL(u);},[bytes]);
 return <img src={url} alt={alt}/>;
}
export function SharePreview(props:Props){
 const [open,set]=useState(false);
 return <details className="share-panel report-choice" onToggle={e=>set(e.currentTarget.open)}>
 <summary>{props.lang==="ar"?"إعداد تقرير مشاركة":"Prepare a report"}</summary>
 {open && <Choices {...props}/>}</details>;
}
function Choices({rows,wallet,lang}:Props){
 const ar=lang==="ar";
 const [selected,set]=useState<string[]>([]);
 const [reveal,toggle]=useState(false);
 useEffect(()=>{
  function hide(){if(document.hidden){toggle(false);set([]);}}
  document.addEventListener("visibilitychange",hide);
  return ()=>document.removeEventListener("visibilitychange",hide);
 },[]);
 const options=[
 ...rows.filter(r=>!r.finance && !wallet?.goals.some(g=>g.legacy===r.id)).map(r=>({
  id:"s"+r.id,title:r.goal,hidden:r.isPrivate,lines:[...(!r.funding&&!r.goalCurrency?[r.action]:[]),numericDate(r.date)+" "+(r.time??"")],
  amount:r.funding?.cost && r.funding.cost+" "+(r.goalCurrency??""),
  extras:[{image:r.photo},r.memory,...Object.values(r.records??{}).map(s=>s.memory)]
 })),
 ...wallet?.goals.map(g=>({id:"g"+g.id,title:g.name,hidden:g.private,lines:g.deadline?[numericDate(g.deadline)]:[],
  amount:g.cost+" "+g.currency,extras:[{image:g.photo,note:g.note}]}))??[]];
 const items:Item[]=[];
 function check(key:string,label:string,extra?:string){
  return <label key={key}><input type="checkbox" data-extra={extra} checked={selected.includes(key)}
   onChange={e=>set(e.target.checked?[...selected,key]:selected.filter(k=>k!==key&&!k.startsWith(key+"/")))}/> {label}</label>;
 }
 return <>
 <p>{ar?"راجع النص قبل الحفظ. المبالغ والصور والملاحظات اختيارية.":"Check the text before saving. Amounts, pictures and notes are optional."}</p>
 {options.some(o=>o.hidden)&&<label><input type="checkbox" checked={reveal} onChange={()=>{toggle(!reveal);set([]);}}/> {ar?"عرض الخيارات الخاصة وإعادة الاختيار":"Show private options and reset selection"}</label>}
 {options.filter(o=>!o.hidden||reveal).map(o=>{
  const title=latinDigits(o.title),item:Item={title,lines:o.lines.map(latinDigits),photos:[]};
  const enabled=selected.includes(o.id);
  if(enabled)items.push(item);
  const extras=[];
  if(o.amount){
   extras.push(check(o.id+"/cost",ar?"التكلفة":"Cost","amount"));
   if(selected.includes(o.id+"/cost"))item.lines.push(latinDigits(o.amount));
  }
  for(const [i,m] of o.extras.entries()){
   const key=o.id+"/"+i;
   if(m?.image){
    extras.push(check(key+"p",(ar?"صورة ":"Picture ")+(i+1),"photo"));
    if(selected.includes(key+"p"))item.photos.push(m.image);
   }
   if(m && "note" in m && m.note){
    extras.push(check(key+"n",(ar?"ملاحظة ":"Note ")+(i+1),"note"));
    if(selected.includes(key+"n"))item.lines.push(latinDigits(m.note));
   }
  }
  return <div key={o.id}>{check(o.id,title)}{enabled&&extras}</div>;
 })}
 {items.length>0&&<div className="share-preview">
 <h3>{ar?"معاينة التقرير":"Report preview"}</h3>
 {items.map((item,i)=><article key={i}><h4 dir="auto">{item.title}</h4>
 {item.lines.map((line,j)=><p dir="auto" key={j}>{line}</p>)}
 {item.photos.map((bytes,j)=><Picture key={j} bytes={bytes} alt={item.title}/>)}</article>)}
 <LocalFile ar={ar} label={ar?"حفظ دفتر Excel":"Save Excel workbook"} file={()=>workbook(items,lang)}/>
 <PlanPdf key={JSON.stringify([lang,selected,items])} items={items} lang={lang}/>
 <button type="button" onClick={()=>{set([]);toggle(false);}}>{ar?"إلغاء التقرير":"Cancel report"}</button>
 </div>}
 </>;
}
