import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-07T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      store.add({date:"2031-06-06",time:"10:00",goal:"Sport",action:"Run",
        weekly:{days:[0,1,5,6],minutes:"60",exceptions:{0:{time:"11:00",minutes:"30"}}},
        records:{"2031-06-06":{time:"10:00",duration:60,skippedAt:"2031-06-06T09:00:00Z"}}});
      store.add({date:"2031-06-07",time:"14:00",goal:"Art",action:"Draw"});
      store.add({date:"2031-06-07",time:"17:00",isPrivate:true,goal:"Secret",action:"Private"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
}
async function preview(page:Page,ar=true){
  await tap(page,ar?"تخفيف نشاط أو إيقافه":"Reduce or pause activity");
  await page.getByRole("combobox",{name:ar?"النشاط":"Activity",exact:true}).selectOption("1");
  await page.getByLabel(ar?"نهاية التوقّف":"Break ends",{exact:true}).fill("2031-06-08");
  await tap(page,ar?"معاينة الجلسات":"Preview sessions");
  await expect(page.locator(".break-slots button")).toHaveCount(2);
}
test("planned pause keeps prior absence, excludes two dates and resumes once offline",async({page,context})=>{
  await open(page);
  await preview(page);
  await expect(page.locator(".activity-break")).not.toContainText("Secret");
  await expect(page.locator(".entries")).not.toContainText("توقّف مخطّط");
  await context.setOffline(true);
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".entries")).toContainText("توقّف مخطّط");
  await expect(page.locator(".step-card").filter({hasText:"Draw"})).not.toContainText("توقّف مخطّط");
  await page.clock.setFixedTime(new Date("2031-06-09T12:00:00+03:00"));
  await page.reload();
  await tap(page,"اليوم");
  await expect(page.locator(".entries").getByText("Run",{exact:true})).toHaveCount(1);
  await tap(page,"الحصاد");
  await expect(page.locator(".review")).toContainText("المستحق حتى الآن · ٣");
  await expect(page.locator(".review")).toContainText("لم تُنفّذ ١");
  await expect(page.locator(".review")).toContainText("بانتظار الرد ٢");
});

test("early return checks new reservations and restores just one date",async({page})=>{
  await open(page);
  await preview(page);
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".activity-break [role=status]")).toBeVisible();
  await preview(page);
  await page.locator(".break-slots button").first().tap();
  await page.evaluate(()=>localStorage.setItem("vima.availability.v1",JSON.stringify([
    {date:"2031-06-07",id:"a",busy:true,weekly:false,start:610,end:620}
  ])));
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".activity-break [role=alert]")).toContainText("مشغول");
  await page.evaluate(()=>localStorage.removeItem("vima.availability.v1"));
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".activity-break [role=status]")).toContainText("١");
  await expect(page.locator(".entries")).not.toContainText("توقّف مخطّط");
  await tap(page,"الأسبوع التالي");
  await expect(page.locator(".entries")).toContainText("توقّف مخطّط");
});

test("expired one-off preview is never shown under another activity",async({page})=>{
  await open(page);
  await tap(page,"تخفيف نشاط أو إيقافه");
  const select=page.locator(".activity-break select");
  await select.selectOption("2");
  await tap(page,"معاينة الجلسات");
  await expect(page.locator(".break-slots")).toContainText("٢:٠٠");
  await page.clock.setFixedTime(new Date("2031-06-07T15:00:00+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await select.selectOption("1",{timeout:3000});
  await expect(page.locator(".break-slots")).toHaveCount(0);
});

for(const locale of ["ar","en"]) for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("partial pause, edit, cancel and large text",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      await preview(page,ar);
      const panel=page.locator(".activity-break");
      const audit=async(name:string)=>{
        await panel.screenshot({path:info.outputPath(name+".png")});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".activity-break").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await panel.locator(".break-slots button").first().tap();
      await audit("partial");
      await tap(page,ar?"تعديل الفترة":"Edit period");
      await audit("form");
      await tap(page,ar?"إلغاء":"Cancel");
      await expect(page.locator(".entries")).not.toContainText(ar?"توقّف مخطّط":"Planned break");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await preview(page,ar);
      await panel.locator(".break-slots button").last().tap();
      await audit("zoom");
      await tap(page,ar?"اعتماد التغييرات":"Apply changes");
      await expect(panel.getByRole("status")).toContainText(ar?"١":"1");
      await expect(page.locator(".entries")).toContainText(ar?"توقّف مخطّط":"Planned break");
      await tap(page,ar?"الأسبوع التالي":"Next week");
      await expect(page.locator(".entries")).not.toContainText(ar?"توقّف مخطّط":"Planned break");
      await expect(page.locator(".entries")).toContainText(ar?"١١:٠٠":"11:00");
    });
  });
}

test("write failure leaves the choice ready for retry without changing history",async({page})=>{
  await open(page);
  await preview(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(){
      IDBObjectStore.prototype.put=put;
      throw new DOMException("Full","QuotaExceededError");
    };
  });
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".activity-break [role=alert]")).toContainText("تعذّر");
  await expect(page.locator(".entries")).not.toContainText("توقّف مخطّط");
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".entries")).toContainText("توقّف مخطّط");
});

test("cannot approve an expired weekly session or overwrite a past absence",async({page})=>{
  await open(page);
  await preview(page);
  await page.clock.setFixedTime(new Date("2031-06-07T10:01:00+03:00"));
  await tap(page,"اعتماد التغييرات");
  await expect(page.locator(".activity-break [role=alert]")).toContainText("تغيّرت");
  await expect(page.locator(".entries")).not.toContainText("توقّف مخطّط");
  await expect(page.locator(".entries")).toContainText("لم تُنفّذ");
});

test("one-off activity pauses and restores independently",async({page})=>{
  await open(page);
  for(const restoring of [false,true]){
    await tap(page,"تخفيف نشاط أو إيقافه");
    await page.locator(".activity-break select").selectOption("2");
    await tap(page,"معاينة الجلسات");
    await expect(page.locator(".break-slots button")).toHaveCount(1);
    if(restoring) await page.locator(".break-slots button").tap();
    await tap(page,"اعتماد التغييرات");
    await expect(page.locator(".activity-break [role=status]")).toBeVisible();
    const card=page.locator(".step-card").filter({hasText:"Draw"});
    if(restoring) await expect(card).not.toContainText("توقّف مخطّط");
    else await expect(card).toContainText("توقّف مخطّط");
  }
});
