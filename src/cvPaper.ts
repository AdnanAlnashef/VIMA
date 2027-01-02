import {latinDigits} from "./digits";
import type {cvContent} from "./CVContent";
import type {Language} from "./labels";

export type Design="formal"|"visual";
const width=595,height=842,scale=3,margin=44;
const ink="#162638",teal="#006459";

// Compose in A4 points. The very same JPEG streams are used for preview and PDF.
export function sheets(content:ReturnType<typeof cvContent>,language:Language,style:Design){
  const rtl=language==="ar",visual=style==="visual";
  const canvas=document.createElement("canvas");
  canvas.width=width*scale;
  canvas.height=height*scale;
  const ctx=canvas.getContext("2d")!;
  ctx.scale(scale,scale);
  const pages:string[]=[];
  let y=margin;
  const edge=rtl?width-margin:margin;
  function start(){
    ctx.fillStyle="white";
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle=visual?teal:ink;
    ctx.fillRect(margin,28,width-2*margin,visual?4:1);
    if(visual){
      ctx.fillRect(rtl?width-18:0,0,18,height);
      ctx.fillStyle="#ce9344";
      ctx.fillRect(rtl?width-18:0,0,18,112);
    }
    y=margin;
  }
  function finish(){
    ctx.fillStyle=ink;
    ctx.font="10px sans-serif";
    ctx.textAlign="center";
    ctx.fillText(String(pages.length+1),width/2,height-22);
    const url=canvas.toDataURL("image/jpeg",.95);
    if(!url.startsWith("data:image/jpeg;"))throw Error("JPEG unavailable");
    pages.push(url);
  }
  function room(points:number){
    if(y+points<=height-margin)return;
    const font=ctx.font;
    finish();
    start();
    ctx.font=font;
  }
  function write(value:string,size:number,bold=false,heading=false,ltr=false){
    ctx.font=(bold?"700 ":"400 ")+size+'px "Readex Pro Variable", sans-serif';
    const inset=heading && visual?10:0;
    const max=width-2*(margin+inset);
    const step=Math.ceil(size*1.75);
    function line(text:string){
      room(step+(heading?28:0));
      if(inset){
        ctx.fillStyle="#e0f3ef";
        ctx.fillRect(margin,y,width-2*margin,step);
      }
      ctx.fillStyle=heading && visual?teal:ink;
      ctx.direction=rtl && !ltr?"rtl":"ltr";
      ctx.textAlign=rtl?"right":"left";
      ctx.fillText(text,edge+(rtl?-inset:inset),y+size*1.24,max);
      y+=step;
    }
    const fits=(s:string)=>ctx.measureText(s).width<=max;
    for(const paragraph of latinDigits(value).split(/\r?\n/)){
      let pending="";
      for(const word of paragraph.trim().split(/\s+/)){
        const next=pending?pending+" "+word:word;
        if(fits(next)){pending=next;continue;}
        if(pending)line(pending);
        pending="";
        // Long URLs and unbroken titles must stay inside the paper.
        for(const char of word){
          if(pending && !fits(pending+char)){line(pending);pending="";}
          pending+=char;
        }
      }
      if(pending)line(pending);
    }
  }
  start();
  for(const item of content.contact)write(item.value,12,true,false,item.ltr);
  for(const section of content.sections){
    y+=12;
    write(section.heading,16,true,true);
    for(const row of section.lines){
      y+=5;
      write(row.title,13,true);
      if(row.place)write(row.place,11);
      if(row.dates)write(row.dates,10);
      if(row.statement)write(row.statement,11);
      if(row.demo)write(row.demo,10,false,false,true);
      y+=5;
    }
  }
  finish();
  canvas.width=0;
  return pages;
}

// Fixed PDF object graph. No user strings are interpolated into PDF syntax.
export function pdfFile(pages:string[],language:Language,style:Design){
  const parts:BlobPart[]=[], offsets:number[]=[];
  let length=0;
  function ascii(s:string){parts.push(s);length+=s.length;}
  function object(body:string){
    offsets.push(length);
    ascii(offsets.length+" 0 obj\n"+body+"\nendobj\n");
  }
  ascii("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R /Lang ("+language+") >>");
  const refs=pages.map((_,i)=>(3+i*3)+" 0 R").join(" ");
  object("<< /Type /Pages /Count "+pages.length+" /Kids ["+refs+"] >>");
  for(const page of pages){
    const id=offsets.length+1;
    object("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+width+" "+height+
      "] /Resources << /XObject << /Im "+(id+2)+" 0 R >> >> /Contents "+(id+1)+" 0 R >>");
    const draw="q "+width+" 0 0 "+height+" 0 0 cm /Im Do Q\n";
    object("<< /Length "+draw.length+" >>\nstream\n"+draw+"endstream");
    const bytes=Uint8Array.from(atob(page.split(",")[1]),c=>c.charCodeAt(0));
    offsets.push(length);
    ascii(offsets.length+" 0 obj\n<< /Type /XObject /Subtype /Image /Width "+width*scale+
      " /Height "+height*scale+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+
      bytes.length+" >>\nstream\n");
    parts.push(bytes);
    length+=bytes.length;
    ascii("\nendstream\nendobj\n");
  }
  const xref=length,count=offsets.length+1;
  ascii("xref\n0 "+count+"\n0000000000 65535 f \n");
  for(const offset of offsets)ascii(String(offset).padStart(10,"0")+" 00000 n \n");
  ascii("trailer\n<< /Size "+count+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new File(parts,"VIMA-"+language+"-"+style+".pdf",{type:"application/pdf"});
}
