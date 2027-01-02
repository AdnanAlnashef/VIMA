import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function goal(page:Page,income="800",ar=true,title="حاسوب",hidden=false){
  await page.locator("#goal").fill(title);
  await page.locator("#action").fill("Budget");
  await button(page,ar?"هدف مالي":"Financial goal").tap();
  const input=field(page,ar?"الدخل الشهري":"Monthly income");
  if(income)await input.fill(income);
  else await expect(input).toHaveValue("800");
  await button(page,ar?"تمويل الهدف":"Goal funding").tap();
  await field(page,ar?"تكلفة الهدف":"Goal cost").fill("500");
  if(hidden)await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.locator(".saved")).toBeVisible();
}
const panel=(page:Page)=>page.locator(".budget");
const show=(page:Page)=>button(page,"ميزانية الشهر").tap({timeout:3500});
const save=(page:Page)=>button(page,"حفظ الميزانية");
async function amounts(page:Page){
  await field(page,"المصاريف الأساسية").fill("٤٠٠");
  await field(page,"الالتزامات").fill("150");
  await field(page,"الاحتياطي المحمي").fill("٥٠");
}
test("one income funds all goals without duplication after offline reload",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await goal(page);
  await show(page);
  await field(page,"يوم القبض ١").fill("١٠");
  await amounts(page);
  await save(page).tap();
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٢٠٠ SYP");
  await panel(page).locator("summary").tap();
  await expect(panel(page)).toContainText("٥٥٠ SYP");
  await expect(panel(page)).toContainText("٨٠٠ SYP");
  await button(page,"إضافة").tap();
  await goal(page,"",true,"دراجة");
  await page.reload();
  await show(page);
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٢٠٠ SYP");
  await expect(panel(page)).toHaveCount(1);
});
test("zero income leaves a 550 essential deficit and protects 50 without raising cost",async({page})=>{
  await open(page);
  await goal(page,"٠");
  await show(page);
  await expect(field(page,"يوم القبض ١")).toHaveCount(0);
  await amounts(page);
  await save(page).tap();
  await expect(panel(page)).toContainText("العجز الأساسي · ٥٥٠ SYP");
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٠ SYP");
  await expect(panel(page)).toContainText("الاحتياطي المحمي · ٥٠ SYP");
  await expect(page.locator(".funding-summary")).toContainText("المتبقي · ٥٠٠ SYP");
  await expect(button(page,"أنجزت")).toBeVisible();
});
test("split expected pay across unique dates with exact amounts and month-end adjustment",async({page})=>{
  await open(page);
  await goal(page);
  await show(page);
  await amounts(page);
  await field(page,"يوم القبض ١").fill("31");
  await button(page,"إضافة موعد قبض").tap({timeout:2500});
  await field(page,"قيمة الدفعة ١").fill("٣٠٠٫٢٥");
  await field(page,"يوم القبض ٢").fill("30");
  await field(page,"قيمة الدفعة ٢").fill("500");
  await save(page).tap();
  await expect(field(page,"يوم القبض ٢")).toBeFocused();
  await field(page,"يوم القبض ٢").fill("5");
  await save(page).tap();
  await expect(panel(page).getByRole("alert")).toContainText("مجموع الدفعات");
  await field(page,"قيمة الدفعة ٢").fill("499.75");
  await save(page).tap();
  await panel(page).locator("summary").tap();
  await expect(panel(page)).toContainText("٣٠ يونيو ٢٠٣١ · ٣٠٠٫٢٥ SYP");
  await expect(panel(page)).toContainText("٥ يونيو ٢٠٣١ · ٤٩٩٫٧٥ SYP");
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٢٠٠ SYP");
  await button(page,"تعديل الميزانية").tap();
  await button(page,"حذف الدفعة ٢").tap();
  await save(page).tap();
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٢٠٠ SYP");
});
async function prepare(page:Page){
  await open(page);
  await goal(page);
  await show(page);
  await field(page,"يوم القبض ١").fill("15");
  await amounts(page);
  await save(page).tap();
  await expect(panel(page)).toContainText("٢٠٠ SYP");
}
test("edit, cancellation and failed write never change a saved budget until committed",async({page})=>{
  await prepare(page);
  await button(page,"تعديل الميزانية").tap();
  await field(page,"المصاريف الأساسية").fill("700");
  await panel(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await show(page);
  await expect(panel(page)).toContainText("٢٠٠ SYP");
  await button(page,"تعديل الميزانية").tap();
  await field(page,"المصاريف الأساسية").fill("640");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();
      return request;
    };
  });
  await save(page).tap();
  await expect(panel(page).getByRole("alert")).toBeVisible();
  await expect(field(page,"المصاريف الأساسية")).toHaveValue("640");
  await save(page).tap();
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٠ SYP");
  await expect(panel(page)).toContainText("العجز الأساسي · ٠ SYP");
  await expect(panel(page)).toContainText("الاحتياطي المحمي · ٥٠ SYP");
});
test("a stale draft cannot replace a saved correction from another window",async({page,context})=>{
  await prepare(page);
  const other=await context.newPage();
  await open(other);
  await show(other);
  await button(other,"تعديل الميزانية").tap();
  await field(other,"الاحتياطي المحمي").fill("75");
  await button(page,"تعديل الميزانية").tap();
  await field(page,"الالتزامات").fill("0");
  await save(page).tap();
  await expect(panel(page)).toContainText("٣٥٠ SYP");
  await save(other).tap();
  await expect(panel(other).getByRole("alert")).toContainText("نافذة أخرى");
  await expect(field(other,"الاحتياطي المحمي")).toHaveValue("75");
  await other.reload();
  await show(other);
  await expect(panel(other)).toContainText("٣٥٠ SYP");
});
test("a private-only goal keeps the budget behind the private shelf",async({page})=>{
  await open(page);
  await expect(panel(page)).toHaveCount(0);
  await goal(page,"800",true,"خاص",true);
  await button(page,"لوحتي").tap();
  await expect(panel(page)).toHaveCount(0);
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await show(page);
  await field(page,"يوم القبض ١").fill("8");
  await amounts(page);
  await save(page).tap();
  await expect(panel(page)).toContainText("٢٠٠ SYP");
  await page.reload();
  await expect(panel(page)).toHaveCount(0);
});
test("shared income edits recalculate and new currencies never relabel expenses",async({page})=>{
  await prepare(page);
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"الدخل الشهري").fill("٦٠٠٫١٢٣٤");
  await button(page,"حفظ التعديل").tap();
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٠٫١٢٣٤ SYP");
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"العملة الأساسية").selectOption("USD");
  await field(page,"الدخل الشهري").fill("800");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(panel(page)).not.toContainText("٤٠٠ USD");
  await button(page,"ميزانية الشهر").tap();
  if(!await save(page).isVisible())await show(page);
  await expect(field(page,"المصاريف الأساسية")).toHaveValue("");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("accessible budget at phone size, error state and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await goal(page,"800",ar,"Bike");
      await button(page,ar?"ميزانية الشهر":"Monthly budget").tap();
      const audit=async(name:string)=>{
        await panel(page).screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".budget").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel(page).locator("input,summary,button").all())await item.tap({trial:true,timeout:10000});
      };
      const day=field(page,ar?"يوم القبض ١":"Payday 1");
      const submit=button(page,ar?"حفظ الميزانية":"Save budget");
      for(const bad of ["","0","1.2","32"]){
        await day.fill(bad);await submit.tap();
        await expect(day).toBeFocused();
      }
      await day.fill("8");
      await field(page,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
      await field(page,ar?"الالتزامات":"Commitments").fill("150");
      const reserve=field(page,ar?"الاحتياطي المحمي":"Protected reserve");
      await reserve.fill("50");
      await audit("form");
      for(const bad of ["","-1","0.00001","1e4"]){
        await reserve.fill(bad);await submit.tap();
        await expect(reserve).toBeFocused();
      }
      await page.setViewportSize({width:320,height:520});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("error");
      await reserve.fill("50");
      await submit.tap();
      await panel(page).locator("summary").tap();
      await audit("zoom");
      await page.setViewportSize({width:390,height:820});
      await page.evaluate(()=>document.documentElement.style.fontSize="100%");
      await audit("result");
      await expect(panel(page)).toContainText(ar?"٢٠٠ SYP":"200 GBP");
    });
  });
}

test("keyboard focus follows editing, payment removal and cancelling",async({page})=>{
  await prepare(page);
  await button(page,"تعديل الميزانية").press("Enter");
  const day=field(page,"يوم القبض ١");
  await expect(day).toBeFocused();
  await button(page,"إضافة موعد قبض").press("Enter");
  await expect(field(page,"يوم القبض ٢")).toBeFocused();
  await button(page,"حذف الدفعة ٢").press("Enter");
  await expect(day).toBeFocused();
  await panel(page).getByRole("button",{name:"إلغاء",exact:true}).press("Enter");
  await expect(button(page,"ميزانية الشهر")).toBeFocused();
});
test("dates that coincide in a shorter month require review without double counting",async({page})=>{
  await open(page);
  await goal(page);
  await show(page);
  await amounts(page);
  await field(page,"يوم القبض ١").fill("29");
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("30");
  await field(page,"قيمة الدفعة ١").fill("400");
  await field(page,"قيمة الدفعة ٢").fill("400");
  await save(page).tap();
  await expect(panel(page)).toContainText("٢٠٠ SYP");
  await page.clock.setFixedTime(new Date("2033-02-01T08:00:00+03:00"));
  await page.reload();
  await show(page);
  await expect(panel(page)).toContainText("راجع مواعيد الدفعات");
  await panel(page).locator("summary").tap();
  await expect(panel(page)).toContainText("يتطابق موعد دفعتين");
  await expect(panel(page)).toContainText("٤٠٠ SYP");
  await expect(panel(page)).toContainText("٢٨ فبراير ٢٠٣٣");
  await expect(panel(page)).toContainText("٢٠٠ SYP");
  await button(page,"تعديل الميزانية").tap();
  await field(page,"يوم القبض ١").fill("10");
  await save(page).tap();
  await panel(page).locator("summary").tap();
  await expect(panel(page)).toContainText("٢٨ فبراير ٢٠٣٣");
});
test("private budget is masked while away and a draft resumes intact",async({page})=>{
  await open(page);
  await goal(page,"800",true,"خاص",true);
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await show(page);
  await amounts(page);
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document,"hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(panel(page)).not.toBeVisible();
  await button(page,"متابعة التعديل الخاص").tap({timeout:3000});
  await expect(field(page,"الاحتياطي المحمي")).toHaveValue("٥٠");
});
test("a changed income preserves the recorded split for review",async({page})=>{
  await open(page);
  await goal(page);
  await show(page);
  await amounts(page);
  await field(page,"يوم القبض ١").fill("5");
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("20");
  await field(page,"قيمة الدفعة ١").fill("300");
  await field(page,"قيمة الدفعة ٢").fill("500");
  await save(page).tap();
  await expect(panel(page)).toContainText("٢٠٠ SYP");
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"الدخل الشهري").fill("900");
  await button(page,"حفظ التعديل").tap();
  await panel(page).locator("summary").tap();
  await expect(panel(page)).toContainText("مجموع الدفعات");
  await expect(panel(page)).toContainText("٢٠ يونيو ٢٠٣١ · ٥٠٠ SYP");
  await expect(panel(page)).toContainText("المتاح لكل الأهداف · ٣٠٠ SYP");
});