import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
const clock=(page:Page,date:string)=>page.clock.setFixedTime(new Date(date+"T12:00:00+03:00"));
async function start(page:Page,ar=true){
  await clock(page,"2031-06-01");
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"المشي":"Walking");
  await page.locator("#action").fill(ar?"جولة الحديقة":"Park walk");
  await page.locator("#time").fill("18:00");
  await button(page,ar?"تكرار أسبوعي":"Repeat weekly").tap({timeout:3000});
}
async function plan(page:Page,ar=true){
  await start(page,ar);
  for(const name of ar?["الأحد","الثلاثاء","الجمعة"]:["Sunday","Tuesday","Friday"]) await button(page,name).tap();
  await field(page,ar?"مدة الجلسة بالدقائق":"Session minutes").fill("20");
  await button(page,ar?"تخصيص الجمعة":"Customize Friday").tap();
  await field(page,ar?"وقت الجمعة":"Friday time").fill("08:00");
  await field(page,ar?"دقائق الجمعة":"Friday minutes").fill("٤٥");
}

test("weekly calendar keeps Friday independent and repeats offline",async({page,context})=>{
  await plan(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await context.setOffline(true);
  await page.reload();
  await button(page,"التقويم").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await expect(page.getByText(/٨٥ دقيقة/)).toBeVisible();
  const dates=page.locator("main button time");
  for(const [i,when] of ["01T18:00","03T18:00","06T08:00"].entries())
    await expect(dates.nth(i)).toHaveAttribute("datetime","2031-06-"+when);
  await expect(page.getByText("٢٠ دقيقة",{exact:true})).toHaveCount(2);
  await expect(page.getByText("٤٥ دقيقة",{exact:true})).toHaveCount(1);
  await button(page,"الأسبوع التالي").tap();
  await expect(dates.last()).toHaveAttribute("datetime","2031-06-13T08:00");
  await expect(page.getByText(/٨٥ دقيقة/)).toBeVisible();
});

test("each confirmation belongs to its date and a new week starts empty",async({page,context})=>{
  await plan(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await button(page,"أنجزت").first().tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await button(page,"أنجزت").first().tap();
  await expect(page.getByText("المنجز · ٢ من ٣")).toBeVisible();
  await expect(button(page,"أنجزت")).toHaveCount(1);
  await button(page,"اليوم").tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await expect(button(page,"أنجزت")).toHaveCount(0);
  await context.setOffline(true);
  await clock(page,"2031-06-06");
  await page.reload();
  await expect(button(page,"أنجزت")).toHaveCount(1);
  await expect(page.getByText("المنجز · ٢ من ٣")).toBeVisible();
  await button(page,"التقويم").tap();
  await button(page,"الأسبوع التالي").tap();
  await expect(page.getByText("المنجز · ٠ من ٣")).toBeVisible();
  await button(page,"الحصاد").tap();
  await expect(button(page,"تراجع")).toHaveCount(2);
  await expect(page.getByText("٢ من ٣",{exact:true})).toBeVisible();
  await button(page,"تراجع").first().tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await button(page,"التقويم").tap();
  await expect(page.getByText("المنجز · ١ من ٣")).toBeVisible();
});

test("validate selected days and override duration, then restore shared settings",async({page})=>{
  await start(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("يومًا");
  await button(page,"الجمعة").tap();
  await button(page,"تخصيص الجمعة").tap();
  await field(page,"دقائق الجمعة").fill("0");
  await button(page,"حفظ الخطوة").tap();
  await expect(field(page,"دقائق الجمعة")).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("دقيقة");
  await button(page,"إعادة الوقت والمدة المشتركين الجمعة").tap();
  await field(page,"مدة الجلسة بالدقائق").fill("٣٠");
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(1);
  await expect(page.getByText("٣٠ دقيقة",{exact:true})).toHaveCount(2);
  await expect(page.locator("main button time")).toHaveAttribute("datetime","2031-06-06T18:00");
});

test("private weeks stay hidden and each memory follows one date",async({page})=>{
  await plan(page);
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"التقويم").tap();
  expect(await page.locator("body").ariaSnapshot()).not.toContain("المشي");
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await button(page,"أنجزت").nth(1).tap();
  await button(page,"إضافة ذكرى").tap();
  await page.getByRole("textbox").fill("TUESDAY");
  await button(page,"حفظ الذكرى").tap();
  await expect(button(page,"عرض الذكرى")).toHaveCount(1);
  await button(page,"الأسبوع التالي").tap();
  await expect(button(page,"عرض الذكرى")).toHaveCount(0);
  await button(page,"الأسبوع السابق").tap();
  await button(page,"عرض الذكرى").tap();
  await expect(page.getByText("TUESDAY")).toBeVisible();
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("weekly planner and calendar are accessible at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=lang==="ar";
      await page.setViewportSize({width:375,height:1180});
      const shot=async(selector:string,name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.locator(selector).screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await plan(page,ar);
      await shot(".weekly","planner");
      await page.setViewportSize({width:320,height:720});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await field(page,ar?"دقائق الجمعة":"Friday minutes").fill("-1");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot(".weekly","error");
      await field(page,ar?"دقائق الجمعة":"Friday minutes").fill("45");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await expect(button(page,ar?"أنجزت":"Done")).toHaveCount(3);
      const prev=button(page,ar?"الأسبوع السابق":"Previous week");
      const next=button(page,ar?"الأسبوع التالي":"Next week");
      expect((await prev.boundingBox())!.y).toBe((await next.boundingBox())!.y);
      await page.setViewportSize({width:320,height:1250});
      await shot(".week-strip","zoom");
      await page.evaluate(()=>document.documentElement.style.fontSize="100%");
      await page.setViewportSize({width:375,height:1180});
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum",exact:true}).check();
      await page.getByRole("radio",{name:ar?"ثنائي اللون":"Two-tone",exact:true}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      for(const i of [1,2]){
        await button(page,ar?"أنجزت":"Done").first().tap();
        await expect(button(page,ar?"تراجع":"Undo")).toHaveCount(i);
      }
      await shot(".week-strip","week");
      await expect(page.getByText(ar?"المنجز · ٢ من ٣":"Completed · 2 of 3")).toBeVisible();
    });
  });
}

test("a one-off appointment appears only in its calendar week",async({page})=>{
  await plan(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("موعد");
  await page.locator("#action").fill("زيارة");
  await page.locator("#date").fill("2031-06-11");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"التقويم").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await button(page,"الأسبوع التالي").tap();
  await expect(button(page,"أنجزت")).toHaveCount(4);
});

test("an older editor cannot detach a session confirmed elsewhere",async({page,context})=>{
  await plan(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await page.getByRole("button",{name:/جولة الحديقة/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await button(page,"تكرار أسبوعي").tap();
  const other=await context.newPage();
  await clock(other,"2031-06-01");
  await other.goto(page.url());
  await button(other,"أنجزت").tap();
  await expect(button(other,"تراجع")).toBeVisible();
  await page.bringToFront();
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("alert")).toContainText("التكرار");
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
});

test("the board keeps undo on the confirmed date and does not advance under a second tap",async({page})=>{
  await plan(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(3);
  await button(page,"لوحتي").tap();
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"تراجع").tap();
  await button(page,"التقويم").tap();
  await expect(page.getByText("المنجز · ٠ من ٣")).toBeVisible();
});

test("a partial first week, schedule corrections and failed confirmation retain the right dates",async({page})=>{
  await plan(page);
  await page.locator("#date").fill("2031-06-02");
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"أنجزت")).toHaveCount(2);
  await expect(page.getByText("٦٥ دقيقة",{exact:true})).toBeVisible();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const request=put.call(this,value);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"أنجزت").first().tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("المنجز · ٠ من ٢")).toBeVisible();
  await button(page,"أنجزت").first().tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await page.getByRole("button",{name:/جولة الحديقة/}).last().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"دقائق الجمعة").fill("50");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByText("٧٠ دقيقة",{exact:true})).toBeVisible();
  await expect(page.getByText("المنجز · ١ من ٢")).toBeVisible();
});
