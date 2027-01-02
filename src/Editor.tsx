import {cleanSites} from "./JobSearch";
import {exchangeError,rebase,savedExchange} from "./exchange";
import {FundingFields} from "./FundingFields";
import {BalanceAllocated,FundingConflict,cleanFunding,fundingError,type FundingError} from "./funding";
import {MoneyFields} from "./MoneyFields";
import {amount,deviceCurrency,latestFinance,FinanceConflict} from "./money";
import {BookEditor} from "./BookEditor";
import {UniversityForm} from "./University";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Impact,blankStage,StageFields,invalidStage,Choice, modeOf, type Mode } from "./Measurement";
import { hasRecords,weekError,type WeekError } from "./weeks";
import { TimeTaken } from "./freeTime";
import { Availability } from "./Availability";
import {AlertType} from "./AlertType";
import { WeeklyFields } from "./Weekly";
import { MeasureFields, measureError, type MeasureError } from "./Quantity";
import { DreamFields, estimateValue } from "./Dream";
import { PhotoPicker } from "./PhotoPicker";
import { Icon } from "./icons";
import { copy, dayLabel, timeLabel, type Language } from "./labels";
import { localDay, AppointmentConflict, OutcomeConflict, WeeklyConflict, MeasureChanged, schedule, type Measurements, type Scheduled, type Step } from "./steps";

function defaultStep(): Step {
  const next = new Date();
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return { goal: "", action: "", date: localDay(next), time: String(next.getHours()).padStart(2, "0") + ":00" };
}

type Field = "goal" | "action" | "date" | "time";

type Props = {
  walletGoal?:()=>void;
  startWallet?:()=>void;
  lang: Language;
  initial?: Scheduled;
  steps: Scheduled[];
  appointments: Scheduled[];
  active?: boolean;
  onSave: (step: Scheduled, rows: Scheduled[]) => void;
  cancel?: () => void;
};

export function Editor(props:Props){
  if(props.initial?.university)return <UniversityForm {...props}/>;
  return <TemplateEditor {...props}/>;
}

function TemplateEditor(props:Props){
  const [reading,choose]=useState(false);
  if(props.initial?.reading)return <BookEditor {...props} cancel={()=>props.cancel?.()}/>;
  return <>
    {!props.initial && props.active!==false && !reading && <button className="book-start" type="button" onClick={()=>choose(true)}>
      <Icon name="books"/>{props.lang==="ar"?"قراءة كتب":"Read books"}<Icon name="arrow"/>
    </button>}
    {reading && <BookEditor {...props} cancel={()=>choose(false)}
      onSave={(step,rows)=>{choose(false);props.onSave(step,rows);}}/>}
    <StepEditor {...props} active={!reading && props.active!==false}/>
  </>;
}

function StepEditor({ startWallet, walletGoal, lang, steps, appointments, initial, active = true, onSave, cancel }: Props) {
  const text = copy[lang];
  const [draft, setDraft] = useState<Step | undefined>(()=>initial?.finance?{...initial,finance:latestFinance(appointments)}:initial);
  const field = (name: string) => initial ? "edit-" + name : name;
  const values = draft ?? defaultStep();
  const [calendar,setCalendar]=useState<Scheduled[]>();
  const selectedDates=useRef<string[]>([]);
  const otherBooking=useRef<{dates:string[];duration?:number}>({dates:[]});
  const [estimate, setEstimate] = useState(initial?.goalProgress?.toString());
  const [error, setError] = useState<FundingError | "jobSites" | "funding-conflict" | "currency" | "finance-conflict" | "income" | Field | `stage-${number}` | "time-taken" | "appointment-conflict" | "outcome-conflict" | "weekly-conflict" | WeekError | MeasureError | "storage" | "dream" | "estimate">();
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [linkedPublic,setLinkedPublic] = useState(false);
  const [resumed,resume] = useState(false);
  useEffect(()=>{ if (!active) resume(false); },[active]);
  const [baseline,setBaseline]=useState(initial);
  const [conflict,setConflict]=useState<MeasureChanged>();
  const saving = useRef(false);
  const choices=useRef<Measurements>({...initial?.inactive});
  function select(mode:Mode){
    if(conflict || mode===modeOf(values)) return;
    let duration=values.duration;
    if((mode==="weekly")!==!!values.weekly){
      const other=otherBooking.current;
      otherBooking.current={dates:selectedDates.current,duration};
      selectedDates.current=other.dates;
      duration=other.duration;
    }
    const cache=choices.current;
    if(values.measure) cache.measure=values.measure;
    if(values.weekly) cache.weekly=values.weekly;
    if(values.stages) cache.stages=values.stages;
    setDraft({...values,
      measure:mode==="quantity"?cache.measure ?? {name:"",unit:"",amount:""}:undefined,
      duration,
      weekly:mode==="weekly"?cache.weekly ?? {days:[],minutes:"20",exceptions:{}}:undefined,
      stages:mode==="stages"?cache.stages ?? [blankStage(),blankStage()]:undefined
    });
    setError(undefined);
  }

  function input(name: Field) {
    return {
      name, value: values[name], required: true,
      "aria-invalid": name === error,
      "aria-describedby": name === error ? field("entry-error") : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setDraft({ ...values, [name]: event.target.value });
        if (error === name || error === "storage") setError(undefined);
      },
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || preparing || conflict) return;
    const dream = values.dream?.trim().normalize();
    const goalProgress = estimateValue(estimate ?? "");
    const required = ["goal", "action", "date", "time"] as const;
    const jobSites=values.jobSites && cleanSites(values.jobSites);
    const invalid = (values.jobSites && !jobSites?"jobSites":undefined) ?? (values.finance && !values.finance.currency ? "currency" : undefined) ??
      (values.finance && !amount(values.finance.income) ? "income" : undefined) ??
      (!initial?.goalCurrency && values.funding && values.goalCurrency!==values.finance?.currency && values.funding.exchange?.base!==values.finance?.currency?"fundingCurrency":undefined) ??
      (values.funding?.exchange?.base===values.finance?.currency?exchangeError(values.funding?.exchange):undefined) ??
      fundingError(values.funding) ?? invalidStage(values.stages) ?? measureError(values.measure) ?? required.find(name => !values[name].trim()) ?? weekError(values.weekly) ??
      (dream === "" ? "dream" : Number.isNaN(goalProgress) ? "estimate" : undefined);
    if (invalid) {
      setError(invalid);
      event.currentTarget.querySelector<HTMLInputElement>("[name=" + (invalid==="fundingCurrency"?"cost":invalid) + "]")?.focus();
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const funding=values.funding && cleanFunding(values.funding);
      if(funding)funding.exchange=savedExchange(funding.exchange,values.goalCurrency,values.finance?.currency);
      const finance=values.finance && {...values.finance,income:amount(values.finance.income)!};
      const result = await schedule({...values,jobSites,funding,finance,dream,goalProgress,
        goal:values.goal.trim(),action:values.action.trim()},baseline,selectedDates.current);
      choices.current={};
      selectedDates.current=[];otherBooking.current={dates:[]};setCalendar(undefined);
      setDraft(undefined);
      setLinkedPublic(false);
      resume(false);
      setEstimate(undefined);
      setError(undefined);
      onSave(result.step, result.rows);
    } catch (reason) {
      if(reason instanceof BalanceAllocated){
        setError("allocated");
      }else if(reason instanceof FundingConflict){
        setError("funding-conflict");
      }else if(reason instanceof FinanceConflict){
        setError("finance-conflict");
      }else if(reason instanceof TimeTaken){
        requestAnimationFrame(()=>document.getElementById(field("time-taken"))?.focus());
        setCalendar(reason.latest);setError("time-taken");
      }else if(reason instanceof AppointmentConflict){
        setError("appointment-conflict");
      }else if(reason instanceof OutcomeConflict){
        setError("outcome-conflict");
      }else if(reason instanceof WeeklyConflict){
        setError("weekly-conflict");
        requestAnimationFrame(()=>document.getElementById(field("weekly-conflict"))?.focus());
      }else if(reason instanceof MeasureChanged){
        setConflict(reason);
        requestAnimationFrame(()=>document.getElementById(field("quantity-conflict"))?.focus());
      }else setError("storage");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const warning = (key: Field) => error === key &&
    <span role="alert" id={field("entry-error")}>{text.required}</span>;

  if (!active) return null;
  const concealed = linkedPublic && !steps.some(step=>step.dream===values.dream?.trim().normalize());
  if (!initial && draft && !resumed && (concealed || draft.isPrivate)) {
    return <>
      <button className="privacy-control" type="button" onClick={()=>{
        setDraft({...values,isPrivate:true});
        resume(true);
      }}><Icon name="concealed"/>{lang==="ar"?"متابعة المسودة الخاصة":"Resume private draft"}</button>
      <button className="cancel" type="button" onClick={cancel}>{text.cancel}</button>
    </>;
  }
  return <form noValidate onSubmit={submit}>
    <fieldset disabled={busy}>
      {!initial && !values.goal && !values.action && !values.finance && <button type="button" className="book-start" onClick={()=>{
        setDraft({...values,jobSites:[],goal:lang==="ar"?"بحث عن عمل":"Job search",action:lang==="ar"?"مراجعة فرص العمل":"Review job openings"});
        setError(undefined);
        document.getElementById(field("goal"))?.focus();
      }}><Icon name="goal"/>{lang==="ar"?"بحث عن عمل":"Job search"}<Icon name="arrow"/></button>}
      <label htmlFor={field("goal")}>{text.goal}</label>
      <div className="field"><Icon name="goal" />
        <input autoFocus={!!initial} id={field("goal")} dir="auto" placeholder={text.goalHint} {...input("goal")} />
      </div>
      {warning("goal")}
      {initial?.goalCurrency && <strong>{lang==="ar"?"عملة الهدف":"Goal currency"} · {initial.goalCurrency}</strong>}
      {error==="finance-conflict" && <p role="alert">{lang==="ar"?"تغيّرت إعدادات المال في نافذة أخرى. أعد فتح التطبيق قبل الحفظ.":"Financial settings changed elsewhere. Reopen the app before saving."}</p>}
      {values.jobSites && <div className="job-fields">
        <label htmlFor={field("sites")}>{lang==="ar"?"روابط البحث (اختياري)":"Search links (optional)"}</label>
        <small id={field("siteHint")}>{lang==="ar"?"رابط HTTPS واحد في كل سطر. تفتح المواقع باختيارك فقط.":"One HTTPS link per line. Sites open only when you choose them."}</small>
        <textarea dir="ltr" id={field("sites")} name="jobSites" autoComplete="off" spellCheck={false}
          aria-invalid={error==="jobSites"} aria-describedby={field("siteHint")} value={values.jobSites.join("\n")}
          onChange={e=>{setDraft({...values,jobSites:e.target.value.split("\n")});setError(undefined);}}/>
        {error==="jobSites" && <p role="alert">{lang==="ar"?"أدخل روابط HTTPS صالحة دون بيانات دخول.":"Enter valid HTTPS links without login details."}</p>}
      </div>}
      {!initial && !values.jobSites && startWallet && <button type="button" className="dream-toggle" onClick={startWallet}>
        {lang==="ar"?"إنشاء هدف من المحفظة":"Create goal in wallet"}
      </button>}
      {!values.jobSites && !initial?.finance && <button type="button" className="dream-toggle money-toggle" aria-pressed={!!values.finance}
        onClick={()=>{
          if(walletGoal){walletGoal();return;}
          setDraft({...values,funding:undefined,goalCurrency:undefined,finance:values.finance?undefined:latestFinance(appointments)??{income:"",currency:deviceCurrency(),variable:false,version:0}});
          setError(undefined);
        }}>{lang==="ar"?"هدف مالي":"Financial goal"}</button>}
      {values.finance && <MoneyFields lang={lang} value={values.finance} error={error==="income" || error==="currency"?error:undefined}
        change={finance=>{
          setDraft({...values,finance,funding:rebase(values.funding,finance.currency)});
          setError(undefined);
        }}/>}
      {error==="funding-conflict" && <p role="alert">{lang==="ar"?"تغيّر التمويل في نافذة أخرى. أعد فتح الهدف قبل التعديل.":"Funding changed in another tab. Reopen the goal before editing."}</p>}
      {values.finance && <FundingFields lang={lang} value={values.funding} existing={!!initial?.funding} locked={!!initial?.goalCurrency} base={values.finance.currency}
        currency={values.goalCurrency??values.finance.currency}
        error={error==="rate" || error==="rateDate" || error==="fundingCurrency" || error==="allocated" || error==="cost" || error==="previous" || error==="source" || error==="extra"?error:undefined}
        change={(funding,choice)=>{
          const goalCurrency=funding?choice??values.goalCurrency??values.finance?.currency:initial?.goalCurrency;
          setDraft({...values,funding,goalCurrency});
          setError(undefined);
        }}/>}
      <Choice lang={lang} mode={modeOf(values)} locked={hasRecords(initial)} resolving={!!conflict} select={select}/>
      {values.stages && <StageFields lang={lang} stages={values.stages} error={error} change={stages=>{
        setDraft({...values,stages});
        setError(undefined);
      }}/>}
      {values.measure && <MeasureFields lang={lang} value={values.measure} error={error} change={measure=>{
        setDraft({...values,measure});
        if(error?.startsWith("measure-") || error==="storage") setError(undefined);
      }}/>}
      {conflict && <div role="alert" id={field("quantity-conflict")} tabIndex={-1}>
        {lang==="ar"?"تغيّر القياس في نافذة أخرى. انسخ تعديلك قبل استعادة آخر قياس محفوظ.":"The measure changed elsewhere. Copy your edits before restoring the latest measure."}
        <button type="button" className="dream-toggle" onClick={()=>{
          setDraft({...values,measure:conflict.latest});
          setBaseline({...initial!,measure:conflict.latest});
          setConflict(undefined);
        }}>{lang==="ar"?"استعادة القياس المحفوظ":"Restore saved measure"}</button>
      </div>}
      <DreamFields fixed={initial?.isPrivate} lang={lang} steps={steps} name={values.dream} value={estimate} error={error}
        onName={dream=>{
          setLinkedPublic(!!dream && steps.some(step=>step.dream===dream.trim().normalize()));
          setDraft({...values,dream});
          if (error === "dream" || error === "estimate" || error === "storage") setError(undefined);
        }}
        onValue={value=>{
          setEstimate(value);
          if (error === "estimate" || error === "storage") setError(undefined);
        }}/>
      {active && <PhotoPicker lang={lang} value={values.photo} preparing={preparing} setPreparing={setPreparing}
        onChange={photo => { setDraft({ ...values, photo }); if (error === "storage") setError(undefined); }} />}
      <label htmlFor={field("action")}>{text.step}</label>
      <div className="field"><Icon name="step" />
        <input id={field("action")} dir="auto" placeholder={text.stepHint} {...input("action")} />
      </div>
      {warning("action")}
      <div className="when">
        <div>
          <label htmlFor={field("date")}>{values.weekly ? text.weeklyStart : text.goalStart}</label>
          <div className="field"><Icon name="calendar" />
            <span aria-hidden="true">{values.date ? dayLabel(values.date, lang) : "—"}</span>
            <input id={field("date")} type="date" {...input("date")} />
          </div>
          {warning("date")}
        </div>
        <div>
          <label htmlFor={field("time")}>{text.time}</label>
          <div className="field"><Icon name="clock" />
            <span aria-hidden="true">{values.time ? timeLabel(values.time, lang) : "—"}</span>
            <input id={field("time")} type="time" {...input("time")} />
          </div>
          {warning("time")}
        </div>
      </div>
      {values.weekly && <AlertType lang={lang} sound={!!values.soundAlarm} set={soundAlarm=>setDraft({...values,soundAlarm})}/>}
      {values.weekly && <WeeklyFields lang={lang} weekly={values.weekly} time={values.time} error={error}
        change={weekly=>{
          setDraft({...values,weekly});
          if(error?.startsWith("week-") || error==="storage") setError(undefined);
        }}/>}
      {active && values.date && <Availability key={values.date} date={values.date} lang={lang} appointments={calendar??appointments}
        exclude={initial?.id} weekly={values.weekly} duration={values.duration} chosen={selectedDates.current} time={values.time} choose={(date,time,duration)=>{
          setError(undefined);
          if(!values.weekly){
            selectedDates.current=[date];
            setDraft({...values,date,time,duration});return;
          }
          const day=new Date(date).getUTCDay();
          selectedDates.current=[...selectedDates.current.filter(d=>new Date(d).getUTCDay()!==day),date];
          const pattern=values.weekly;
          const days=Array.from(new Set([...pattern.days,day])).sort();
          const exceptions={...pattern.exceptions,[day]:{time,minutes:String(duration)}};
          setDraft({...values,weekly:{...pattern,days,exceptions}});
        }}/>}
      {error==="time-taken" && <p id={field("time-taken")} tabIndex={-1} role="alert">{lang==="ar"?"لم يعد الوقت المختار متاحًا. اختر فترة شاغرة أخرى.":"That time is no longer available. Choose another period."}</p>}
      {error==="appointment-conflict" && <p role="alert">{lang==="ar"?"حلّ الموعد أو حُسمت الخطوة، أو اخترت وقتًا مضى. احتفظ بالموعد وعدّل وقت التنفيذ من تفاصيل التوقيت.":"Only open future appointments can move to another future time. Use Timing details to correct execution."}</p>}
      {error==="weekly-conflict" && <p id={field("weekly-conflict")} tabIndex={-1} role="alert">
        {lang==="ar"?"تغيّر التكرار أو سُجّل إنجاز في نافذة أخرى. انسخ تعديلاتك وأعد فتح التطبيق لمراجعة الجدول.":"The schedule or a completion changed elsewhere. Copy your edits and reopen the app to review the schedule."}
      </p>}
      {!initial && <>
        <button className="privacy-control private-switch" type="button" role="switch" disabled={concealed} aria-checked={!!values.isPrivate}
          onClick={()=>{resume(!values.isPrivate);setDraft({...values,isPrivate:!values.isPrivate});}}>
          <Icon name="concealed"/>{lang==="ar"?"حفظ كخاص":"Save privately"}<span/>
        </button>
        {values.isPrivate && <p className="privacy-note">{lang==="ar"
          ?"سيُحجب الحلم وكل أهدافه. يمكن فتحه من «لوحتي» ثم «الأحلام الخاصة» دون رمز."
          :"This hides the whole dream and all its goals. Anyone can open it in My board → Private dreams without a passcode."}</p>}
      </>}
      {baseline && <Impact lang={lang} initial={baseline} draft={values}/>}
      {error==="outcome-conflict" && <p role="alert">{lang==="ar"?"تغيّر القياس في نافذة أخرى. انسخ تعديلاتك وأعد فتح التطبيق.":"The outcome changed elsewhere. Copy your edits and reopen the app."}</p>}
      {error === "storage" && <p role="alert">{text.failed}</p>}
      <button className="primary" disabled={preparing || !!conflict}><Icon name="check" />{busy ? text.saving : initial ? text.saveEdit : text.save}</button>
      {cancel && <button className="cancel" type="button" onClick={() => {
        choices.current={};
        selectedDates.current=[];otherBooking.current={dates:[]};setCalendar(undefined);
        setDraft(undefined);
        setLinkedPublic(false);
        resume(false);
        setEstimate(undefined);
        setError(undefined);
        cancel();
      }}>{text.cancel}</button>}
    </fieldset>
  </form>;
}
