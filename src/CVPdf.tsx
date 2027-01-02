import {useState} from "react";
import {pdfFile,sheets,type Design} from "./cvPaper";
import type {cvContent} from "./CVContent";
import type {Language} from "./labels";

type Result="saved"|"cancel"|"error"|"download";
declare global {
  interface Window {VimaPdf?:{save:(name:string,data:string,id:string)=>void}}
}

async function save(file:File):Promise<Result>{
  const bridge=window.VimaPdf;
  if(!bridge){
    const link=document.createElement("a");
    link.href=URL.createObjectURL(file);
    link.download=file.name;
    document.body.append(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
    return "download";
  }
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(",")[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const id=crypto.randomUUID();
  return new Promise<Result>((resolve,reject)=>{
    const event="vima-pdf-"+id;
    const done=(e:Event)=>resolve((e as CustomEvent<Result>).detail);
    window.addEventListener(event,done,{once:true});
    try{bridge.save(file.name,data,id);}
    catch(e){window.removeEventListener(event,done);reject(e);}
  });
}

export function CVPdf({content,lang,language}:{content:ReturnType<typeof cvContent>;lang:Language;language:Language}){
  const ar=lang==="ar";
  const [style,select]=useState<Design>();
  const [pages,setPages]=useState<string[]>([]);
  const [result,report]=useState<Result>();
  const [busy,setBusy]=useState(false);
  const [zoom,setZoom]=useState(false);
  const messages={
    saved:ar?"حُفظ الملف.":"File saved.",
    cancel:ar?"أُلغي الحفظ.":"Save cancelled.",
    download:ar?"طلبنا التنزيل. راجع التنزيلات أو اختر «حفظ في الملفات» إذا فُتحت المعاينة.":"Download requested. Check Downloads or choose Save to Files if a preview opens.",
    error:ar?"تعذّر تجهيز الملف أو حفظه. حاول مجددًا.":"Could not prepare or save the file. Try again."
  };

  function render(next:Design){
    report(undefined);
    select(next);
    try{setPages(sheets(content,language,next));}
    catch{setPages([]);report("error");}
  }
  async function download(){
    if(!style || busy)return;
    report(undefined);
    setBusy(true);
    try{report(await save(pdfFile(pages,language,style)));}
    catch{report("error");}
    finally{setBusy(false);}
  }
  return <div className="cv-pdf" lang={lang} dir={ar?"rtl":"ltr"}>
    <button aria-expanded={!!style} disabled={busy} onClick={()=>{if(style){select(undefined);setPages([]);}else render("formal");}}>
      {style?(ar?"إغلاق معاينة PDF":"Close PDF preview"):(ar?"معاينة PDF":"PDF preview")}
    </button>
    {style && <>
      <button disabled={busy} aria-pressed={style==="formal"} onClick={()=>render("formal")}>{ar?"رسمي":"Formal"}</button>
      <button disabled={busy} aria-pressed={style==="visual"} onClick={()=>render("visual")}>{ar?"بصري":"Visual"}</button>
      <small>{ar?"صفحات مصوّرة بمحتوى السيرة أعلاه. لا يمكن نسخ النص أو البحث فيه. اختر مكانًا على جهازك للحفظ دون اتصال.":"Image pages of the CV above. Text cannot be copied or searched. Choose on-device storage for offline saving."}</small>
      {!!pages.length && <>
        <button aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{ar?"تكبير الصفحات":"Enlarge pages"}</button>
        {pages.map((url,i)=><div className="cv-paper" dir={language==="ar"?"rtl":"ltr"} key={i} tabIndex={zoom?0:undefined}>
          <img className="cv-sheet" style={{width:zoom?"200%":"100%"}} src={url} alt={(ar?"صفحة ":"Page ")+(i+1)+" / "+pages.length}/>
        </div>)}
        <button className="dream-toggle" disabled={busy} onClick={download}>{ar?"حفظ PDF":"Save PDF"}</button>
      </>}
      {result && <p role={result==="error"?"alert":"status"}>{messages[result]}</p>}
    </>}
  </div>;
}
