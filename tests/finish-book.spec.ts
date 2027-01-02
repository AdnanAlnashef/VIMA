import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
import {area,open} from "./editionSetup";

const title="كليلة ودمنة";
async function lastPage(page:Page,book=title,ar=true){
  await button(page,(ar?"بدء ":"Start ")+book).tap();
  const last=field(page,ar?"آخر صفحة أتممتها":"Last page completed");
  await last.fill("40");
  await button(page,ar?"حفظ البداية":"Save starting point").tap();
  await button(page,(ar?"تحديث الصفحات ":"Update pages ")+book).tap();
  await last.fill("200");
  await button(page,ar?"حفظ التقدّم":"Save progress").tap();
}
const prompt=(page:Page)=>area(page).getByText("أنهيت الكتاب؟",{exact:true});
const summary=(page:Page)=>page.locator("dialog .book-progress");
test("ask once, defer, confirm offline, review and undo independently",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await lastPage(page);
  await expect(prompt(page)).toHaveCount(1);
  await expect(summary(page)).toContainText("كتب منتهية · 0 من 6");
  await button(page,"لاحقًا").tap();
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(prompt(page)).toHaveCount(0);
  await button(page,"تأكيد إنهاء كليلة ودمنة").tap();
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await button(page,"إعادة قراءة كليلة ودمنة").tap();
  await button(page,"حفظ المراجعة").tap();
  await expect(area(page)).toContainText("المراجعات · 1");
  await expect(prompt(page)).toHaveCount(0);
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await button(page,"تراجع عن إنهاء كليلة ودمنة").tap();
  await button(page,"تأكيد التراجع").tap();
  await expect(summary(page)).toContainText("كتب منتهية · 0 من 6");
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","200");
});

test("eight confirmed sessions and two of twelve books remain independent",async({page})=>{
  test.setTimeout(60000);
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await button(page,"قراءة كتب").tap();
  await field(page,"عدد الكتب").fill("12");
  await field(page,"نهاية القراءة").fill("2031-06-08");
  for(const day of ["الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"])await button(page,day).tap({timeout:3000});
  await button(page,"اختيار العناوين").tap();
  await field(page,title).check();
  await field(page,"Little Women").check();
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  for(let i=0;i<8;i++){
    if(i===7)await button(page,"الأسبوع التالي").tap();
    const card=page.locator(".step-card").nth(i%7);
    await card.getByRole("button",{name:"أنجزت",exact:true}).tap();
    await expect(card.locator(".finished")).toBeVisible();
  }
  await page.locator(".entry").first().tap();
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 8 من 8");
  for(const book of [title,"Little Women"]){
    await lastPage(page,book);
    await expect(prompt(page)).toHaveCount(1);
    await button(page,"تأكيد إنهاء "+book).tap();
    await expect(prompt(page)).toHaveCount(0);
  }
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 8 من 8");
  await expect(summary(page)).toContainText("كتب منتهية · 2 من 12");
  await expect(summary(page)).toContainText("هدف القراءة مستمر");
  await button(page,"إغلاق").tap();
  await expect(page.locator(".step-card").first()).toContainText("كتب منتهية · 2 من 12");
});

test("failed write, rapid confirmation, persistent result and correction",async({page})=>{
  await open(page);
  await lastPage(page);
  await expect(prompt(page)).toBeVisible();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  const confirm=button(page,"تأكيد إنهاء "+title);
  await confirm.tap();
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await expect(summary(page)).toContainText("كتب منتهية · 0 من 6");
  await confirm.evaluate((el:HTMLButtonElement)=>{el.click();el.click();});
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 0 من 0");
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await expect(prompt(page)).toHaveCount(0);
  await expect(confirm).toHaveCount(0);
  await button(page,"تراجع عن إنهاء "+title).tap();
  await button(page,"تأكيد التراجع").tap();
  await button(page,"تراجع عن آخر تسجيل "+title).tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await expect(confirm).toHaveCount(0);
});
test("private finish is visible only in the opened private goal",async({page})=>{
  await open(page);
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص 1").tap();
  await lastPage(page);
  await button(page,"تأكيد إنهاء "+title).tap();
  await expect(page.locator(".book-progress").filter({hasText:"كتب منتهية · 1 من 6"})).toBeVisible();
  await button(page,"إغلاق").tap();
  await expect(page.locator("body")).not.toContainText(title);
  await expect(page.locator("body")).not.toContainText("كتب منتهية · 1 من 6");
});
test("an initial position of 100 percent cannot earn a new book",async({page})=>{
  await open(page);
  await button(page,"بدء "+title).tap();
  await field(page,"آخر صفحة أتممتها").fill("200");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","200");
  await expect(area(page).locator(".finish-book")).toHaveCount(0);
  await expect(summary(page)).toContainText("كتب منتهية · 0 من 6");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("finish controls and session summary at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=area(page).locator(".finish-book");
      await open(page,ar);
      await lastPage(page,title,ar);
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        for(const el of [form,summary(page)])expect(await el.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".finish-book").include("dialog .book-progress")
          .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button").all())await target.tap({trial:true,timeout:10000});
      };
      await audit("question");
      await button(page,(ar?"تأكيد إنهاء ":"Confirm completion of ")+title).tap();
      await expect(summary(page)).toContainText(ar?"كتب منتهية · 1 من 6":"Books finished · 1 of 6");
      await audit("done");
      await button(page,(ar?"تراجع عن إنهاء ":"Undo completion of ")+title).tap();
      await audit("undo");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
    });
  });
}

test("focus reaches confirmation and a second activation cannot undo silently",async({page})=>{
  await open(page);
  await lastPage(page);
  const confirm=button(page,"تأكيد إنهاء "+title);
  await expect(confirm).toBeFocused();
  await confirm.tap();
  await button(page,"تراجع عن إنهاء "+title).tap();
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await button(page,"إبقاء الإنهاء").tap();
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
});

test("a concurrent confirmation cannot duplicate a book or change sessions",async({page,context})=>{
  await open(page);
  await lastPage(page);
  await button(page,"لاحقًا").tap();
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"لوحتي").tap();
  await other.locator(".entry").first().tap();
  const confirm=(p:Page)=>button(p,"تأكيد إنهاء "+title);
  await expect(confirm(other)).toBeVisible();
  await Promise.all([page,other].map(p=>p.evaluate(()=>{
    const action=document.querySelector<HTMLButtonElement>(".finish-book .primary");
    action?.click();
  })));
  await expect(summary(page)).toContainText("كتب منتهية · 1 من 6");
  await expect(summary(other)).toContainText("كتب منتهية · 1 من 6");
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 0 من 0");
});
test("unanswered due session is counted but future sessions are excluded",async({page})=>{
  await open(page);
  await page.clock.setFixedTime(new Date("2031-06-01T23:59:00+03:00"));
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 0 من 1");
  await lastPage(page);
  await button(page,"تأكيد إنهاء "+title).tap();
  await expect(summary(page)).toContainText("الجلسات المؤكدة · 0 من 1");
  await button(page,"تعديل الخطوة").tap();
  await button(page,"اختيار العناوين").tap();
  await expect(field(page,title)).toBeDisabled();
});
