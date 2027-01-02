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
test("AC-078 offline PDF designs match saved preview",async({page,context},info)=>{
  const ar=locale==="ar-SY";
  await open(page,ar);
  await entry(page,"education","هندسة البرمجيات • VIMA Lab 2027",ar);
  await create(page,"Private name","internship",ar);
  await page.getByRole("checkbox",{name:ar?"إظهار البريد الإلكتروني":"Show Email"}).check();
  await field(page,ar?"البريد الإلكتروني":"Email").fill("nour@example.org");
  await button(page,ar?"إدراج التعليم":"Include Education").tap();
  await button(page,ar?"حفظ النسخة":"Save CV").tap();
  await expect(page.locator(".cv-preview h3")).toHaveText("Private name");
  await context.setOffline(true);
  await page.reload();
  await button(page,ar?"لوحتي":"My board").tap();
  await button(page,ar?"ملفي المهني":"Career profile").tap();
  await button(page,ar?"معاينة Private name":"Preview Private name").tap();
  await button(page,ar?"معاينة PDF":"PDF preview").tap({timeout:3000});
  for(const style of ["formal","visual"]){
    await button(page,style==="formal"?(ar?"رسمي":"Formal"):(ar?"بصري":"Visual")).tap();
    const sheet=page.locator(".cv-sheet");
    await expect(sheet).toBeVisible();
    await sheet.screenshot({path:info.outputPath(style+".png")});
    const result=page.waitForEvent("download");
    await button(page,ar?"حفظ PDF":"Save PDF").tap();
    const download=await result;
    expect(download.suggestedFilename()).toBe("VIMA-"+(ar?"ar":"en")+"-"+style+".pdf");
    await download.saveAs(info.outputPath(style+".pdf"));
    const pdf=await readFile(info.outputPath(style+".pdf"));
    const image=Buffer.from((await sheet.getAttribute("src"))!.split(",")[1],"base64");
    expect(pdf.includes(image)).toBe(true);
    expect(pdf.subarray(0,8).toString()).toBe("%PDF-1.4");
    if(style==="visual")await page.locator(".cv-pdf").screenshot({path:info.outputPath("preview.png")});
  }
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  await button(page,ar?"تكبير الصفحات":"Enlarge pages").tap();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for(const control of await page.locator(".cv-pdf button").all()){
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await control.tap({trial:true});
  }
  expect((await new AxeBuilder({page}).include(".cv-pdf").analyze()).violations).toEqual([]);
});
});
test("AC-078 native cancellation and failure allow retry",async({page})=>{
  await open(page);
  await entry(page,"education","University");
  await create(page,"QA","work");
  await field(page,"لغة السيرة").selectOption("en");
  await button(page,"إدراج التعليم").tap();
  await button(page,"حفظ النسخة").tap();
  await button(page,"معاينة PDF").tap();
  await page.evaluate(()=>{
    const results=["cancel","error","saved"];
    window.VimaPdf={save(name,data,id){
      if(name==="VIMA-en-formal.pdf" && atob(data).startsWith("%PDF"))
        window.dispatchEvent(new CustomEvent("vima-pdf-"+id,{detail:results.shift()}));
    }};
  });
  for(const message of ["أُلغي الحفظ","تعذّر تجهيز الملف","حُفظ الملف"]){
    await button(page,"حفظ PDF").tap();
    await expect(page.locator(".cv-pdf")).toContainText(message);
  }
});
test("AC-078 international phone stays LTR in a multi-page Arabic CV",async({page},info)=>{
  await open(page);
  await entry(page,"projects","حجز المختبرات");
  await create(page,"Lab","work");
  await page.getByRole("checkbox",{name:"إظهار الهاتف"}).check();
  await field(page,"الهاتف").fill("+963 555555555");
  await button(page,"إدراج المشاريع").tap();
  await button(page,"صياغة حجز المختبرات").tap();
  await field(page,"العبارة").fill("تطوير تطبيق VIMA 2027\n".repeat(45)+"نهاية النص");
  await button(page,"حفظ النسخة").tap();
  await page.evaluate(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,max){
      if(text==="+963 555555555")document.body.dataset.phone=this.direction;
      draw.call(this,text,x,y,max);
    };
  });
  await button(page,"معاينة PDF").tap();
  await expect(page.locator(".cv-sheet")).toHaveCount(2);
  const event=page.waitForEvent("download");
  await button(page,"حفظ PDF").tap();
  const file=info.outputPath("long.pdf");
  await (await event).saveAs(file);
  expect((await readFile(file)).includes(Buffer.from("/Count 2"))).toBe(true);
  expect(await page.locator("body").getAttribute("data-phone")).toBe("ltr");
});
