import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (page:Page,name:string) => page.getByRole("button",{name,exact:true});

async function add(page:Page, title:string, ar=true, photo?:Buffer, dream?:string, action?:string) {
  await page.getByLabel(ar?"الهدف":"Goal",{exact:true}).fill(title);
  if (dream) {
    await button(page,ar?"ربط بحلم":"Link to a dream").tap();
    await page.getByLabel(ar?"اسم الحلم":"Dream name",{exact:true}).fill(dream);
  }
  await page.getByLabel(ar?"الخطوة الأولى":"First step",{exact:true}).fill(action ?? (ar?"تخطيط الرحلة":"Plan the route"));
  await page.locator("#date").fill("2040-05-12");
  await page.locator("#time").fill("10:30");
  if (photo) {
    const chooser = page.waitForEvent("filechooser");
    await button(page,ar?"المعرض":"Gallery").tap();
    await (await chooser).setFiles({name:"trip.png",mimeType:"image/png",buffer:photo});
    await button(page,ar?"استخدام الصورة":"Use photo").tap();
  }
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

async function start(page:Page) {
  await page.goto(home);
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await add(page,"الشمال");
  await button(page,"إضافة").tap();
  await add(page,"الجنوب");
}
const titles = (page:Page)=>page.locator(".step-card .entry strong");

test("named controls reorder and enlarge a card, persist offline and leave dates alone",async({page,context})=>{
  await start(page);
  await expect(titles(page)).toHaveText(["الشمال","الجنوب"]);
  await button(page,"ترتيب اللوحة").tap({timeout:4000});
  await button(page,"تقديم الجنوب").tap();
  await button(page,"تكبير الجنوب").tap();
  await button(page,"حفظ الترتيب").tap();
  await expect(titles(page)).toHaveText(["الجنوب","الشمال"]);
  await context.setOffline(true);
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(titles(page)).toHaveText(["الجنوب","الشمال"]);
  await button(page,"ترتيب اللوحة").tap();
  await expect(button(page,"تصغير الجنوب")).toBeVisible();
  await button(page,"تأخير الجنوب").tap();
  await button(page,"إلغاء").tap();
  await expect(titles(page)).toHaveText(["الجنوب","الشمال"]);
  await button(page,"التقويم").tap();
  await expect(page.locator(".entry bdi")).toHaveText(["الشمال","الجنوب"]);
  await expect(page.locator(".entry time").first()).toHaveAttribute("datetime","2040-05-12T10:30");
});

test("dragging moves only from a grip, a cancelled gesture and a tap do nothing",async({page})=>{
  await start(page);
  await button(page,"ترتيب اللوحة").tap();
  const dialog = page.getByRole("dialog");
  const handles = dialog.locator(".drag-handle");
  await expect(handles).toHaveCount(2);
  const a = (await handles.first().boundingBox())!;
  const b = (await handles.last().boundingBox())!;
  await handles.first().tap();
  const drag = async()=>{
    await page.mouse.move(a.x+20,a.y+20);
    await page.mouse.down();
    await page.mouse.move(b.x+20,b.y+24,{steps:10});
  };
  await drag();
  await handles.first().dispatchEvent("pointercancel");
  await page.mouse.up();
  await expect(dialog.locator("li bdi")).toHaveText(["الشمال","الجنوب"]);
  await drag();
  await page.mouse.up();
  await expect(dialog.locator("li bdi")).toHaveText(["الجنوب","الشمال"]);
  await button(page,"تكبير الجنوب").tap();
  await button(page,"حفظ الترتيب").tap();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(titles(page)).toHaveText(["الجنوب","الشمال"]);
  await expect(page.locator(".tile.large strong").first()).toHaveText("الجنوب");
});

test("reordering goals inside a dream does not change the next appointment",async({page})=>{
  await page.goto(home);
  await add(page,"الشمال",true,undefined,"رحلاتي","حجز التذاكر");
  await button(page,"إضافة").tap();
  await add(page,"الجنوب",true,undefined,"رحلاتي");
  const next = page.getByLabel("الخطوة التالية",{exact:true});
  await expect(next).toContainText("حجز التذاكر");
  await button(page,"ترتيب اللوحة").tap();
  await button(page,"تقديم الجنوب").focus();
  await page.keyboard.press("Enter");
  await expect(button(page,"تقديم الجنوب")).toBeFocused();
  await button(page,"حفظ الترتيب").tap();
  await expect(titles(page)).toHaveText(["الجنوب","الشمال"]);
  await expect(button(page,"ترتيب اللوحة")).toBeFocused();
  await expect(next).toContainText("حجز التذاكر");
});

test("duplicate titles expose distinct actions for non-drag users",async({page})=>{
  await page.goto(home);
  await add(page,"رحلة",true,undefined,undefined,"تجهيز الحقيبة");
  await button(page,"إضافة").tap();
  await add(page,"رحلة",true,undefined,undefined,"شراء تذكرة");
  await button(page,"ترتيب اللوحة").tap();
  await expect(page.getByRole("button",{name:/تقديم رحلة.*شراء تذكرة/})).toBeVisible();
});
async function artwork(page:Page,portrait:boolean) {
  const art = await page.context().newPage();
  await art.setViewportSize(portrait ? {width:960,height:540} : {width:720,height:256});
  await art.goto("http://127.0.0.1:4173/src/"+(portrait?"vista":"reading")+".svg");
  const image = await art.screenshot(portrait ? {clip:{x:330,y:0,width:300,height:540}} : {});
  await art.close();
  return image;
}

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("mixed board, layout editor and feedback are legible",async({page},info)=>{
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
      const portrait = await artwork(page,true);
      const wide = await artwork(page,false);
      await page.goto(home);
      await button(page, ar?"تخطّي":"Skip").tap();
      const names = ar?["رحلة الجبال","كتابي الأول","حفل التخرّج"]:["Mountain trip","My first book","Graduation"];
      await add(page,names[0],ar,portrait);
      for (const i of [1,2]){
        await button(page,ar?"إضافة":"Add").tap();
        await add(page,names[i],ar,i===1?wide:undefined);
      }
      await button(page,ar?"لوحتي":"My board").tap();
      const pics = page.getByRole("img");
      await expect(pics).toHaveCount(2);
      for(const img of await pics.all()) await expect(img).toHaveCSS("object-fit","contain");
      await shot("board");
      const open = button(page,ar?"ترتيب اللوحة":"Arrange board");
      await open.tap();
      await expect(page.getByRole("dialog").locator(".dream-photo").first()).toHaveJSProperty("naturalWidth",300);
      await shot("tools");
      await button(page,(ar?"تكبير ":"Enlarge ")+names[0]).tap();
      await button(page,(ar?"تقديم ":"Move up ")+names[1]).tap();
      const save = button(page,ar?"حفظ الترتيب":"Save layout");
      await page.evaluate(()=>{
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(){
          Storage.prototype.setItem = original;
          throw new DOMException("Full","QuotaExceededError");
        };
      });
      await save.tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot("failure");
      await save.tap();
      await expect(titles(page)).toHaveText([names[1],names[0],names[2]]);
      await page.locator(".tile.large").scrollIntoViewIfNeeded();
      await shot("large");
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum"}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await open.tap();
      await shot("plum");
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await shot("zoom");
      const dialog = page.getByRole("dialog");
      expect(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
      await button(page,(ar?"تصغير ":"Shrink ")+names[0]).tap({timeout:4000});
      await save.tap({timeout:4000});
      await expect(open).toBeFocused();
    });
  });
}

test("compact board exposes one completion announcement and avoids accidental undo",async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await start(page);
  const done=button(page,"أنجزت").first();
  await expect(done).toHaveAccessibleDescription(/الشمال/);
  const b=(await done.boundingBox())!;
  const tap=()=>page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page,"تراجع")).toHaveAccessibleDescription(/الشمال/);
  const notice = page.locator('[aria-live="polite"]').filter({hasText:"تخطيط الرحلة"});
  await expect(notice).toHaveCount(1);
  await button(page,"تراجع").tap();
  await expect(notice).toContainText("أُلغي تأكيد الخطوة");
});
