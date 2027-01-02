import {strToU8,zipSync} from "fflate";
import {latinDigits} from "./digits";
import type {cvContent} from "./CVContent";
import type {Design} from "./cvPaper";
import type {Language} from "./labels";

type Paragraph={text:string;kind:"contact"|"heading"|"title"|"body";ltr?:boolean;link?:boolean};
export function paragraphs(content:ReturnType<typeof cvContent>){
  const list:Paragraph[]=content.contact.map(item=>({
    text:item.value,kind:"contact",ltr:item.ltr,link:item.website
  }));
  for(const section of content.sections){
    list.push({text:section.heading,kind:"heading"});
    for(const row of section.lines){
      list.push({text:row.title,kind:"title"});
      for(const text of [row.place,row.dates,row.statement])if(text)list.push({text,kind:"body"});
      if(row.demo)list.push({text:row.demo,kind:"body",ltr:true,link:true});
    }
  }
  return list;
}

const mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const office="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg="http://schemas.openxmlformats.org/package/2006";
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xml(text:string){
  return text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,"")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function relationships(items:string){
  return strToU8(header+'<Relationships xmlns="'+pkg+'/relationships">'+items+'</Relationships>');
}

// Native WordprocessingML paragraphs. Only explicitly disclosed URLs become relationships.
export function wordFile(list:Paragraph[],language:Language,style:Design){
  const rtl=language==="ar",visual=style==="visual";
  const links:string[]=[];
  function paragraph({text,kind,ltr,link}:Paragraph){
    const heading=kind==="heading",bold=kind!=="body";
    const size=heading?32:bold?25:22;
    const color=link?"005A8A":heading && visual?"006459":"162638";
    const properties=[
      heading?"<w:keepNext/>":"",
      heading && visual?'<w:shd w:val="clear" w:fill="E0F3EF"/>':"",
      rtl && !ltr?"<w:bidi/>":"",
      '<w:spacing w:before="'+(heading?240:60)+'" w:after="80"/>',
      '<w:jc w:val="'+(rtl && ltr?"right":"left")+'"/>',
      heading?'<w:outlineLvl w:val="0"/>':""
    ].join("");
    const format=[
      '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>',
      bold?"<w:b/><w:bCs/>":"",
      '<w:color w:val="'+color+'"/>',
      '<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>',
      link?'<w:u w:val="single"/>':"",
      '<w:lang w:val="en-US" w:bidi="ar-SA"/>'
    ].join("");
    const body=xml(latinDigits(text)).split(/\r\n?|\n/).map(line=>'<w:t xml:space="preserve">'+line+'</w:t>').join("<w:br/>");
    let run="<w:r><w:rPr>"+format+"</w:rPr>"+body+"</w:r>";
    if(link){
      const id="link"+links.length;
      links.push('<Relationship Id="'+id+'" Type="'+office+'/hyperlink" Target="'+
        xml(new URL(text).href)+'" TargetMode="External"/>');
      run='<w:hyperlink r:id="'+id+'">'+run+'</w:hyperlink>';
    }
    return "<w:p><w:pPr>"+properties+"</w:pPr>"+run+"</w:p>";
  }
  const side=rtl?"right":"left";
  const border=visual?'<w:pgBorders w:offsetFrom="page"><w:'+side+
    ' w:val="single" w:sz="48" w:space="18" w:color="006459"/></w:pgBorders>':"";
  const document=header+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="'+
    office+'"><w:body>'+list.map(paragraph).join("")+
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'+
    '<w:pgMar w:top="900" w:bottom="900" w:left="900" w:right="900" w:header="450" w:footer="450" w:gutter="0"/>'+
    border+'</w:sectPr></w:body></w:document>';
  const bytes=zipSync({
    "[Content_Types].xml":strToU8(header+'<Types xmlns="'+pkg+'/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Override PartName="/word/document.xml" ContentType="'+mime+'.main+xml"/></Types>'),
    "_rels/.rels":relationships('<Relationship Id="main" Type="'+office+'/officeDocument" Target="word/document.xml"/>'),
    "word/document.xml":strToU8(document),
    "word/_rels/document.xml.rels":relationships(links.join(""))
  });
  return new File([new Uint8Array(bytes)],"VIMA-"+language+"-"+style+".docx",{type:mime});
}
