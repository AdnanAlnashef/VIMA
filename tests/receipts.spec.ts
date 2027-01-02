import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const budget=(p:Page)=>p.locator(".budget");
const ledger=(p:Page)=>p.locator(".receipts");
async function open(p:Page,ar=true){
  await p.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await p.goto("http://localhost:4186/VIMA/");
  await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function setup(p:Page,ar=true,income="840"){
  await open(p,ar);
  await p.locator("#goal").fill("Bike");
  await p.locator("#action").fill("Budget");
  await button(p,ar?"هدف مالي":"Financial goal").tap();
  await field(p,ar?"الدخل الشهري":"Monthly income").fill(income);
  await button(p,ar?"حفظ الخطوة":"Save step").tap();
  await expect(p.locator(".saved")).toBeVisible();
  await button(p,ar?"ميزانية الشهر":"Monthly budget").tap();
  if(income!=="0")await field(p,ar?"يوم القبض ١":"Payday 1").fill("1");
  await field(p,ar?"المصاريف الأساسية":"Essential expenses").fill("400");
  await field(p,ar?"الالتزامات":"Commitments").fill("150");
  await field(p,ar?"الاحتياطي المحمي":"Protected reserve").fill("50");
  await button(p,ar?"حفظ الميزانية":"Save budget").tap();
  await expect(budget(p).locator("summary")).toBeVisible();
}

async function record(p:Page,value:string){
  await button(p,"تسجيل قبض").tap({timeout:2500});
  await field(p,"المبلغ المقبوض").fill(value);
  await button(p,"تأكيد القبض").tap();
  await expect(ledger(p).locator("form")).toHaveCount(0);
}
test("AC-060 only cash confirmed offline becomes available",async({page,context})=>{
  await setup(page);
  await expect(ledger(page)).toContainText("المقبوض هذا الشهر · ٠ SYP",{timeout:1800});
  await context.setOffline(true);
  await record(page,"٨٠٠");
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(ledger(page)).toContainText("المقبوض هذا الشهر · ٨٠٠ SYP");
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٢٠٠ SYP");
  await expect(ledger(page)).toContainText("المتاح من الدفعة · ٢٠٠ SYP");
  await expect(budget(page)).toContainText("المتاح لكل الأهداف · ٢٤٠ SYP");
});

test("protect once, correct, cancel and reverse only the selected receipt",async({page})=>{
  await setup(page);
  await record(page,"500");
  await record(page,"300");
  const rows=ledger(page).locator(".receipt-row");
  await expect(rows).toContainText(["المتاح من الدفعة · ٠ SYP","المتاح من الدفعة · ٢٠٠ SYP"],{timeout:2000});
  await rows.last().getByRole("button").tap();
  await field(page,"المبلغ المقبوض").fill("350.25");
  await button(page,"حفظ التصحيح").tap();
  await expect(rows.last()).toContainText("٢٥٠٫٢٥ SYP");
  await rows.last().getByRole("button").tap();
  await button(page,"حذف الدفعة").tap();
  await ledger(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("button").tap();
  await button(page,"حذف الدفعة").tap();
  await button(page,"تأكيد الحذف").tap();
  await expect(rows).toHaveCount(1);
  await expect(ledger(page)).toContainText("المقبوض هذا الشهر · ٥٠٠ SYP");
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٠ SYP");
});
test("same-day identical cash requires explicit confirmation",async({page})=>{
  await setup(page);
  await record(page,"800");
  await button(page,"تسجيل قبض").tap();
  await field(page,"المبلغ المقبوض").fill("٨٠٠٫٠٠");
  await button(page,"تأكيد القبض").tap();
  await expect(ledger(page).getByRole("alert")).toContainText("دفعة مماثلة",{timeout:1800});
  await button(page,"تسجيل دفعة أخرى").tap();
  await expect(ledger(page)).toContainText("المتاح الفعلي · ١٬٠٠٠ SYP");
});

test("new estimate and editing budget preserve cash, next month starts at zero",async({page})=>{
  await setup(page);
  await record(page,"800");
  await button(page,"تعديل الراتب").tap();
  await field(page,"الراتب الشهري الجديد").fill("950");
  await field(page,"تاريخ السريان").fill("2031-06-01");
  await button(page,"حفظ التغيير").tap();
  await expect(page.locator(".forecast")).toContainText("٣٥٠ SYP");
  await button(page,"تعديل الميزانية").tap();
  await button(page,"حفظ الميزانية").tap();
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٢٠٠ SYP");
  await page.clock.setFixedTime(new Date("2031-07-01T07:00:00+03:00"));
  await page.reload();
  await button(page,"ميزانية الشهر").tap();
  await expect(ledger(page)).toContainText("المقبوض هذا الشهر · ٠ SYP");
  await record(page,"650");
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٥٠ SYP");
  await ledger(page).locator("summary").tap();
  await expect(ledger(page).locator("details")).toContainText("٨٠٠ SYP");
});
test("failed write can retry and stale tab cannot double count",async({page,context})=>{
  await setup(page);
  const other=await context.newPage();
  await open(other);
  await button(other,"ميزانية الشهر").tap();
  for(const p of [page,other]){
    await button(p,"تسجيل قبض").tap();
    await field(p,"المبلغ المقبوض").fill("800");
  }
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();
      return request;
    };
  });

  await button(page,"تأكيد القبض").tap();
  await expect(ledger(page).getByRole("alert")).toContainText("تعذّر");
  await expect(field(page,"المبلغ المقبوض")).toHaveValue("800");
  await button(page,"تأكيد القبض").tap();
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٢٠٠ SYP");
  await button(other,"تأكيد القبض").tap();
  await expect(ledger(other).getByRole("alert")).toContainText("تغيّرت");
  await other.reload();
  await button(other,"ميزانية الشهر").tap();
  await expect(ledger(other).locator(".receipt-row")).toHaveCount(1);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("receipts, corrections and errors at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await setup(page,ar);
      const audit=async(name:string)=>{
        const area=page.locator(".receipts");
        await area.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".receipts").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await area.locator("input:enabled,button").all())await item.tap({trial:true,timeout:10000});
      };

      await button(page,ar?"تسجيل قبض":"Record receipt").tap();
      const submit=button(page,ar?"تأكيد القبض":"Confirm receipt");
      const input=field(page,ar?"المبلغ المقبوض":"Amount received");
      for(const bad of ["0","-1","1e3","0.12345",""]){
        await input.fill(bad);
        await submit.tap();
        await expect(input).toBeFocused();
        await expect(ledger(page).getByRole("alert")).toContainText(ar?"٤ منازل":"4 decimal",{timeout:1500});
      }
      await audit("error");
      await input.fill("800");
      await submit.tap();
      await expect(button(page,ar?"تسجيل قبض":"Record receipt")).toBeFocused();
      await audit("cash");
      await ledger(page).locator(".receipt-row button").tap();
      await button(page,ar?"حذف الدفعة":"Delete receipt").tap();
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await expect(input).toBeDisabled();
      await audit("zoom");
    });
  });
}

test("a receipt during zero income preserves the original split",async({page})=>{
  await setup(page);
  await button(page,"تعديل الميزانية").tap();
  await button(page,"إضافة موعد قبض").tap();
  await field(page,"يوم القبض ٢").fill("20");
  await field(page,"قيمة الدفعة ١").fill("340");
  await field(page,"قيمة الدفعة ٢").fill("500");
  await button(page,"حفظ الميزانية").tap();
  await expect(ledger(page)).toBeVisible();
  for(const value of ["0","840"]){
    await page.locator(".entry").first().tap();
    await button(page,"تعديل الخطوة").tap();
    await field(page,"الدخل الشهري").fill(value);
    await button(page,"حفظ التعديل").tap();
    await expect(page.locator(".saved")).toBeVisible();
    if(value==="0")await record(page,"800");
  }
  await budget(page).locator("summary").tap();
  await expect(budget(page)).toContainText("٢٠ يونيو ٢٠٣١ · ٥٠٠ SYP");
  await expect(ledger(page)).toContainText("المتاح الفعلي · ٢٠٠ SYP");
});
