import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
const preview=(p:Page)=>p.locator(".priority-preview");
async function setup(p:Page,ar=true,first="500",second="850",hidden=false,foreign=false){
  await p.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await p.goto("http://localhost:4186/VIMA/");
  await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  for(const high of [false,true]){
    if(high)await button(p,ar?"إضافة":"Add").tap();
    await p.locator("#goal").fill(high?"Laptop":"Bike");
    await p.locator("#action").fill("Compare");
    await button(p,ar?"هدف مالي":"Financial goal").tap();
    await field(p,ar?"الدخل الشهري":"Monthly income").fill("800");
    await button(p,ar?"تمويل الهدف":"Goal funding").tap();
    if(foreign && high)await field(p,"عملة الهدف").selectOption("EUR");
    await field(p,ar?"تكلفة الهدف":"Goal cost").fill(high?first:second);
    await field(p,ar?"الأولوية":"Priority").selectOption(high?"high":"low");
    if(high && hidden)await p.getByRole("switch",{name:"حفظ كخاص"}).tap();
    await button(p,ar?"حفظ الخطوة":"Save step").tap();
    await expect(p.locator(".saved")).toBeVisible();
  }
  await button(p,ar?"ميزانية الشهر":"Monthly budget").tap();
  await field(p,ar?"يوم القبض ١":"Payday 1").fill("15");
  await field(p,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
  await field(p,ar?"الالتزامات":"Commitments").fill("150");
  await field(p,ar?"الاحتياطي المحمي":"Protected reserve").fill("50");
  await button(p,ar?"حفظ الميزانية":"Save budget").tap();
  await expect(p.locator(".receipts")).toBeVisible();
}
const start=(p:Page,ar=true)=>button(p,ar?"التوزيع حسب الأولوية":"Allocate by priority").tap({timeout:2500});
const next=(p:Page)=>button(p,"الدفعة التالية").tap();
test("AC-061 priority takes precedence over creation order and spills within payment three",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await start(page);
  const goals=preview(page).locator("li");
  await expect(goals).toContainText(["Laptop","Bike"]);
  await next(page);await next(page);
  await expect(goals.first()).toContainText("اكتمل التمويل المتوقع");
  await expect(goals.last()).toContainText("من هذه الدفعة · ١٠٠ SYP");
  for(let i=0;i<3;i++)await next(page);
  await expect(goals.last()).toContainText("الرصيد المتوقع · ٧٠٠ SYP");
  await expect(goals.last()).toContainText("المتبقي · ١٥٠ SYP");
  await expect(page.locator(".receipts")).toContainText("المقبوض هذا الشهر · ٠ SYP");
});

test("opening savings, correction, surplus and reopening offline",async({page,context})=>{
  await setup(page,true,"500","50");
  await context.setOffline(true);
  await page.locator(".entry").filter({hasText:"Laptop"}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"مجموع ما ادّخرته لاحقًا").fill("450");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await start(page);
  await expect(preview(page).locator("li")).toContainText(["الرصيد المتوقع · ٥٠٠ SYP","الرصيد المتوقع · ٥٠ SYP"]);
  await expect(preview(page)).toContainText("فائض هذه الدفعة · ١٠٠ SYP");
  await next(page);
  await expect(preview(page)).toContainText("فائض هذه الدفعة · ٢٠٠ SYP");
  await button(page,"الدفعة السابقة").tap();
  await expect(preview(page)).toContainText("فائض هذه الدفعة · ١٠٠ SYP");
});
test("multiple paydays consume the monthly protection once and reset next month",async({page})=>{
  await setup(page);
  await button(page,"تعديل الميزانية").tap();
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("5");
  await field(page,"قيمة الدفعة ١").fill("300");
  await field(page,"قيمة الدفعة ٢").fill("500");
  await button(page,"حفظ الميزانية").tap();
  await start(page);
  await expect(preview(page)).toContainText("المتاح للتوزيع · ٠ SYP");
  await next(page);
  await expect(preview(page)).toContainText("المتاح للتوزيع · ٢٠٠ SYP");
  await next(page);
  await expect(preview(page)).toContainText("المتاح للتوزيع · ٠ SYP");
  await expect(preview(page).locator("li").first()).toContainText("الرصيد المتوقع · ٢٠٠ SYP");
});
test("mixed visibility keeps private names inside the private shelf",async({page})=>{
  await setup(page,true,"500","850",true);
  await start(page);
  await expect(preview(page)).not.toContainText("Laptop");
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  const shelf=page.locator(".private-shelf");
  await shelf.getByRole("button",{name:"ميزانية الشهر"}).tap();
  await shelf.getByRole("button",{name:"التوزيع حسب الأولوية"}).tap();
  await expect(shelf.locator(".priority-preview")).toHaveCount(0);
  await shelf.getByRole("button",{name:"عرض جميع الأهداف بما فيها الخاصة"}).tap({timeout:2000});
  await expect(shelf.locator(".priority-preview li")).toContainText(["Laptop","Bike"]);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("priority preview at phone and large text sizes",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar-SY";
      await setup(page,ar);
      await start(page,ar);
      const area=preview(page);
      const forward=button(page,ar?"الدفعة التالية":"Next payment");
      await forward.tap();await forward.tap();
      await expect(area.locator("li").last()).toContainText(ar?"١٠٠ SYP":"100 GBP");
      for(const name of ["third","zoom"]){
        if(name==="zoom"){
          await page.setViewportSize({width:320,height:720});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await area.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".priority-plan").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await area.locator("button").all())await item.tap({trial:true,timeout:6000});
      }
      await forward.focus();
      await page.keyboard.press("Enter");
      await expect(area.locator("li").last()).toContainText(ar?"الرصيد المتوقع · ٣٠٠ SYP":"Expected balance · 300 GBP");
    });
  });
}

test("a dated rate is required before assigning across currencies",async({page})=>{
  await setup(page,true,"80","850",false,true);
  const edit=async()=>{
    await page.locator(".entry").filter({hasText:"Laptop"}).first().tap();
    await button(page,"تعديل الخطوة").tap();
  };
  await start(page);
  await expect(page.locator(".priority-plan")).toContainText("سعر الصرف");
  await expect(preview(page)).toHaveCount(0);
  await edit();
  await field(page,"سعر الصرف").fill("5");
  await field(page,"تاريخ السعر").fill("2031-05-31");
  await button(page,"حفظ التعديل").tap();
  await expect(preview(page).locator("li").first()).toContainText("المتبقي · ٢٠٠ SYP");
  await next(page);
  await expect(preview(page).locator("li").first()).toContainText("اكتمل التمويل المتوقع");
});
test("equal priority uses oldest first, dated raise and a second source carry into the next goal",async({page})=>{
  await setup(page,true,"500","250");
  await page.locator(".entry").filter({hasText:"Laptop"}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"الأولوية").selectOption("low");
  await button(page,"حفظ التعديل").tap();
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("840");
  await field(page,"تاريخ السريان").fill("2031-06-01");
  await button(page,"حفظ التغيير").tap();
  await button(page,"إضافة مصدر دخل").tap();
  await field(page,"اسم المصدر").fill("ترجمة");
  await field(page,"الدخل الشهري الإضافي").fill("70");
  await field(page,"أول دفعة متوقعة").fill("2031-06-20");
  await button(page,"حفظ التغيير").tap();
  await start(page);
  const goals=preview(page).locator("li");
  await expect(goals).toContainText(["Bike","Laptop"]);
  await expect(goals.first()).toContainText("الرصيد المتوقع · ٢٤٠ SYP");
  await next(page);
  await expect(goals.first()).toContainText("من هذه الدفعة · ١٠ SYP");
  await expect(goals.last()).toContainText("من هذه الدفعة · ٦٠ SYP");
  await expect(preview(page)).toContainText("ترجمة");
});

test("recorded cash has an independent preview without changing expected payments",async({page})=>{
  await setup(page);
  await button(page,"تسجيل قبض").tap();
  await field(page,"المبلغ المقبوض").fill("750");
  await button(page,"تأكيد القبض").tap();
  await start(page);
  await button(page,"توزيع المقبوض هذا الشهر").tap({timeout:2000});
  await expect(preview(page)).toContainText("المتاح للتوزيع · ١٥٠ SYP");
  await expect(preview(page).locator("li").first()).toContainText("من هذه الدفعة · ١٥٠ SYP");
  await button(page,"توزيع الدفعات المتوقعة").tap();
  await expect(preview(page)).toContainText("المتاح للتوزيع · ٢٠٠ SYP");
});

test("opening one private dream does not disclose another until explicit consent",async({page})=>{
  await setup(page,true,"500","850",true);
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("Secret Camera");
  await page.locator("#action").fill("Review");
  await button(page,"هدف مالي").tap();
  await button(page,"تمويل الهدف").tap();
  await field(page,"تكلفة الهدف").fill("300");
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  const shelf=page.locator(".private-shelf");
  await shelf.getByRole("button",{name:"ميزانية الشهر"}).tap();
  await shelf.getByRole("button",{name:"التوزيع حسب الأولوية"}).tap();
  const visible=await shelf.innerText();
  expect(visible.includes("Laptop")!==visible.includes("Secret Camera")).toBe(true);
  await shelf.getByRole("button",{name:"عرض جميع الأهداف بما فيها الخاصة"}).tap();
  await expect(shelf.locator(".priority-preview li")).toContainText(["Laptop","Secret Camera","Bike"]);
});
test("zero forecast permits a separate real receipt",async({page})=>{
  await setup(page);
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("0");
  await field(page,"تاريخ السريان").fill("2031-06-01");
  await button(page,"حفظ التغيير").tap();
  await start(page);
  await expect(page.locator(".priority-plan")).toContainText("لا توجد دفعات");
  await button(page,"تسجيل قبض").tap();
  await field(page,"المبلغ المقبوض").fill("620");
  await button(page,"تأكيد القبض").tap();
  await button(page,"توزيع المقبوض هذا الشهر").tap();
  await expect(preview(page)).toContainText("المتاح للتوزيع · ٢٠ SYP");
});
