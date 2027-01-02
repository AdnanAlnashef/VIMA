import {CareerOffer} from './CareerOffer';
import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { MemoryEntry } from "./Memory";
import { skipText } from "./labels";
import { Icon } from "./icons";
import type { Language } from "./labels";
import { stepActionId,stepKey,history } from "./weeks";
import { setCompletion, type Scheduled } from "./steps";
import { Timing } from "./Timing";
import "./completion.css";

const messages = {
  ar: { tally:"الخطوات المنجزة", of:"من", confirm:"أنجزت", undo:"تراجع", done:"مكتملة", pending:"بانتظار التأكيد",
    first:"أولى خطواتك مكتملة", reverted:"أُلغي تأكيد الخطوة", failed:"تعذّر حفظ التغيير. حاول مرة أخرى." },
  en: { tally:"Steps completed", of:"of", confirm:"Done", undo:"Undo", done:"Completed", pending:"Awaiting confirmation",
    first:"Your first step is complete", reverted:"Completion undone", failed:"Couldn’t save the change. Try again." },
};

export function Tally({steps, lang}: {steps:Scheduled[]; lang:Language}) {
  const count = steps.filter(s => s.completedAt).length;
  const number = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en");
  const t = messages[lang];
  return <div className="tally"><span>{t.tally}</span>
    <strong>{number.format(count)} {t.of} {number.format(steps.filter(s=>!s.planned || !s.skippedAt).length)}</strong>
  </div>;
}

export function useCompletion(steps: Scheduled[] | undefined, setSteps: Dispatch<SetStateAction<Scheduled[] | undefined>>,
  heading: RefObject<HTMLHeadingElement | null>, lang: Language) {
  const lock = useRef(false);
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState<string>();
  const [milestone, setMilestone] = useState<string>();
  const [result, setResult] = useState<{key:"first"|"done"|"reverted"; action:string}>();
  const context = useRef(0);

  function reset() {
    context.current++;
    setMilestone(undefined);
    setResult(undefined);
  }

  async function change(step: Scheduled, harvest:boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(step.id);
    reset();
    const view = context.current;
    setError(undefined);
    try {
      const first = !step.completedAt && !history(steps ?? []).some(item => item.completedAt);
      const updated = await setCompletion(step, !step.completedAt);
      setSteps(items => items?.map(item => item.id === step.id ? updated : item));
      if (view !== context.current) return;
      if (first) setMilestone(stepKey(step));
      setResult({key:first ? "first" : !step.completedAt ? "done" : "reverted", action:updated.action});
      if (harvest) heading.current?.focus({preventScroll:true});
    } catch {
      setError(stepKey(step));
    } finally {
      lock.current = false;
      setBusy(undefined);
    }
  }
  const notice = result ? messages[lang][result.key] + " · " + result.action : "";
  function saved(updated:Scheduled) {
    setSteps(items=>items?.map(item=>item.id===updated.id ? updated : item));
  }
  function timed(step:Scheduled,updated:Scheduled){
    saved(updated);
    if(step.completedAt) return;
    reset();setError(undefined);
    const first=!history(steps??[]).some(item=>item.completedAt);
    if(first) setMilestone(stepKey(step));
    setResult({key:first?"first":"done",action:updated.action});
  }
  return {change, timed, saved, busy, error, milestone, notice, reset};
}

export function Completion({step,lang,state,onChange,onTimed}: {
  step:Scheduled; lang:Language; state:ReturnType<typeof useCompletion>; onChange:()=>void; onTimed?:()=>void;
}) {
  const lastTap = useRef<{x:number;y:number;at:number}>(undefined);
  const done = !!step.completedAt;
  const first = done && state.milestone === stepKey(step);
  const t = messages[lang];
  const label = stepActionId(step);
  return <>
    <div className={done ? "step-actions finished" : "step-actions"}>
      <span className="step-state">
        {done && <Icon name={first ? "milestone" : "confirmed"}/>}
        {!done && <Icon name={step.skippedAt?"skipped":"orbit"}/>}
        {first ? t.first : done ? t.done : step.skippedAt ? (skipText(step.planned,lang)) : t.pending}
      </span>
      <button type="button" aria-describedby={label} aria-disabled={state.busy !== undefined}
        onClick={event=>{
          if (!done && event.detail) lastTap.current={x:event.clientX,y:event.clientY,at:performance.now()};
          onChange();
        }}><Icon name={done ? "undo" : "check"}/>{done ? t.undo : step.university==="submission"?(lang==="ar"?"تأكيد التسليم":"Confirm submission"):t.confirm}</button>
    </div>
    {done && <MemoryEntry step={step} lang={lang} first={first} saved={state.saved} lastTap={lastTap.current}/>}
    {step.memory && !done && <p className="memory-hint">{lang==="ar"?"الذكرى محفوظة وتظهر عند إعادة التأكيد.":"Memory retained. Confirm again to view it."}</p>}
    <Timing key={stepKey(step)} step={step} lang={lang} saved={(row,performed)=>{
      if(performed){onTimed?.();state.timed(step,row);}else state.saved(row);
    }}/>
    {done && !step.finance && !step.funding && !step.jobSites &&
      <CareerOffer key={stepKey(step)+step.completedAt} step={step} lang={lang}/>}
    {state.error === stepKey(step) && <p role="alert">{t.failed}</p>}
  </>;
}
