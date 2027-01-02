import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (page:Page,name:string)=>page.getByRole("button",{name,exact:true});
async function start(page:Page, ar=true) {
  await page.clock.setFixedTime(new Date("2031-06-01T10:00:00+03:00"));
  await page.goto(home);
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function finish(page:Page, ar=true) {
  await start(page,ar);
  await page.locator("#goal").fill(ar?"مكتبتي":"My library");
  await page.locator("#action").fill(ar?"قراءة الفصل الأول":"Read chapter one");
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await button(page,ar?"أنجزت":"Done").tap();
  await expect(button(page,ar?"إضافة ذكرى":"Add memory")).toBeVisible();
}
async function photo(page:Page,ar=true) {
  const chooser=page.waitForEvent("filechooser");
  await button(page,ar?"المعرض":"Gallery").tap();
  await (await chooser).setFiles("public/vima-192.png");
  await button(page,ar?"استخدام الصورة":"Use photo").tap();
}
async function fail(page:Page) {
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const result=put.call(this,value);
      result.onsuccess=()=>this.transaction.abort();
      return result;
    };
  });
}
test("a failed memory save leaves confirmation intact and retries once offline",async({page,context})=>{
  await finish(page);
  await button(page,"إضافة ذكرى").tap({timeout:4000});
  await page.getByRole("textbox").fill("FIRST");
  await photo(page);
  await fail(page);
  await button(page,"حفظ الذكرى").tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("FIRST");
  await expect(page.getByText("حُفظت الذكرى")).toHaveCount(0);
  await button(page,"إعادة المحاولة").tap();
  await expect(button(page,"عرض الذكرى")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await button(page,"عرض الذكرى").tap();
  await expect(page.getByRole("dialog")).toContainText("FIRST");
  await expect(page.getByRole("img")).toHaveJSProperty("naturalWidth",192);
});

test("skip, text only fallback, undo and confirm retain one note",async({page})=>{
  await finish(page);
  await button(page,"تخطّي").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"إضافة ذكرى").tap();
  await page.getByRole("textbox").fill("FIRST");
  await photo(page);
  await fail(page);
  await button(page,"حفظ الذكرى").tap();
  await button(page,"حفظ النص فقط").tap();
  await button(page,"تراجع").tap();
  await expect(button(page,"أنجزت")).toBeVisible();
  await page.reload();
  await button(page,"أنجزت").tap();
  await button(page,"عرض الذكرى").tap();
  await expect(page.getByRole("dialog")).toContainText("FIRST");
  await expect(page.locator("img")).toHaveCount(0);
});

test("private draft stays masked after visiting the camera",async({page})=>{
  await finish(page);
  await page.getByRole("button",{name:/قراءة الفصل/}).tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص 1").tap();
  await button(page,"إضافة ذكرى").tap();
  await page.getByRole("textbox").fill("SECRET");
  const chooser=page.waitForEvent("filechooser");
  await button(page,"الكاميرا").tap();
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document,"hidden");
  });
  await (await chooser).setFiles("public/vima-192.png");
  await expect(button(page,"متابعة التعديل الخاص")).toBeVisible();
  expect(await page.locator("body").ariaSnapshot()).not.toContain("SECRET");
  await button(page,"متابعة التعديل الخاص").tap();
  await button(page,"استخدام الصورة").tap();
  await expect(page.getByRole("textbox")).toHaveValue("SECRET");
  await button(page,"حفظ الذكرى").tap();
  await expect(button(page,"عرض الذكرى")).toBeVisible();
  await button(page,"إغلاق").tap();
  await expect(page.locator("body")).not.toContainText("SECRET");
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("memory journal and recovery",async({page},info)=>{
      test.setTimeout(80000);
      const ar = lang==="ar";
      const shot = async(name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await expect.poll(()=>page.evaluate(()=>Array.from(document.images).every(img=>img.complete && img.naturalWidth>0))).toBe(true);
        await page.screenshot({path:info.outputPath(name+".png")});
        const audit = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
      };
      await page.setViewportSize({width:375,height:812});


      await finish(page,ar);
      await shot("moment");
      await button(page,ar?"إضافة ذكرى":"Add memory").tap();
      const field=page.getByRole("textbox");
      await field.fill(ar?"كانت هذه أولى صفحات مكتبتي الجديدة.":"The first pages of my new library.");
      await shot("entry");
      await photo(page,ar);
      await shot("photo");
      await fail(page);
      await button(page,ar?"حفظ الذكرى":"Save memory").tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot("failure");
      await button(page,ar?"إعادة المحاولة":"Retry").tap();
      await button(page,ar?"عرض الذكرى":"View memory").tap();
      await shot("view");
      await button(page,ar?"تعديل الذكرى":"Edit memory").tap();
      await field.fill("Updated");
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await shot("zoom");
      expect(await page.locator(".memory-sheet").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      await button(page,ar?"حفظ الذكرى":"Save memory").tap();
      await expect(page.getByText(ar?"حُفظت الذكرى":"Memory saved",{exact:true})).toBeVisible();
      await button(page,ar?"عرض الذكرى":"View memory").tap();
      await expect(page.getByRole("dialog")).toContainText("Updated");
    });
  });
}

test("concurrent drafts require reviewing newer content before overwrite",async({page,context})=>{
  await finish(page);
  const other=await context.newPage();
  await start(other);
  for(const p of [page,other]){
    await p.bringToFront();
    await button(p,"إضافة ذكرى").tap();
    await p.getByRole("textbox").fill(p===page?"Earlier":"Later");
  }
  await button(other,"حفظ الذكرى").tap();
  await expect(button(other,"عرض الذكرى")).toBeVisible();
  await page.bringToFront();
  await button(page,"حفظ الذكرى").tap();
  await expect(page.getByRole("alert")).toContainText("Later");
  await button(page,"متابعة بمسودتي").tap();
  await expect(page.getByRole("textbox")).toHaveValue("Earlier");
  await button(page,"حفظ الذكرى").tap();
  await button(page,"عرض الذكرى").tap();
  await expect(page.getByRole("dialog")).toContainText("Earlier");
});

test("photo alone uses the completion date and cancelling edits keeps it",async({page})=>{
  await start(page);
  await page.locator("#goal").fill("Library");
  await page.locator("#action").fill("Chapter");
  await page.locator("#date").fill("2031-07-14");
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await button(page,"إضافة ذكرى").tap();
  await expect(page.locator(".memory-date")).toContainText("/06/2031");
  await photo(page);
  await button(page,"حفظ الذكرى").tap();
  await button(page,"عرض الذكرى").tap();
  await button(page,"تعديل الذكرى").tap();
  await button(page,"إزالة الصورة").tap();
  await button(page,"إلغاء").tap();
  await button(page,"عرض الذكرى").tap();
  await expect(page.getByRole("img",{name:"صورة الذكرى"})).toBeVisible();
});
