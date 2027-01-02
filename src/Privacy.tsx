import {searchHistory} from './searchHistory';
import {JobSites,JobResult} from "./JobSearch";
import {IncomeGoalCard} from "./IncomeGoal";
import {CostTotal,Equivalent} from "./ExchangeFields";
import {latestFinance} from "./money";
import {FundingSummary} from "./FundingFields";
import {LanguageResult,readingTotals} from "./LanguageResult";
import {BookProgress} from "./BookEditor";
import {BookDates} from "./BookDatesPanel";
import {Editions} from "./Editions";
import {AlarmChoice} from "./AlarmChoice";
import { useEffect, useRef, useState } from "react";
import { changeVisibility, type Scheduled } from "./steps";
import { copy, locales, type Language } from "./labels";
import { Review } from "./Review";
import { Outcome } from "./Measurement";
import { Quantity } from "./Quantity";
import { Editor } from "./Editor";
import { WeekStrip,durationLabel } from "./Weekly";
import { localDay } from "./steps";
import { stepActionId,stepKey,weekOf,datesFrom,sessions,nextSession } from "./weeks";
import { Icon } from "./icons";
import { DreamPhoto } from "./PhotoPicker";
import { GoalProgress, When } from "./Dream";
import { Completion, useCompletion } from "./Completion";
import "./privacy.css";

const words = {
  ar: {
    title:"الأحلام الخاصة", open:"فتح الحلم الخاص", hide:"جعل الحلم خاصًا", confirm:"تأكيد الإخفاء",
    explain:"سيُحجب الحلم وأهدافه وصوره عن العرض العام. يمكنك فتحه من «لوحتي» ثم «الأحلام الخاصة».",
    access:"يخفي هذا الخيار التفاصيل من العرض العام. يمكن لأي شخص يستخدم الجهاز فتحها هنا دون رمز.",
    restore:"إعادة للعرض العام", warning:"سيظهر الحلم وكل أهدافه وصوره ونتائجه في العرض العام.",
    show:"تأكيد الإظهار", failure:"تعذّر تغيير الخصوصية. أعد فتح اللوحة وحاول مجددًا.",
    empty:"لا توجد أحلام خاصة.", hidden:"أُخفي الحلم", visible:"أُعيد الحلم للعرض العام",
    emptyBoard:"لا توجد أهداف في العرض العام.", resume:"متابعة التعديل الخاص",
    idle:"أهلًا بك. يوم هادئ.", generic:"حلم خاص",
  },
  en: {
    title:"Private dreams", open:"Open private dream", hide:"Make dream private", confirm:"Confirm hiding",
    explain:"This hides the dream, its goals and photos from public views. Find it under My board → Private dreams.",
    access:"Details are hidden from public views. Anyone using this device can open them here without a passcode.",
    restore:"Return to public view", warning:"This dream, its goals, photos and results will appear in public views.",
    show:"Confirm showing", failure:"Couldn’t change visibility. Reopen the board and try again.",
    empty:"No private dreams.", hidden:"Dream hidden", visible:"Dream returned to public view",
    emptyBoard:"No goals in public view.", resume:"Resume private edit",
    idle:"Welcome. Enjoy a quiet day.", generic:"Private dream",
  },
};
export const privacy = words;

type Update = {update:Parameters<typeof useCompletion>[1]};
type Props = {lang:Language; steps:Scheduled[]; changed:(rows:Scheduled[],hide:boolean)=>void};

export function VisibilityAction({lang, steps, changed, hide}:Props & {hide:boolean}) {
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const t = words[lang];
  const control = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(confirm) cancel.current?.focus();},[confirm]);
  async function apply() {
    if (busy) return;
    setBusy(true);
    try {
      const rows = await changeVisibility(steps,hide);
      changed(rows,hide);
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return <div className="visibility-action">
    <button className="privacy-control" ref={control} aria-expanded={confirm} disabled={busy}
      onClick={()=>setConfirm(!confirm)}><Icon name={hide?"concealed":"reveal"}/>{hide?t.hide:t.restore}</button>
    {confirm && <div className="privacy-note">
      <p>{hide?t.explain:t.warning}</p>
      {hide && <p>{t.access}</p>}
      {failed && <p role="alert">{t.failure}</p>}
      <div className="actions">
        <button className="primary" disabled={busy} onClick={apply}>{hide?t.confirm:t.show}</button>
        <button className="cancel" ref={cancel} disabled={busy} onClick={()=>{
          setConfirm(false);
          control.current?.focus();
        }}>{copy[lang].cancel}</button>
      </div>
    </div>}
  </div>;
}

export function PrivateShelf({now,lang,steps,changed,update,editionSaved,financialSaved,budget,budgetSaved}:Props & {budgetSaved:(rows:Scheduled[])=>void;budget:React.ReactNode;financialSaved:(row:Scheduled)=>void;now:string;editionSaved:(row:Scheduled)=>void} & Update) {
  const [open,setOpen] = useState(false);
  const [editing,setEditing] = useState<Scheduled>();
  const [masked,setMasked] = useState(false);
  const [selected,setSelected] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const t = words[lang];
  const groups = new Map<string|number,Scheduled[]>();
  for (const row of steps) {
    if (!row.isPrivate) continue;
    const key = row.dream ?? row.id;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key,[row]);
  }
  const member = steps.find(row=>row.isPrivate && row.id===selected);
  const group = member && groups.get(member.dream ?? member.id);

  function close() {
    dialog.current?.close();
    setEditing(undefined);
    setMasked(false);
    setSelected(undefined);
    setOpen(false);
    opener.current?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if (!open) return;
    dialog.current?.showModal();
    if (!editing || masked) title.current?.focus();
    const leave = ()=>{
      if (!document.hidden) return;
      // The system camera can background the app during an edit.
      const memory = dialog.current?.querySelector<HTMLDialogElement>(".memory-sheet");
      if (editing || memory || dialog.current?.querySelector(".budget form")) {
        dialog.current?.querySelector<HTMLDialogElement>(".photo-preview[open]")?.close();
        memory?.close();
        setMasked(true);
      }
      else close();
    };
    document.addEventListener("visibilitychange",leave);
    window.addEventListener("pagehide",close);
    return ()=>{
      document.removeEventListener("visibilitychange",leave);
      window.removeEventListener("pagehide",close);
    };
  },[open,selected,editing,masked]);

  return <>
    <button ref={opener} className="private-access" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Icon name="concealed"/>{t.title}
    </button>
    {open && <dialog className="private-shelf" ref={dialog} aria-labelledby="private-title" onCancel={event=>{if(event.target===event.currentTarget) close();}}>
      <div className="shelf-bar">
        <h2 tabIndex={-1} ref={title} id="private-title"><Icon name="concealed"/>{t.title}</h2>
        <button aria-label={copy[lang].close} onClick={close}><Icon name="dismiss"/></button>
      </div>
      {masked && <button className="privacy-control" onClick={()=>{
        setMasked(false);
        requestAnimationFrame(()=>{
          dialog.current?.querySelector<HTMLDialogElement>(".memory-sheet")?.showModal();
          dialog.current?.querySelector<HTMLDialogElement>(".photo-preview:has(img)")?.showModal();
        });
      }}><Icon name="reveal"/>{t.resume}</button>}
      {editing ? <>
        <div hidden={masked}>
          <Editor appointments={steps} initial={editing} lang={lang} steps={[]} cancel={()=>setEditing(undefined)}
            onSave={(row,rows)=>{update(rows);financialSaved(row);setEditing(undefined);}}/>
        </div>
      </> : group ? <div hidden={masked}>{group.some(row=>row.finance) && budget}<PrivateDream budgetSaved={budgetSaved} editionSaved={editionSaved} now={now} edit={setEditing} all={steps} update={update} steps={group} lang={lang} changed={(rows,hide)=>{close();changed(rows,hide);}}/></div> :
        <>
          <p className="privacy-note">{t.access}</p>
          {!groups.size && <p>{t.empty}</p>}
          {Array.from(groups.values(),([first],i)=>
            <button key={first.id} className="private-row" onClick={()=>setSelected(first.id)}>
              <Icon name="dream"/>{t.open} {(i+1).toLocaleString(locales[lang])}<Icon name="arrow"/>
            </button>)}
        </>}
    </dialog>}
  </>;
}

function PrivateDream({now,steps,lang,changed,update,edit,all,editionSaved,budgetSaved}:Props & {budgetSaved:(rows:Scheduled[])=>void;now:string;editionSaved:(row:Scheduled)=>void} & Update & {
  edit:(step:Scheduled)=>void; all:Scheduled[];
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const attempts=searchHistory(steps);
  const completion = useCompletion(all,update,heading,lang);
  const base=latestFinance(all)?.currency??"";
  const totals=readingTotals(all.filter(r=>r.isPrivate));
  const weekly=steps.some(row=>row.weekly);
  const [week,setWeek]=useState(()=>weekOf(steps.filter(s=>s.weekly).map(s=>s.date).sort()[0] > localDay()
    ? steps.filter(s=>s.weekly).map(s=>nextSession(s,s.date).date).sort()[0] : localDay()));
  const rows=steps.flatMap(row=>weekly && !row.weekly && weekOf(row.date)!==week?[]:sessions(row,week));
  return <>
    <CostTotal rows={steps} base={base} lang={lang} privateView/>
    <h3 dir="auto">{steps[0].dream ?? words[lang].generic}</h3>
    <div className="sr-complete" aria-live="polite">{completion.notice}</div>
    {steps.map(s=>s.reading && <BookProgress key={"progress"+s.id} reading={s.reading} lang={lang} details={{step:s,now}}/>)}
    {steps.filter(s=>s.reading).map(s=><BookDates key={"dates"+s.id} step={s} lang={lang} saved={editionSaved}/>)}
    {steps.filter(s=>s.reading).map(s=><Editions key={s.id} step={s} lang={lang} saved={editionSaved}/>)}
    <Review all={all} rows={steps} now={now} lang={lang} saved={completion.saved}/>
    {weekly && <WeekStrip rows={steps} week={week} lang={lang}
      move={delta=>setWeek(delta?datesFrom(week,delta):weekOf(localDay()))}/>}
    {rows.map(row=><article className="step-card" key={stepKey(row)}>
      {row.photo && <DreamPhoto image={row.photo} lang={lang}/>}
      <div id={stepActionId(row)}>
        <strong dir="auto">{row.goal}</strong>
        <p dir="auto">{row.action}</p>
        <When step={row} lang={lang}/>
        {row.duration && <small> · {durationLabel(row.duration,lang)}</small>}
      </div>
      <AlarmChoice slot={row} lang={lang} now={now} saved={saved=>
        update(rows=>rows?.map(r=>r.id===saved.id?{...r,alarms:saved.alarms}:r))}/>
      <IncomeGoalCard rows={all} saved={budgetSaved} row={row} lang={lang}/>
      {row.goalCurrency && <small className="money-unit">{lang==="ar"?"هدف مالي":"Financial goal"} · {row.goalCurrency}</small>}
        {row.goalCurrency && row.funding && <FundingSummary value={row.funding} currency={row.goalCurrency} lang={lang}/>}
      {row.goalCurrency && row.funding && <Equivalent value={row.funding} currency={row.goalCurrency} base={base} lang={lang}/>}
      <Outcome step={row} lang={lang} saved={completion.saved}/>
      {row.jobSites && <JobSites links={row.jobSites} lang={lang}/> }
      <Quantity step={row} saved={completion.saved} lang={lang}/>
      <GoalProgress step={row} lang={lang}/>
      <Completion lang={lang} step={row} state={completion} onChange={()=>completion.change(row,false)}/>
      {row.jobSites && <JobResult activity={attempts(row)} key={stepKey(row)+'-job-'+(row.completedAt??'')} step={row} lang={lang} saved={completion.saved}/>}
        <LanguageResult step={row} lang={lang} totals={totals} saved={editionSaved}/>
      <button className="privacy-control" disabled={completion.busy!==undefined} aria-describedby={stepActionId(row)}
        onClick={()=>edit(steps.find(s=>s.id===row.id)!)}><Icon name="edit"/>{copy[lang].edit}</button>
    </article>)}
    <VisibilityAction lang={lang} steps={steps} changed={changed} hide={false}/>
  </>;
}
