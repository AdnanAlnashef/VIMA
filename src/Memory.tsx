import { useEffect, useRef, useState } from "react";
import { copy, dayLabel, type Language } from "./labels";
import { stepActionId } from "./weeks";
import { Icon } from "./icons";
import { DreamPhoto, PhotoPicker } from "./PhotoPicker";
import { localDay, MemoryConflict, saveMemory, type Scheduled } from "./steps";
import "./memory.css";

const words = {
  ar:{add:"إضافة ذكرى",view:"عرض الذكرى",skip:"تخطّي",note:"ما الذي تودّ تذكّره؟",save:"حفظ الذكرى",edit:"تعديل الذكرى",
    retry:"إعادة المحاولة",text:"حفظ النص فقط",image:"صورة الذكرى",saved:"حُفظت الذكرى",keep:"التراجع عن الإنجاز يُبقي الذكرى محفوظة.",
    error:"تعذّر حفظ الذكرى على الجهاز. تحقّق من مساحة التخزين. لم يتغيّر تأكيد الإنجاز.",
    hint:"اكتب سطرًا أو أضف صورة أو اجمع بينهما."},
  en:{add:"Add memory",view:"View memory",skip:"Skip",note:"What would you like to remember?",save:"Save memory",edit:"Edit memory",
    retry:"Retry",text:"Save text only",image:"Memory photo",saved:"Memory saved",keep:"Undoing completion keeps this memory.",
    error:"Couldn’t save the memory on this device. Check available storage. Completion is unchanged.",
    hint:"Write a line, add a photo or include both."}
};
type Props = {step:Scheduled; lang:Language; saved:(step:Scheduled)=>void};

export function MemoryEntry({step,lang,saved,first,lastTap}:Props & {first:boolean;lastTap?:{x:number;y:number;at:number}}) {
  const [open,setOpen] = useState(false);
  const [skipped,skip] = useState(false);
  const [stored,announce] = useState(false);
  const t = words[lang];
  return <div className="memory-entry" onClickCapture={event=>{
    // A compact card can shift under a second tap when the saved banner disappears.
    if (!lastTap || !event.detail || open || performance.now()-lastTap.at>550) return;
    if (Math.hypot(event.clientX-lastTap.x,event.clientY-lastTap.y)<14) event.stopPropagation();
  }}>
    <button className="memory-link" aria-haspopup="dialog" aria-describedby={stepActionId(step)}
      onClick={()=>{announce(false);setOpen(true);}}><Icon name="memory"/>{step.memory?t.view:t.add}</button>
    {first && !step.memory && !skipped && <button className="memory-skip" onClick={()=>skip(true)}>{t.skip}</button>}
    {stored && <span role="status">{t.saved}</span>}
    {step.memory && <small>{t.keep}</small>}
    {open && <MemorySheet step={step} lang={lang} close={()=>setOpen(false)} saved={row=>{saved(row);announce(true);}}/>}
  </div>;
}

function MemorySheet({step,lang,saved,close}:Props & {close:()=>void}) {
  const t = words[lang];
  const modal = useRef<HTMLDialogElement>(null);
  const [editing,edit] = useState(!step.memory);
  const [note,setNote] = useState(step.memory?.note ?? "");
  const [image,setImage] = useState(step.memory?.image);
  const [busy,setBusy] = useState(false);
  const [preparing,setPreparing] = useState(false);
  const [version,setVersion] = useState(step);
  const [conflict,setConflict] = useState<MemoryConflict>();
  const [failed,fail] = useState(false);
  useEffect(()=>{modal.current?.showModal();},[]);
  function dismiss() {
    modal.current?.close();
    close();
  }
  async function commit(textOnly=false) {
    if (busy || preparing) return;
    setBusy(true);
    try {
      const row = await saveMemory(version,note.trim(),textOnly?undefined:image);
      saved(row);
      dismiss();
    } catch (error) {
      if (error instanceof MemoryConflict) setConflict(error);
      setBusy(false);
      fail(true);
    }
  }
  return <dialog ref={modal} className="memory-sheet" aria-labelledby="memory-title" onCancel={event=>{
    if(event.target!==event.currentTarget) return;
    event.preventDefault();
    if(!busy) dismiss();
  }}>
    <div className="memory-head">
      <Icon name="memory"/>
      <h2 id="memory-title">{editing ? step.memory?t.edit:t.add : t.view}</h2>
      <button disabled={busy} aria-label={copy[lang].close} onClick={dismiss}><Icon name="dismiss"/></button>
    </div>
    <div className="memory-date"><Icon name="confirmed"/>{dayLabel((step.localTimes?.actual.slice(0,10)??localDay(new Date(step.completedAt!))),lang,true)}</div>
    <strong dir="auto">{step.action}</strong>
    {editing ? <fieldset disabled={busy}>
      <label>{t.note}<textarea rows={3} dir="auto" value={note} onChange={event=>setNote(event.target.value)}/></label>
      <small>{t.hint}</small>
      <PhotoPicker memory lang={lang} value={image} onChange={setImage} preparing={preparing} setPreparing={setPreparing}/>
      {conflict ? <div role="alert">
        {conflict.latest?.completedAt ? <>
          <p>{lang==="ar"?"تغيّرت الذكرى في نافذة أخرى. راجع النسخة الأحدث قبل استبدالها بمسودتك.":"The memory changed elsewhere. Review the latest version before replacing it with your draft."}</p>
          <p dir="auto">{conflict.latest.memory?.note}</p>
          {conflict.latest.memory?.image && <DreamPhoto image={conflict.latest.memory.image} lang={lang} alt={t.image}/>}
          <button className="memory-link" onClick={()=>{setVersion(conflict.latest!);setConflict(undefined);fail(false);}}>
            {lang==="ar"?"متابعة بمسودتي":"Continue with my draft"}
          </button>
        </> : (lang==="ar"?"تغيّرت حالة الإنجاز. انسخ نصّك قبل إعادة فتح التطبيق والتحقّق من الخطوة.":"Completion changed. Copy your note before reopening the app to check this step.")}
      </div> : failed && <p role="alert">{t.error}</p>}
      <div className="memory-choices">
      <button className="primary" disabled={!!conflict || preparing || (!image && !note.trim())} onClick={()=>commit()}>
        <Icon name="check"/>{failed?t.retry:t.save}
      </button>
      {!conflict && failed && image && note.trim() && <button className="memory-link" disabled={preparing} onClick={()=>commit(true)}>{t.text}</button>}
      </div>
      <button className="cancel" onClick={dismiss}>{copy[lang].cancel}</button>
    </fieldset> : <>
      {image && <DreamPhoto image={image} lang={lang} alt={t.image}/>}
      {note && <p className="memory-note" dir="auto">{note}</p>}
      <button className="memory-link" onClick={()=>edit(true)}><Icon name="edit"/>{t.edit}</button>
    </>}
  </dialog>;
}
