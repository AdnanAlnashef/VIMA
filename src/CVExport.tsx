import {paragraphs,wordFile} from "./cvWord";
import {useState} from "react";
import {pdfFile,sheets,type Design} from "./cvPaper";
import type {cvContent} from "./CVContent";
import type {Language} from "./labels";

type Result="saved"|"cancel"|"error"|"download";
declare global {
  interface Window {VimaPdf?:{save:(name:string,data:string,id:string)=>void}}
}

export async function save(file:File):Promise<Result>{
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

export function CVExport({content,lang,language}:{content:ReturnType<typeof cvContent>;lang:Language;language:Language}){
  const ar=lang==="ar";
  const [format,choose]=useState<"PDF"|"Word">("PDF");
  const word=format==="Word";
  const list=paragraphs(content);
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

  function render(next:Design,target=format){
    report(undefined);
    select(next);
    try{setPages(target==="Word"?[]:sheets(content,language,next));}
    catch{setPages([]);report("error");}
  }
  async function download(){
    if(!style || busy)return;
    report(undefined);
    setBusy(true);
    try{report(await save(word?wordFile(list,language,style):pdfFile(pages,language,style)));}
    catch{report("error");}
    finally{setBusy(false);}
  }
  return <div className={word?"cv-word":"cv-pdf"} lang={lang} dir={ar?"rtl":"ltr"}>
    {(["PDF","Word"] as const).map(type=>{
      const active=!!style && format===type;
      return <button key={type} aria-expanded={active} disabled={busy} onClick={()=>{
        if(active){select(undefined);setPages([]);}
        else{choose(type);render("formal",type);}
      }}>{active?(ar?"إغلاق معاينة "+type:"Close "+type+" preview"):(ar?"معاينة "+type:type+" preview")}</button>;
    })}
    {style && <>
      <button disabled={busy} aria-pressed={style==="formal"} onClick={()=>render("formal")}>{ar?"رسمي":"Formal"}</button>
      <button disabled={busy} aria-pressed={style==="visual"} onClick={()=>render("visual")}>{ar?"بصري":"Visual"}</button>
      {word?<><small>{ar?"ملف Word قابل للتحرير. قد تختلف فواصل الصفحات والخطوط حسب محرّر المستندات. اختر مجلدًا على جهازك للحفظ دون اتصال.":"Editable Word file. Fonts and page breaks may vary by editor. Choose on-device storage for offline saving."}</small>
        <div className={"word-sheet "+style} dir={language==="ar"?"rtl":"ltr"} lang={language}>
          {list.map((p,i)=><div key={i} className={p.link?"link":p.kind}>
            <bdi dir={p.ltr?"ltr":undefined}>{p.text}</bdi>
          </div>)}
        </div>
      </>:<small>{ar?"صفحات مصوّرة بمحتوى السيرة أعلاه. لا يمكن نسخ النص أو البحث فيه. اختر مكانًا على جهازك للحفظ دون اتصال.":"Image pages of the CV above. Text cannot be copied or searched. Choose on-device storage for offline saving."}</small>}
      {!!pages.length && <>
        <button aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{ar?"تكبير الصفحات":"Enlarge pages"}</button>
        {pages.map((url,i)=><div className="cv-paper" dir={language==="ar"?"rtl":"ltr"} key={i} tabIndex={zoom?0:undefined}>
          <img className="cv-sheet" style={{width:zoom?"200%":"100%"}} src={url} alt={(ar?"صفحة ":"Page ")+(i+1)+" / "+pages.length}/>
        </div>)}
      </>}
      {(word || !!pages.length) && <button className="dream-toggle" disabled={busy} onClick={download}>{(ar?"حفظ ":"Save ")+format}</button>}
      {result && <p role={result==="error"?"alert":"status"}>{messages[result]}</p>}
    </>}
  </div>;
}
