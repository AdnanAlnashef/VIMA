import { useRef, useState, type FormEvent } from "react";
import { DreamFields, estimateValue } from "./Dream";
import { PhotoPicker } from "./PhotoPicker";
import { Icon } from "./icons";
import { copy, dayLabel, timeLabel, type Language } from "./labels";
import { localDay, schedule, type Scheduled, type Step } from "./steps";

function defaultStep(): Step {
  const next = new Date();
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return { goal: "", action: "", date: localDay(next), time: String(next.getHours()).padStart(2, "0") + ":00" };
}

type Field = "goal" | "action" | "date" | "time";

type Props = {
  lang: Language;
  initial?: Scheduled;
  steps: Scheduled[];
  active?: boolean;
  onSave: (step: Scheduled) => void;
  cancel?: () => void;
};

export function Editor({ lang, steps, initial, active = true, onSave, cancel }: Props) {
  const text = copy[lang];
  const [draft, setDraft] = useState<Step | undefined>(initial);
  const field = (name: string) => initial ? "edit-" + name : name;
  const values = draft ?? defaultStep();
  const [estimate, setEstimate] = useState(initial?.goalProgress?.toString());
  const [error, setError] = useState<Field | "storage" | "dream" | "estimate">();
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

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
    if (saving.current || preparing) return;
    const dream = values.dream?.trim().normalize();
    const goalProgress = estimateValue(estimate ?? "");
    const required = ["goal", "action", "date", "time"] as const;
    const invalid = required.find(name => !values[name].trim()) ??
      (dream === "" ? "dream" : Number.isNaN(goalProgress) ? "estimate" : undefined);
    if (invalid) {
      setError(invalid);
      event.currentTarget.querySelector<HTMLInputElement>("[name=" + invalid + "]")?.focus();
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const result = await schedule({ ...values, dream, goalProgress, goal: values.goal.trim(), action: values.action.trim() }, initial?.id);
      setDraft(undefined);
      setEstimate(undefined);
      setError(undefined);
      onSave(result);
    } catch {
      setError("storage");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const warning = (key: Field) => error === key &&
    <span role="alert" id={field("entry-error")}>{text.required}</span>;

  return <form noValidate onSubmit={submit}>
    <fieldset disabled={busy}>
      <label htmlFor={field("goal")}>{text.goal}</label>
      <div className="field"><Icon name="goal" />
        <input autoFocus={!!initial} id={field("goal")} dir="auto" placeholder={text.goalHint} {...input("goal")} />
      </div>
      {warning("goal")}
      <DreamFields lang={lang} steps={steps} name={values.dream} value={estimate} error={error}
        onName={dream=>{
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
          <label htmlFor={field("date")}>{text.date}</label>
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
      {error === "storage" && <p role="alert">{text.failed}</p>}
      <button className="primary" disabled={preparing}><Icon name="check" />{busy ? text.saving : initial ? text.saveEdit : text.save}</button>
      {cancel && <button className="cancel" type="button" onClick={() => {
        setDraft(undefined);
        setEstimate(undefined);
        setError(undefined);
        cancel();
      }}>{text.cancel}</button>}
    </fieldset>
  </form>;
}
