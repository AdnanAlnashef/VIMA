import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";


const home = "http://localhost:4186/VIMA/";
const button = (page: Page, name:string) => page.getByRole("button",{name,exact:true});

async function create(page: Page, ar=true, action="قراءة فصل", photo=false) {
  await page.getByLabel(ar?"الهدف":"Goal",{exact:true}).fill(ar?"مكتبتي":"My library");
  await page.getByLabel(ar?"الخطوة الأولى":"First step",{exact:true}).fill(action);
  const day = await page.evaluate(()=>new Date().toLocaleDateString("sv-SE"));
  await page.locator("#date").fill(day);
  if (photo) {
    const chooser = page.waitForEvent("filechooser");
    await button(page,"المعرض").tap();
    await (await chooser).setFiles("public/vima-192.png");
    await button(page,"استخدام الصورة").tap();
  }
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

test("one confirmation follows the step everywhere and undo persists offline",async({page,context})=>{
  await page.goto(home);
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await create(page,true,"قراءة فصل",true);
  await expect(page.getByText("0 من 1",{exact:true})).toBeVisible();
  const confirm = button(page,"أنجزت");
  await confirm.scrollIntoViewIfNeeded();
  const box = (await confirm.boundingBox())!;
  const tap = ()=>page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  await tap();
  await tap();
  await expect(page.getByText("1 من 1",{exact:true})).toBeVisible();
  await expect(page.getByText("أولى خطواتك مكتملة",{exact:true})).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  for (const section of ["اليوم","لوحتي","التقويم","الحصاد"]) {
    await button(page,section).tap();
    await expect(button(page,"تراجع")).toHaveCount(1);
    await expect(page.getByText("1 من 1",{exact:true})).toBeVisible();
  }
  await button(page,"تراجع").tap();
  await expect(page.getByRole("button",{name:/قراءة فصل/})).toHaveCount(0);
  await page.reload();
  for (const section of ["اليوم","التقويم","لوحتي"]) {
    await button(page,section).tap();
    await expect(button(page,"أنجزت")).toBeVisible();
    await expect(page.getByText("0 من 1",{exact:true})).toBeVisible();
  }
  await expect(page.getByRole("img")).toBeVisible();
});

async function abortNextWrite(page:Page) {
  await page.evaluate(()=>{
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      IDBObjectStore.prototype.put = put;
      const req = put.apply(this,args);
      req.addEventListener("success",()=>this.transaction.abort());
      return req;
    };
  });
}

test("failed undo preserves both records and retry only changes its own step",async({page})=>{
  await page.goto(home);
  await create(page);
  await button(page,"إضافة").tap();
  await create(page,true,"تلخيص الفصل");
  await button(page,"أنجزت").first().tap();
  await expect(page.getByText("1 من 2",{exact:true})).toBeVisible();
  await button(page,"أنجزت").tap();
  await expect(page.getByText("2 من 2",{exact:true})).toBeVisible();
  await abortNextWrite(page);
  await button(page,"تراجع").first().tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(button(page,"تراجع")).toHaveCount(2);
  await button(page,"تراجع").first().tap();
  await expect(page.getByText("1 من 2",{exact:true})).toBeVisible();
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(button(page,"تراجع")).toHaveAccessibleDescription(/تلخيص الفصل/);
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("actions stay reachable with reduced motion and large text", async({page},info)=>{
      test.setTimeout(60000);
      const ar = lang==="ar";
      const shot = async(name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:info.outputPath(name+".png")});
        const audit = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>v.id)).toEqual([]);
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
      };
      await page.setViewportSize({width:375,height:812});
      await page.goto(home);
      await button(page, ar?"تخطّي":"Skip").tap();
      await create(page,ar,ar?"قراءة فصل":"Read a chapter");
      await button(page,ar?"اليوم":"Today").tap();
      const done = button(page,ar?"أنجزت":"Done");
      const undo = button(page,ar?"تراجع":"Undo");
      await shot("pending");
      await done.tap();
      await expect(undo).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await page.evaluate(()=>document.getAnimations().length)).toBe(0);
      await shot("confirmed");
      for (const [label,name] of [[ar?"لوحتي":"My board","board"],[ar?"التقويم":"Calendar","calendar"],[ar?"الحصاد":"Highlights","harvest"]]) {
        await button(page,label).tap();
        await shot(name);
      }
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum"}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await button(page,ar?"اليوم":"Today").tap();
      await undo.tap();
      await expect(done).toBeVisible();
      await abortNextWrite(page);
      await done.tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot("failure");
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await done.tap();
      await undo.scrollIntoViewIfNeeded();
      await shot("large");
      await undo.tap();
      await expect(done).toBeVisible();
    });
  });
}

test("a late failure follows the step to Calendar and the next attempt announces once",async({page})=>{
  await page.goto(home);
  await create(page);
  await page.evaluate(()=>{
    // Intercept the app database on the factory, even if WebKit replaces the instance wrapper.
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(name,version){
      if(name!=="vima") return open.call(this,name,version);
      IDBFactory.prototype.open = open;
      const request = new EventTarget() as IDBOpenDBRequest;
      window.addEventListener("fail-write",()=>request.onerror?.(new Event("error")),{once:true});
      return request;
    };
  });
  await button(page,"أنجزت").tap();
  await expect(button(page,"أنجزت")).toHaveAttribute("aria-disabled","true");
  await button(page,"التقويم").tap();
  await expect(button(page,"أنجزت")).toHaveAttribute("aria-disabled","true");
  await page.evaluate(()=>window.dispatchEvent(new Event("fail-write")));
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("0 من 1",{exact:true})).toBeVisible();
  await button(page,"أنجزت").tap();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator('[aria-live="polite"]').filter({hasText:"قراءة فصل"})).toHaveCount(1);
});

test("confirmation in a second window preserves a newer title",async({page,context})=>{
  await page.goto(home);
  await create(page);
  const other = await context.newPage();
  await other.goto(home);
  await expect(button(other,"أنجزت")).toBeVisible();
  await page.getByRole("button",{name:/قراءة فصل/}).tap();
  await button(page,"تعديل الخطوة").tap();
  await page.getByRole("dialog").getByLabel("الهدف",{exact:true}).fill("مكتبتي الجديدة");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("button",{name:/مكتبتي الجديدة/})).toBeVisible();
  await expect(page.getByRole("heading",{name:"مكتبتي الجديدة"})).toBeVisible();
  await button(other,"أنجزت").tap();
  await expect(button(other,"تراجع")).toBeVisible();
  await page.reload();
  await expect(button(page,"تراجع")).toBeVisible();
  await expect(page.getByRole("button",{name:/مكتبتي الجديدة/})).toBeVisible();
});
