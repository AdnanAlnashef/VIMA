import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
async function start(page:Page){
  await page.clock.setFixedTime(new Date("2031-05-01T10:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await page.locator("#goal").fill("مكتبتي");
  await page.locator("#action").fill("قرأت الفصل الأول");
  await page.locator("#date").fill("2031-07-14");
}
test("a text story separates creation, schedule and confirmation offline",async({page,context})=>{
  await start(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-02T10:00:00+03:00"));
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"الحصاد").tap();
  await page.getByText("مقارنة البداية والإنجاز").tap({timeout:3000});
  const story=page.getByRole("region",{name:"مكتبتي"});
  await expect(story).toContainText(/ما تخيّلته.*01\/05\/2031.*مكتبتي.*ما حقّقته.*02\/06\/2031.*قرأت الفصل الأول/);
  await expect(story.getByRole("img")).toHaveCount(0);
  await button(page,"تراجع").tap();
  await expect(story).toHaveCount(0);
});

async function photo(page:Page,ar:boolean,file="public/vima-192.png"){
  const chooser=page.waitForEvent("filechooser");
  await button(page,ar?"المعرض":"Gallery").tap();
  await (await chooser).setFiles(file);
  await button(page,ar?"استخدام الصورة":"Use photo").tap();
}
for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("optional images and readable memories",async({page},info)=>{
      const ar=lang==="ar";
      await page.goto("http://localhost:4186/VIMA/");
      await page.locator("#goal").fill(ar?"مكتبتي المنزلية":"My home library");
      await page.locator("#action").fill(ar?"أنهيت كتابي الأول":"Finished my first book");
      const hasStartPhoto=ar || colorScheme==="light";
      const hasAchievementPhoto=!ar || colorScheme==="light";
      if(hasStartPhoto) await photo(page,ar);
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await button(page,ar?"أنجزت":"Done").tap();
      await button(page,ar?"إضافة ذكرى":"Add memory").tap();
      const note=ar?"قرأت آخر صفحة مع شروق الشمس.":"I read the last page at sunrise.";
      await page.getByRole("textbox").fill(note);
      if(hasAchievementPhoto) await photo(page,ar);
      await button(page,ar?"حفظ الذكرى":"Save memory").tap();
      await expect(button(page,ar?"عرض الذكرى":"View memory")).toBeVisible();
      await button(page,ar?"الحصاد":"Highlights").tap();
      await page.getByText(ar?"مقارنة البداية والإنجاز":"Compare start and achievement").tap();
      const story=page.getByRole("region",{name:ar?"مكتبتي المنزلية":"My home library"});
      await expect(story.getByRole("img")).toHaveCount(Number(hasStartPhoto)+Number(hasAchievementPhoto));
      await expect(story).toContainText(note);
      await expect.poll(()=>story.locator("img").evaluateAll(images=>images.every(img=>(img as HTMLImageElement).naturalWidth>0))).toBe(true);
      await page.setViewportSize({width:page.viewportSize()!.width,height:1200});
      await story.screenshot({path:info.outputPath("story.png")});
      const mode=button(page,ar?"النص فقط":"Text only");
      await mode.tap();
      await expect(story.getByRole("img")).toHaveCount(0);
      await expect(story).toContainText(note);
      await mode.tap();
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum",exact:true}).check();
      await page.getByRole("radio",{name:ar?"ثنائي اللون":"Two-tone",exact:true}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await page.setViewportSize({width:600,height:850});
      await story.screenshot({path:info.outputPath("plum.png")});
      const pair=story.getByRole("heading");
      expect((await pair.first().boundingBox())!.y).toBe((await pair.last().boundingBox())!.y);
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      const headings=story.getByRole("heading");
      expect((await headings.last().boundingBox())!.y).toBeGreaterThan((await headings.first().boundingBox())!.y);
      expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
      await story.screenshot({path:info.outputPath("zoom.png")});
      const audit=await new AxeBuilder({page}).include(".comparison").withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
      expect(audit.violations.map(v=>v.id)).toEqual([]);
    });
  });
}

test("replacing the board photo preserves the original in the story",async({page})=>{
  await start(page);
  await photo(page,true);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"لوحتي").tap();
  await page.getByRole("button",{name:/مكتبتي/}).tap();
  await button(page,"تعديل الخطوة").tap();
  await photo(page,true,"public/vima-512.png");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page,"الحصاد").tap();
  await button(page,"مقارنة البداية والإنجاز").tap();
  await expect(page.getByRole("img",{name:"صورة البداية"})).toHaveJSProperty("naturalWidth",192);
});

test("a dream keeps earlier memories separate from its latest confirmed result",async({page},info)=>{
  await start(page);
  await button(page,"ربط بحلم").tap();
  await page.getByLabel("اسم الحلم",{exact:true}).fill("رحلة القراءة");
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await button(page,"إضافة ذكرى").tap();
  await page.getByRole("textbox").fill("على شرفة البيت");
  await photo(page,true);
  await button(page,"حفظ الذكرى").tap();
  await expect(button(page,"عرض الذكرى")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-02T10:00:00+03:00"));
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("كتاب ثانٍ");
  await page.locator("#action").fill("كتبت ملخّصًا");
  await button(page,"ربط بحلم").tap();
  await button(page,"رحلة القراءة").tap();
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await expect(button(page,"إضافة ذكرى")).toBeVisible();
  await button(page,"الحصاد").tap();
  await button(page,"مقارنة البداية والإنجاز").tap();
  const story=page.getByRole("region",{name:"رحلة القراءة"});
  await expect(story).toContainText(/ما حقّقته.*02\/06\/2031.*كتبت ملخّصًا.*على الطريق.*01\/05\/2031.*على شرفة البيت/);
  await expect(story.getByRole("img",{name:"صورة الذكرى"})).toHaveJSProperty("naturalWidth",192);
  await expect(story.getByRole("img")).toHaveCount(1);
  await story.screenshot({path:info.outputPath("trail.png")});
});

test("the first photo belongs to the dream even when an older goal gets a photo later",async({page})=>{
  await start(page);
  await button(page,"ربط بحلم").tap();
  await page.getByLabel("اسم الحلم",{exact:true}).fill("بيتي");
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toBeVisible();
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("رفوف");
  await page.locator("#action").fill("ركّبت الرفوف");
  await button(page,"ربط بحلم").tap();
  await button(page,"بيتي").tap();
  await photo(page,true);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-02T10:00:00+03:00"));
  await button(page,"لوحتي").tap();
  await page.getByRole("button",{name:/مكتبتي/}).tap();
  await button(page,"تعديل الخطوة").tap();
  await photo(page,true,"public/vima-512.png");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page,"الحصاد").tap();
  await button(page,"مقارنة البداية والإنجاز").tap();
  await expect(page.getByRole("img",{name:"صورة البداية"})).toHaveJSProperty("naturalWidth",192);
});
