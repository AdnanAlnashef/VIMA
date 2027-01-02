import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const area=(page:Page)=>page.locator("section.reading-deadlines");
const dates=(page:Page)=>area(page).locator(".book-deadline input");
async function open(page:Page,ar=true,count=2){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"قراءة كتب":"Read books").tap();
  await field(page,ar?"عدد الكتب":"Number of books").fill(String(count));
  await field(page,ar?"نهاية القراءة":"Reading ends").fill("2031-07-06");
  await button(page,ar?"اختيار العناوين":"Choose titles").tap();
  await field(page,"كليلة ودمنة").check();
  await field(page,"Little Women").check();
  await button(page,ar?"حفظ هدف القراءة":"Save reading goal").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await page.locator(".entries .entry").first().tap();
}
async function plan(page:Page,ar=true){
  await button(page,ar?"مواعيد الكتب":"Book deadlines").tap({timeout:4000});
}
test("equal preview, rejection, edited approval and independent completion offline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await plan(page);
  await button(page,"اقتراح المواعيد").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-15");
  await expect(dates(page).last()).toHaveValue("2031-07-06");
  await expect(area(page)).toContainText("بالتساوي");
  await button(page,"إلغاء الاقتراح").tap();
  await page.reload();
  await button(page,"التقويم").tap();
  await page.locator(".entry").first().tap();
  await plan(page);
  await expect(area(page).locator(".approved-date")).toHaveCount(0);
  await button(page,"اقتراح المواعيد").tap();
  await dates(page).first().fill("2031-06-08");
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("status")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-15T07:00:00+03:00"));
  await page.reload();
  await button(page,"التقويم").tap();
  await expect(page.locator(".step-card").first()).toContainText("Little Women");
  await expect(page.locator(".step-card").first()).toContainText("كتب منتهية · 0 من 2");
});
test("manual dates reject reversed deadlines and store open slots",async({page})=>{
  await open(page,true,3);
  await plan(page);
  await button(page,"تحديد المواعيد يدويًا").tap();
  await expect(dates(page)).toHaveCount(3);
  for(const [i,d] of ["2031-06-15","2031-06-08","2031-07-06"].entries())await dates(page).nth(i).fill(d);
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("alert")).toBeVisible();
  await dates(page).first().fill("2031-06-01");
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).locator(".approved-date")).toHaveCount(3);
});
test("remaining pages and hourly pace refine the equal split",async({page})=>{
  await open(page);
  await button(page,"بدء كليلة ودمنة").tap();
  await field(page,"عدد صفحات الطبعة").fill("100");
  await field(page,"آخر صفحة أتممتها").fill("60");
  await button(page,"حفظ البداية").tap();
  await expect(page.getByRole("meter")).toBeVisible();
  await plan(page);
  await field(page,"صفحات في الساعة").fill("٤٠");
  await button(page,"اقتراح المواعيد").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-08");
  await expect(area(page)).toContainText("40 صفحة");
  await expect(area(page)).toContainText("60 دقيقة");
  await expect(dates(page).last()).toHaveValue("2031-07-06");
});
test("approved shorter horizon persists and a rejected revision preserves dates",async({page})=>{
  await open(page);
  await plan(page);
  await field(page,"أجل الخطة").fill("2031-06-22");
  await button(page,"اقتراح المواعيد").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-08");
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("status")).toBeVisible();
  await button(page,"اقتراح المواعيد").tap();
  await dates(page).first().fill("2031-06-01");
  await button(page,"إلغاء الاقتراح").tap();
  await plan(page);
  await expect(field(page,"أجل الخطة")).toHaveValue("2031-06-22");
  await button(page,"تحديد المواعيد يدويًا").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-08");
});
test("reject outdated estimate after a baseline changes in a second tab",async({page,context})=>{
  await open(page);
  await plan(page);
  await field(page,"صفحات في الساعة").fill("40");
  await button(page,"اقتراح المواعيد").tap();
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"لوحتي").tap();
  await other.locator(".entry").first().tap();
  await button(other,"بدء كليلة ودمنة").tap();
  await field(other,"آخر صفحة أتممتها").fill("160");
  await button(other,"حفظ البداية").tap();
  await expect(other.getByRole("meter")).toBeVisible();
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("alert")).toContainText("تغيّرت");
  await button(page,"تعديل التقدير").tap();
  await button(page,"اقتراح المواعيد").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-08");
});
test("shortfall, invalid pace, too few sessions and atomic retry",async({page})=>{
  await open(page);
  await button(page,"بدء كليلة ودمنة").tap();
  await field(page,"آخر صفحة أتممتها").fill("0");
  await button(page,"حفظ البداية").tap();
  await expect(page.getByRole("meter")).toBeVisible();
  await plan(page);
  await field(page,"صفحات في الساعة").fill("-1");
  await button(page,"اقتراح المواعيد").tap();
  await expect(area(page).getByRole("alert")).toContainText("وتيرة");
  await field(page,"صفحات في الساعة").fill("10");
  await field(page,"أجل الخطة").fill("2031-06-05");
  await button(page,"اقتراح المواعيد").tap();
  await expect(area(page).getByRole("alert")).toContainText("أقل");
  await field(page,"أجل الخطة").fill("2031-07-06");
  await button(page,"اقتراح المواعيد").tap();
  await expect(area(page)).toContainText("لا يكفي");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await expect(dates(page).first()).toHaveValue("2031-06-29");
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("status")).toBeVisible();
});
test("Android projection changes only after approval and uses the weekday duration",async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(s:string)=>{localStorage.setItem("projection",s);return true;}
  }}));
  await open(page);
  await button(page,"تعديل الخطوة").tap();
  await button(page,"الثلاثاء").tap();
  await button(page,"تخصيص الثلاثاء").tap();
  await field(page,"دقائق الثلاثاء").fill("60");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.locator(".entry").first().tap();
  await button(page,"بدء كليلة ودمنة").tap();
  await field(page,"آخر صفحة أتممتها").fill("140");
  await button(page,"حفظ البداية").tap();
  await expect(page.getByRole("meter")).toBeVisible();
  await plan(page);
  await field(page,"صفحات في الساعة").fill("40");
  await button(page,"اقتراح المواعيد").tap();
  await expect(dates(page).first()).toHaveValue("2031-06-03");
  const bodies=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("projection")!).items.slice(0,3).map((s:{body:string})=>s.body));
  expect(await bodies()).toEqual(["كليلة ودمنة · 30 دقيقة","كليلة ودمنة · 60 دقيقة","كليلة ودمنة · 30 دقيقة"]);
  await button(page,"اعتماد المواعيد").tap();
  await expect.poll(bodies).toEqual(["كليلة ودمنة · 30 دقيقة","كليلة ودمنة · 60 دقيقة","Little Women · 30 دقيقة"]);
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("deadline controls, preview and errors at large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=area(page);
      await open(page,ar);
      await plan(page,ar);
      const audit=async(name:string)=>{
        expect(await form.locator("fieldset").evaluate(el=>el.clientWidth/el.closest("section")!.clientWidth)).toBeGreaterThan(.8);
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("section.reading-deadlines").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input").all())await target.tap({trial:true,timeout:10000});
      };
      await audit("phone");
      await button(page,ar?"اقتراح المواعيد":"Suggest dates").tap();
      await audit("preview");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await dates(page).first().fill("2031-07-06");
      await button(page,ar?"اعتماد المواعيد":"Approve dates").tap();
      await expect(form.getByRole("alert")).toBeVisible();
      await audit("zoom");
    });
  });
}

test("replanning retains elapsed dates and their original session titles",async({page})=>{
  await open(page,true,3);
  await plan(page);
  await button(page,"اقتراح المواعيد").tap();
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("status")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-29T07:00:00+03:00"));
  await page.reload();
  await button(page,"التقويم").tap();
  await page.locator(".entry").first().tap();
  await plan(page);
  await button(page,"تحديد المواعيد يدويًا").tap();
  await expect(dates(page)).toHaveCount(1);
  await dates(page).first().fill("2031-06-30");
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).locator(".approved-date")).toHaveCount(3);
  await button(page,"إغلاق").tap();
  await button(page,"الأسبوع السابق").tap();
  await expect(page.locator(".step-card").first()).toContainText("Little Women");
});
test("changing the book count cannot rename completed sessions",async({page})=>{
  await open(page);
  await plan(page);
  await button(page,"اقتراح المواعيد").tap();
  await button(page,"اعتماد المواعيد").tap();
  await expect(area(page).getByRole("status")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-22T19:00:00+03:00"));
  await page.reload();
  await button(page,"التقويم").tap();
  const card=page.locator(".step-card").first();
  await expect(card).toContainText("Little Women");
  await card.getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(card.locator(".finished")).toBeVisible();
  await card.locator(".entry").tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"عدد الكتب").fill("4");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(card).toContainText("Little Women");
});