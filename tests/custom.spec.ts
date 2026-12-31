import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
async function start(page:Page, ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"صناعة الخزف":"My pottery");
  await page.locator("#action").fill(ar?"تحضير الطين":"Prepare clay");
  await button(page,ar?"كمية":"Quantity").tap({timeout:3000});
  await field(page,ar?"اسم القياس":"Measure name").fill(ar?"الأكواب":"Cups");
  await field(page,ar?"الوحدة":"Unit").fill(ar?"قطعة":"pieces");
}

test("a named measure shows two pieces offline without confirming the step",async({page,context})=>{
  await start(page);
  await field(page,"الكمية المنجزة").fill("٢");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByText("الأكواب",{exact:true})).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
  await button(page,"أنجزت").tap();
  await button(page,"تراجع").tap();
  await expect(button(page,"أنجزت")).toBeVisible();
  await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
});

test("invalid quantity and failed write keep the draft for one retry",async({page})=>{
  await start(page);
  const amount=field(page,"الكمية المنجزة");
  await amount.fill("-٢");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("صفر");
  await expect(amount).toBeFocused();
  await expect(field(page,"الوحدة")).toHaveValue("قطعة");
  await amount.fill("٢٫٥");
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(value){
      IDBObjectStore.prototype.add=add;
      const request=add.call(this,value);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر");
  await expect(amount).toHaveValue("٢٫٥");
  await expect(page.getByRole("status")).toHaveCount(0);
  await button(page,"حفظ الخطوة").dblclick();
  await expect(page.getByText("٢٫٥ قطعة",{exact:true})).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByText("٢٫٥ قطعة",{exact:true})).toHaveCount(1);
});

test("choose a target and rename its field and unit without changing the amount",async({page})=>{
  await start(page);
  await button(page,"إضافة مستهدف").tap({timeout:3000});
  await field(page,"اسم المستهدف").fill("طلب المعرض");
  await field(page,"الكمية المستهدفة").fill("0");
  await field(page,"الكمية المنجزة").fill("٢");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("أكبر من صفر");
  await field(page,"الكمية المستهدفة").fill("٨");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("meter",{name:"طلب المعرض"})).toHaveAttribute("aria-valuenow","2");
  await page.getByRole("button",{name:/تحضير الطين/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"اسم القياس").fill("الفناجين");
  await field(page,"الوحدة").fill("فنجان");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByText("٢ فنجان",{exact:true})).toBeVisible();
  await expect(page.getByText("الفناجين",{exact:true})).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuemax","8");
});

test("record a new total directly and correct it without accumulating twice",async({page})=>{
  await start(page);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"تحديث الكمية").tap({timeout:3000});
  await field(page,"المجموع الجديد").fill("٢");
  await button(page,"حفظ الكمية").dblclick();
  await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
  await button(page,"تحديث الكمية").tap();
  await field(page,"المجموع الجديد").fill("٣");
  await button(page,"حفظ الكمية").tap();
  await expect(page.getByText("٣ قطعة",{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText("٣ قطعة",{exact:true})).toBeVisible();
  await expect(button(page,"أنجزت")).toBeVisible();
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("quantity controls at phone size and large print",async({page},info)=>{
      test.setTimeout(65000);
      const ar=lang==="ar";
      await page.setViewportSize({width:375,height:1120});
      await start(page,ar);
      const shot=async(selector:string,name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.locator(selector).screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await button(page,ar?"قطعة":"pieces").tap();
      await field(page,ar?"الكمية المنجزة":"Completed quantity").fill("٢");
      await button(page,ar?"إضافة مستهدف":"Add target").tap();
      await field(page,ar?"الكمية المستهدفة":"Target quantity").fill("10");
      await shot(".measure","fields");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      const update=button(page,ar?"تحديث الكمية":"Update quantity");
      await expect(update).toBeVisible();
      await shot(".quantity","card");
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum",exact:true}).check();
      await page.getByRole("radio",{name:ar?"ثنائي اللون":"Two-tone",exact:true}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await update.tap();
      const input=field(page,ar?"المجموع الجديد":"New total");
      await input.fill("2..5");
      await button(page,ar?"حفظ الكمية":"Save quantity").tap();
      await expect(page.getByRole("alert")).toContainText(ar?"صفر":"zero");
      await shot(".quantity","invalid");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await shot(".quantity","zoom");
      await input.fill("۳");
      await button(page,ar?"حفظ الكمية":"Save quantity").tap();
      await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","3");
      await expect(button(page,ar?"أنجزت":"Done")).toBeVisible();
    });
  });
}

for(const changeAmount of [false,true]){
  test("a stale editor protects a newer quantity, local change "+changeAmount,async({page,context})=>{
    await start(page);
    await button(page,"حفظ الخطوة").tap();
    await expect(button(page,"تحديث الكمية")).toBeVisible();
    await page.getByRole("button",{name:/تحضير الطين/}).first().tap();
    await button(page,"تعديل الخطوة").tap();
    await page.locator("#edit-goal").fill("مرسم الخزف");
    if(changeAmount) await field(page,"الكمية المنجزة").fill("4");
    const other=await context.newPage();
    await other.goto(page.url());
    await button(other,"تحديث الكمية").tap();
    await field(other,"المجموع الجديد").fill("2");
    await button(other,"حفظ الكمية").tap();
    await expect(other.getByText("٢ قطعة",{exact:true})).toBeVisible();
    await page.bringToFront();
    await button(page,"حفظ التعديل").tap();
    if(changeAmount){
      await expect(page.getByRole("alert")).toContainText("نافذة أخرى");
      await expect(field(page,"الكمية المنجزة")).toHaveValue("4");
      await expect(page.locator("#edit-goal")).toHaveValue("مرسم الخزف");
      await expect(button(page,"مراحل")).toBeDisabled();
      await button(page,"استعادة القياس المحفوظ").tap();
      await expect(button(page,"مراحل")).toBeEnabled();
      await expect(page.getByRole("region",{name:"أثر تغيير القياس"})).toHaveCount(0);
      await button(page,"حفظ التعديل").tap();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
    }else{
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
    }
  });
}

test("failed total update retains the number and retries only once",async({page})=>{
  await start(page);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"تحديث الكمية").tap();
  await field(page,"المجموع الجديد").fill("٢");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const request=put.call(this,value);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"حفظ الكمية").tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر");
  await expect(field(page,"المجموع الجديد")).toHaveValue("٢");
  await expect(page.getByText("حُفظت الكمية")).toHaveCount(0);
  await expect(page.getByText("٠ قطعة",{exact:true})).toBeVisible();
  await button(page,"حفظ الكمية").tap();
  await expect(page.getByText("٢ قطعة",{exact:true})).toBeVisible();
});

test("a private quantity stays off public surfaces and can be corrected offline",async({page,context})=>{
  await start(page);
  await field(page,"الكمية المنجزة").fill("٢");
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  for(const name of ["اليوم","الحصاد","التقويم","لوحتي"]){
    await button(page,name).tap();
    expect(await page.locator("body").ariaSnapshot()).not.toMatch(/الأكواب|قطعة/);
  }
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await button(page,"تحديث الكمية").tap();
  await field(page,"المجموع الجديد").fill("3");
  await button(page,"حفظ الكمية").tap();
  await expect(page.getByText("٣ قطعة",{exact:true})).toBeVisible();
  await button(page,"إغلاق").tap();
  expect(await page.locator("body").ariaSnapshot()).not.toMatch(/الأكواب|قطعة/);
});

test("choosing fields at double size keeps a custom unit and validates empty labels",async({page})=>{
  await start(page);
  await page.setViewportSize({width:320,height:680});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  await field(page,"اسم القياس").fill("  ");
  await field(page,"الوحدة").fill("متر مربع");
  await button(page,"إضافة مستهدف").tap();
  await field(page,"الكمية المستهدفة").fill("12");
  await button(page,"حفظ الخطوة").tap();
  await expect(field(page,"اسم القياس")).toBeFocused();
  await field(page,"اسم القياس").fill("مساحة الحديقة");
  await expect(field(page,"الوحدة")).toHaveValue("متر مربع");
  expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
  await button(page,"إزالة المستهدف").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByText("٠ متر مربع",{exact:true})).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
});
