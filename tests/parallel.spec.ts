import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
const area=(p:Page)=>p.locator(".plan-comparison");
async function setup(p:Page,ar=true,near="2031-10-15",far="2031-11-15",tie=false){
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
    await field(p,ar?"تكلفة الهدف":"Goal cost").fill(high?"500":"850");
    await field(p,ar?"الأولوية":"Priority").selectOption(high || tie?"high":"low");
    await field(p,ar?"أجل التمويل (اختياري)":"Funding deadline (optional)").fill(high?far:near);
    await button(p,ar?"حفظ الخطوة":"Save step").tap();
    await expect(p.locator(".saved")).toBeVisible();
  }
  await button(p,ar?"ميزانية الشهر":"Monthly budget").tap();
  await field(p,ar?"يوم القبض 1":"Payday 1").fill("15");
  await field(p,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
  await field(p,ar?"الالتزامات":"Commitments").fill("150");
  await field(p,ar?"الاحتياطي المحمي":"Protected reserve").fill("50");
  await button(p,ar?"حفظ الميزانية":"Save budget").tap();
  await expect(p.locator(".receipts")).toBeVisible();
}

const show=(p:Page,ar=true)=>button(p,ar?"مقارنة خطتي الأولوية والمواعيد":"Compare priority and deadlines").tap({timeout:2500});
test("AC-062 both timelines, independent deadline deficits and conserved totals",async({page})=>{
  await setup(page);await show(page);
  const first=area(page).locator(".sequential");
  const second=area(page).locator(".parallel");
  await expect(second).toContainText(["30 SYP","170 SYP"]);
  for(let i=0;i<4;i++)await button(page,"الدفعة التالية").tap();
  await expect(first.last()).toContainText("المتبقي · 350 SYP");
  await expect(second.last()).toContainText("اكتمل المبلغ");
  await button(page,"الدفعة التالية").tap();
  await expect(first.last()).toContainText("عند الأجل · 350 SYP");
  await expect(first.last()).toContainText("المتبقي · 150 SYP");
  await expect(second.first()).toContainText("عند الأجل · 150 SYP");
  await expect(second.last()).toContainText("الرصيد · 850 SYP");
  await expect(area(page).locator(".allocated")).toContainText(["1,200 SYP","1,200 SYP"]);
});

const limit=(p:Page)=>field(p,"حصة الهدف الأقرب من كل دفعة");
const approved=(p:Page)=>area(p).locator(".approved");
test("AC-063 change preview, commit only on explicit choice, restore and undo offline",async({page,context})=>{
  await setup(page);await show(page);
  await context.setOffline(true);
  await expect(area(page)).toContainText("الموعد الأقرب",{timeout:1800});
  await expect(area(page)).toContainText("الدفعة 3");
  await expect(approved(page)).toHaveCount(0);
  await limit(page).fill("150");
  await expect(area(page).locator(".parallel").last()).toContainText("عند الأجل · 100 SYP");
  await show(page);await show(page);
  await expect(approved(page)).toHaveCount(0);
  await expect(limit(page)).toHaveValue("");
  await limit(page).fill("١٥٠");
  await button(page,"اعتماد خطة المواعيد").tap();
  await expect(approved(page)).toContainText("المواعيد");
  await page.reload();
  await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(limit(page)).toHaveValue("150");
  await limit(page).fill("500");
  await expect(area(page).getByRole("alert")).toBeVisible();
  await expect(button(page,"اعتماد خطة المواعيد")).toBeDisabled();
  await button(page,"إلغاء التعديل").tap();
  await expect(limit(page)).toHaveValue("150");
  await button(page,"إلغاء الاعتماد").tap();
  await expect(approved(page)).toHaveCount(0);
});
test("ties and no deadlines leave selection open",async({page})=>{
  await setup(page,true,"","",true);await show(page);
  await expect(area(page)).toContainText("الاختيار لك",{timeout:1800});
  await expect(area(page).locator(".compare-goal").first()).not.toContainText("عند الأجل");
  await expect(approved(page)).toHaveCount(0);
  await button(page,"اعتماد خطة الأولوية").tap();
  await expect(approved(page)).toContainText("الأولوية");
});

test("save retries without changing previous choice, stale tabs cannot replace it",async({page,context})=>{
  await setup(page);await show(page);
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"ميزانية الشهر").tap();await show(other);
  await limit(other).fill("160");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"اعتماد خطة المواعيد").tap();
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await expect(approved(page)).toHaveCount(0);
  await button(page,"اعتماد خطة المواعيد").tap();
  await expect(approved(page)).toContainText("المواعيد");
  await button(other,"اعتماد خطة الأولوية").tap();
  await expect(area(other).getByRole("alert")).toContainText("تغيّرت");
  await other.reload();await button(other,"ميزانية الشهر").tap();await show(other);
  await expect(approved(other)).toContainText("المواعيد");
});
test("equal priorities and different deadlines never trigger a recommendation",async({page})=>{
  await setup(page,true,"2031-10-15","2031-11-15",true);await show(page);
  await expect(area(page)).toContainText("الاختيار لك");
  await expect(approved(page)).toHaveCount(0);
});
test("deadline just before payday and changed inputs require review",async({page})=>{
  await setup(page,true,"2031-10-14");
  await show(page);
  await expect(area(page).locator(".parallel").last()).toContainText("عند الأجل · 50 SYP");
  await button(page,"اعتماد خطة المواعيد").tap();
  await expect(approved(page)).toHaveCount(1);
  await button(page,"تعديل الميزانية").tap();
  await field(page,"المصاريف الأساسية").fill("500");
  await button(page,"حفظ الميزانية").tap();
  await show(page);
  await expect(approved(page)).toHaveCount(0);
  await expect(area(page)).toContainText("تغيّرت المدخلات");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("comparison, edit and validation at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await setup(page,ar);await show(page,ar);
      const panel=area(page);
      const value=field(page,ar?"حصة الهدف الأقرب من كل دفعة":"Nearest goal share per payment");
      for(let i=0;i<4;i++)await button(page,ar?"الدفعة التالية":"Next payment").tap();
      for(const name of ["fifth","invalid","zoom"]){
        if(name==="invalid"){
          await value.fill("-5");
          await expect(panel.getByRole("alert")).toBeVisible();
        }
        if(name==="zoom"){
          await value.fill("150");
          await page.setViewportSize({width:320,height:730});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".compare-plans").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("button:enabled,input,summary").all())await item.tap({trial:true,timeout:6000});
      }
    });
  });
}

test("equal deadlines leave the choice open",async({page})=>{
  await setup(page,true,"2031-10-15","2031-10-15");await show(page);
  await expect(area(page)).toContainText("الاختيار لك",{timeout:1500});
  await expect(approved(page)).toHaveCount(0);
});
test("approval stores no copied goal details",async({page})=>{
  await setup(page);await show(page);
  await button(page,"اعتماد خطة المواعيد").tap();
  await expect(approved(page)).toHaveCount(1);
  const saved=await page.evaluate(()=>new Promise<string>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>resolve(JSON.stringify(read.result.map(row=>row.finance?.budgets?.SYP?.decisions)));
    };
  }));
  expect(saved).toContain("deadlines");
  expect(saved).not.toContain("Laptop");
});
