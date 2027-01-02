import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import {button,field,start} from "./quantitySetup";

async function target(page:Page){
  await start(page);
  await field(page,"الوحدة").fill("صفحة");
  await button(page,"إضافة مستهدف").tap();
}
async function record(page:Page,quantity:string){
  await button(page,"تحديث الكمية").tap();
  await field(page,"المجموع الجديد").fill(quantity);
  await button(page,"حفظ الكمية").tap();
  await expect(button(page,"تحديث الكمية")).toBeVisible();
}
test("minimum stays unknown until entered and includes its endpoint",async({page})=>{
  await target(page);
  await expect(field(page,"الكمية المنجزة")).toHaveValue("");
  await field(page,"الكمية المستهدفة").fill("٢٠");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".quantity").getByText("لم تُسجّل كمية بعد")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
  await record(page,"١٩");
  await expect(page.getByText("المتبقي 1 صفحة")).toBeVisible();
  await record(page,"٢٠");
  await expect(page.getByText("بلغت الحد الأدنى")).toBeVisible();
});

test("maximum accepts recorded zero, equality and warns above",async({page})=>{
  await target(page);
  await field(page,"الوحدة").fill("دقيقة");
  await button(page,"على الأكثر").tap({timeout:3000});
  await field(page,"الحد الأقصى").fill("٣٠");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".quantity").getByText("لم تُسجّل كمية بعد")).toBeVisible();
  for(const amount of ["٠","٣٠"]){
    await record(page,amount);
    await expect(page.getByText("ضمن الحد الأقصى")).toBeVisible();
  }
  await record(page,"٣١");
  await expect(page.getByText("تجاوزت الحد بمقدار 1 دقيقة")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
});

test("range includes both endpoints and survives offline with an unknown amount",async({page,context})=>{
  await target(page);
  await button(page,"بين قيمتين").tap({timeout:3000});
  await field(page,"الحد الأدنى").fill("٢");
  await field(page,"الحد الأقصى").fill("١");
  await button(page,"حفظ الخطوة").tap();
  await expect(field(page,"الحد الأقصى")).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("أصغر");
  await field(page,"الحد الأقصى").fill("٤");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".quantity").getByText("لم تُسجّل كمية بعد")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.locator(".quantity").getByText("لم تُسجّل كمية بعد")).toBeVisible();
  for(const amount of ["٢","٣","٤"]){
    await record(page,amount);
    await expect(page.getByText("داخل النطاق")).toBeVisible();
  }
  await record(page,"٥");
  await expect(page.getByText("فوق النطاق بمقدار 1 صفحة")).toBeVisible();
  await record(page,"١٫٨");
  await expect(page.getByText("دون النطاق بمقدار 0.2 صفحة")).toBeVisible();
});

for(const locale of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("limit choices and result stay accessible",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await page.setViewportSize({width:375,height:812});
      await start(page,ar);
      await field(page,ar?"الكمية المنجزة":"Completed quantity").fill("3");
      await button(page,ar?"إضافة مستهدف":"Add target").tap();
      await button(page,ar?"بين قيمتين":"Between").tap();
      await field(page,ar?"الحد الأدنى":"Minimum").fill("2");
      await field(page,ar?"الحد الأقصى":"Maximum").fill("4");
      const audit=async(selector:string,file:string)=>{
        const area=page.locator(selector).first();
        await area.screenshot({path:info.outputPath(file+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      for(const icon of await page.locator(".limits button > svg:first-child").all()){
        expect((await icon.boundingBox())!.width).toBeGreaterThanOrEqual(18);
      }
      await page.setViewportSize({width:375,height:1260});
      await audit(".measure-body","choices");
      const status=ar?"داخل النطاق":"Within range";
      await expect(page.getByText(status)).toBeVisible();
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit(".measure-body","zoom");
      await page.evaluate(()=>document.documentElement.style.fontSize="");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await expect(page.locator(".quantity")).toContainText(status);
      await audit(".quantity","result");
    });
  });
}

test("preview distinguishes changed rule without inventing a quantity",async({page})=>{
  await target(page);
  await field(page,"الكمية المستهدفة").fill("20");
  await button(page,"حفظ الخطوة").tap();
  await page.getByRole("button",{name:/تحضير الطين/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await button(page,"على الأكثر").tap();
  const impact=page.getByRole("region",{name:"أثر تغيير القياس"});
  await expect(impact).toContainText("على الأقل 20 صفحة");
  await expect(impact).toContainText("على الأكثر 20 صفحة");
  await expect(impact.getByText("لم تُسجّل كمية بعد",{exact:true})).toHaveCount(2);
});
