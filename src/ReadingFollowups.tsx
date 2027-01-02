import {useState} from "react";
import {Editions} from "./Editions";
import type {Scheduled} from "./steps";
import type {Language} from "./labels";
import {pageRequests} from "./pageRequests";
import {Icon} from "./icons";

export function followups(rows:Scheduled[]){
  return rows.flatMap(step=>{
    const seen=new Set<string>();
    return pageRequests(step).flatMap(({id,title})=>{
      if(seen.has(title))return [];
      seen.add(title);
      return [{step,title,id}];
    });
  });
}
type Props={rows:Scheduled[];pending:ReturnType<typeof followups>;lang:Language;saved:(row:Scheduled)=>void};
export function ReadingFollowups({rows,pending,lang,saved}:Props){
  const [opened,select]=useState<typeof pending[number]>();
  const ar=lang==="ar";
  const current=opened && rows.find(row=>row.id===opened.step.id && !!row.isPrivate===!!opened.step.isPrivate);
  // Keep the saved card available for undo or final-page confirmation, never after session undo.
  const answered=opened && current?.reading && !pending.some(p=>p.id===opened.id) &&
    Object.values(current.records??{}).some(r=>r.pageRequest===opened.id && r.completedAt);
  const requests=answered?[...pending,{...opened,step:current}]:pending;
  return <>{requests.map(({step,title,id})=>{
    const expanded=opened?.id===id && !!current;
    const hidden=step.isPrivate && !expanded;
    const known=step.reading!.titles.includes(title);
    const label=hidden?(ar?"فتح المتابعة الخاصة":"Open private follow-up"):(ar?"استكمال الصفحات":"Update reading");
    return <section className="page-followup" key={id}>
      <strong>{answered && expanded?(ar?"تم تسجيل القراءة":"Reading recorded"):hidden?(ar?"تذكير خاص":"Private reminder"):
        (ar?"استكمل الصفحات عندما يناسبك":"Update your pages when convenient")}</strong>
      <button type="button" aria-expanded={expanded} onClick={()=>select(expanded?undefined:{step,title,id})}>
        <Icon name={hidden?"concealed":"books"}/>{expanded?(ar?"إخفاء التفاصيل":"Hide details"):label}
        {!hidden && !expanded && <bdi>{title}</bdi>}
      </button>
      {expanded && <>
        {!known && !!step.reading!.titles.length && <small>{ar?"اختر الكتاب الذي قرأته في هذه الجلسة.":"Choose the book you read in this session."}</small>}
        <Editions step={step} reminderTitle={title} lang={lang} saved={saved}/>
      </>}
    </section>;
  })}</>;
}
