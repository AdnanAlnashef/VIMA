import { useEffect, useRef, useState } from "react";
import { copy, dayLabel, numericDate, locales, type Language } from "./labels";
import { Icon } from "./icons";
import { localDay, type Scheduled } from "./steps";

import {completedIn,duration,milestones,performed,within,type Period} from "./periodFacts";
import {stepKey} from "./weeks";
const modes = ["annual", "december", "custom"] as const;
type Mode = typeof modes[number];
type SavedYear = Period & { mode: Mode };
const key = "vima.year";

function presets(start: string) {
  // Subtract one calendar day from the anniversary. A leap-day start rolls
  // to March 1 before subtraction, so the final day is February 28.
  const next = new Date(start + "T12:00:00Z");
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  next.setUTCDate(next.getUTCDate() - 1);
  return {
    annual: { start, end: next.toISOString().slice(0, 10) },
    december: { start, end: start.slice(0, 4) + "-12-31" },
  };
}

function valid(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) return false;
  const day = new Date(date + "T12:00:00Z");
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === date;
}

function dateProblem({ start, end }: Period) {
  if (!valid(start)) return "start";
  if (!valid(end)) return "end";
  if (end < start) return "reversed";
}

export function readYear(): SavedYear | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (value && modes.includes(value.mode) && !dateProblem(value)) {
      return value;
    }
  } catch {
    // Even when storage is unavailable, the user can preview dates.
  }
  return null;
}

const symbols = { annual: "orbit", december: "finish", custom: "calendar" } as const;

function Impact({ steps, range, before, lang }: {
  steps: Scheduled[]; range: Period; before: Period | null; lang: Language;
}) {
  const ar=lang==="ar";
  const union=completedIn(steps,range,...(before?[before]:[]));
  const totals=duration(union);
  const unit=ar?" دقيقة":" min";
  const change=(date:string)=>{
    const included=within(date,range);
    if(!before || included===within(date,before))return;
    return included?(ar?"تدخل":"Entering"):(ar?"تخرج":"Leaving");
  };
  const text = copy[lang];
  const format = new Intl.NumberFormat(locales[lang]);
  let added = 0;
  let removed = 0;
  for (const { date } of steps) {
    const included = within(date, range);
    if (before && included === within(date, before)) continue;
    if (included) added++;
    else removed++;
  }
  return <div className="impact" aria-live="polite" aria-atomic="true">
    <small>{ar?"بحسب الموعد المقرّر":"By scheduled date"}</small>
    <p>{before ? text.entering : text.inside} <strong>{format.format(added)}</strong></p>
    <p>{before ? text.leaving : text.outside} <strong>{format.format(removed)}</strong></p>
    {before && <section className="period-facts">
      <strong>{ar?"أثر التعديل على التنفيذ والنتائج":"Changes to actual activity and outcomes"}</strong>
      {union.map(s=>{
        const date=performed(s).slice(0,10);
        const label=change(date);
        return label && <div key={stepKey(s)}>{label} · <bdi>{s.action}</bdi> · {s.duration===undefined?
          (ar?"المدة غير مسجلة":"Duration unknown"):format.format(s.duration)+unit} · <bdi>{numericDate(date)}</bdi></div>;
      })}
      {milestones(steps).map(({date,name},i)=>change(date) && <div key={i}>{change(date)} · <bdi>{name}</bdi> · <bdi>{numericDate(date)}</bdi></div>)}
      <strong>{ar?"مجموع الفترتين دون تكرار":"Both periods combined"} · {format.format(union.length)} · {format.format(totals.minutes)}{unit}</strong>
      {!!totals.missing && <div>{ar?"جلسات بلا مدة مسجلة ":"Sessions without duration "}{format.format(totals.missing)}</div>}
      <small>{ar?"يشمل التنفيذ الفعلي للأهداف الظاهرة فقط. لا تُنسخ الجلسات ولا تُحذف.":"Actual completions for public goals only. No sessions are copied or removed."}</small>
    </section>}
  </div>;
}

export function PlanningYear({ today, lang, steps, retry }: {
  today: string; lang: Language; steps?: Scheduled[]; retry?: () => void;
}) {
  const text = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const [stored, setStored] = useState(readYear);
  const [startDay, setStartDay] = useState<string>();
  const [mode, setMode] = useState<Mode>("annual");
  const [draft, setDraft] = useState<Period>();
  const [error, setError] = useState<keyof Period>();
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (!confirmed) return;
    const timeout = window.setTimeout(() => setConfirmed(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [confirmed]);

  const choices = presets(startDay ?? today);
  const range = mode === "custom" ? draft ?? choices.annual : choices[mode];
  const problem = dateProblem(range);
  const unchanged = stored?.start === range.start && stored.end === range.end;

  function open() {
    setConfirmed(false);
    const day = localDay();
    setStartDay(day);
    setMode(stored ? (stored.start === day ? stored.mode : "custom") : "annual");
    setDraft(stored ?? undefined);
    setError(undefined);
    setFailed(false);
    dialog.current?.showModal();
  }

  function save() {
    if (problem) {
      const invalid = problem === "reversed" ? "end" : problem;
      setError(invalid);
      document.getElementById("year-" + invalid)?.focus();
      return;
    }
    const selection = { ...range, mode };
    try {
      localStorage.setItem(key, JSON.stringify(selection));
      setStored(selection);
      window.dispatchEvent(new Event("year-change"));
      setConfirmed(true);
      dialog.current?.close();
    } catch {
      setFailed(true);
    }
  }

  function boundary(field: keyof Period) {
    const date = range[field];
    const label = field === "start" ? text.startDate : text.endDate;
    const value = valid(date) ? <time dateTime={date}>{dayLabel(date, lang)}</time> : <span>—</span>;
    if (mode !== "custom") return <div>{label}{value}</div>;
    return <div>
      <label htmlFor={"year-" + field}>{label}</label>
      <div className="field">
        <Icon name="calendar" />
        {value}
        <input id={"year-" + field} type="date" value={date} required max="9999-12-31"
          aria-invalid={error === field} aria-describedby={error === field ? "date-error" : undefined}
          onChange={event => {
            setDraft({ ...range, [field]: event.target.value });
            setFailed(false);
            setError(undefined);
          }}/>
      </div>
    </div>;
  }

  return <>
    <button className="year-link" aria-haspopup="dialog" onClick={open}>
      <span>{text.myYear}<Icon name="down" /></span>
      <time dateTime={today}>{dayLabel(today, lang)}</time>
    </button>
    {confirmed && <p className="year-receipt" role="status"><Icon name="check" />{text.yearSaved}</p>}
    <dialog className="display year" ref={dialog} onClose={() => setStartDay(undefined)} aria-labelledby="year-title">
      <h2 id="year-title"><Icon name="orbit" />{text.myYear}</h2>
      <fieldset className="options periods">
        <legend>{text.chooseYear}</legend>
        <div>{modes.map(item => <label key={item}>
          <input type="radio" name="period" checked={mode === item} onChange={() => {
            if (item === "custom" && !draft) setDraft(range);
            if (item !== "custom") setStartDay(localDay());
            setMode(item);
            setError(undefined);
            setFailed(false);
          }} />
          <Icon name={symbols[item]} />{text[item]}
        </label>)}</div>
      </fieldset>
      <section className="range" aria-live={mode === "custom" ? "off" : "polite"} aria-atomic="true">
        <h3>{unchanged ? text.kept : text.proposed}</h3>
        <div className={mode === "custom" ? "when boundaries" : "timeline"}>
          {boundary("start")}
          {boundary("end")}
        </div>
        {error && <p role="alert" id="date-error">{problem === "reversed" ? text.reversed : text.required}</p>}
      </section>
      {startDay && steps && steps.length > 0 && !problem &&
        <Impact steps={steps} range={range} before={unchanged ? null : stored} lang={lang} />}
      <p className="year-note">{text.untouched}</p>
      {!steps && (retry ? <div role="alert">{text.unavailable}
        <button className="cancel" onClick={retry}>{text.retry}</button>
      </div> : <p>{text.loadingSteps}</p>)}
      {failed && <p role="alert">{text.failed}</p>}
      <div className="actions">
        <button className="primary" disabled={!steps} onClick={save}><Icon name="check"/>{text.saveYear}</button>
        <button className="cancel" onClick={() => dialog.current?.close()}>{text.cancel}</button>
      </div>
    </dialog>
  </>;
}
