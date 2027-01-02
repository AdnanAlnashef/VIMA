import {useState} from "react";
import type {Item} from "./SharePreview";
import type {Language} from "./labels";
import {pdfFile} from "./cvPaper";
import {LocalFile} from "./LocalFile";

export async function picture(bytes:ArrayBuffer){
 const url=URL.createObjectURL(new Blob([bytes]));
 try{const image=new Image();image.src=url;await image.decode();return image;}
 finally{URL.revokeObjectURL(url);}
}
async function render(items:Item[],ar:boolean){
 await document.fonts.ready;
 const paper=document.createElement("canvas"),pages:string[]=[];
 paper.width=1785;paper.height=2526;
 const ctx=paper.getContext("2d")!;
 ctx.scale(3,3);
 const x=ar?551:44;
 let y=0;
 function start(){
  ctx.fillStyle="white";ctx.fillRect(0,0,595,842);
  ctx.fillStyle="#00645d";ctx.font="bold 18px sans-serif";
  ctx.direction=ar?"rtl":"ltr";ctx.textAlign="start";
  ctx.fillText(ar?"خطتي   ·   VIMA":"VIMA   ·   My plan",x,52);
  ctx.fillRect(44,66,507,1);ctx.fillText(String(pages.length+1),x,812);y=100;
 }
 function end(){
  const data=paper.toDataURL("image/jpeg",.92);
  if(!data.startsWith("data:image/jpeg;"))throw Error();
  pages.push(data);
 }
 function space(h:number){if(y+h>778){end();start();}}
 start();
 for(const item of items){
  for(const [i,text] of [item.title,...item.lines].entries()){
   const draw=(line:string)=>{
    space(24);ctx.fillStyle=i?"#163441":"#00645d";
    ctx.font=i?"14px sans-serif":"bold 17px sans-serif";
    ctx.fillText(line,x,y,507);y+=25;
   };
   for(const part of text.split("\n")){
    let line="";
    for(const ch of part){
     ctx.font=i?"14px sans-serif":"bold 17px sans-serif";
     if(ctx.measureText(line+ch).width>505){draw(line);line="";}
     line+=ch;
    }
    draw(line);
   }
  }
  for(const bytes of item.photos){
   const img=await picture(bytes),k=Math.min(507/img.width,220/img.height);
   space(k*img.height);ctx.drawImage(img,ar?x-k*img.width:x,y,k*img.width,k*img.height);y+=k*img.height+16;
  }
  y+=12;
 }
 end();paper.width=0;return pages;
}
export function PlanPdf({items,lang}:{items:Item[];lang:Language}){
 const ar=lang==="ar";
 const [pages,set]=useState<string[]>([]),[busy,lock]=useState(false),[error,fail]=useState(false);
 if(!pages.length)return <><button type="button" disabled={busy} onClick={async()=>{
  lock(true);fail(false);
  try{set(await render(items,ar));}catch{fail(true);}finally{lock(false);}
 }}>{ar?"معاينة PDF":"Preview PDF"}</button>
 {error&&<p role="alert">{ar?"تعذّر تجهيز الصفحات.":"Unable to prepare pages."}</p>}</>;
 return <>{pages.map((src,i)=><img className="plan-page" key={i} src={src} alt={(ar?"صفحة ":"Page ")+(i+1)}/>)}
 <LocalFile ar={ar} label={ar?"حفظ PDF":"Save PDF"} file={()=>new File([pdfFile(pages,lang,"visual")],"VIMA-"+lang+"-plan.pdf",{type:"application/pdf"})}/></>;
}
