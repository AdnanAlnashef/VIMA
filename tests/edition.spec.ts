import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const area=(page:Page)=>page.locator("section.editions");
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"قراءة كتب":"Read books").tap();
  await button(page,ar?"اختيار العناوين":"Choose titles").tap();
  await field(page,"كليلة ودمنة").check();
  await field(page,"Little Women").check();
  await button(page,ar?"حفظ هدف القراءة":"Save reading goal").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await page.locator(".entries .entry").first().tap();
}
async function start(page:Page,ar=true){
  await area(page).getByRole("button",{name:ar?"بدء كليلة ودمنة":"Start كليلة ودمنة",exact:true}).tap({timeout:5000});
}
test("a completed baseline of 40 out of 200 counts no new pages and persists offline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await start(page);
  await expect(field(page,"عدد صفحات الطبعة")).toHaveValue("200");
  await field(page,"آخر صفحة أتممتها").fill("٤٠");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await expect(area(page)).toContainText("٢٠٪");
  await expect(area(page)).toContainText("صفحات جديدة في الفترة · ٠");
  await expect(button(page,"بدء Little Women")).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.locator(".step-card").first()).toContainText("٢٠٪");
  await page.locator(".entry").first().tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuemax","200");
  await expect(page.getByRole("dialog")).toContainText("كتب منتهية · ٠ من ٦");
});
test("reject overflow and allow correction without resetting other titles",async({page})=>{
  await open(page);
  await start(page);
  await field(page,"عدد صفحات الطبعة").fill("١٨٠");
  await field(page,"آخر صفحة أتممتها").fill("181");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("alert")).toContainText("تتجاوز");
  await field(page,"آخر صفحة أتممتها").fill("45");
  await button(page,"حفظ البداية").tap();
  await expect(area(page)).toContainText("٢٥٪");
  await button(page,"بدء Little Women").tap();
  await field(page,"آخر صفحة أتممتها").fill("0");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("meter")).toHaveCount(2);
  await button(page,"تصحيح بداية كليلة ودمنة").tap();
  await field(page,"عدد صفحات الطبعة").fill("225");
  await button(page,"حفظ البداية").tap();
  await expect(area(page)).toContainText("٢٠٪");
  await expect(area(page).getByRole("meter").last()).toHaveAttribute("aria-valuenow","0");
});
test("cancel, reject malformed numbers, and retry a failed write without losing the draft",async({page})=>{
  await open(page);
  await start(page);
  await field(page,"عدد صفحات الطبعة").fill("0");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("alert")).toContainText("أكبر من صفر");
  await field(page,"عدد صفحات الطبعة").fill("200");
  for(const value of ["","-1","1.5","2e1"]){
    await field(page,"آخر صفحة أتممتها").fill(value);
    await button(page,"حفظ البداية").tap();
    await expect(area(page).getByRole("alert")).toContainText("صفرًا");
  }
  await area(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await expect(area(page).getByRole("meter")).toHaveCount(0);
  await start(page);
  await field(page,"آخر صفحة أتممتها").fill("۲۰۰");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await expect(field(page,"آخر صفحة أتممتها")).toHaveValue("۲۰۰");
  await button(page,"حفظ البداية").tap();
  await expect(area(page)).toContainText("١٠٠٪");
  await expect(page.getByRole("dialog")).toContainText("كتب منتهية · ٠ من ٦");
});
test("editing the goal retains its edition and does not count sessions as pages",async({page})=>{
  await open(page);
  await start(page);
  await field(page,"آخر صفحة أتممتها").fill("55");
  await button(page,"حفظ البداية").tap();
  await expect(area(page)).toContainText("٢٧٫٥٪");
  await button(page,"تعديل الخطوة").tap();
  await field(page,"عدد الكتب").fill("8");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.locator(".step-card").first().getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(page.locator(".finished").first()).toBeVisible();
  await page.locator(".entry").first().tap();
  await expect(area(page)).toContainText("صفحات جديدة في الفترة · ٠");
  await expect(area(page)).toContainText("٢٧٫٥٪");
});
test("stale correction cannot replace an edition saved in another window",async({page,context})=>{
  await open(page);
  await start(page);
  const other=await context.newPage();
  await other.goto("http://localhost:4186/VIMA/");
  await other.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      const read=store.get(1);
      read.onsuccess=()=>{
        const row=read.result;
        row.reading.editions=[{title:"كليلة ودمنة",pages:300,baseline:60,position:60}];
        store.put(row);
      };
      tx.oncomplete=()=>resolve();
    };
  }));
  await field(page,"آخر صفحة أتممتها").fill("20");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("alert")).toContainText("تغيّرت");
  await page.reload();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","60");
});
test("private edition stays within the private shelf",async({page})=>{
  await open(page);
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await start(page);
  await field(page,"آخر صفحة أتممتها").fill("40");
  await button(page,"حفظ البداية").tap();
  await expect(area(page)).toContainText("٢٠٪");
  await button(page,"إغلاق").tap();
  await expect(area(page)).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("كليلة ودمنة");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("edition controls, errors and meter at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=area(page);
      await open(page,ar);
      await start(page,ar);
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("section.editions").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input").all())await target.tap({trial:true,timeout:10000});
      };
      const last=field(page,ar?"آخر صفحة أتممتها":"Last page completed");
      await last.fill("40");
      await audit("phone");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await last.fill("201");
      const save=button(page,ar?"حفظ البداية":"Save starting point");
      await save.tap();
      await expect(form.getByRole("alert")).toBeVisible();
      await audit("zoom");
      await last.fill("40");
      await save.tap();
      await expect(form.getByRole("meter")).toHaveAttribute("aria-valuenow","40");
      await audit("meter");
    });
  });
}
test("saving a different title in a second tab keeps the draft intact",async({page,context})=>{
  await open(page);
  await start(page);
  await field(page,"آخر صفحة أتممتها").fill("40");
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"لوحتي").tap();
  await other.locator(".entry").first().tap();
  await button(other,"بدء Little Women").tap();
  await field(other,"آخر صفحة أتممتها").fill("30");
  await button(other,"حفظ البداية").tap();
  await expect(area(other).getByRole("meter")).toBeVisible();
  await expect(area(page).getByRole("meter")).toHaveAttribute("aria-valuenow","30");
  await expect(field(page,"آخر صفحة أتممتها")).toHaveValue("40");
  await button(page,"حفظ البداية").tap();
  await expect(area(page).getByRole("meter")).toHaveCount(2);
});