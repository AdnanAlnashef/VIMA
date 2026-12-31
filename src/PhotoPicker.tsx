import { Fragment, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import type { Language } from "./labels";
import "./photo.css";

const photos = {
  ar: {
    title: "صورة الحلم", optional: "اختياري", camera: "الكاميرا", remove: "إزالة الصورة", gallery: "المعرض", preview: "معاينة صورة الحلم",
    use: "استخدام الصورة", back: "إلغاء", local: "تُحفظ نسخة محسّنة على جهازك عند حفظ الخطوة.",
    denied: "تعذّر فتح مصدر الصورة. اختر مصدرًا آخر أو تابع بالعنوان فقط.",
    preparing: "جارٍ تجهيز الصورة…", failed: "تعذّرت قراءة الصورة. اختر صورة أخرى أو تابع بالعنوان فقط.",
  },
  en: {
    title: "Dream photo", optional: "Optional", camera: "Camera", remove: "Remove photo", gallery: "Gallery", preview: "Dream photo preview",
    use: "Use photo", back: "Cancel", local: "An optimised copy stays on this device when you save the step.",
    denied: "Couldn’t open this source. Try the other option or continue with a title.",
    preparing: "Preparing photo…", failed: "Couldn’t read this photo. Choose another or continue with a title only.",
  },
};

async function optimise(file: File): Promise<ArrayBuffer> {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("No canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const encoded = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("Encoding failed")), "image/jpeg", .84));
    return encoded.arrayBuffer();
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function DreamPhoto({ image, lang, framed, alt }: { image: ArrayBuffer; lang: Language; alt?:string; framed?: boolean }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const src = URL.createObjectURL(new Blob([image], {type:"image/jpeg"}));
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [image]);
  const photo = <img className="dream-photo" src={url} alt={alt ?? photos[lang].title} />;
  return framed ? <span className="photo-mat" style={{backgroundImage:url ? "url("+url+")" : undefined}}>{photo}</span> : photo;
}

type Props = {
  memory?:boolean;
  lang: Language;
  value?: ArrayBuffer;
  onChange: (photo?: ArrayBuffer) => void;
  preparing: boolean;
  setPreparing: (busy: boolean) => void;
};

export function PhotoPicker({ memory, lang, value, onChange, preparing, setPreparing }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const inputs = useRef<{camera?: HTMLInputElement | null; gallery?: HTMLInputElement | null}>({});
  const modal = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<ArrayBuffer>();
  const [problem, setProblem] = useState<"failed" | "denied">();
  const text = !memory ? photos[lang] : {...photos[lang],...(lang==="ar" ? {
    title:"صورة الذكرى",preview:"معاينة صورة الذكرى",local:"تُحفظ نسخة محسّنة على جهازك عند حفظ الذكرى.",
    failed:"تعذّرت قراءة الصورة. اختر غيرها أو احفظ النص وحده.",denied:"تعذّر فتح المصدر. جرّب مصدرًا آخر أو احفظ النص وحده."
  } : {
    title:"Memory photo",preview:"Memory photo preview",local:"An optimised copy stays on this device when you save the memory.",
    failed:"Couldn’t read this photo. Try another or save just the note.",denied:"Couldn’t open this source. Try another or save just the note."
  })};

  useEffect(() => () => setPreparing(false), [setPreparing]);

  function closePreview() {
    modal.current?.close();
    setPending(undefined);
    trigger.current?.focus({preventScroll:true});
  }

  async function select(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setProblem(undefined);
    setPreparing(true);
    try {
      const jpeg = await optimise(file);
      if (!modal.current) return;
      setPending(jpeg);
      if (!modal.current.closest("[hidden]")) modal.current.showModal();
    } catch {
      setProblem("failed");
    } finally {
      if (modal.current) setPreparing(false);
    }
  }

  return <div className="photo-choice">
    <div className="photo-title">{text.title} <small>{text.optional}</small></div>
    {value && <DreamPhoto image={value} alt={text.title} lang={lang}/>}
    <div className="photo-actions">
      {(["camera", "gallery"] as const).map(source =>
        <Fragment key={source}>
          <input hidden ref={input => { inputs.current[source] = input; }} type="file" accept="image/*"
            capture={source === "camera" ? "environment" : undefined} onChange={event => select(event.currentTarget)} />
          <button type="button" disabled={preparing} onClick={event => {
            trigger.current = event.currentTarget;
            try {
              inputs.current[source]?.click();
            } catch {
              setProblem("denied");
            }
          }}><Icon name={source}/>{text[source]}</button>
        </Fragment>
      )}
      {value && <button type="button" className="remove-photo" disabled={preparing} onClick={() => {
        onChange(undefined);
        setProblem(undefined);
      }}><Icon name="removePhoto"/>{text.remove}</button>}
    </div>
    {preparing && <p aria-live="polite">{text.preparing}</p>}
    {problem && <p role="alert">{text[problem]}</p>}
    <dialog className="photo-preview" ref={modal} aria-label={text.preview} onCancel={event => {
      event.preventDefault();
      closePreview();
    }}>
      <h2>{text.preview}</h2>
      {pending && <DreamPhoto image={pending} alt={text.preview} lang={lang}/>}
      <p>{text.local}</p>
      <button type="button" className="primary" onClick={() => {
        if (pending) onChange(pending);
        closePreview();
      }}><Icon name="check"/>{text.use}</button>
      <button type="button" className="cancel" onClick={closePreview}>{text.back}</button>
    </dialog>
  </div>;
}
