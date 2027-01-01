import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
const area=(p:Page)=>p.locator(".funding-gap");
async function setup(p:Page,ar=true,near="2031-11-15",far="2031-11-15",cost="850",income="800",mode=""){
  await p.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await p.goto("http://localhost:4186/VIMA/");
  await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  for(const high of [false,true]){
    if(high)await button(p,ar?"إضافة":"Add").tap();
    await p.locator("#goal").fill(high?"Laptop":"Bike");
    await p.locator("#action").fill("Compare");
    await button(p,ar?"هدف مالي":"Financial goal").tap();
    await field(p,ar?"الدخل الشهري":"Monthly income").fill(income);
    await button(p,ar?"تمويل الهدف":"Goal funding").tap();
    if(high && mode==="fx")await field(p,"عملة الهدف").selectOption("EUR");
    if(high && mode==="private")await p.getByRole("switch",{name:"حفظ كخاص"}).tap();
    if(high && mode==="saved")await field(p,"مجموع ما ادّخرته لاحقًا").fill("100");
    await field(p,ar?"تكلفة الهدف":"Goal cost").fill(high?"500":cost);
    await field(p,ar?"الأولوية":"Priority").selectOption(high?"high":"low");
    await field(p,ar?"أجل التمويل (اختياري)":"Funding deadline (optional)").fill(high?far:near);
    await button(p,ar?"حفظ الخطوة":"Save step").tap();
    await expect(p.locator(".saved")).toBeVisible();
  }
  await button(p,ar?"ميزانية الشهر":"Monthly budget").tap();
  if(income!=="0")await field(p,ar?"يوم القبض ١":"Payday 1").fill("15");
  await field(p,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
  await field(p,ar?"الالتزامات":"Commitments").fill("150");
  await field(p,ar?"الاحتياطي المحمي":"Protected reserve").fill("50");
  await button(p,ar?"حفظ الميزانية":"Save budget").tap();
  await expect(p.locator(".receipts")).toBeVisible();
}


const show=(p:Page,ar=true)=>button(p,ar?"فجوة التمويل":"Funding gap").tap({timeout:2500});
const start=(p:Page,ar=true)=>field(p,ar?"بداية الزيادة المفترضة":"Assumed increase start");
test("AC-064 six payments, five, then none, without changing the budget",async({page,context})=>{
  await setup(page);await context.setOffline(true);await show(page);
  await expect(area(page)).toContainText("المطلوب · ١٬٣٥٠ SYP");
  await expect(area(page)).toContainText("المتاح المتوقع · ١٬٢٠٠ SYP");
  await expect(area(page)).toContainText("الفجوة · ١٥٠ SYP");
  await expect(area(page)).toContainText("لكل دفعة · ٢٥ SYP");
  await start(page).fill("2031-06-16");
  await expect(area(page)).toContainText("لكل دفعة · ٣٠ SYP");
  await start(page).fill("2031-11-16");
  await expect(area(page)).toContainText("تعذّر التوزيع");
  await expect(area(page)).not.toContainText(/NaN|Infinity/);
  await page.reload();await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(area(page)).toContainText("لكل دفعة · ٢٥ SYP");
  await expect(page.locator(".receipts")).toContainText("المقبوض هذا الشهر · ٠ SYP");
});

test("separate deadlines, opening savings, day boundaries and rounding",async({page})=>{
  await setup(page,true,"2031-10-14","2031-11-15","850","800","saved");await show(page);
  await expect(area(page)).toContainText("المطلوب · ٨٥٠ SYP");
  await expect(area(page)).toContainText("المتاح المتوقع · ٨٠٠ SYP");
  await expect(area(page)).toContainText("لكل دفعة · ١٢٫٥ SYP");
  await field(page,"حتى الأجل").selectOption("2031-11-15");
  await expect(area(page)).toContainText("المطلوب · ١٬٢٥٠ SYP");
  await expect(area(page)).toContainText("لكل دفعة · ٨٫٣٣٣٤ SYP");
  await start(page).fill("2031-11-15");
  await expect(area(page)).toContainText("لكل دفعة · ٥٠ SYP");
  await button(page,"العودة إلى اليوم").tap();
  await expect(start(page)).toHaveValue("2031-06-01");
});
test("income below protected spending shows gross increase and net gap separately",async({page})=>{
  await setup(page,true,"2031-11-15","2031-11-15","850","500");await show(page);
  await expect(area(page)).toContainText("الفجوة · ١٬٣٥٠ SYP");
  await expect(area(page)).toContainText("لكل دفعة · ٣٢٥ SYP");
  await expect(area(page)).toContainText("الصافية لسد الفجوة · ٢٢٥ SYP");
});
test("zero income never invents a payday",async({page})=>{
  await setup(page,true,"2031-11-15","2031-11-15","850","0");await show(page);
  await expect(area(page)).toContainText("تعذّر التوزيع");
  await expect(area(page)).toContainText("الدفعات المشمولة · ٠");
});
test("no invented deadlines or gaps for goals without dates",async({page})=>{
  await setup(page,true,"","");
  await expect(button(page,"فجوة التمويل")).toHaveCount(0);
});
test("covered beyond six months, no assumed increase and no duplicate budget",async({page})=>{
  await setup(page,true,"2031-12-15","2031-12-15");await show(page);
  await expect(area(page)).toContainText("المتاح المتوقع · ١٬٤٠٠ SYP");
  await expect(area(page)).toContainText("الفجوة · ٠ SYP");
  await expect(start(page)).toHaveCount(0);
});
test("changed income and split paydays with one elapsed do not count it again",async({page})=>{
  await setup(page,true,"2031-06-20","2031-06-20");
  await button(page,"تعديل الميزانية").tap();
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("5");
  await field(page,"قيمة الدفعة ١").fill("100");
  await field(page,"قيمة الدفعة ٢").fill("700");
  await button(page,"حفظ الميزانية").tap();
  await expect(page.locator(".receipts")).toBeVisible();
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("960");
  await field(page,"تاريخ السريان").fill("2031-06-10");
  await button(page,"حفظ التغيير").tap();
  await expect(page.locator(".forecast")).toBeVisible();
  await page.clock.setFixedTime(new Date("2031-06-10T07:00:00+03:00"));
  await page.reload();await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(area(page)).toContainText("المتاح المتوقع · ١٢٠ SYP");
  await expect(area(page)).toContainText("الدفعات المشمولة · ١");
  await expect(area(page)).toContainText("لكل دفعة · ١٬٢٣٠ SYP");
});
test("missing exchange blocks the total",async({page})=>{
  await setup(page,true,"2031-11-15","2031-11-15","850","800","fx");await show(page);
  await expect(area(page).getByRole("alert")).toContainText("سعر الصرف");
  await expect(area(page).locator("strong")).not.toContainText("الفجوة ·");
  await expect(start(page)).toHaveCount(0);
});
test("private goals only appear in the explicitly combined view",async({page})=>{
  await setup(page,true,"2031-11-15","2031-11-15","850","800","private");await show(page);
  await expect(area(page)).toContainText("المطلوب · ٨٥٠ SYP");
  await expect(area(page)).not.toContainText("Laptop");
  await button(page,"لوحتي").tap();await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  const shelf=page.locator(".private-shelf");
  await shelf.getByRole("button",{name:"ميزانية الشهر"}).tap();
  await shelf.getByRole("button",{name:"فجوة التمويل لجميع الأهداف بما فيها الخاصة"}).tap();
  await expect(shelf.locator(".funding-gap")).toContainText("المطلوب · ١٬٣٥٠ SYP");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("gap and invalid date at phone size and large print",async({page},info)=>{
      test.setTimeout(70000);
      const ar=locale==="ar-SY";
      await setup(page,ar,"2031-10-15","2031-11-15");await show(page,ar);
      const due=field(page,ar?"حتى الأجل":"Through deadline");
      await due.selectOption("2031-11-15");
      await expect(button(page,ar?"ربط هدف زيادة الدخل":"Link income goal")).toBeDisabled();
      await field(page,ar?"الهدف المالي المعني":"Financial goal to support").selectOption({label:"Laptop"});
      const panel=area(page);
      for(const name of ["later","error","zoom"]){
        if(name==="later"){
          await start(page,ar).fill("2031-07-15");
          await expect(panel).toContainText(ar?"لكل دفعة · ٣٠ SYP":"Extra needed per payment · 30 GBP");
          await panel.locator("summary").tap();
        }
        if(name==="error"){
          await start(page,ar).fill("2031-05-31");
          await expect(panel.getByRole("alert")).toBeVisible();
        }
        if(name==="zoom"){
          await page.setViewportSize({width:320,height:740});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
          await start(page,ar).fill("");
          await expect(panel.getByRole("alert")).toBeVisible();
          await button(page,ar?"العودة إلى اليوم":"Reset to today").tap();
        }
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".gap-tool").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("button,input,select,summary").all())await item.tap({trial:true,timeout:6000});
      }
    });
  });
}

test("later coverage cannot promise earlier deadlines",async({page})=>{
  await setup(page,true,"2031-06-14","2031-12-15");await show(page);
  await expect(area(page)).toContainText("تعذّر التوزيع");
  await field(page,"حتى الأجل").selectOption("2031-12-15");
  await expect(area(page)).toContainText("الفجوة · ٠ SYP");
  await expect(area(page)).toContainText("الآجال السابقة",{timeout:1500});
});
test("no remaining payments after an elapsed deadline",async({page})=>{
  await setup(page);
  await page.clock.setFixedTime(new Date("2031-12-01T07:00:00+03:00"));
  await page.reload();await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(area(page)).toContainText("تعذّر التوزيع");
  await expect(area(page)).toContainText("المتاح المتوقع · ٠ SYP");
});
