import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { copy, deviceLanguage, locales } from "./labels";
import { Icon } from "./icons";

const key = "vima.display";
export const addresses = ["male", "female", "neutral"] as const;
export const tones = ["balanced", "warm", "firm"] as const;
const choices = {
  tone: tones,
  address: ["unset", ...addresses],
  language: ["system", "ar", "en"],
  theme: ["system", "light", "dark"],
  palette: ["teal", "plum"],
  icons: ["outline", "duotone"],
} as const;
type Preferences = { [K in keyof typeof choices]: typeof choices[K][number] };

function readPreferences(): Preferences {
  const defaults: Preferences = { tone: "balanced", address: "unset", language: "system", theme: "system", palette: "teal", icons: "outline" };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const field of Object.keys(choices) as (keyof Preferences)[]) {
      const allowed: readonly string[] = choices[field];
      if (allowed.includes(saved[field])) Object.assign(defaults, { [field]: saved[field] });
    }
  } catch {
    // Following the device remains possible without access to saved preferences.
  }
  return defaults;
}

export function useDisplay() {
  const [values, update] = useState(readPreferences);
  const [system, setSystem] = useState(deviceLanguage);
  const lang = values.language === "system" ? system : values.language;
  useEffect(() => {
    const changed = () => setSystem(deviceLanguage());
    window.addEventListener("languagechange", changed);
    return () => window.removeEventListener("languagechange", changed);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = lang==="ar"?locales.ar:lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    root.dataset.palette = values.palette;
    root.dataset.icons = values.icons;
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      root.dataset.theme = values.theme === "system" ? (dark.matches ? "dark" : "light") : values.theme;
    };
    applyTheme();
    dark.addEventListener("change", applyTheme);
    return () => dark.removeEventListener("change", applyTheme);
  }, [lang, values]);
  function persist(next: Preferences) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      update(next);
      return true;
    } catch {
      return false;
    }
  }
  return { values, update, lang, persist };
}

export function Swatch({ palette }: { palette: Preferences["palette"] }) {
  return <svg viewBox="0 0 64 34" className={"swatch " + palette} aria-hidden="true">
    <rect width="64" height="34" rx="8" fill="var(--sky)" />
    <circle cx="23" cy="12" r="6" fill="#ffe5ab" />
    <path d="M0 22 17 10 30 19 46 7 64 20V34H0Z" fill="var(--far)" />
    <path d="M0 17 31 26 64 14V34H0Z" fill="var(--near)" />
    <path d="M0 26 25 24 39 29 64 22V34H0Z" fill="var(--base)" />
  </svg>;
}

export type DisplayState = ReturnType<typeof useDisplay>;

function Options<K extends Exclude<keyof Preferences, "address" | "tone">>({ field, display, icon }: {
  field: K;
  display: DisplayState;
  icon?: (option: (typeof choices)[K][number]) => ReactNode;
}) {
  const { values, update, lang } = display;
  const text = copy[lang];
  const options: readonly (typeof choices)[K][number][] = choices[field];
  return <fieldset className="options">
    <legend>{text[field]}</legend>
    <div>
      {options.map(option =>
        <label key={option}>
          <input type="radio" name={field} value={option} checked={values[field] === option}
            onChange={() => update(current => ({ ...current, [field]: option }))} />
          {icon?.(option)}
          <span lang={option === "ar" || option === "en" ? option : lang}>{text[option]}</span>
        </label>
      )}
    </div>
  </fieldset>;
}

export function Display({ display }: { display: DisplayState }) {
  const { values, update, lang } = display;
  const dialog = useRef<HTMLDialogElement>(null);
  const original = useRef(values);
  const [failed, setFailed] = useState(false);
  const text = copy[lang];

  function save() {
    if (display.persist(values)) dialog.current?.close();
    else setFailed(true);
  }

  return <>
    <button className="tune" aria-haspopup="dialog" aria-label={text.display} title={text.display}
      onClick={() => {
        original.current = values;
        setFailed(false);
        dialog.current?.showModal();
      }}>
      <Icon name="tune" />
    </button>
    <dialog className="display" ref={dialog} aria-labelledby="preferences"
      onCancel={() => update(original.current)}>
      <h2 id="preferences"><Icon name="tune" />{text.display}</h2>
      <Options field="language" display={display} />
      <Options field="theme" display={display}
        icon={option => <Icon name={option === "system" ? "device" : option === "dark" ? "moon" : "sun"} />} />
      <Options field="palette" display={display} icon={option => <Swatch palette={option}/>} />
      <Options field="icons" display={display}
        icon={option => <span className={option}><Icon name="board"/></span>} />
      {failed && <p role="alert">{text.failed}</p>}
      <div className="actions">
        <button className="primary" onClick={save}><Icon name="check"/>{text.apply}</button>
        <button className="cancel" onClick={() => {
          update(original.current);
          dialog.current?.close();
        }}>{text.cancel}</button>
      </div>
    </dialog>
  </>;
}
