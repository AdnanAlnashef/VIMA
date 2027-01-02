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
test("AC-073 named versions have separate order and share live entries offline",async({page,context})=>{
  await open(page);await entry(page,"education","University");await entry(page,"projects","Lab");await entry(page,"research","Study");
  await context.setOffline(true);
  await create(page,"تدريب في تطوير البرمجيات","internship");
  await button(page,"إدراج التعليم").tap();await button(page,"إدراج المشاريع").tap();
  await button(page,"تقديم المشاريع").tap();
  await button(page,"حفظ النسخة").tap();
  const headings=page.locator(".cv-preview h4");
  await expect(headings).toHaveText(["المشاريع","التعليم"]);
  await button(page,"إغلاق المعاينة").tap();
  await create(page,"منحة دراسية","scholarship");
  for(const name of ["التعليم","الأبحاث","المشاريع"])await button(page,"إدراج "+name).tap();
  await button(page,"حفظ النسخة").tap();
  await expect(headings).toHaveText(["التعليم","الأبحاث","المشاريع"]);
  await open(page);await button(page,"تعديل Lab").tap();
  await field(page,"العنوان").fill("Lab booking");await button(page,"حفظ الخبرة").tap();
  for(const name of ["تدريب في تطوير البرمجيات","منحة دراسية"]){
    await button(page,"معاينة "+name).tap();
    await expect(page.locator(".cv-preview")).toContainText("Lab booking");
    await expect(headings.first()).toHaveText(name.startsWith("تدريب")?"المشاريع":"التعليم");
    await button(page,"إغلاق المعاينة").tap();
  }
});

test("AC-075 explicit states never inflate achievements",async({page})=>{
  test.setTimeout(80000);
  await open(page);
  await entry(page,"education","University",true,"studying","٢٠٣٥");
  await entry(page,"research","AI",true,"ongoing");
  await entry(page,"courses","Data",true,"completed");
  await entry(page,"scholarships","Grant",true,"goal");
  await create(page,"Academic","study");
  for(const name of ["التعليم","الأبحاث","الدورات","المنح"])await button(page,"إدراج "+name).tap();
  await button(page,"حفظ النسخة").tap();
  const cv=page.locator(".cv-preview");
  await expect(cv).toContainText("قيد الدراسة");
  await expect(cv).toContainText("التخرج المتوقع · 2035");
  await expect(cv).toContainText("بحث جارٍ");
  await expect(cv).toContainText("دورة مكتملة");
  await expect(cv).toContainText("هدف الحصول على منحة");
  await expect(cv).not.toContainText(/منشور|شهادة|تخرّجت|منحة حصلت عليها/);
});

test("entry selection, validation, rename, delete and restore without changing the profile",async({page})=>{
  await open(page);await entry(page,"projects","Public");await entry(page,"projects","Personal");
  await create(page,"Developer","work");
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  await button(page,"إدراج المشاريع").tap();
  await page.getByRole("checkbox",{name:"Personal"}).uncheck();
  await save.tap();await expect(page.locator(".cv-preview")).toContainText("Public");
  await expect(page.locator(".cv-preview")).not.toContainText("Personal");
  await button(page,"تعديل النسخة").tap();await field(page,"اسم النسخة").fill("Software");
  await save.tap();await button(page,"إغلاق المعاينة").tap();
  await button(page,"حذف النسخة Software").tap();await button(page,"استعادة النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Software");
  await expect(page.locator(".career article")).toHaveCount(2);
});
test("failed write retains draft and stale edits cannot overwrite another window",async({page,context})=>{
  await open(page);await entry(page,"skills","Testing");await create(page,"QA","work");
  await button(page,"إدراج المهارات").tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const req=put.apply(this,args);this.transaction.abort();return req;
    };
  });
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  await expect(field(page,"اسم النسخة")).toHaveValue("QA");
  await save.tap();await button(page,"تعديل النسخة").tap();
  const other=await context.newPage();await open(other);
  await button(other,"معاينة QA").tap();await button(other,"تعديل النسخة").tap();
  await field(other,"اسم النسخة").fill("New");await button(other,"حفظ النسخة").tap();
  await expect(other.locator(".cv-preview")).toContainText("New");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toContainText("تغيّرت النسخة");
  await open(page);await expect(button(page,"معاينة New")).toBeVisible();
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("CV order and preview accessibility",async({page},info)=>{
      test.setTimeout(90000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await entry(page,"education",ar?"هندسة البرمجيات":"Software engineering",ar,"studying","2035");
      await entry(page,"research",ar?"تحليل البيانات":"Data analysis",ar,"ongoing");
      await entry(page,"projects",ar?"حجز المختبرات":"Lab booking",ar);
      await create(page,ar?"منحة دراسية":"Study grant","scholarship",ar);
      for(const name of ar?["التعليم","الأبحاث","المشاريع"]:["Education","Research","Projects"])
        await button(page,(ar?"إدراج ":"Include ")+name).tap();
      const panel=page.locator(".cv");
      async function audit(name:string){
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".cv").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button:enabled,input,select").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));
          await target.tap({trial:true,timeout:12000});
        }
      }
      await audit("order");
      await button(page,ar?"حفظ النسخة":"Save CV").focus();await page.keyboard.press("Enter");
      await expect(page.locator(".cv-preview")).toContainText("2035");
      await audit("preview");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await button(page,ar?"تعديل النسخة":"Edit CV").tap();
      await audit("edit-zoom");
    });
  });
}

test("draft survives folding and entry edits, missing entries are explained",async({page})=>{
  await open(page);await entry(page,"projects","Lab");await create(page,"Draft","work");
  await button(page,"إدراج المشاريع").tap();
  await button(page,"ملفي المهني").tap();await button(page,"ملفي المهني").tap();
  await expect(field(page,"اسم النسخة")).toHaveValue("Draft",{timeout:1500});
  await button(page,"تعديل Lab").tap();await button(page,"إلغاء التعديل").tap();
  await expect(field(page,"اسم النسخة")).toHaveValue("Draft");
  await button(page,"حفظ النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Lab");
  await button(page,"حذف Lab").tap();
  await expect(page.locator(".cv-preview [role=status]")).toContainText("لم تعد");
  await button(page,"استعادة الخبرة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Lab");
  await expect(page.locator(".cv-preview [role=status]")).toHaveCount(0);
});
