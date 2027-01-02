import {unzipSync,strFromU8} from "fflate";
import {readFile} from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"لوحتي":"My board").tap();
  await button(page,ar?"ملفي المهني":"Career profile").tap();
  await expect(button(page,ar?"إضافة خبرة":"Add entry")).toBeVisible();
}
async function entry(p:Page,kind:string,title:string,ar=true,status="",year=""){
  await button(p,ar?"إضافة خبرة":"Add entry").tap();
  await field(p,ar?"القسم":"Category").selectOption(kind);
  await field(p,ar?"العنوان":"Title").fill(title);
  if(status)await field(p,ar?"حالة الخبرة":"Entry status").selectOption(status,{timeout:2000});
  if(year)await field(p,ar?"سنة التخرج المتوقعة":"Expected graduation year").fill(year);
  await button(p,ar?"حفظ الخبرة":"Save entry").tap();
  await expect(button(p,ar?"إضافة خبرة":"Add entry")).toBeVisible();
}
async function create(p:Page,name:string,purpose:string,ar=true){
  await button(p,ar?"نسخة جديدة":"New CV").tap({timeout:2500});
  await field(p,ar?"اسم النسخة":"CV name").fill(name);
  await field(p,ar?"الغرض":"Purpose").selectOption(purpose);
}

for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const)test.describe(locale+" "+colorScheme,()=>{
test.use({locale,colorScheme});
test("AC-078 offline Word designs match saved preview",async({page,context},info)=>{
  const ar=locale==="ar-SY";
  await open(page,ar);
  await entry(page,"projects","VIMA & Lab",ar);
  await create(page,"Private name","internship",ar);
  await page.getByRole("checkbox",{name:ar?"إظهار البريد الإلكتروني":"Show Email"}).check();
  await field(page,ar?"البريد الإلكتروني":"Email").fill("nour@example.org");
  await page.getByRole("checkbox",{name:ar?"إظهار البريد الإلكتروني":"Show Email"}).uncheck();
  await button(page,ar?"إدراج المشاريع":"Include Projects").tap();
  await page.getByRole("checkbox",{name:ar?/إظهار رابط العرض/:/Show demo URL/}).check();
  await field(page,ar?"رابط العرض لمشروع VIMA & Lab":"Demo URL for VIMA & Lab").fill("https://demo.example.org/?a=1&b=2");
  await button(page,ar?"حفظ النسخة":"Save CV").tap();
  await expect(page.locator(".cv-preview h3")).toHaveText("Private name");
  await context.setOffline(true);
  await page.reload();
  await button(page,ar?"لوحتي":"My board").tap();
  await button(page,ar?"ملفي المهني":"Career profile").tap();
  await button(page,ar?"معاينة Private name":"Preview Private name").tap();
  await button(page,ar?"معاينة Word":"Word preview").tap({timeout:3000});
  for(const style of ["formal","visual"]){
    await button(page,style==="formal"?(ar?"رسمي":"Formal"):(ar?"بصري":"Visual")).tap();
    const sheet=page.locator(".word-sheet");
    await expect(sheet).toBeVisible();
    await sheet.screenshot({path:info.outputPath(style+".png")});
    const result=page.waitForEvent("download");
    await button(page,ar?"حفظ Word":"Save Word").tap();
    const download=await result;
    expect(download.suggestedFilename()).toBe("VIMA-"+(ar?"ar":"en")+"-"+style+".docx");
    await download.saveAs(info.outputPath(style+".docx"));
    const data=await readFile(info.outputPath(style+".docx"));
    expect(data.subarray(0,2).toString()).toBe("PK");
    const parts=unzipSync(data);
    const xml=strFromU8(parts["word/document.xml"]);
    const links=strFromU8(parts["word/_rels/document.xml.rels"]);
    expect(Object.values(parts).map(p=>strFromU8(p)).join("")).not.toMatch(/Private name|nour@example/);
    const id=xml.match(/<w:hyperlink r:id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(links).toContain('Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://demo.example.org/?a=1&amp;b=2"');
    expect(xml).toContain("VIMA &amp; Lab");
    expect(xml.includes("<w:bidi/>")).toBe(ar);
    expect(xml.includes("<w:pgBorders")).toBe(style==="visual");
    // Word mirrors justification in bidi paragraphs. Only the LTR link needs explicit right alignment.
    expect(xml.match(/<w:jc w:val="right"/g)?.length??0).toBe(ar?1:0);
    await expect(sheet).toContainText("VIMA & Lab");
    await expect(sheet).not.toContainText(/Private name|nour@example/);
    if(style==="visual")await page.locator(".cv-word").screenshot({path:info.outputPath("preview.png")});
  }
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for(const control of await page.locator(".cv-word button").all()){
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await control.tap({trial:true});
  }
  expect((await new AxeBuilder({page}).include(".cv-word").analyze()).violations).toEqual([]);
});
});
test("AC-078 native cancellation and failure allow retry",async({page})=>{
  await open(page);
  await entry(page,"education","University");
  await create(page,"QA","work");
  await field(page,"لغة السيرة").selectOption("en");
  await button(page,"إدراج التعليم").tap();
  await button(page,"حفظ النسخة").tap();
  await button(page,"معاينة Word").tap();
  await page.evaluate(()=>{
    const results=["cancel","error","saved"];
    window.VimaPdf={save(name,data,id){
      if(name==="VIMA-en-formal.docx" && atob(data).startsWith("PK"))
        window.dispatchEvent(new CustomEvent("vima-pdf-"+id,{detail:results.shift()}));
    }};
  });
  for(const message of ["أُلغي الحفظ","تعذّر تجهيز الملف","حُفظ الملف"]){
    await button(page,"حفظ Word").tap();
    await expect(page.locator(".cv-word")).toContainText(message);
  }
});
