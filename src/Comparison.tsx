import { useState } from "react";
import { stepKey } from "./weeks";
import { Icon } from "./icons";
import { DreamPhoto } from "./PhotoPicker";
import { dayLabel, type Language } from "./labels";
import { localDay, type Scheduled } from "./steps";
import "./comparison.css";

const words = {
  ar:{title:"مقارنة البداية والإنجاز",before:"ما تخيّلته",after:"ما حقّقته",unknown:"تاريخ البداية غير مسجّل",
    start:"صورة البداية",result:"صورة الإنجاز",trail:"على الطريق",memory:"صورة الذكرى",text:"النص فقط"},
  en:{title:"Compare start and achievement",before:"What I imagined",after:"What I achieved",unknown:"Start date not recorded",
    start:"Starting photo",result:"Achievement photo",trail:"Along the way",memory:"Memory photo",text:"Text only"}
};

function Result({step,lang,photos,latest=false}:{step:Scheduled;lang:Language;photos:boolean;latest?:boolean}) {
  const date=(step.localTimes?.actual.slice(0,10)??localDay(new Date(step.completedAt!)));
  const t=words[lang];
  return <>
    <time dateTime={date}>{dayLabel(date,lang)}</time>
    {photos && step.memory?.image && <DreamPhoto image={step.memory.image} lang={lang} alt={latest?t.result:t.memory}/>}
    {step.dream && <small dir="auto">{step.goal}</small>}
    <strong dir="auto">{step.action}</strong>
    {step.memory?.note && <p dir="auto">{step.memory.note}</p>}
  </>;
}

export function Comparison({steps,lang}:{steps:Scheduled[];lang:Language}) {
  const [open,setOpen]=useState(false);
  const [textOnly,setTextOnly]=useState(false);
  const t=words[lang];
  const groups=new Map<string|number,Scheduled[]>();
  if(open) for(const step of steps){
    const key=step.dream ?? step.id;
    const group=groups.get(key);
    if(group) group.push(step);
    else groups.set(key,[step]);
  }
  return <div className="comparison">
    <button className="story-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Icon name="story"/>{t.title}<Icon name="down"/>
    </button>
    {open && steps.some(s=>s.photo || (s.completedAt && s.memory?.image)) &&
      <button className="story-mode" aria-pressed={textOnly} onClick={()=>setTextOnly(!textOnly)}>
        <Icon name="check"/>{t.text}
      </button>}
    {Array.from(groups,([key,rows])=>{
      // Creation order is independent of board order and scheduled dates.
      const first=rows.reduce((a,b)=>a.id<b.id?a:b);
      const done=rows.filter(row=>row.completedAt).sort((a,b)=>a.completedAt!.localeCompare(b.completedAt!) || a.id-b.id);
      const last=done.pop();
      if(!last) return null;
      const title=first.dream ?? first.goal;
      const pictured=rows.filter(row=>row.photo).sort((a,b)=>(a.photoOrder ?? a.id)-(b.photoOrder ?? b.id))[0];
      const image=pictured?.originalPhoto ?? pictured?.photo;
      return <section key={key} aria-label={title}>
        <div className="story-pair">
          <div>
            <h3><Icon name="dawn"/>{t.before}</h3>
            {first.startedOn?<time dateTime={first.startedOn}>{dayLabel(first.startedOn,lang)}</time>:<small>{t.unknown}</small>}
            {!textOnly && image && <DreamPhoto image={image} lang={lang} alt={t.start}/>}
            <strong dir="auto">{title}</strong>
          </div>
          <div>
            <h3><Icon name="finish"/>{t.after}</h3>
            <Result step={last} lang={lang} latest photos={!textOnly}/>
          </div>
        </div>
        {!!done.length && <>
          <h3><Icon name="memory"/>{t.trail}</h3>
          <ol>{done.map(step=><li key={stepKey(step)}>
            <Result step={step} lang={lang} photos={!textOnly}/>
          </li>)}</ol>
        </>}
      </section>;
    })}
  </div>;
}
