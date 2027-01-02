import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const offer=(p:Page,ar=true)=>button(p,ar?"إضافة إلى ملفي المهني":"Add to my career profile");
async function project(page:Page,ar=true,hidden=false){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"مشروع حجز المختبرات":"Lab booking project");
  await page.locator("#action").fill(ar?"تسليم النظام":"Deliver system");
  if(hidden){
    await button(page,"ربط بحلم").tap();
    await field(page,"اسم الحلم").fill("PRIVATE DREAM");
    const chooser=page.waitForEvent("filechooser");
    await button(page,"المعرض").tap();
    await (await chooser).setFiles("public/vima-192.png");
    await button(page,"استخدام الصورة").tap();
    await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  }
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  if(hidden){
    await button(page,"لوحتي").tap();
    await button(page,"الأحلام الخاصة").tap();
    await button(page,"فتح الحلم الخاص 1").tap();
  }
  await expect(offer(page,ar)).toHaveCount(0);
  await button(page,ar?"أنجزت":"Done").tap();
  await expect(offer(page,ar)).toBeVisible({timeout:2000});
}
test("AC-072 skip leaves only the original completion",async({page})=>{
  await project(page);
  await button(page,"تخطي الإضافة").tap();
  await expect(offer(page)).toHaveCount(0);
  await page.reload();await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"لوحتي").tap();await button(page,"ملفي المهني").tap();
  await expect(button(page,"إضافة خبرة")).toBeVisible();
  await expect(page.locator(".career article")).toHaveCount(0);
});

test("AC-072 review and edit private project offline without photos or notes",async({page,context})=>{
  await project(page,true,true);
  await button(page,"إضافة ذكرى").tap();
  await page.getByRole("dialog").getByRole("textbox").fill("PRIVATE NOTE");
  await button(page,"حفظ الذكرى").tap();
  await expect(page.getByText("حُفظت الذكرى")).toBeVisible();
  await context.setOffline(true);
  await offer(page).tap();
  const panel=page.locator(".career-offer");
  await expect(panel.locator("form")).toBeVisible({timeout:2000});
  await expect(field(page,"العنوان")).toHaveValue("مشروع حجز المختبرات");
  await expect(field(page,"القسم")).toHaveValue("projects");
  await expect(field(page,"إلى سنة")).toHaveValue("2031");
  await expect(field(page,"التفاصيل")).toHaveValue("");
  await expect(panel.locator("img")).toHaveCount(0);
  await field(page,"العنوان").fill("Lab scheduler");
  await button(page,"حفظ الخبرة").tap();
  await expect(panel.getByRole("status")).toBeVisible();
  await page.reload();await button(page,"لوحتي").tap();
  await button(page,"ملفي المهني").tap();
  const items=page.locator(".career article");
  await expect(items).toHaveCount(1);await expect(items).toContainText("Lab scheduler");
  await expect(items).not.toContainText("PRIVATE");
  const rows=await page.evaluate(()=>new Promise<object[]>(resolve=>{
    const db=indexedDB.open("vima-career");
    db.onsuccess=()=>{
      const read=db.result.transaction("entries").objectStore("entries").getAll();
      read.onsuccess=()=>{resolve(read.result);db.result.close();};
    };
  }));
  expect(Object.keys(rows[0]).sort()).toEqual(["from","id","kind","notes","place","revision","title","to"]);
  expect(JSON.stringify(rows)).not.toContain("PRIVATE");
});

test("cancel, retry a failed write and avoid duplicates after reopening",async({page})=>{
  await project(page);await offer(page).tap();
  await field(page,"العنوان").fill("Discard");
  await button(page,"إلغاء التعديل").tap();
  await offer(page).tap();
  await expect(field(page,"العنوان")).toHaveValue("مشروع حجز المختبرات");
  await field(page,"القسم").selectOption("research");
  await field(page,"العنوان").fill("Research");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);this.transaction.abort();return request;
    };
  });
  await button(page,"حفظ الخبرة").tap();
  await expect(page.locator(".career-offer [role=alert]")).toBeVisible();
  await expect(field(page,"العنوان")).toHaveValue("Research");
  await button(page,"حفظ الخبرة").tap();
  await expect(page.locator(".career-offer [role=status]")).toBeVisible();
  await page.reload();await offer(page).tap();
  await expect(page.locator(".career-offer [role=status]")).toBeVisible();
  await button(page,"لوحتي").tap();await button(page,"ملفي المهني").tap();
  await expect(page.locator(".career article")).toHaveCount(1);
  await expect(page.locator(".career h3")).toHaveText("الأبحاث");
  await button(page,"حذف Research").tap();
  await expect(page.locator(".career article")).toHaveCount(0);
  await expect(button(page,"تراجع")).toBeVisible();
});
test("stale review after undo cannot add an achievement",async({page,context})=>{
  await project(page);await offer(page).tap();
  await expect(page.locator(".career-offer form")).toBeVisible();
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await other.goto(page.url());await button(other,"تراجع").tap();
  await expect(button(other,"أنجزت")).toBeVisible();
  await button(page,"حفظ الخبرة").tap();
  await expect(page.locator(".career-offer [role=alert]")).toContainText("تغيّر الإنجاز");
  await button(page,"لوحتي").tap();await button(page,"ملفي المهني").tap();
  await expect(button(page,"إضافة خبرة")).toBeVisible();
  await expect(page.locator(".career article")).toHaveCount(0);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("career review accessibility",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await project(page,ar);
      const panel=page.locator(".career-offer");
      async function audit(name:string){
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".career-offer").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button:enabled,input,textarea,select").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));
          await target.tap({trial:true,timeout:12000});
        }
      }
      await audit("offer");
      await offer(page,ar).focus();await page.keyboard.press("Enter");
      await expect(panel.locator("form")).toBeVisible();
      await audit("review");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await button(page,ar?"حفظ الخبرة":"Save entry").tap();
      await expect(panel.getByRole("status")).toBeVisible();
      await audit("saved");
    });
  });
}

test("open profile updates on transfer, deletion and restore",async({page})=>{
  await project(page);await button(page,"لوحتي").tap();
  await button(page,"ملفي المهني").tap();
  await expect(button(page,"إضافة خبرة")).toBeVisible();
  await offer(page).tap();await button(page,"حفظ الخبرة").tap();
  await button(page,"حذف مشروع حجز المختبرات").tap();
  await expect(offer(page)).toBeVisible({timeout:2000});
  await button(page,"استعادة الخبرة").tap();
  await expect(page.locator(".career-offer [role=status]")).toBeVisible();
});

test("adding while editing another entry preserves both on cancel",async({page})=>{
  await project(page);await button(page,"لوحتي").tap();
  await button(page,"ملفي المهني").tap();await button(page,"إضافة خبرة").tap();
  await field(page,"العنوان").fill("Other");await button(page,"حفظ الخبرة").tap();
  await button(page,"تعديل Other").tap();
  await field(page,"العنوان").fill("Draft");
  await offer(page).tap();
  await page.locator(".career-offer").getByRole("button",{name:"حفظ الخبرة"}).tap();
  await expect(page.locator(".career-offer [role=status]")).toBeVisible();
  await expect(field(page,"العنوان")).toHaveValue("Draft");
  await button(page,"إلغاء التعديل").tap();
  await expect(page.locator(".career article")).toHaveCount(2);
  await expect(button(page,"تعديل Other")).toBeVisible();
});
