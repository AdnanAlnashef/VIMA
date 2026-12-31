import { useRef, useState } from "react";
import { Icon } from "./icons";
import { copy, locales, type Language } from "./labels";

const example = {
  ar: {
    try: "جرّب مثالًا", badge: "تجربة تفاعلية", book: "قراءة كتاب",
    notice: "لا تُحفظ هذه التجربة ولا تُرسل تذكيرات.",
    pace: "عدد الصفحات في الجلسة", unit: "صفحة", ten: "١٠ صفحات",
    left: (n: number) => n > 10 ? "جلسة متبقية" : "جلسات متبقية",
    done: "أنجزت", undo: "تراجع", exit: "العودة إلى هدفي",
    pages: (read: string, total: string) => read + " من " + total + " صفحة",
  },
  en: {
    try: "Try a sample", badge: "Interactive sample", book: "Read a book",
    notice: "This sample is never saved and sends no reminders.",
    pace: "Pages per session", unit: "pages", ten: "10 pages", left: () => "sessions left",
    done: "Done", undo: "Undo", exit: "Back to my goal",
    pages: (read: string, total: string) => read + " of " + total + " pages",
  },
};

const total = 120;

function ReadingSample({ lang }: { lang: Language }) {
  const [pace, setPace] = useState(10);
  const [done, setDone] = useState(false);
  const text = example[lang];
  const format = new Intl.NumberFormat(locales[lang]);
  const pages = done ? pace : 0;
  const remaining = Math.ceil((total - pages) / pace);
  const summary = text.pages(format.format(pages), format.format(total));
  return <>
    <fieldset className="options pace" disabled={done}>
      <legend>{text.pace}</legend>
      <div>{[10, 15, 20].map(size =>
        <label key={size}>
          <input type="radio" name="pace" checked={pace === size} onChange={() => setPace(size)} />
          {size === 10 ? text.ten : format.format(size) + " " + text.unit}
        </label>
      )}</div>
    </fieldset>
    <div className="reading">
      <div role="status" aria-atomic="true">
        <div className="reading-count">{summary}</div>
        <p><Icon name={done ? "check" : "step"} />{format.format(remaining)} {text.left(remaining)}</p>
      </div>
      <div className="track" role="progressbar" aria-label={text.book} aria-valuetext={summary}
        aria-valuenow={pages} aria-valuemin={0} aria-valuemax={total}>
        <div style={{ width: (100 * pages / total) + "%" }} />
      </div>
    </div>
    <button className="primary" onClick={() => setDone(!done)}>
      <Icon name={done ? "undo" : "check"} />{done ? text.undo : text.done}
    </button>
  </>;
}

export function GoalDemo({ lang }: { lang: Language }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const text = example[lang];

  return <>
    <button ref={trigger} className="demo-link" aria-haspopup="dialog" onClick={() => {
      setOpen(true);
      dialog.current?.showModal();
    }}><Icon name="play" />{text.try}</button>
    <dialog ref={dialog} className="demo" aria-labelledby="sample-title" aria-describedby="sample-notice"
      onClose={() => {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div className="demo-head">
        <span><Icon name="play" />{text.badge}</span>
        <button aria-label={copy[lang].close} onClick={() => dialog.current?.close()}><Icon name="dismiss" /></button>
      </div>
      <div className="book-art" aria-hidden="true" />
      <h2 id="sample-title">{text.book}</h2>
      <p id="sample-notice">{text.notice}</p>
      {open && <ReadingSample lang={lang} />}
      <button className="cancel" onClick={() => dialog.current?.close()}>{text.exit}</button>
    </dialog>
  </>;
}
