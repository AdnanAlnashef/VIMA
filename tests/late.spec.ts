import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const clock=(page:Page,day:string)=>page.clock.setFixedTime(new Date(day+"T12:00:00+03:00"));
async function start(page:Page,day="2026-12-31",ar=true){
  await clock(page,day);
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"مكتبتي":"Library");
  await page.locator("#action").fill(ar?"قراءة فصل":"Read a chapter");
  await page.locator("#date").fill("2026-12-29");
  await page.locator("#time").fill("10:00");
}
async function save(page:Page,ar=true){
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,ar?"التقويم":"Calendar").tap();
}
test("Tuesday execution recorded Thursday counts once and survives offline",async({page,context})=>{
  await start(page);
  await save(page);
  await button(page,"تفاصيل التوقيت").tap({timeout:3000});
  await button(page,"نفّذت في الموعد").tap();
  await button(page,"حفظ وقت التنفيذ").tap();
  const panel=page.locator(".timing");
  await expect(panel.getByText("في الموعد",{exact:true})).toBeVisible();
  await expect(panel.locator("time")).toHaveCount(3);
  await expect(panel.locator("time").nth(1)).toHaveAttribute("datetime","2026-12-29T10:00");
  await expect(panel.locator("time").last()).toHaveAttribute("datetime","2026-12-31T12:00");
  await context.setOffline(true);
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("منجزة ١")).toBeVisible();
  await button(page,"تفاصيل التوقيت").tap();
  await expect(panel.getByText("في الموعد",{exact:true})).toBeVisible();
});

test("late execution changes punctuality only and corrections preserve recording",async({page})=>{
  await start(page);
  await save(page);
  await button(page,"أنجزت").tap();
  await button(page,"تفاصيل التوقيت").tap();
  await expect(page.getByText("بعد الموعد",{exact:true})).toBeVisible();
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("الالتزام بالمواعيد · ٠ من ١")).toBeVisible();
  await expect(page.getByText("نسبة الالتزام · ١٠٠٪")).toBeVisible();
  await clock(page,"2027-01-01");
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"تصحيح وقت التنفيذ").tap();
  const day=page.getByLabel("تاريخ التنفيذ",{exact:true});
  await day.fill("2027-01-01");
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(page.getByRole("alert")).toContainText("التسجيل");
  await day.fill("2026-12-29");
  await page.getByLabel("ساعة التنفيذ",{exact:true}).fill("09:55");
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(page.getByText("الالتزام بالمواعيد · ١ من ١")).toBeVisible();
  await expect(page.locator(".timing time").last()).toHaveAttribute("datetime","2026-12-31T12:00");
  await expect(button(page,"تراجع")).toHaveCount(1);
});

for(const weekly of [false,true]) test("move Tuesday in advance to Thursday once, recurring="+weekly,async({page})=>{
  await start(page,"2026-12-28");
  if(weekly){
    await button(page,"تكرار أسبوعي").tap();
    await button(page,"الثلاثاء").tap();
    await page.getByLabel("مدة الجلسة بالدقائق").fill("20");
  }
  await save(page);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نقل الموعد").tap({timeout:3000});
  await page.getByLabel("التاريخ الجديد",{exact:true}).fill("2026-12-31");
  await button(page,"تأكيد نقل الموعد").tap();
  await expect(page.locator(".entry time")).toHaveAttribute("datetime","2026-12-31T10:00");
  await clock(page,"2026-12-31");
  await page.reload();
  await button(page,"التقويم").tap();
  await expect(button(page,"أنجزت")).toHaveCount(1);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نفّذت في الموعد").tap();
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("الالتزام بالمواعيد · ١ من ١")).toBeVisible();
  await button(page,"تفاصيل التوقيت").tap();
  const times=page.locator(".timing time");
  await expect(times.first()).toHaveAttribute("datetime","2026-12-29T10:00");
  await expect(times.nth(1)).toHaveAttribute("datetime","2026-12-31T10:00");
  await expect(times.nth(2)).toHaveAttribute("datetime","2026-12-31T10:00");
});

test("editing after the due time cannot erase the original appointment",async({page})=>{
  await start(page);
  await save(page);
  await page.getByRole("button",{name:/قراءة فصل/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await page.locator("#edit-date").fill("2027-01-03");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("alert")).toContainText("حلّ الموعد");
});

test("weekly moves reject occupied dates and allow cancellation",async({page})=>{
  await start(page,"2026-12-28");
  await button(page,"تكرار أسبوعي").tap();
  await button(page,"الثلاثاء").tap();
  await button(page,"الخميس").tap();
  await page.getByLabel("مدة الجلسة بالدقائق").fill("20");
  await save(page);
  await button(page,"تفاصيل التوقيت").first().tap();
  await button(page,"نقل الموعد").tap();
  await page.getByLabel("التاريخ الجديد",{exact:true}).fill("2026-12-31");
  await button(page,"تأكيد نقل الموعد").tap();
  await expect(page.getByRole("alert")).toContainText("توجد جلسة");
  await button(page,"إلغاء").tap();
  await expect(button(page,"أنجزت")).toHaveCount(2);
});

test("failed timing write keeps the draft and retry does not duplicate",async({page})=>{
  await start(page);
  await save(page);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نفّذت في الموعد").tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("تاريخ التنفيذ",{exact:true})).toHaveValue("2026-12-29");
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(button(page,"تراجع")).toHaveCount(1);
  await button(page,"تراجع").tap();
  await expect(page.locator(".timing time")).toHaveCount(1);
});

for(const locale of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("timing form, feedback and timeline at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar";
      await page.setViewportSize({width:375,height:812});
      await start(page,"2026-12-28",ar);
      await save(page,ar);
      const panel=page.locator(".timing");
      const audit=async(name:string)=>{
        await panel.screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".timing").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await button(page,ar?"تفاصيل التوقيت":"Timing details").tap();
      await button(page,ar?"نقل الموعد":"Reschedule").tap();
      await expect(panel.locator(".time-fields")).toContainText(ar?"٢٩ ديسمبر ٢٠٢٦":"29 December 2026");
      await audit("move");
      await button(page,ar?"تأكيد نقل الموعد":"Confirm reschedule").tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await audit("error");
      await page.getByLabel(ar?"التاريخ الجديد":"New date",{exact:true}).fill("2026-12-30");
      await button(page,ar?"تأكيد نقل الموعد":"Confirm reschedule").tap();
      await expect(panel.locator("time")).toHaveCount(2);
      await clock(page,"2026-12-31");
      await page.reload();
      await button(page,ar?"التقويم":"Calendar").tap();
      await button(page,ar?"تفاصيل التوقيت":"Timing details").tap();
      await button(page,ar?"نفّذت في الموعد":"Performed as scheduled").tap();
      await audit("form");
      await button(page,ar?"حفظ وقت التنفيذ":"Save execution time").tap();
      await expect(panel.locator("time")).toHaveCount(4);
      await audit("result");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
    });
  });
}

test("weekly board holds the confirmed date when setting execution",async({page})=>{
  await start(page,"2026-12-29");
  await button(page,"تكرار أسبوعي").tap();
  await button(page,"الثلاثاء").tap();
  await page.getByLabel("مدة الجلسة بالدقائق").fill("20");
  await save(page);
  await button(page,"لوحتي").tap();
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نفّذت في الموعد").tap();
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await expect(page.getByText("أولى خطواتك مكتملة",{exact:true})).toBeVisible();
});

test("a moved appointment cannot be cloned into a weekly series",async({page})=>{
  await start(page,"2026-12-28");
  await save(page);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نقل الموعد").tap();
  await page.getByLabel("التاريخ الجديد",{exact:true}).fill("2026-12-31");
  await button(page,"تأكيد نقل الموعد").tap();
  await expect(page.locator(".entry time")).toHaveAttribute("datetime","2026-12-31T10:00");
  await page.getByRole("button",{name:/قراءة فصل/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await expect(button(page,"تكرار أسبوعي")).toBeDisabled();
});

test("travel keeps the local execution and registration times",async({page,context,browser})=>{
  await start(page);
  await save(page);
  await button(page,"تفاصيل التوقيت").tap();
  await button(page,"نفّذت في الموعد").tap();
  await button(page,"حفظ وقت التنفيذ").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  const travel=await browser.newContext({locale:"ar-SY",timezoneId:"Asia/Tokyo",storageState:await context.storageState({indexedDB:true})});
  try{
    const away=await travel.newPage();
    await clock(away,"2027-01-02");
    await away.goto(page.url());
    await button(away,"الحصاد").click();
    await expect(away.getByText("الالتزام بالمواعيد · ١ من ١")).toBeVisible();
    await button(away,"تفاصيل التوقيت").click();
    await expect(away.locator(".timing time").last()).toHaveAttribute("datetime","2026-12-31T12:00");
  }finally{await travel.close();}
});
