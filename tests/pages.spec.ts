import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
import {area,open,start} from "./editionSetup";

async function ready(page:Page,ar=true){
  await open(page,ar);
  await start(page,ar);
  await field(page,ar?"آخر صفحة أتممتها":"Last page completed").fill("٤٠");
  await button(page,ar?"حفظ البداية":"Save starting point").tap();
  await button(page,(ar?"تحديث الصفحات":"Update pages")+" كليلة ودمنة").tap({timeout:4000});
}
const panel=(page:Page)=>page.locator(".page-log");
for(const delta of [false,true])test("40 to 55 offline via "+(delta?"delta":"position"),async({page,context})=>{
  await ready(page);
  await context.setOffline(true);
  if(delta)await button(page,"صفحات جديدة").tap();
  await field(page,delta?"عدد الصفحات الجديدة":"آخر صفحة أتممتها").fill(delta?"١٥":"55");
  for(const part of ["55 من 200","27.5%","صفحات جديدة · 15","المتبقي · 145"])
    await expect(panel(page)).toContainText(part);
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await button(page,"حفظ التقدّم").tap();
  await expect(area(page)).toContainText("صفحات جديدة في الفترة · 15");
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","55");
  await expect(area(page)).toContainText("المتبقي · 145");
});

test("review and undo preserve the previous reading",async({page})=>{
  await ready(page);
  await field(page,"آخر صفحة أتممتها").fill("55");
  await button(page,"حفظ التقدّم").tap();
  await button(page,"تحديث الصفحات كليلة ودمنة").tap();
  await button(page,"إعادة قراءة").tap({timeout:3000});
  await button(page,"حفظ المراجعة").tap();
  await expect(area(page)).toContainText("المراجعات · 1");
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(area(page)).toContainText("المراجعات · 1");
  await expect(area(page)).toContainText("صفحات جديدة في الفترة · 15");
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","55");
  const undo=button(page,"تراجع عن آخر تسجيل كليلة ودمنة");
  await undo.tap();
  await expect(area(page)).not.toContainText("المراجعات · 1");
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","55");
  await undo.tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await expect(button(page,"تصحيح بداية كليلة ودمنة")).toBeVisible();
});

test("cancel leaves completed session intact and corrected input converts on switch",async({page})=>{
  await ready(page);
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await page.locator(".step-card").first().getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(page.locator(".finished").first()).toBeVisible();
  await page.locator(".entry").first().tap();
  await button(page,"تحديث الصفحات كليلة ودمنة").tap();
  const last=field(page,"آخر صفحة أتممتها");
  for(const bad of ["39","40","201","5.5","-1",""]){
    await last.fill(bad);
    await button(page,"حفظ التقدّم").tap();
    await expect(panel(page).getByRole("alert")).toBeVisible();
  }
  await last.fill("55");
  await button(page,"صفحات جديدة").tap();
  await expect(field(page,"عدد الصفحات الجديدة")).toHaveValue("15");
  await button(page,"إلغاء").tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await button(page,"إغلاق").tap();
  await expect(page.locator(".finished").first()).toBeVisible();
});
test("retry after an aborted write and review at the final page",async({page})=>{
  await ready(page);
  const last=field(page,"آخر صفحة أتممتها");
  await last.fill("۲۰۰");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"حفظ التقدّم").tap();
  await expect(panel(page).getByRole("alert")).toContainText("تعذّر");
  await expect(last).toHaveValue("200");
  await button(page,"حفظ التقدّم").tap();
  await button(page,"إعادة قراءة كليلة ودمنة").tap();
  await button(page,"حفظ المراجعة").tap();
  await expect(area(page)).toContainText("المراجعات · 1");
  await expect(area(page)).toContainText("صفحات جديدة في الفترة · 160");
  await expect(page.getByRole("dialog")).toContainText("كتب منتهية · 0 من 6");
});
test("another tab cannot silently rebase a draft",async({page,context})=>{
  await ready(page);
  await field(page,"آخر صفحة أتممتها").fill("55");
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"لوحتي").tap();
  await other.locator(".entry").first().tap();
  await button(other,"تحديث الصفحات كليلة ودمنة").tap();
  await field(other,"آخر صفحة أتممتها").fill("60");
  await button(other,"حفظ التقدّم").tap();
  await expect(area(other)).toContainText("صفحات جديدة في الفترة · 20");
  await button(page,"حفظ التقدّم").tap();
  await expect(panel(page).getByRole("alert")).toContainText("تغيّرت");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("phone preview, review and large error",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=panel(page);
      await ready(page,ar);
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".edition").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input").all())await target.tap({trial:true,timeout:10000});
      };
      const last=field(page,ar?"آخر صفحة أتممتها":"Last page completed");
      await last.fill("55");
      await audit("preview");
      await button(page,ar?"إعادة قراءة":"Reread").tap();
      await audit("review");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await button(page,ar?"صفحات جديدة":"New pages").tap();
      await field(page,ar?"عدد الصفحات الجديدة":"Number of new pages").fill("161");
      await button(page,ar?"حفظ التقدّم":"Save progress").tap();
      await expect(form.getByRole("alert")).toBeVisible();
      await audit("zoom");
    });
  });
}

test("focus on final review",async({page})=>{
  await ready(page);
  await field(page,"آخر صفحة أتممتها").fill("200");
  await button(page,"حفظ التقدّم").tap();
  await button(page,"إعادة قراءة كليلة ودمنة").tap();
  await expect(button(page,"حفظ المراجعة")).toBeFocused();
  await button(page,"حفظ المراجعة").tap();
  await expect(area(page).locator(".edition").first().getByRole("status")).toHaveText("حُفظت المراجعة");
});
test.describe("English",()=>{
test.use({locale:"en"});
test("focus and feedback on English undo",async({page})=>{
  await ready(page,false);
  await field(page,"Last page completed").fill("55");
  await button(page,"Save progress").tap();
  await button(page,"Undo last entry كليلة ودمنة").tap();
  await expect(button(page,"Update pages كليلة ودمنة")).toBeFocused();
  await expect(area(page).locator(".edition").first().getByRole("status")).toHaveText("Last entry undone");
});
});
