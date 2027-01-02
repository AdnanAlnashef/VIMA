import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
const area=(p:Page)=>p.locator(".scenarios");
async function setup(p:Page,{ar=true,near="2031-11-15",income="800",mode=""}:{ar?:boolean;near?:string;income?:string;mode?:string}={}){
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
    if(high && mode==="fx"){
      await field(p,"عملة الهدف").selectOption("EUR");
      await field(p,"سعر الصرف").fill("2");
      await field(p,"تاريخ السعر").fill("2031-05-31");
    }
    if(high && mode==="private")await p.getByRole("switch",{name:"حفظ كخاص"}).tap();
    if(high && mode==="saved")await field(p,"مجموع ما ادّخرته لاحقًا").fill("100");
    await field(p,ar?"تكلفة الهدف":"Goal cost").fill(high?"500":"850");
    await field(p,ar?"الأولوية":"Priority").selectOption(high?"high":"low");
    await field(p,ar?"أجل التمويل (اختياري)":"Funding deadline (optional)").fill(high?"2031-11-15":near);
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

const preview=(p:Page,ar=true)=>button(p,ar?"معاينة بدائل سدّ الفجوة":"Preview ways to close the gap").tap({timeout:2500});
const extension=(p:Page,ar=true)=>field(p,ar?"الأجل المقترح":"Proposed deadline");
test("AC-065 seven payments leave 50, closing the preview discards the change",async({page,context})=>{
  await setup(page);
  await button(page,"تسجيل قبض").tap();
  await field(page,"المبلغ المقبوض").fill("800");
  await button(page,"تأكيد القبض").tap();
  await expect(page.locator(".receipt-row")).toHaveCount(1);
  await context.setOffline(true);
  await show(page);await preview(page);
  await extension(page).fill("2031-12-15");
  const later=area(page).locator(".later");
  await expect(later).toContainText("الدفعات · ٧");
  await expect(later).toContainText("المتاح · ١٬٤٠٠ SYP");
  await expect(later).toContainText("الفائض · ٥٠ SYP");
  await button(page,"التراجع عن المعاينة").tap();
  await expect(area(page)).toHaveCount(0);
  await page.reload();await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(page.locator(".funding-gap")).toContainText("الفجوة · ١٥٠ SYP");
  await expect(page.locator(".receipt-row")).toHaveCount(1);
  await expect(page.locator(".receipts")).toContainText("المقبوض هذا الشهر · ٨٠٠ SYP");
  await preview(page);await expect(extension(page)).toHaveValue("");
});

const cost=(p:Page,ar=true)=>field(p,ar?"التكلفة المقترحة · Bike":"Proposed cost · Bike");
const raise=(p:Page,ar=true)=>field(p,ar?"الزيادة في كل دفعة":"Increase per payment");
test("AC-065 reducing one cost closes the gap on six payments without extending",async({page})=>{
  await setup(page);await show(page);await preview(page);
  await extension(page).fill("2031-12-15");
  await cost(page).fill("٧٠٠",{timeout:2000});
  const lower=area(page).locator(".lower-cost");
  await expect(lower).toContainText("الدفعات · ٦");
  await expect(lower).toContainText("المطلوب · ١٬٢٠٠ SYP");
  await expect(lower).toContainText("أُغلقت الفجوة");
  await expect(area(page).locator(".later")).toContainText("الفائض · ٥٠ SYP");
  await cost(page).fill("900");
  await expect(lower.getByRole("alert")).toBeVisible();
  await expect(lower.locator(".scenario-result")).toHaveCount(0);
  await cost(page).fill("800");
  await expect(lower).toContainText("المتبقية · ١٠٠ SYP");
  await button(page,"التراجع عن المعاينة").tap();
  await expect(page.locator(".funding-gap")).toContainText("المطلوب · ١٬٣٥٠ SYP");
});
test("preview only counts the increase after its start and never records it",async({page})=>{
  await setup(page);await show(page);await preview(page);
  await raise(page).fill("25",{timeout:2000});
  const more=area(page).locator(".more-income");
  await expect(more).toContainText("أُغلقت الفجوة");
  await field(page,"بداية الزيادة المفترضة").fill("2031-06-16");
  await expect(more).toContainText("المتبقية · ٢٥ SYP");
  await expect(more).toContainText("الدفعات المشمولة بالزيادة · ٥",{timeout:1500});
  await expect(more).toContainText("المتاح · ١٬٣٢٥ SYP");
  await raise(page).fill("30");
  await expect(more).toContainText("أُغلقت الفجوة");
  await field(page,"بداية الزيادة المفترضة").fill("2031-11-16");
  await expect(more).toContainText("لا توجد دفعات");
  await expect(page.locator(".receipts")).toContainText("المقبوض هذا الشهر · ٠ SYP");
  await expect(page.locator(".income-change")).toHaveCount(0);
});

test("approved plan and receipts are byte-for-byte unchanged after trying all three alternatives",async({page,context})=>{
  await setup(page);
  await button(page,"مقارنة خطتي الأولوية والمواعيد").tap();
  await button(page,"اعتماد خطة الأولوية").tap();
  await expect(page.locator(".approved")).toHaveCount(1);
  await button(page,"تسجيل قبض").tap();
  await field(page,"المبلغ المقبوض").fill("800");
  await button(page,"تأكيد القبض").tap();
  await expect(page.locator(".receipt-row")).toHaveCount(1);
  const snapshot=()=>page.evaluate(()=>new Promise<string>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>{resolve(JSON.stringify(read.result));db.result.close();};
    };
  }));
  const before=await snapshot();
  await context.setOffline(true);
  await show(page);await preview(page);
  await extension(page).fill("2031-12-15");
  await cost(page).fill("700");
  await raise(page).fill("100");
  await expect(area(page).locator(".more-income")).toContainText("الفائض · ٤٥٠ SYP");
  expect(await snapshot()).toBe(before);
  await button(page,"التراجع عن المعاينة").tap();
  await expect(button(page,"معاينة بدائل سدّ الفجوة")).toBeFocused();
  expect(await snapshot()).toBe(before);
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await button(page,"مقارنة خطتي الأولوية والمواعيد").tap();
  await expect(page.locator(".approved")).toContainText("الأولوية");
  expect(await snapshot()).toBe(before);
});
test("saved funds never transfer between goals and excessive cuts do not create funds",async({page})=>{
  await setup(page,{mode:"saved"});
  await show(page);await preview(page);
  await field(page,"التكلفة المقترحة · Laptop").fill("50");
  await expect(area(page).locator(".lower-cost")).toContainText("المطلوب · ٨٥٠ SYP");
  await cost(page).fill("700");
  await expect(area(page).locator(".lower-cost")).toContainText("الفائض · ٥٠٠ SYP");
});
test("cost in the native currency uses the original dated quote",async({page})=>{
  await setup(page,{mode:"fx"});
  await show(page);await preview(page);
  await field(page,"التكلفة المقترحة · Laptop").fill("175");
  await expect(area(page).locator(".lower-cost")).toContainText("أُغلقت الفجوة");
});
test("protection is funded before any extra can be saved",async({page})=>{
  await setup(page,{income:"500"});
  await show(page);await preview(page);
  await raise(page).fill("225");
  await expect(area(page).locator(".more-income")).toContainText("الفجوة المتبقية · ٦٠٠ SYP");
  await raise(page).fill("325");
  await expect(area(page).locator(".more-income")).toContainText("أُغلقت الفجوة");
});
test("changing deadline resets drafts, no payments and invalid inputs show no fake results",async({page})=>{
  await setup(page,{near:"2031-06-12"});
  await show(page);await preview(page);
  await expect(area(page).locator(".more-income")).toContainText("لا توجد دفعات");
  await extension(page).fill("2031-06-15");
  await expect(area(page).locator(".later")).toContainText("المتاح · ٢٠٠ SYP");
  await field(page,"حتى الأجل").selectOption("2031-11-15");
  await expect(area(page)).toHaveCount(0);
  await preview(page);
  await expect(extension(page)).toHaveValue("");
  for(const bad of ["0","-1","0.12345","1e2"]){
    await raise(page).fill(bad);
    await expect(area(page).locator(".more-income [role=alert]")).toBeVisible();
    await expect(area(page).locator(".more-income .scenario-result")).toHaveCount(0);
  }
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("alternatives and validation at phone size and large print",async({page},info)=>{
      test.setTimeout(75000);
      const ar=locale==="ar-SY";
      await setup(page,{ar});await show(page,ar);await preview(page,ar);
      const panel=area(page);
      for(const name of ["options","error","zoom"]){
        const bad=name==="error";
        await extension(page,ar).fill(bad?"2031-11-15":"2031-12-15");
        await cost(page,ar).fill(bad?"850":"700");
        await raise(page,ar).fill(bad?"-1":"25");
        await expect(panel.getByRole("alert")).toHaveCount(bad?3:0);
        if(name==="zoom"){
          await page.setViewportSize({width:320,height:740});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".gap-options").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("button,input").all())await item.tap({trial:true,timeout:6000});
      }
    });
  });
}

test("private alternatives are scoped to the explicitly combined view",async({page})=>{
  await setup(page,{mode:"private"});
  await show(page);
  await expect(page.locator(".gap-options")).toHaveCount(0);
  await button(page,"لوحتي").tap();await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  const shelf=page.locator(".private-shelf");
  await shelf.getByRole("button",{name:"ميزانية الشهر"}).tap();
  await shelf.getByRole("button",{name:"فجوة التمويل لجميع الأهداف بما فيها الخاصة"}).tap();
  await shelf.getByRole("button",{name:"معاينة بدائل سدّ الفجوة"}).tap();
  await shelf.getByLabel("التكلفة المقترحة · Laptop").fill("350");
  await expect(shelf.locator(".lower-cost")).toContainText("أُغلقت الفجوة");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toContainText("Laptop");
});
