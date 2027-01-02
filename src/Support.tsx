import { useLayoutEffect, useRef, useState } from "react";
import { addresses, tones, Swatch, type DisplayState } from "./Display";
import { copy } from "./labels";
import { Icon } from "./icons";

type Preferences = DisplayState["values"];
export type Address = Preferences["address"];
const suggestions = {
  male: { palette: "teal", icons: "outline" },
  female: { palette: "plum", icons: "duotone" },
} as const;
const wording = {
  en: {
    balanced: "Step saved. You can review the date in Calendar.",
    warm: "Step saved. You’ve given your goal a place in your day.",
    firm: "Step saved. Start at the scheduled time.",
  },
  ar: {
    neutral: {
      balanced: "حُفظت الخطوة. يمكن مراجعة الموعد في التقويم.",
      warm: "حُفظت الخطوة. بداية طيّبة بموعد واضح.",
      firm: "حُفظت الخطوة. الأولوية الآن للبدء في الموعد المحدّد.",
    },
    male: {
      balanced: "حُفظت الخطوة. يمكنكَ مراجعة الموعد في التقويم.",
      warm: "حُفظت خطوتكَ. أحسنتَ اختيار موعد لها.",
      firm: "حُفظت الخطوة. ابدأ في موعدك المحدّد.",
    },
    female: {
      balanced: "حُفظت الخطوة. يمكنكِ مراجعة الموعد في التقويم.",
      warm: "حُفظت خطوتكِ. أحسنتِ اختيار موعد لها.",
      firm: "حُفظت الخطوة. ابدئي في موعدكِ المحدّد.",
    },
  },
};

export function savedMessage(lang: DisplayState["lang"], { address, tone }: Pick<Preferences, "address" | "tone">) {
  if (lang === "en") return wording.en[tone];
  return wording.ar[address === "unset" ? "neutral" : address][tone];
}

export function FirstChoice({ display, open }: { display: DisplayState; open: (address: Address) => void }) {
  const [failed, setFailed] = useState(false);
  const text = copy[display.lang];
  function select(address: Address) {
    if (address === "neutral") setFailed(!display.persist({ ...display.values, address }));
    else open(address);
  }
  return <section className="intro" aria-label={text.support}>
    <p id="why"><Icon name="support" />{text.why}</p>
    <h2 id="optional">{text.question}</h2>
    <div role="group" aria-labelledby="optional" aria-describedby="why">
      {addresses.map(address =>
        <button key={address} onClick={() => select(address)}>{text[address]}</button>
      )}
    </div>
    {failed && <p role="alert">{text.failed}</p>}
  </section>;
}

export function SupportDialog({ display, initial, close }: {
  display: DisplayState;
  initial: Address;
  close: () => void;
}) {
  const { values, lang } = display;
  const text = copy[lang];
  const [address, setAddress] = useState(initial === "unset" ? "neutral" : initial);
  const [tone, setTone] = useState(values.tone);
  const [failed, setFailed] = useState(false);
  const original = useRef(values).current;
  const [applyStyle, setApplyStyle] = useState(false);
  const suggestion = address === "neutral" ? null : suggestions[address];
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  function previewStyle(checked: boolean) {
    setApplyStyle(checked);
    display.update(checked && suggestion ? { ...original, ...suggestion } : original);
  }

  function save() {
    if (display.persist({ ...values, address, tone })) dialog.current?.close();
    else setFailed(true);
  }

  return <dialog ref={dialog} onClose={close} onCancel={() => display.update(original)} className="display support" aria-labelledby="support-title">
    <h2 id="support-title"><Icon name="support" />{text.support}</h2>
    <p className="purpose">{text.why}</p>
    <fieldset className="options">
      <legend>{text.question}</legend>
      <div>{addresses.map(item => <label key={item}>
        <input type="radio" name="address" checked={item === address} onChange={() => {
          previewStyle(false);
          setAddress(item);
        }} />
        {text[item]}
      </label>)}</div>
    </fieldset>
    <fieldset className="options tones">
      <legend>{text.tone}</legend>
      <div>{tones.map(item => <label key={item}>
        <input type="radio" name="tone" checked={item === tone} onChange={() => setTone(item)} />
        <Icon name={item} />{text[item]}
      </label>)}</div>
    </fieldset>
    <div className="sample">
      <span>{text.preview}</span>
      <p aria-live="polite" aria-atomic="true">{savedMessage(lang, { address, tone })}</p>
    </div>
    {suggestion && <label className="suggestion">
      <Swatch palette={suggestion.palette} />
      <span>{text.suggested}<strong>{text[suggestion.palette]} · {text[suggestion.icons]}</strong></span>
      <input type="checkbox" checked={applyStyle} onChange={event => previewStyle(event.target.checked)} />
    </label>}
    {failed && <p role="alert">{text.failed}</p>}
    <div className="actions">
      <button className="primary" onClick={save}><Icon name="check"/>{text.saveSupport}</button>
      <button className="cancel" onClick={() => {
        display.update(original);
        dialog.current?.close();
      }}>{text.cancel}</button>
    </div>
  </dialog>;
}
