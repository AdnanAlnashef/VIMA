import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function goal(page:Page,title="حاسوب"){
  await page.locator("#goal").fill(title);
  await page.locator("#action").fill("خطوة");
}
const money=(page:Page)=>button(page,"هدف مالي");
const income=(page:Page)=>field(page,"الدخل الشهري");
const save=(page:Page)=>button(page,"حفظ الخطوة");
test("only explicit financial goals require income and zero is valid",async({page})=>{
  await open(page);
  await goal(page);
  await expect(income(page)).toHaveCount(0);
  await money(page).tap({timeout:2500});
  await expect(page.locator(".money")).toContainText("على هذا الجهاز");
  await save(page).tap();
  await expect(income(page)).toBeFocused();
  await expect(page.locator(".money [role=alert]")).toBeVisible();
  await income(page).fill("٠");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await expect(page.locator(".step-card")).toContainText("SYP");
});
test("search currency by name or code and reuse variable income offline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await goal(page);
  await money(page).tap();
  const search=field(page,"بحث بالاسم أو الرمز");
  await search.fill("يورو",{timeout:2500});
  const currency=field(page,"العملة الأساسية");
  await expect(currency.locator("option")).toContainText(["EUR"]);
  await search.fill("kwd");
  await currency.selectOption("KWD");
  await field(page,"نوع الدخل").selectOption("variable");
  await income(page).fill("١٢٣٫٤٥٦");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await page.reload();
  await button(page,"إضافة").tap();
  await goal(page,"دراجة");
  await money(page).tap();
  await expect(currency).toHaveValue("KWD");
  await expect(income(page)).toHaveValue("123.456");
  await expect(field(page,"نوع الدخل")).toHaveValue("variable");
  await expect(page.getByText(/سعر الصرف/)).toHaveCount(0);
  await income(page).fill("500");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"إضافة").tap();
  await money(page).tap();
  await expect(income(page)).toHaveValue("500");
});
test("job search template and custom reading never require income",async({page})=>{
  await open(page);
  await button(page,"بحث عن عمل").tap({timeout:2500});
  await expect(page.locator("#goal")).toHaveValue("بحث عن عمل");
  await expect(income(page)).toHaveCount(0);
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"إضافة").tap();
  await goal(page,"قراءة الرواية");
  await expect(income(page)).toHaveCount(0);
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
});

async function first(page:Page){
  await open(page);
  await goal(page);
  await money(page).tap();
  await income(page).fill("900");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
}
test("base changes require a new amount and never relabel a previous goal",async({page})=>{
  await first(page);
  await button(page,"إضافة").tap();
  await goal(page,"رحلة");
  await money(page).tap();
  await field(page,"العملة الأساسية").selectOption("EUR");
  await expect(income(page)).toHaveValue("",{timeout:1500});
  await income(page).fill("100");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"اللغة والمظهر").tap();
  await page.getByRole("radio",{name:"English"}).check();
  await button(page,"Save preferences").tap();
  await page.reload();
  await expect(page.locator(".step-card").filter({hasText:"حاسوب"})).toContainText("SYP");
  await expect(page.locator(".step-card").filter({hasText:"رحلة"})).toContainText("EUR");
  await button(page,"Add").tap();
  await button(page,"Financial goal").tap();
  await expect(field(page,"Base currency")).toHaveValue("EUR");
  await expect(field(page,"Monthly income")).toHaveValue("100");
});
test("failed write is retryable and does not change shared income",async({page})=>{
  await first(page);
  await button(page,"إضافة").tap();
  await goal(page,"رحلة");
  await money(page).tap();
  await income(page).fill("99");
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(...args){
      IDBObjectStore.prototype.add=add;
      const result=add.apply(this,args);
      this.transaction.abort();
      return result;
    };
  });
  await save(page).tap();
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await expect(income(page)).toHaveValue("99");
  await save(page).tap();
  await expect(page.locator(".saved")).toBeVisible();
  await expect(page.locator(".step-card").filter({hasText:"رحلة"})).toHaveCount(1);
});
test("stale financial settings cannot overwrite another tab",async({page,context})=>{
  await open(page);
  await goal(page);
  await money(page).tap();
  await income(page).fill("80");
  const other=await context.newPage();
  await first(other);
  await save(page).tap();
  await expect(page.locator("form [role=alert]")).toContainText("نافذة أخرى");
  await expect(income(page)).toHaveValue("80");
  await page.reload();
  await button(page,"إضافة").tap();
  await money(page).tap();
  await expect(income(page)).toHaveValue("900");
});
for(const locale of ["ar-AE","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("device suggestion, validation, touch and zoom",async({page},info)=>{
      test.setTimeout(70000);
      const ar=locale==="ar-AE";
      await open(page,ar);
      await goal(page);
      await button(page,ar?"هدف مالي":"Financial goal").tap();
      const panel=page.locator(".money");
      const audit=async(name:string)=>{
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".money,.money-toggle")
          .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await panel.locator("input,select").all())await target.tap({trial:true,timeout:10000});
      };
      const currency=field(page,ar?"العملة الأساسية":"Base currency");
      const amount=field(page,ar?"الدخل الشهري":"Monthly income");
      const submit=button(page,ar?"حفظ الخطوة":"Save step");
      await expect(currency).toHaveValue(ar?"AED":"GBP");
      await audit("phone");
      const search=field(page,ar?"بحث بالاسم أو الرمز":"Search by name or code");
      await search.fill("qqqq");
      await submit.tap();
      await expect(currency).toBeFocused();
      await search.fill("Euro");
      await currency.selectOption("EUR");
      for(const bad of ["-5","1e3","0.00001","1,000"," "]){
        await amount.fill(bad);
        await submit.tap();
        await expect(panel.getByRole("alert")).toBeVisible();
      }
      await page.setViewportSize({width:320,height:520});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await amount.fill("40.75");
      await submit.tap();
      await expect(page.locator(".step-card")).toContainText("EUR");
    });
  });
}

test("editing updates defaults only after saving; a private goal retains its unit",async({page})=>{
  await first(page);
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await income(page).fill("345");
  await button(page,"إلغاء").tap();
  await button(page,"تعديل الخطوة").tap();
  await expect(income(page)).toHaveValue("900");
  await income(page).fill("432");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"إضافة").tap();
  await goal(page,"السفر");
  await money(page).tap();
  await expect(income(page)).toHaveValue("432");
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await save(page).tap();
  await button(page,"لوحتي").tap();
  await expect(page.locator("body")).not.toContainText("السفر");
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص 1").tap();
  await expect(page.locator(".private-shelf .step-card")).toContainText("SYP");
});

test("explicit device currency and Arabic symbol in English",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"language",{value:"en-GB-u-cu-eur"}));
  await open(page,false);
  await button(page,"Financial goal").tap();
  const currency=field(page,"Base currency");
  await expect(currency).toHaveValue("EUR");
  await field(page,"Search by name or code").fill("د.إ");
  await expect(currency.locator('option[value="AED"]')).toHaveCount(1);
});
test("regionless locale requires an explicit choice before income",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"language",{value:"ar"}));
  await open(page);
  await money(page).tap();
  await expect(income(page)).toBeDisabled();
  await field(page,"العملة الأساسية").selectOption("AED");
  await expect(income(page)).toBeEnabled();
});
test("two tabs may save separate goals using identical settings",async({page,context})=>{
  await first(page);
  const other=await context.newPage();
  await open(other);
  for(const p of [page,other]){
    await button(p,"إضافة").tap();
    await goal(p,p===page?"سيارة":"رحلة");
    await money(p).tap();
    await expect(income(p)).toHaveValue("900");
  }
  for(const p of [page,other]){
    await save(p).tap();
    await expect(p.locator(".saved")).toBeVisible();
  }
  await expect(other.locator(".step-card")).toHaveCount(3);
});
