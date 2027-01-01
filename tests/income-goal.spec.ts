import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
const area=(p:Page)=>p.locator(".job-offer");
async function setup(p:Page,{ar=true,near="2031-11-15",income="800",mode=""}:{ar?:boolean;near?:string;income?:string;mode?:string}={}){
  await p.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await p.goto("http://localhost:4186/VIMA/");
  await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  for(const high of [false,true]){
    if(high)await button(p,ar?"إضافة":"Add").tap();
    await p.locator("#goal").fill(high || mode==="same"?"Laptop":"Bike");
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


async function snapshot(p:Page){
  return p.evaluate(()=>new Promise<string>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>{resolve(JSON.stringify(read.result));db.result.close();};
    };
  }));
}
test("AC-066 decline creates no goal, reminder or payment",async({page})=>{
  await setup(page);
  const original=await snapshot(page);
  await show(page);
  await expect(area(page)).toContainText("البحث عن عمل",{timeout:2000});
  await expect(area(page)).toContainText("١٥٠ SYP");
  await button(page,"تجاهل اقتراح العمل").tap();
  await expect(button(page,"ربط هدف زيادة الدخل")).toHaveCount(0);
  expect(await snapshot(page)).toBe(original);
  await button(page,"إعادة عرض اقتراح العمل").tap();
  await expect(area(page)).toContainText("١٥٠ SYP");
  await page.reload();await button(page,"لوحتي").tap();
  await expect(page.locator(".income-goal")).toHaveCount(0);
  expect(await snapshot(page)).toBe(original);
});

const choose=(p:Page,ar=true)=>field(p,ar?"الهدف المالي المعني":"Financial goal to support");
const link=(p:Page,ar=true)=>button(p,ar?"ربط هدف زيادة الدخل":"Link income goal");
test("AC-066 acceptance is scoped, persists offline and writes only the supporting goal",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  const before=JSON.parse(await snapshot(page));
  await show(page);
  await expect(choose(page)).toHaveValue("",{timeout:1800});
  await expect(link(page)).toBeDisabled();
  await choose(page).selectOption({label:"Laptop"});
  await link(page).tap();
  await expect(area(page).getByRole("status")).toContainText("Laptop");
  await page.reload();await button(page,"لوحتي").tap();
  const goal=page.locator(".income-goal");
  await expect(goal).toHaveCount(1);
  await expect(goal).toContainText("زيادة الدخل");
  await expect(goal).toContainText("١٥٠ SYP");
  await expect(page.locator(".step-card").filter({has:goal})).toContainText("Laptop");
  const after=JSON.parse(await snapshot(page));
  const parent=after.find((r:{goal:string})=>r.goal==="Laptop");
  expect(parent.incomeGoal.parent).toBe(parent.id);
  expect(parent.incomeGoal.reason.due).toBe("2031-11-15");
  delete parent.incomeGoal;
  expect(after).toEqual(before);
  await button(page,"ميزانية الشهر").tap();await show(page);
  await expect(choose(page).locator("option",{hasText:"Laptop"})).toHaveCount(0);
  await expect(page.locator(".receipts")).toContainText("المقبوض هذا الشهر · ٠ SYP");
});

async function accept(p:Page){
  await choose(p).selectOption({label:"Laptop"});
  await link(p).tap();
  await expect(area(p).getByRole("status")).toContainText("Laptop");
}
test("cancel unlink then confirm returns to original data",async({page})=>{
  await setup(page);
  const original=await snapshot(page);
  await show(page);await accept(page);await button(page,"لوحتي").tap();
  const card=page.locator(".income-goal");
  await button(page,"فك ارتباط هدف زيادة الدخل").tap({timeout:1800});
  await card.getByRole("button",{name:"إلغاء",exact:true}).tap();
  await expect(card).toHaveCount(1);
  await button(page,"فك ارتباط هدف زيادة الدخل").tap();
  await button(page,"تأكيد فك الارتباط").tap();
  await expect(card).toHaveCount(0);
  expect(await snapshot(page)).toBe(original);
});
test("private aggregate and link stay off the public board",async({page})=>{
  await setup(page,{mode:"private"});await show(page);
  await expect(area(page)).toHaveCount(0);
  await button(page,"لوحتي").tap();await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  const shelf=page.locator(".private-shelf");
  await shelf.getByRole("button",{name:"ميزانية الشهر"}).tap();
  await shelf.getByRole("button",{name:"فجوة التمويل لجميع الأهداف بما فيها الخاصة"}).tap();
  await accept(page);
  await expect(shelf.locator(".income-goal")).toContainText("١٥٠ SYP");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toContainText("Laptop");
  await expect(page.locator(".income-goal")).toHaveCount(0);
});
test("failures retry once and a second window cannot create a duplicate",async({page,context})=>{
  await setup(page);await show(page);
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"ميزانية الشهر").tap();await show(other);
  for(const p of [page,other])await choose(p).selectOption({label:"Laptop"});
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();
      return request;
    };
  });
  await link(page).tap();
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await expect(link(page)).toBeEnabled();
  // Prevent refresh notifications so both tabs submit the same old view.
  for(const p of [page,other])await p.evaluate(()=>{BroadcastChannel.prototype.postMessage=()=>{};});
  await Promise.all([link(page).tap(),link(other).tap()]);
  for(const p of [page,other])await expect(area(p).locator("[role=status],[role=alert]")).toHaveCount(1);
  const results=await Promise.all([page,other].map(p=>area(p).locator("[role=status],[role=alert]").innerText()));
  expect(results.filter(text=>text.includes("تغيّرت"))).toHaveLength(1);
  expect(results.filter(text=>text.includes("Laptop"))).toHaveLength(1);
  await page.reload();await button(page,"لوحتي").tap();
  await expect(page.locator(".income-goal")).toHaveCount(1);
});
test("when income covers costs no job is offered",async({page})=>{
  await setup(page,{income:"1000"});await show(page);
  await expect(page.locator(".funding-gap")).toContainText("الفجوة · ٠ SYP");
  await expect(area(page)).toHaveCount(0);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("work suggestion, selection and link at phone size and large text",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await setup(page,{ar});await show(page,ar);
      const audit=async(selector:string,name:string)=>{
        const panel=page.locator(selector);
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("button:enabled,select").all())await item.tap({trial:true,timeout:6000});
      };
      await choose(page,ar).selectOption({label:"Laptop"});
      await audit(".job-offer","offer");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit(".job-offer","zoom");
      await link(page,ar).focus();await page.keyboard.press("Enter");
      await expect(area(page).getByRole("status")).toContainText("Laptop");
      await button(page,ar?"لوحتي":"My board").tap();
      await audit(".income-goal","linked");
    });
  });
}

test("unlink on the board clears the success notice immediately",async({page})=>{
  await setup(page);await button(page,"لوحتي").tap();
  if(!await page.locator(".receipts").isVisible())await button(page,"ميزانية الشهر").tap();
  await show(page);await accept(page);
  await button(page,"فك ارتباط هدف زيادة الدخل").tap();
  await button(page,"تأكيد فك الارتباط").tap();
  await expect(page.locator(".income-goal")).toHaveCount(0);
  await expect(area(page).getByRole("status")).toHaveCount(0,{timeout:1500});
  await expect(choose(page).locator("option",{hasText:"Laptop"})).toHaveCount(1);
});
test("duplicate titles can be distinguished by cost and identifier",async({page})=>{
  await setup(page,{mode:"same"});await show(page);
  const options=choose(page).locator("option",{hasText:"Laptop"});
  await expect(options).toContainText(["٨٥٠ SYP","٥٠٠ SYP"],{timeout:1600});
  await choose(page).selectOption({index:2});await link(page).tap();
  await expect(area(page).getByRole("status")).toContainText("Laptop");
  const rows=JSON.parse(await snapshot(page));
  expect(rows.find((r:{incomeGoal:unknown})=>r.incomeGoal).funding.cost).toBe("500");
});
