import {test,expect,type Page} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"لوحتي":"My board").tap();
  await button(page,ar?"ملفي المهني":"Career profile").tap({timeout:2500});
}
test("AC-071 optional profile stores earlier work offline",async({page,context})=>{
  await open(page);
  await button(page,"إضافة خبرة").tap();
  await field(page,"القسم").selectOption("work");
  await field(page,"العنوان").fill("Engineer");
  await field(page,"من سنة").fill("٢٠١٢");
  await field(page,"إلى سنة").fill("2016");
  await button(page,"حفظ الخبرة").tap();
  await expect(page.locator(".career article")).toContainText("Engineer");
  await context.setOffline(true);
  await open(page);
  await expect(page.locator(".career article")).toContainText("2012");
});

test("empty profile never blocks a goal",async({page})=>{
  await open(page);
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("Read");await page.locator("#action").fill("Book");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved")).toBeVisible();
});
test("all categories, validation, cancel, correction and undo",async({page})=>{
  test.setTimeout(80000);
  await open(page);
  const items=page.locator(".career article");
  for(const key of ["education","work","projects","certificates","skills","volunteering","research"]){
    await button(page,"إضافة خبرة").tap();
    await field(page,"القسم").selectOption(key);
    await field(page,"العنوان").fill(key);
    await button(page,"حفظ الخبرة").tap();
    await expect(items.filter({hasText:key}).first()).toBeVisible();
  }
  await button(page,"تعديل skills").tap();
  await field(page,"العنوان").fill("lost");
  await button(page,"إلغاء التعديل").tap();
  await button(page,"تعديل skills").tap();
  await field(page,"من سنة").fill("2010");await field(page,"إلى سنة").fill("2009");
  await button(page,"حفظ الخبرة").tap();
  await expect(page.locator(".career [role=alert]")).toBeVisible();
  await field(page,"إلى سنة").fill("2011");
  await field(page,"العنوان").fill("Writing");
  await button(page,"حفظ الخبرة").tap();
  await button(page,"حذف Writing").tap();
  await expect(items).toHaveCount(6);
  await button(page,"استعادة الخبرة").tap();
  await expect(items).toHaveCount(7);
  await open(page);await expect(button(page,"تعديل Writing")).toBeVisible();
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("career accessibility and zoom",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await button(page,ar?"إضافة خبرة":"Add entry").tap();
      const panel=page.locator(".career");
      async function audit(name:string){
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".career").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button:enabled,input,textarea,select").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));
          await target.tap({trial:true,timeout:8000});
        }
      }
      await field(page,ar?"العنوان":"Title").fill(ar?"هندسة البرمجيات":"Software engineering");
      await field(page,ar?"الجهة":"Organization").fill(ar?"جامعة دمشق":"Damascus University");
      await field(page,ar?"من سنة":"Start year").fill("2012");
      await audit("form");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await button(page,ar?"حفظ الخبرة":"Save entry").focus();await page.keyboard.press("Enter");
      await expect(panel.locator("article")).toBeVisible();await audit("large");
      await page.evaluate(()=>document.documentElement.style.fontSize="100%");
      await audit("profile");
    });
  });
}

test("write failure keeps the draft and stale edits never overwrite newer work",async({page,context})=>{
  test.setTimeout(80000);
  await open(page);await button(page,"إضافة خبرة").tap();
  await field(page,"العنوان").fill("First");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);this.transaction.abort();return request;
    };
  });
  const save=button(page,"حفظ الخبرة");
  await save.tap();
  await expect(page.locator(".career [role=alert]")).toBeVisible();
  await button(page,"ملفي المهني").tap();
  await button(page,"ملفي المهني").tap();
  await expect(field(page,"العنوان")).toHaveValue("First");
  await save.tap();await button(page,"تعديل First").tap();
  const other=await context.newPage();await open(other);
  await button(other,"تعديل First").tap();
  await field(other,"العنوان").fill("Second");
  await button(other,"حفظ الخبرة").tap();
  await expect(button(other,"تعديل Second")).toBeVisible();
  await save.tap();
  await expect(page.locator(".career [role=alert]")).toContainText("تغيّر السجل");
  await open(page);await expect(button(page,"تعديل Second")).toBeVisible();
});
