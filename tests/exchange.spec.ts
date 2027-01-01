import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function start(page:Page,title="دراجة",base="USD",ar=true){
  await page.locator("#goal").fill(title);
  await page.locator("#action").fill("Budget");
  await button(page,ar?"هدف مالي":"Financial goal").tap();
  await field(page,ar?"العملة الأساسية":"Base currency").selectOption(base);
  await field(page,ar?"الدخل الشهري":"Monthly income").fill("800");
  await button(page,ar?"تمويل الهدف":"Goal funding").tap();
}
async function foreign(page:Page){
  await start(page);
  await field(page,"عملة الهدف").selectOption("EUR",{timeout:3000});
  await field(page,"تكلفة الهدف").fill("٨٠");
}
const save=(page:Page)=>button(page,"حفظ الخطوة");
const total=(page:Page)=>page.locator(".exchange-total");
const rate=(page:Page)=>field(page,"سعر الصرف");
const date=(page:Page)=>field(page,"تاريخ السعر");
async function edit(page:Page){
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
}
test("offline original 80, incomplete until dated rate 5, then 400 plus 100",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await foreign(page);
  await save(page).tap();
  await expect(page.locator(".funding-summary")).toContainText("٨٠ EUR");
  await expect(total(page)).toContainText("غير مكتمل");
  await edit(page);
  await rate(page).fill("٥");
  await date(page).fill("2031-05-31");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator(".step-card .equivalent")).toContainText("٤٠٠ USD");
  await expect(page.locator(".step-card .equivalent")).toContainText("1 EUR = 5 USD");
  await expect(page.locator(".step-card .equivalent")).toContainText("2031-05-31");
  await button(page,"إضافة").tap();
  await start(page,"هاتف");
  await expect(rate(page)).toHaveCount(0);
  await field(page,"تكلفة الهدف").fill("100");
  await save(page).tap();
  await expect(total(page)).toContainText("٥٠٠ USD");
  await page.reload();
  await expect(total(page)).toContainText("٥٠٠ USD");
  await expect(page.locator(".funding-summary").first()).toContainText("٨٠ EUR");
});
async function setRate(page:Page,value="5"){
  await rate(page).fill(value);
  await date(page).fill("2031-05-31");
}
async function first(page:Page){
  await open(page);
  await foreign(page);
  await setRate(page);
  await save(page).tap();
  await expect(total(page)).toContainText("٤٠٠ USD");
}
test("correction, cancellation and removal recalculate without duplicating costs",async({page})=>{
  await first(page);
  await edit(page);
  await setRate(page,"6");
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await expect(total(page)).toContainText("٤٠٠ USD");
  await edit(page);
  await setRate(page,"6");
  await button(page,"حفظ التعديل").tap();
  await expect(total(page)).toContainText("٤٨٠ USD");
  await edit(page);
  await rate(page).fill("");
  await date(page).fill("");
  await button(page,"حفظ التعديل").tap();
  await expect(total(page)).toContainText("غير مكتمل");
  await expect(page.locator(".funding-summary")).toContainText("٨٠ EUR");
});
test("changing base never applies the old rate to a different pair",async({page})=>{
  await first(page);
  await button(page,"إضافة").tap();
  await start(page,"هدف","KWD");
  await field(page,"تكلفة الهدف").fill("100");
  await save(page).tap();
  await expect(total(page)).toContainText("غير مكتمل");
  await expect(total(page)).toContainText("١٠٠ KWD");
  await expect(page.locator(".step-card .equivalent")).not.toContainText("٤٠٠");
  await edit(page);
  await expect(rate(page)).toHaveValue("");
  await setRate(page,"0.123456");
  await button(page,"حفظ التعديل").tap();
  await expect(total(page)).toContainText("١٠٩٫٨٧٦ KWD");
});
for(const [base,price,expected] of [
  ["JPY","0.5","١ JPY"],["KWD","0.0005","٠٫٠٠١ KWD"],["USD","0.004999999999","٠ USD"],
  ["USD","0.005","٠٫٠١ USD"],["USD","0.000000000001","٠ USD"]
]){
  test("round "+price+" to "+base+" exactly before aggregation",async({page})=>{
    await open(page);
    await start(page,"حاسوب",base);
    await field(page,"عملة الهدف").selectOption("EUR");
    await field(page,"تكلفة الهدف").fill("1");
    await setRate(page,price);
    await save(page).tap();
    await expect(total(page)).toContainText(expected);
    await total(page).locator("summary").tap();
    await expect(total(page)).toContainText("النصف إلى الأعلى");
    await expect(total(page)).toContainText(price);
    if(price==="0.005"){
      await button(page,"إضافة").tap();
      await start(page,"ثان");
      await field(page,"عملة الهدف").selectOption("EUR");
      await field(page,"تكلفة الهدف").fill("1");
      await setRate(page,price);
      await save(page).tap();
      await expect(total(page)).toContainText("٠٫٠٢ USD");
    }
  });
}
test("public totals exclude private goals, private dream shows its own conversion",async({page})=>{
  await first(page);
  await button(page,"إضافة").tap();
  await start(page,"خاص");
  await field(page,"عملة الهدف").selectOption("GBP");
  await field(page,"تكلفة الهدف").fill("30");
  await setRate(page,"7");
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"لوحتي").tap();
  await expect(total(page)).toContainText("٤٠٠ USD");
  await expect(total(page)).not.toContainText("GBP");
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await expect(page.locator(".private-shelf .exchange-total")).toContainText("٢١٠ USD");
});
test("a failed rate update preserves the draft and retries once",async({page})=>{
  await first(page);
  await edit(page);
  await setRate(page,"6");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog [role=alert]")).toBeVisible();
  await expect(rate(page)).toHaveValue("6");
  await expect(total(page)).toContainText("٤٠٠ USD");
  await button(page,"حفظ التعديل").tap();
  await expect(total(page)).toContainText("٤٨٠ USD");
});
test("updates reach other windows without overriding an open edit",async({page,context})=>{
  await first(page);
  const other=await context.newPage();
  await open(other);
  await edit(other);
  await edit(page);
  await setRate(page,"6");
  await button(page,"حفظ التعديل").tap();
  await expect(total(other)).toContainText("٤٨٠ USD");
  await setRate(other,"7");
  await button(other,"حفظ التعديل").tap();
  await expect(other.locator("dialog [role=alert]")).toContainText("التمويل");
  await other.reload();
  await expect(total(other)).toContainText("٤٨٠ USD");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("dated conversion, errors and calculation at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await start(page,ar?"دراجة":"Bike","USD",ar);
      const submit=button(page,ar?"حفظ الخطوة":"Save step");
      const currency=field(page,ar?"عملة الهدف":"Goal currency");
      const price=field(page,ar?"سعر الصرف":"Exchange rate");
      const when=field(page,ar?"تاريخ السعر":"Rate date");
      const area=page.locator(".exchange-fields");
      const audit=async(selector:string,name:string)=>{
        const target=page.locator(selector);
        await target.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await target.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await target.locator("input,summary,select:enabled").all())await item.tap({trial:true,timeout:10000});
      };
      await currency.selectOption("EUR");
      await field(page,ar?"تكلفة الهدف":"Goal cost").fill("80");
      await when.fill("2031-05-31");
      for(const bad of ["","0","-1","1e4","1.0000000000001","9999999999999999"]){
        await price.fill(bad);
        await submit.tap();
        await expect(price).toBeFocused();
        await expect(area.getByRole("alert")).toBeVisible();
      }
      await price.fill("۵٫۱۲۵");
      await audit(".exchange-fields","phone");
      await when.fill("");
      await submit.tap();
      await expect(when).toBeFocused();
      await page.setViewportSize({width:320,height:520});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit(".exchange-fields","zoom");
      await when.fill("2031-05-31");
      await expect(area).toContainText("1 EUR = 5.125 USD");
      await submit.tap();
      await expect(total(page)).toContainText(ar?"٤١٠ USD":"410 USD");
      await total(page).locator("summary").tap();
      await audit(".exchange-total","breakdown");
    });
  });
}

test("switching base on an explicit foreign draft discards the old pair and allows a missing rate",async({page})=>{
  await open(page);
  await foreign(page);
  await setRate(page);
  await field(page,"العملة الأساسية").selectOption("KWD");
  await field(page,"الدخل الشهري").fill("100");
  await expect(rate(page)).toHaveValue("");
  await save(page).tap();
  await expect(total(page)).toContainText("غير مكتمل");
  await expect(page.locator(".funding-summary")).toContainText("٨٠ EUR");
  await edit(page);
  await field(page,"العملة الأساسية").selectOption("USD");
  await expect(rate(page)).toHaveValue("");
});
test("same currency hides the rate and discards an incomplete quote when saving",async({page})=>{
  await open(page);
  await foreign(page);
  await rate(page).fill("4");
  await field(page,"العملة الأساسية").selectOption("EUR");
  await field(page,"الدخل الشهري").fill("100");
  await expect(rate(page)).toHaveCount(0);
  await save(page).tap();
  await expect(total(page)).toContainText("٨٠ EUR");
  await edit(page);
  await field(page,"العملة الأساسية").selectOption("USD");
  await expect(rate(page)).toHaveValue("");
});