import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (page:Page,name:string) => page.getByRole("button",{name,exact:true});

async function fields(page:Page,goal:string,action:string,days:number,ar=true) {
  await page.getByLabel(ar?"الهدف":"Goal",{exact:true}).fill(goal);
  await page.getByLabel(ar?"الخطوة الأولى":"First step",{exact:true}).fill(action);
  const date = await page.evaluate(n=>{
    const d = new Date();
    d.setDate(d.getDate()+n);
    return d.toLocaleDateString("sv-SE");
  },days);
  await page.locator("#date").fill(date);
}
async function save(page:Page,ar=true) {
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

test("two future goals share a dream while a direct goal stays independent offline",async({page,context})=>{
  await page.goto(home);
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await fields(page,"دورة","درس",21);
  await button(page,"ربط بحلم").tap();
  await page.getByLabel("اسم الحلم",{exact:true}).fill("استوديو");
  await page.getByLabel("تقدّم الهدف",{exact:true}).fill("40");
  await save(page);
  await button(page,"إضافة").tap();
  await fields(page,"كاميرا","مقارنة الأسعار",7);
  await button(page,"ربط بحلم").tap();
  await button(page,"استوديو").tap();
  await page.getByLabel("تقدّم الهدف",{exact:true}).fill("0");
  await save(page);
  await button(page,"إضافة").tap();
  await fields(page,"رياضة","مشي",0);
  await save(page);
  await expect(page.getByText("مشي")).toBeVisible();
  await expect(page.getByText("درس")).toHaveCount(0);
  await expect(page.getByText("مقارنة الأسعار")).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  await button(page,"لوحتي").tap();
  const group = page.getByRole("region",{name:"استوديو"});
  await expect(group.getByText("مشي")).toHaveCount(0);
  await expect(group.getByText("دورة",{exact:true})).toBeVisible();
  await expect(group.getByText("كاميرا",{exact:true})).toBeVisible();
  const next = group.getByLabel("الخطوة التالية",{exact:true});
  await expect(next).toContainText("مقارنة الأسعار");
  await expect(group.getByRole("meter",{name:"دورة"})).toHaveAttribute("aria-valuenow","40");
  await expect(group.getByRole("meter",{name:"كاميرا"})).toHaveAttribute("aria-valuenow","0");
  await group.getByRole("button",{name:"أنجزت",exact:true}).first().tap();
  await expect(next).toContainText("درس");
  await expect(group.getByRole("meter",{name:"كاميرا"})).toHaveAttribute("aria-valuenow","0");
  await button(page,"تراجع").tap();
  await expect(next).toContainText("مقارنة الأسعار");
});

test("attach an existing goal, cancel a move and unlink without losing its result or completion", async({page})=>{
  await page.goto(home);
  await fields(page,"مشروع","التصميم",10);
  await save(page);
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  const edit = async()=>{
    await page.getByRole("button",{name:/التصميم/}).tap();
    await button(page,"تعديل الخطوة").tap();
  };
  await edit();
  await button(page,"ربط بحلم").tap();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("اسم الحلم",{exact:true}).fill("   ");
  await button(page,"حفظ التعديل").tap();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("اسم الحلم",{exact:true}).fill("  فن  ");
  await dialog.getByLabel("تقدّم الهدف",{exact:true}).fill("٢٥");
  await button(page,"حفظ التعديل").tap();
  const group = page.getByRole("region",{name:"فن",exact:true});
  await expect(group.getByText("لا توجد خطوة مجدولة أخرى")).toBeVisible();
  await expect(group.getByRole("meter")).toHaveAttribute("aria-valuenow","25");
  await edit();
  await dialog.getByLabel("اسم الحلم",{exact:true}).fill("بديل");
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await expect(group).toBeVisible();
  await edit();
  await dialog.getByLabel("تقدّم الهدف",{exact:true}).fill("60");
  await button(page,"فصل عن الحلم").tap();
  await button(page,"حفظ التعديل").tap();
  await expect(group).toHaveCount(0);
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","60");
  await edit();
  await expect(dialog.getByLabel("تقدّم الهدف",{exact:true})).toHaveValue("60");
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("group and editor are readable across sizes",async({page},info)=>{
      test.setTimeout(60000);
      const ar = lang==="ar";
      const dream = ar?"رحلة إلى اليابان":"A trip to Japan";
      const shot = async(name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:info.outputPath(name+".png")});
        const audit = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
      };
      await page.setViewportSize({width:375,height:812});
      await page.goto(home);
      await button(page, ar?"تخطّي":"Skip").tap();
      await fields(page,ar?"تعلّم اليابانية":"Learn Japanese",ar?"تدريب المحادثة":"Practise conversation",7,ar);
      const link = button(page,ar?"ربط بحلم":"Link to a dream");
      await link.tap();
      await page.getByLabel(ar?"اسم الحلم":"Dream name",{exact:true}).fill(dream);
      const progress = page.getByLabel(ar?"تقدّم الهدف":"Goal progress",{exact:true});
      await progress.fill("120");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot("failure");
      await progress.fill("35");
      await save(page,ar);
      await button(page,ar?"إضافة":"Add").tap();
      await fields(page,ar?"حجز الإقامة":"Book accommodation",ar?"اختيار الفندق":"Choose a hotel",14,ar);
      await link.tap();
      await button(page,dream).tap();
      await progress.evaluate(el=>el.scrollIntoView({block:"center"}));
      await shot("choice");
      await save(page,ar);
      const group = page.getByRole("region",{name:dream});
      await expect(group.getByText(ar?"لم يُحدّد بعد":"Not set")).toBeVisible();
      await group.evaluate(el=>el.scrollIntoView({block:"start"}));
      await shot("board");
      await group.getByRole("button",{name:ar?"أنجزت":"Done",exact:true}).first().tap();
      await expect(group.getByLabel(ar?"الخطوة التالية":"Next step")).toContainText(ar?"اختيار الفندق":"Choose a hotel");
      await shot("next");
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum"}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await group.evaluate(el=>el.scrollIntoView({block:"start"}));
      await shot("plum");
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await group.evaluate(el=>el.scrollIntoView({block:"start"}));
      await shot("large");
      await button(page,ar?"تراجع":"Undo").tap();
      await expect(group.getByRole("meter")).toHaveAttribute("aria-valuenow","35");
    });
  });
}

test("an earlier unanswered appointment does not hide next week's step", async({page})=>{
  await page.goto(home);
  for (const days of [-1,7]) {
    if (days===7) await button(page,"إضافة").tap();
    await fields(page,"لغات",days===7?"المحادثة":"مراجعة",days);
    await button(page,"ربط بحلم").tap();
    await page.getByLabel("اسم الحلم",{exact:true}).fill("تعلّم");
    await save(page);
  }
  const group = page.getByRole("region",{name:"تعلّم"});
  await expect(group.getByLabel("الخطوة التالية")).toContainText("المحادثة");
  await expect(group.getByRole("button",{name:/مراجعة/})).toBeVisible();
});
