import {strToU8,zipSync} from "fflate";
import type {Item} from "./SharePreview";
import {picture} from "./PlanPdf";
import type {Language} from "./labels";

const ns="http://schemas.openxmlformats.org/",main=ns+"spreadsheetml/2006/main",rel=ns+"officeDocument/2006/relationships";
const type="application/vnd.openxmlformats-officedocument.spreadsheetml.";
function links(entries:string[][]){
 return '<Relationships xmlns="'+ns+'package/2006/relationships">'+entries.map(([kind,target],i)=>
  '<Relationship Id="r'+i+'" Type="'+rel+'/'+kind+'" Target="'+target+'"/>').join("")+'</Relationships>';
}
function cell(value:string,col:number,row:number){
 const text=value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/_x([0-9a-f]{4})_/gi,"_x005F_x$1_")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 return '<c r="'+'ABCD'[col]+row+'" t="inlineStr"><is><t xml:space="preserve">'+text+'</t></is></c>';
}
export async function workbook(items:Item[],lang:Language){
 const ar=lang==="ar",media:string[][]=[],files:Record<string,Uint8Array>={};
 let rows='<row r="1">'+(ar?["الهدف","التفاصيل","المتابعة","الصور"]:["Goal","Details","Follow-up","Pictures"]).map((s,i)=>cell(s,i,1)).join("")+"</row>";
 let n=1,anchors="";
 for(const item of items){
  const lines=item.lines.flatMap(s=>s.split("\n")).flatMap(line=>line.match(/.{1,16000}/gu)??[""]);
  for(let j=0;j<Math.max(1,lines.length,item.photos.length);j++,n++){
   const bytes=item.photos[j];
   rows+='<row r="'+(n+1)+'" ht="'+(bytes?88:26)+'" customHeight="1">'+cell(j?"":item.title,0,n+1)+cell(lines[j]??"",1,n+1)+cell("",2,n+1)+'</row>';
   if(!bytes)continue;
   const img=await picture(bytes),canvas=document.createElement("canvas");
   const ratio=Math.min(1,900/Math.max(img.width,img.height));
   canvas.width=Math.max(1,img.width*ratio);canvas.height=Math.max(1,img.height*ratio);
   canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
   const id=media.length,name="media/p"+id+".png";
   files["xl/"+name]=new Uint8Array(await (await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject()))) .arrayBuffer());
   media.push(["image","../"+name]);
   const scale=1000000/Math.max(img.width,img.height);
   anchors+=`<oneCellAnchor><from><col>3</col><colOff>0</colOff><row>${n}</row><rowOff>0</rowOff></from>
    <ext cx="${Math.round(img.width*scale)}" cy="${Math.round(img.height*scale)}"/>
    <pic><nvPicPr><cNvPr id="${id+1}" name="Image ${id+1}"/><cNvPicPr/></nvPicPr>
    <blipFill><a:blip r:embed="r${id}"/><a:stretch><a:fillRect/></a:stretch></blipFill>
    <spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></spPr></pic><clientData/></oneCellAnchor>`;
  }
 }
 const xml=(path:string,value:string)=>files[path]=strToU8(value);
 xml("[Content_Types].xml",`<Types xmlns="${ns}package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
 <Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/>
 <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}worksheet+xml"/>
 ${anchors?'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':""}</Types>`);
 xml("_rels/.rels",links([["officeDocument","xl/workbook.xml"]]));
 xml("xl/workbook.xml",`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${ar?"المتابعة":"Follow-up"}" sheetId="1" r:id="r0"/></sheets></workbook>`);
 xml("xl/_rels/workbook.xml.rels",links([["worksheet","worksheets/sheet1.xml"]]));
 xml("xl/worksheets/sheet1.xml",`<worksheet xmlns="${main}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0" rightToLeft="${Number(ar)}"/></sheetViews>
 <cols><col min="1" max="3" width="36" customWidth="1"/><col min="4" max="4" width="19" customWidth="1"/></cols>
 <sheetData>${rows}</sheetData>${anchors?'<drawing r:id="r0"/>':""}</worksheet>`);
 if(anchors){
  xml("xl/worksheets/_rels/sheet1.xml.rels",links([["drawing","../drawings/drawing1.xml"]]));
  xml("xl/drawings/drawing1.xml",`<xdr:wsDr xmlns:xdr="${ns}drawingml/2006/spreadsheetDrawing" xmlns:a="${ns}drawingml/2006/main" xmlns:r="${rel}">${anchors.replace(/<(\/?)(?!a:)([a-z])/gi,"<$1xdr:$2")}</xdr:wsDr>`);
  xml("xl/drawings/_rels/drawing1.xml.rels",links(media));
 }
 return new File([new Uint8Array(zipSync(files))],"VIMA-"+lang+"-plan.xlsx",{type:type+"sheet"});
}
