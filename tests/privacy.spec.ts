import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (p:Page,name:string)=>p.getByRole("button",{name,exact:true});
const secret = /ORCHID|CEDAR|LILAC|TULIP/;
async function create(page:Page,goal:string,{ar=true,linked=true,photo=false,hidden=false}={}) {
  await page.getByLabel(ar?"الهدف":"Goal",{exact:true}).fill(goal);
  if(linked) {
    await button(page,ar?"ربط بحلم":"Link to a dream").tap();
    await page.getByLabel(ar?"اسم الحلم":"Dream name",{exact:true}).fill("ORCHID");
    await page.getByLabel(ar?"تقدّم الهدف":"Goal progress",{exact:true}).fill("37");
  }
  await page.getByLabel(ar?"الخطوة الأولى":"First step",{exact:true}).fill(linked?"LILAC":"Walk");
  await page.locator("#date").fill(await page.evaluate(()=>new Date().toLocaleDateString("sv-SE")));
  if(photo) {
    const chooser=page.waitForEvent("filechooser");
    await button(page,ar?"المعرض":"Gallery").tap();
    await (await chooser).setFiles("public/vima-192.png");
    await button(page,ar?"استخدام الصورة":"Use photo").tap();
  }
  if(hidden) await page.getByRole("switch",{name:ar?"حفظ كخاص":"Save privately"}).tap();
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

async function redacted(page:Page) {
  await expect.poll(()=>page.locator("body").evaluate(el=>el.innerHTML)).not.toMatch(secret);
  expect(await page.locator("body").ariaSnapshot()).not.toMatch(secret);
  await expect(page.locator("img")).toHaveCount(0);
}

test("a private dream disappears with all its goals, photos and announcements offline",async({page,context})=>{
  await page.goto(home);
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await create(page,"CEDAR",{photo:true});
  await button(page,"إضافة").tap();
  await create(page,"TULIP");
  await button(page,"لوحتي").tap();
  await button(page,"أنجزت").first().tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"جعل الحلم خاصًا").tap({timeout:4000});
  await button(page,"تأكيد الإخفاء").tap();
  await redacted(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading",{name:"اليوم",exact:true})).toBeVisible();
  for(const name of ["اليوم","التقويم","الحصاد","لوحتي","إضافة"]) {
    await button(page,name).tap();
    if(name==="إضافة") await button(page,"ربط بحلم").tap();
    await redacted(page);
  }
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await redacted(page);
  await button(page,"فتح الحلم الخاص ١").tap();
  const dialog=page.getByRole("dialog");
  await expect(dialog).toContainText("ORCHID");
  await expect(dialog).toContainText("CEDAR");
  await expect(dialog).toContainText("TULIP");
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(dialog.getByRole("meter")).toHaveCount(2);
  await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"إغلاق").tap();
  await redacted(page);
});
test("failed hide is atomic, retry also clears an open detail in a sibling window",async({page,context})=>{
  await page.goto(home);
  await create(page,"CEDAR");
  await button(page,"إضافة").tap();
  await create(page,"TULIP");
  const other=await context.newPage();
  await other.goto(home);
  for(const p of [other,page]) {
    await p.bringToFront();
    await p.getByRole("button",{name:/CEDAR/}).tap();
  }
  await button(page,"جعل الحلم خاصًا").tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const result=put.call(this,value);
      result.onsuccess=()=>this.transaction.abort();
      return result;
    };
  });
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.reload();
  await expect(page.getByText("TULIP",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await redacted(page);
  await other.bringToFront();
  await redacted(other);
});

test("matching dream inherits privacy and opening one never opens another",async({page})=>{
  await page.goto(home);
  await create(page,"CEDAR",{hidden:true});
  await button(page,"إضافة").tap();
  await create(page,"TULIP");
  await button(page,"إضافة").tap();
  await create(page,"PINE",{linked:false,hidden:true});
  await button(page,"لوحتي").tap();
  await redacted(page);
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await expect(page.getByText("TULIP",{exact:true})).toBeVisible();
  await expect(page.getByText("PINE")).toHaveCount(0);
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await redacted(page);
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("private access and explicit restoration",async({page},info)=>{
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

      await page.goto(home);
      await create(page,ar?"المشي في الطبيعة":"Nature trail",{ar,linked:false});
      await button(page,ar?"إضافة":"Add").tap();
      await create(page,"CEDAR",{ar,photo:true,hidden:true});
      await button(page,ar?"لوحتي":"My board").tap();
      await redacted(page);
      await shot("public");
      const shelf=button(page,ar?"الأحلام الخاصة":"Private dreams");
      const reveal=button(page,ar?"فتح الحلم الخاص ١":"Open private dream 1");
      await shelf.tap();
      await redacted(page);
      await shot("shelf");
      await reveal.tap();
      const dialog=page.getByRole("dialog");
      await dialog.getByRole("button",{name:ar?"أنجزت":"Done",exact:true}).tap();
      const undo=dialog.getByRole("button",{name:ar?"تراجع":"Undo",exact:true});
      await expect(undo).toBeVisible();
      await shot("private");
      await button(page,ar?"إغلاق":"Close").tap();
      await redacted(page);
      await shelf.tap();
      await reveal.tap();
      await undo.tap();
      const restore=button(page,ar?"إعادة للعرض العام":"Return to public view");
      await restore.tap();
      await shot("restore");
      await button(page,ar?"إلغاء":"Cancel").tap();
      await button(page,ar?"إغلاق":"Close").tap();
      await redacted(page);
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum"}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await shelf.tap();
      await reveal.tap();
      await shot("plum");
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await shot("zoom");
      expect(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
      await restore.tap();
      await button(page,ar?"تأكيد الإظهار":"Confirm showing").tap();
      await expect(dialog).toHaveCount(0);
      await page.reload();
      await expect(page.getByText("CEDAR",{exact:true})).toBeVisible();
    });
  });
}

test("privacy refresh preserves unrelated work and allows editing in private",async({page,context})=>{
  await page.goto(home);
  await create(page,"CEDAR");
  const other=await context.newPage();
  await other.goto(home);
  await button(other,"إضافة").tap();
  await other.locator("#goal").fill("Independent");
  await page.bringToFront();
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await redacted(page);
  await other.bringToFront();
  await button(other,"ربط بحلم").tap();
  await redacted(other);
  await expect(other.locator("#goal")).toHaveValue("Independent",{timeout:2000});
  await other.close();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await button(page,"تعديل الخطوة").tap({timeout:3000});
  await page.getByLabel("تقدّم الهدف",{exact:true}).fill("75");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","75");
  await button(page,"إغلاق").tap();
  await redacted(page);
});
test("a draft linked before hiding needs deliberate reopening",async({page})=>{
  await page.goto(home);
  await create(page,"CEDAR");
  await button(page,"إضافة").tap();
  await button(page,"ربط بحلم").tap();
  await button(page,"ORCHID").tap();
  await page.locator("#goal").fill("TULIP");
  await button(page,"لوحتي").tap();
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await redacted(page);
  await button(page,"إضافة").tap();
  await redacted(page);
  await button(page,"متابعة المسودة الخاصة").tap();
  await expect(page.locator("#goal")).toHaveValue("TULIP");
});
