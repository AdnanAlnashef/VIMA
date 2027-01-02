import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const budget=(p:Page)=>p.locator(".budget");
const months=(p:Page)=>p.locator(".forecast li");
async function open(p:Page,ar=true){
  await p.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await p.goto("http://localhost:4186/VIMA/");
  await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function setup(p:Page,ar=true,income="800"){
  await open(p,ar);
  await p.locator("#goal").fill("Bike");
  await p.locator("#action").fill("Budget");
  await button(p,ar?"هدف مالي":"Financial goal").tap();
  await field(p,ar?"الدخل الشهري":"Monthly income").fill(income);
  await button(p,ar?"حفظ الخطوة":"Save step").tap();
  await expect(p.locator(".saved")).toBeVisible();
  await button(p,ar?"ميزانية الشهر":"Monthly budget").tap();
  if(income!=="0")await field(p,ar?"يوم القبض ١":"Payday 1").fill("15");
  await field(p,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
  await field(p,ar?"الالتزامات":"Commitments").fill("150");
  await field(p,ar?"الاحتياطي المحمي":"Protected reserve").fill("50");
  await button(p,ar?"حفظ الميزانية":"Save budget").tap();
  await expect(budget(p).locator("summary")).toBeVisible();
}
const save=(p:Page)=>button(p,"حفظ التغيير");
async function salary(p:Page,date="2031-08-01",value="٨٤٠"){
  await button(p,"تعديل الراتب").tap({timeout:3000});
  await field(p,"الراتب الشهري الجديد").fill(value);
  await field(p,"تاريخ السريان").fill(date);
  await save(p).tap();
  await expect(p.locator(".source-editor")).toHaveCount(0);
}
test("dated salary replaces the baseline in month three, offline",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await salary(page);
  await expect(months(page)).toHaveCount(6);
  await expect(months(page)).toContainText(["٢٠٠ SYP","٢٠٠ SYP","٢٤٠ SYP","٢٤٠ SYP","٢٤٠ SYP","٢٤٠ SYP"]);
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(months(page).nth(2)).toContainText("٢٤٠ SYP");
});
async function source(p:Page,name="ترجمة",value="70",date="2031-10-01"){
  await button(p,"إضافة مصدر دخل").tap({timeout:3000});
  await field(p,"اسم المصدر").fill(name);
  await field(p,"الدخل الشهري الإضافي").fill(value);
  await field(p,"أول دفعة متوقعة").fill(date);
  await save(p).tap();
  await expect(p.locator(".source-editor")).toHaveCount(0);
}
test("an independent source starts in month five, giving 1500 without changing earlier months",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await salary(page);
  await source(page);
  await expect(months(page)).toContainText(["٢٠٠ SYP","٢٠٠ SYP","٢٤٠ SYP","٢٤٠ SYP","٣١٠ SYP","٣١٠ SYP"]);
  await expect(page.locator(".forecast")).toContainText("إجمالي المتاح المتوقع · ١٬٥٠٠ SYP");
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(months(page)).toHaveCount(6);
  await expect(budget(page)).toContainText("المتاح لكل الأهداف · ٢٠٠ SYP");
  await page.clock.setFixedTime(new Date("2031-10-02T08:00:00+03:00"));
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(budget(page)).toContainText("المتاح لكل الأهداف · ٣١٠ SYP");
  await budget(page).locator("summary").tap();
  await expect(budget(page).locator("details")).toContainText("٩١٠ SYP");
  await expect(budget(page).locator("details")).toContainText("ترجمة");
});
test("edit and remove a future source without changing the salary or original income",async({page})=>{
  await setup(page);
  await salary(page);
  await source(page);
  await button(page,"تعديل ترجمة").tap({timeout:2500});
  await field(page,"الدخل الشهري الإضافي").fill("90.1234");
  await save(page).tap();
  await expect(months(page).last()).toContainText("٣٣٠٫١٢٣٤ SYP");
  await button(page,"تعديل ترجمة").tap();
  await button(page,"إلغاء التغيير المجدول").tap();
  await button(page,"تأكيد الإلغاء").tap();
  await expect(months(page).last()).toContainText("٢٤٠ SYP");
  await button(page,"تعديل الراتب المجدول").tap();
  await field(page,"الراتب الشهري الجديد").fill("850");
  await save(page).tap();
  await expect(months(page).nth(2)).toContainText("٢٥٠ SYP");
  await expect(months(page).first()).toContainText("٢٠٠ SYP");
  await button(page,"تعديل الميزانية").tap();
  await saveBudget(page);
  await expect(months(page).last()).toContainText("٢٥٠ SYP");
});
async function saveBudget(page:Page){
  await button(page,"حفظ الميزانية").tap();
  await expect(budget(page).locator("summary")).toBeVisible();
}
test("split salary change between paydays affects only future installments",async({page})=>{
  await setup(page);
  await button(page,"تعديل الميزانية").tap();
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("25");
  await field(page,"قيمة الدفعة ١").fill("200");
  await field(page,"قيمة الدفعة ٢").fill("600");
  await saveBudget(page);
  await salary(page,"2031-06-20","840");
  await expect(months(page).first()).toContainText("٢٣٠ SYP");
  await expect(months(page).nth(1)).toContainText("٢٤٠ SYP");
  await budget(page).locator("summary").tap();
  const details=budget(page).locator("details");
  await expect(details).toContainText("١٥ يونيو ٢٠٣١ · ٢٠٠ SYP");
  await expect(details).toContainText("٢٥ يونيو ٢٠٣١ · ٦٣٠ SYP");
  await expect(details).toContainText("بنسب الدفعات");
});
test("past dates are locked, later salaries replace instead of stacking",async({page})=>{
  await setup(page);
  await salary(page,"2031-08-16","860");
  await salary(page,"2031-07-15","820");
  await expect(months(page)).toContainText(["٢٠٠ SYP","٢٢٠ SYP","٢٢٠ SYP","٢٦٠ SYP"]);
  await page.clock.setFixedTime(new Date("2031-09-01T07:00:00+03:00"));
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(button(page,"تعديل الراتب المجدول")).toHaveCount(0);
  await expect(months(page).first()).toContainText("٢٦٠ SYP");
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("900");
  await field(page,"تاريخ السريان").fill("2031-08-31");
  await save(page).tap();
  await expect(field(page,"تاريخ السريان")).toBeFocused();
  await budget(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await expect(months(page).first()).toContainText("٢٦٠ SYP");
});
test("zero income can gain an independent source and shorter months use the last day",async({page})=>{
  await setup(page,true,"0");
  await source(page,"عمل حر","700","2031-07-31");
  await expect(months(page)).toContainText(["٠ SYP","١٠٠ SYP","١٠٠ SYP","١٠٠ SYP"]);
  await page.clock.setFixedTime(new Date("2031-09-01T07:00:00+03:00"));
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await budget(page).locator("summary").tap();
  await expect(budget(page).locator("details")).toContainText("٣٠ سبتمبر ٢٠٣١ · ٧٠٠ SYP");
});

test("reject duplicate salary dates and equivalent source names while allowing simultaneous independent payments",async({page})=>{
  await setup(page);
  await salary(page);
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("860");
  await field(page,"تاريخ السريان").fill("2031-08-01");
  await save(page).tap();
  await expect(field(page,"تاريخ السريان")).toBeFocused();
  await budget(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await source(page,"عمل حر","70","2031-08-01");
  await button(page,"إضافة مصدر دخل").tap();
  await field(page,"اسم المصدر").fill(" عَمـل   حر ");
  await field(page,"الدخل الشهري الإضافي").fill("30");
  await field(page,"أول دفعة متوقعة").fill("2031-08-01");
  await save(page).tap();
  await expect(field(page,"اسم المصدر")).toBeFocused();
  await field(page,"اسم المصدر").fill("دروس");
  await save(page).tap();
  await expect(months(page).nth(2)).toContainText("٣٤٠ SYP");
});
test("two tabs cannot overwrite another change, and a stale correction stays editable",async({page,context})=>{
  await setup(page);
  const other=await context.newPage();
  await open(other);
  await button(other,"ميزانية الشهر").tap();
  await button(other,"إضافة مصدر دخل").tap();
  await field(other,"اسم المصدر").fill("مبيعات");
  await field(other,"الدخل الشهري الإضافي").fill("100");
  await field(other,"أول دفعة متوقعة").fill("2031-10-12");
  await salary(page);
  await save(other).tap();
  await expect(other.locator(".source-editor [role=alert]")).toContainText("نافذة أخرى");
  await expect(field(other,"اسم المصدر")).toHaveValue("مبيعات");
  await other.reload();
  await button(other,"ميزانية الشهر").tap();
  await expect(months(other).last()).toContainText("٢٤٠ SYP");
});
test("failed save preserves the draft for a single retry",async({page})=>{
  await setup(page);
  await button(page,"إضافة مصدر دخل").tap();
  await field(page,"اسم المصدر").fill("أعمال");
  await field(page,"الدخل الشهري الإضافي").fill("90");
  await field(page,"أول دفعة متوقعة").fill("2031-06-10");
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
  await expect(page.locator(".source-editor [role=alert]")).toContainText("تعذّر");
  await expect(field(page,"اسم المصدر")).toHaveValue("أعمال");
  await expect(months(page)).toHaveCount(0);
  await save(page).tap();
  await expect(months(page).first()).toContainText("٢٩٠ SYP");
  await expect(page.locator(".income-change")).toHaveCount(1);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("forecast, editors and errors at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await setup(page,ar);
      const audit=async(name:string)=>{
        const area=page.locator(".income");
        await area.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".income").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await area.locator("input,button").all())await item.tap({trial:true,timeout:10000});
      };
      await button(page,ar?"تعديل الراتب":"Change salary").tap();
      const submit=button(page,ar?"حفظ التغيير":"Save change");
      const value=field(page,ar?"الراتب الشهري الجديد":"New monthly salary");
      await value.fill("840");
      await field(page,ar?"تاريخ السريان":"Effective date").fill("2031-08-01");
      await audit("salary");
      await submit.tap();
      await button(page,ar?"إضافة مصدر دخل":"Add income source").tap();
      const name=field(page,ar?"اسم المصدر":"Source name");
      const amount=field(page,ar?"الدخل الشهري الإضافي":"Additional monthly income");
      await submit.tap();
      await expect(name).toBeFocused();
      await name.fill(ar?"ترجمة":"Translation");
      for(const bad of ["0","-1","1e3","0.12345",""]){
        await amount.fill(bad);
        await submit.tap();
        await expect(amount).toBeFocused();
      }
      await page.setViewportSize({width:320,height:520});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("error");
      await amount.fill("۷۰");
      await field(page,ar?"أول دفعة متوقعة":"First expected payment").fill("2031-10-01");
      await submit.tap();
      await expect(months(page).last()).toContainText(ar?"٣١٠ SYP":"310 GBP");
      await audit("zoom");
      await page.setViewportSize({width:390,height:810});
      await page.evaluate(()=>document.documentElement.style.fontSize="100%");
      await audit("forecast");
    });
  });
}

test("first salary from zero preserves its payday when a later raise starts after payday",async({page})=>{
  await setup(page,true,"0");
  await salary(page,"2031-06-05","800");
  await salary(page,"2031-07-20","840");
  await expect(months(page)).toContainText(["٢٠٠ SYP","٢٠٠ SYP","٢٤٠ SYP"]);
  await page.clock.setFixedTime(new Date("2031-07-21T07:00:00+03:00"));
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await budget(page).locator("summary").tap();
  await expect(budget(page).locator("details")).toContainText("٥ يوليو ٢٠٣١ · ٨٠٠ SYP");
});
test("missing payday after correcting zero income requires budget review",async({page})=>{
  await setup(page,true,"0");
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"الدخل الشهري").fill("800");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(button(page,"تعديل الراتب")).toHaveCount(0);
  await button(page,"تعديل الميزانية").tap();
  await field(page,"يوم القبض ١").fill("15");
  await saveBudget(page);
  await salary(page,"2031-06-01","840");
  await expect(months(page).first()).toContainText("٢٤٠ SYP");
});
test("keyboard focus returns to the originating source button",async({page})=>{
  await setup(page);
  const add=button(page,"إضافة مصدر دخل");
  await add.press("Enter");
  await budget(page).getByRole("button",{name:"إلغاء",exact:true}).press("Enter");
  await expect(add).toBeFocused();
  await source(page);
  await expect(add).toBeFocused();
  const edit=button(page,"تعديل ترجمة");
  await edit.press("Enter");
  await save(page).press("Enter");
  await expect(edit).toBeFocused();
});