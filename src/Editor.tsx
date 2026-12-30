import { useRef, useState, type FormEvent } from "react";
import { Icon } from "./icons";
import { copy, dayLabel, timeLabel, type Language } from "./labels";
import { localDay, schedule, type Scheduled, type Step } from "./steps";

function defaultStep(): Step {
  const next = new Date();
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return { goal: "", action: "", date: localDay(next), time: String(next.getHours()).padStart(2, "0") + ":00" };
}

type Props = {
  lang: Language;
  onSave: (step: Scheduled) => void;
  cancel?: () => void;
};

export function Editor({ lang, onSave, cancel }: Props) {
  const text = copy[lang];
  const [draft, setDraft] = useState<Step>();
  const values = draft ?? defaultStep();
  const [error, setError] = useState<keyof Step | "storage">();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  function input(name: keyof Step) {
    return {
      name, value: values[name], required: true,
      "aria-invalid": name === error,
      "aria-describedby": name === error ? "entry-error" : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setDraft({ ...values, [name]: event.target.value });
        if (error === name || error === "storage") setError(undefined);
      },
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    for (const name of ["goal", "action", "date", "time"] as const) {
      if (!values[name].trim()) {
        setError(name);
        event.currentTarget.querySelector<HTMLInputElement>("[name=" + name + "]")?.focus();
        return;
      }
    }
    saving.current = true;
    setBusy(true);
    try {
      const result = await schedule({ ...values, goal: values.goal.trim(), action: values.action.trim() });
      setDraft(undefined);
      setError(undefined);
      onSave(result);
    } catch {
      setError("storage");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const warning = (key: keyof Step) => error === key &&
    <span role="alert" id="entry-error">{text.required}</span>;

  return <form noValidate onSubmit={submit}>
    <fieldset disabled={busy}>
      <label htmlFor="goal">{text.goal}</label>
      <div className="field"><Icon name="goal" />
        <input id="goal" dir="auto" placeholder={text.goalHint} {...input("goal")} />
      </div>
      {warning("goal")}
      <label htmlFor="action">{text.step}</label>
      <div className="field"><Icon name="step" />
        <input id="action" dir="auto" placeholder={text.stepHint} {...input("action")} />
      </div>
      {warning("action")}
      <div className="when">
        <div>
          <label htmlFor="date">{text.date}</label>
          <div className="field"><Icon name="calendar" />
            <span aria-hidden="true">{values.date ? dayLabel(values.date, lang) : "—"}</span>
            <input id="date" type="date" {...input("date")} />
          </div>
          {warning("date")}
        </div>
        <div>
          <label htmlFor="time">{text.time}</label>
          <div className="field"><Icon name="clock" />
            <span aria-hidden="true">{values.time ? timeLabel(values.time, lang) : "—"}</span>
            <input id="time" type="time" {...input("time")} />
          </div>
          {warning("time")}
        </div>
      </div>
      {error === "storage" && <p role="alert">{text.failed}</p>}
      <button className="primary"><Icon name="check" />{busy ? text.saving : text.save}</button>
      {cancel && <button className="cancel" type="button" onClick={() => {
        setDraft(undefined);
        setError(undefined);
        cancel();
      }}>{text.cancel}</button>}
    </fieldset>
  </form>;
}
