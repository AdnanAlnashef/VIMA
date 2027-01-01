import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

async function setup(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(async()=>{
    const date="2031-06-01";
    localStorage.setItem("vima.availability.v1",JSON.stringify([
      {id:"a",date,start:600,end:840,busy:false,weekly:false},
      {id:"b",date,start:660,end:720,busy:true,weekly:false}
    ]));
    await new Promise<void>((resolve,reject)=>{
      const db=indexedDB.open("vima");
      db.onsuccess=()=>{
        const tx=db.result.transaction("steps","readwrite");
        const store=tx.objectStore("steps");
        store.add({goal:"A",action:"Read",date,time:"10:00",weekly:{days:[0,1],minutes:"60",exceptions:{}}});
        store.add({goal:"B",action:"Draw",date,time:"10:00"});
        tx.oncomplete=()=>resolve();
        tx.onabort=reject;
      };
    });
  });
  await page.reload();
  await page.getByRole("button",{name:ar?"التقويم":"Calendar",exact:true}).tap();
}
test("clash declines a free slot and skips one occurrence offline",async({page,context})=>{
  await setup(page);
  const panel=page.locator(".clash");
  await expect(panel).toContainText("تعارض");
  await expect(panel).toContainText("١٢");
  await expect(panel).not.toContainText("تخطّي");
  await panel.getByText("رفض البدائل").tap();
  await panel.getByRole("button",{name:/تخطّي.*Read/}).tap();
  await panel.getByText("إلغاء").tap();
  await panel.getByRole("button",{name:/تخطّي.*Read/}).tap();
  await context.setOffline(true);
  await panel.getByText("تأكيد التخطّي").tap();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await page.getByRole("button",{name:"التقويم",exact:true}).tap();
  await expect(page.locator(".entries")).toContainText("Draw");
  await expect(page.locator(".entries").getByText("Read",{exact:true})).toHaveCount(2);
  await expect(panel).toHaveCount(0);
});
for(const locale of ["ar","en"]) for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("clash preview and confirmed move",async({page},info)=>{
      const ar=locale==="ar";
      await setup(page,ar);
      const panel=page.locator(".clash");
      await panel.getByRole("button",{name:/Read/}).tap({timeout:4000});
      await panel.screenshot({path:info.outputPath("preview.png")});
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      const audit=await new AxeBuilder({page}).include(".clash").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      expect(audit.violations.map(v=>v.id)).toEqual([]);
      await panel.getByText(ar?"تأكيد النقل":"Confirm move").tap();
      await expect(panel).toHaveCount(0);
      await expect(page.locator(".entries")).toContainText(ar?"١٢:٠٠":"12:00");
    });
  });
}

import {alternative,calendarClashes} from "../src/clashes";
import {sessions} from "../src/weeks";

test("clash across week boundary keeps previous occurrence occupied",()=>{
  const row={id:1,date:"2031-06-07",goal:"A",action:"A",time:"23:30",
    weekly:{days:[6,0],minutes:"60",exceptions:{0:{time:"00:15",minutes:"60"}}}};
  const sunday=sessions(row,"2031-06-08")[0];
  const now="2031-06-07T08:00";
  expect(alternative(sunday,[row],[{id:"f",busy:false,weekly:false,date:sunday.date,start:0,end:120}],now)).toBe("2031-06-08T00:30");
  expect(calendarClashes([sunday],[row],now,sunday.date)).toHaveLength(1);
});

test("clash without availability allows skipping and rejects a stale preview",async({page})=>{
  await setup(page);
  await page.evaluate(()=>{localStorage.removeItem("vima.availability.v1");window.dispatchEvent(new Event("storage"));});
  const panel=page.locator(".clash");
  await panel.getByRole("button",{name:/تخطّي.*Draw/}).tap({timeout:4000});
  await page.evaluate(async()=>{
    await new Promise<void>(resolve=>{
      const db=indexedDB.open("vima");
      db.onsuccess=()=>{
        const tx=db.result.transaction("steps","readwrite");
        tx.objectStore("steps").delete(1);
        tx.oncomplete=()=>resolve();
      };
    });
  });
  await panel.getByText("تأكيد التخطّي").tap();
  await expect(panel.getByRole("alert")).toBeVisible();
  await page.reload();
  await expect(page.locator(".entries")).toContainText("Draw");
});
