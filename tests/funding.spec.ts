import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function start(page:Page,title="حاسوب",ar=true){
  await page.locator("#goal").fill(title);
  await page.locator("#action").fill("مراجعة السعر");
  await button(page,ar?"هدف مالي":"Financial goal").tap();
  await field(page,ar?"الدخل الشهري":"Monthly income").fill("800");
  await button(page,ar?"تمويل الهدف":"Goal funding").tap({timeout:3000});
}
async function plan(page:Page){
  await field(page,"تكلفة الهدف").fill("٥٠٠");
  await field(page,"الرصيد السابق").fill("٢٠٠");
  await field(page,"اسم الرصيد").fill("ظرف الصيف");
  await field(page,"الأولوية").selectOption("high");
}
const save=(page:Page)=>button(page,"حفظ الخطوة");
const summary=(page:Page)=>page.locator(".step-card .funding-summary");
test("500 less 200 leaves 300 offline, with no implied deadline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await start(page);
  await plan(page);
  await save(page).tap();
  await expect(summary(page)).toContainText("المتبقي · 300 SYP");
  await page.reload();
  await expect(summary(page)).toContainText("دون أجل");
  await expect(summary(page)).toContainText("عالية");
  await expect(summary(page)).not.toContainText("فجوة");
});
async function first(page:Page){
  await open(page);
  await start(page);
  await plan(page);
  await save(page).tap();
  await expect(summary(page)).toBeVisible();
}
async function edit(page:Page){
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
}
test("same balance cannot fund two goals, distinct equal balances can",async({page})=>{
  await first(page);
  await button(page,"إضافة").tap();
  await start(page,"دراجة");
  await plan(page);
  await field(page,"اسم الرصيد").fill("  ظَـرْف   الصيف  ");
  await save(page).tap();
  await expect(page.locator(".funding [role=alert]")).toContainText("مخصّص");
  await expect(field(page,"اسم الرصيد")).toBeFocused();
  await field(page,"اسم الرصيد").fill("ظرف الشتاء");
  await save(page).tap();
  await expect(summary(page)).toHaveCount(2);
});
test("editing savings replaces the total, supports correction and never confirms purchase",async({page})=>{
  await first(page);
  await edit(page);
  await field(page,"مجموع ما ادّخرته لاحقًا").fill("300");
  await field(page,"أجل التمويل (اختياري)").fill("2032-03-04");
  await button(page,"حفظ التعديل").tap();
  await expect(summary(page)).toContainText("اكتمل التمويل");
  await expect(summary(page)).toContainText("2032");
  await expect(button(page,"أنجزت")).toBeVisible();
  await expect(page.locator(".finished")).toHaveCount(0);
  await edit(page);
  await field(page,"مجموع ما ادّخرته لاحقًا").fill("299.9999");
  await field(page,"أجل التمويل (اختياري)").fill("");
  await button(page,"حفظ التعديل").tap();
  await expect(summary(page)).toContainText("المتبقي · 0.0001 SYP");
  await expect(summary(page)).toContainText("دون أجل");
});
test("a stale edit cannot overwrite savings",async({page,context})=>{
  await first(page);
  const other=await context.newPage();
  await open(other);
  await edit(other);
  await edit(page);
  await field(page,"مجموع ما ادّخرته لاحقًا").fill("50");
  await button(page,"حفظ التعديل").tap();
  await expect(summary(page)).toContainText("250");
  await field(other,"تكلفة الهدف").fill("600");
  await button(other,"حفظ التعديل").tap();
  await expect(other.locator("dialog [role=alert]")).toContainText("التمويل");
  await other.reload();
  await expect(summary(other)).toContainText("250");
});
test("same source in concurrent saves can be reserved only once",async({page,context})=>{
  const other=await context.newPage();
  for(const p of [page,other]){
    await open(p);
    await start(p,p===page?"رحلة":"طاولة");
    await plan(p);
  }
  await Promise.all([save(page).tap(),save(other).tap()]);
  const winner=await Promise.race([page,other].map(async p=>{await p.locator(".saved").waitFor();return p;}));
  const loser=winner===page?other:page;
  await expect(loser.locator(".funding [role=alert]")).toContainText("مخصّص");
  await loser.reload();
  await expect(summary(loser)).toHaveCount(1);
});
test("a private balance cannot be reused and its goal is not identified",async({page})=>{
  await open(page);
  await start(page,"خزنة سرية");
  await plan(page);
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"إضافة").tap();
  await start(page,"دراجة");
  await plan(page);
  await save(page).tap();
  await expect(page.locator(".funding [role=alert]")).toContainText("مخصّص");
  await expect(page.locator("body")).not.toContainText("خزنة سرية");
});
test("aborted save keeps the draft, retry commits once and cancelling edits restores savings",async({page})=>{
  await first(page);
  await edit(page);
  const extra=field(page,"مجموع ما ادّخرته لاحقًا");
  await extra.fill("350");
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
  await expect(extra).toHaveValue("350");
  await button(page,"حفظ التعديل").tap();
  await expect(summary(page)).toContainText("المتبقي · 0 SYP");
  await expect(summary(page)).toContainText("جمعت · 550 SYP");
  await edit(page);
  await extra.fill("5");
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await expect(summary(page)).toContainText("550");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("funding preview, errors, touch and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await start(page,ar?"دراجة":"Bike",ar);
      const panel=page.locator(".funding");
      const audit=async(name:string)=>{
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".funding").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("input,select,button").all())await item.tap({trial:true,timeout:10000});
      };
      const submit=button(page,ar?"حفظ الخطوة":"Save step");
      const cost=field(page,ar?"تكلفة الهدف":"Goal cost");
      const previous=field(page,ar?"الرصيد السابق":"Opening balance");
      const source=field(page,ar?"اسم الرصيد":"Balance name");
      const extra=field(page,ar?"مجموع ما ادّخرته لاحقًا":"Total saved since then");
      for(const bad of ["","0","1e3","-1"]){
        await cost.fill(bad);await submit.tap();
        await expect(cost).toBeFocused();
      }
      await cost.fill("500");
      await previous.fill(" ٠ ");
      await expect(source).toHaveCount(0);
      await previous.fill("-2");
      await submit.tap();
      await expect(previous).toBeFocused();
      await previous.fill("200");
      await submit.tap();
      await expect(source).toBeFocused();
      await source.fill(ar?"ظرف الصيف":"Summer envelope");
      await audit("phone");
      await extra.fill("1.12345");
      await submit.tap();
      await expect(extra).toBeFocused();
      await page.setViewportSize({width:320,height:520});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await extra.fill("299.99");
      await submit.tap();
      await expect(summary(page)).toContainText(ar?"0.01 SYP":"0.01 GBP");
    });
  });
}

test("searching for the same currency keeps the draft and changing it never relabels the amounts",async({page})=>{
  await open(page);
  await start(page);
  await plan(page);
  await field(page,"بحث بالاسم أو الرمز").fill("SYP");
  await field(page,"العملة الأساسية").selectOption("SYP");
  await expect(field(page,"تكلفة الهدف")).toHaveValue("500");
  await field(page,"العملة الأساسية").selectOption("EUR");
  await field(page,"الدخل الشهري").fill("500");
  await save(page).tap();
  await expect(page.locator(".funding [role=alert]")).toContainText("SYP");
  await button(page,"إلغاء إعداد التمويل").tap();
  await button(page,"تمويل الهدف").tap();
  await expect(field(page,"تكلفة الهدف")).toHaveValue("");
});