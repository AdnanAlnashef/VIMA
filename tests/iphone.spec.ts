import AxeBuilder from "@axe-core/playwright";
import {calendarFile} from "../src/ical";
import {test,expect,devices,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";
test.use({userAgent:devices["iPhone 13"].userAgent});
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      const date="2031-06-01";
      store.add({date,time:"08:00",goal:"Physics",action:"Read",weekly:{days:[0,1],minutes:"45",exceptions:{}},memory:{note:"NoExport"}});
      store.add({date,time:"23:50",goal:"Secret",action:"Hidden",isPrivate:true,duration:20});
      store.add({date,time:"09:00",goal:"Finished",action:"Ignore",completedAt:"2031-06-01T06:00:00Z"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"تصدير المواعيد":"Export appointments");
}
const panel=(p:Page)=>p.locator(".calendar-export");
async function download(page:Page){
  const pending=page.waitForEvent("download",{timeout:5000});
  await tap(page,"حفظ ملف التقويم");
  const file=await pending;
  expect(file.suggestedFilename()).toBe("VIMA.ics");
  return readFile(await file.path(),"utf8");
}
test("preview before download, offline selection, no private text or unselected events",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  const area=panel(page);
  await expect(area.getByRole("checkbox")).toHaveCount(3);
  await expect(area).not.toContainText("Secret");
  await expect(area).not.toContainText("Finished");
  await expect(area.getByText("حفظ ملف التقويم")).toHaveCount(0);
  await area.getByRole("checkbox").nth(0).check();
  await area.getByRole("checkbox").nth(1).check();
  await tap(page,"معاينة الملف");
  await expect(area).toContainText("يدويًا");
  await expect(area).toContainText("مزامنة");
  await expect(area).toContainText("تنبيه");
  const data=await download(page);
  expect(data.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(data).toContain("DTSTART:20310601T050000Z");
  expect(data).toContain("DTEND:20310601T054500Z");
  expect(data).toContain("DTEND:20310601T211000Z");
  expect(data).toContain("SUMMARY:موعد خاص");
  expect(data).not.toMatch(/Secret|Hidden|NoExport|Finished|20310602|VALARM|RRULE/);
});

test("UTF-8 lines fold at 75 bytes and calendar punctuation cannot add properties",()=>{
  const text="مراجعة 📚 ".repeat(20)+"A;B,C\\D\r\nATTENDEE:abc";
  const event={title:text,description:text,start:new Date("2031-06-01T04:00Z"),end:new Date("2031-06-01T05:00Z")};
  const data=calendarFile([{...event,uid:crypto.randomUUID()},{...event,uid:crypto.randomUUID()}]);
  expect(data.endsWith("END:VCALENDAR\r\n")).toBe(true);
  for(const line of data.split("\r\n"))expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  const unfolded=data.replace(/\r\n /g,"");
  expect(unfolded).toContain("مراجعة 📚 ".repeat(20)+"A\\;B\\,C\\\\D\\nATTENDEE:abc");
  expect(unfolded).not.toContain("\r\nATTENDEE:");
  expect(new Set(unfolded.match(/^UID:.*$/gm)).size).toBe(2);
});
test("private details require separate consent, reset on background and can be excluded again",async({page})=>{
  await open(page);
  const area=panel(page);
  await area.getByRole("checkbox").nth(1).check();
  await expect(area).not.toContainText("Secret");
  await area.getByRole("checkbox",{name:/إظهار العنوان/}).check();
  await tap(page,"معاينة الملف");
  await expect(area).toContainText("Secret");
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await expect(area).not.toContainText("Secret");
  await expect(area.getByText("حفظ ملف التقويم")).toHaveCount(0);
  await tap(page,"معاينة الملف");
  expect(await download(page)).not.toMatch(/Secret|Hidden/);
});
test("cancelled share or failed download leaves manual entry and selection available",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"canShare",{value:()=>true});
    Object.defineProperty(navigator,"share",{value:async()=>{throw new DOMException("Cancelled","AbortError");}});
  });
  await open(page);
  const area=panel(page);
  await tap(page,"معاينة الملف");
  await expect(area.getByRole("alert")).toBeVisible();
  await area.getByRole("checkbox").first().check();
  await tap(page,"معاينة الملف");
  await tap(page,"مشاركة الملف");
  await expect(area.getByRole("alert")).toContainText("أُلغيت");
  await page.evaluate(()=>{URL.createObjectURL=()=>{throw Error("unavailable");};});
  await tap(page,"حفظ ملف التقويم");
  await expect(area.getByRole("alert")).toContainText("اليدوي");
  await expect(area).toContainText("Physics");
  await expect(area).toContainText("النهاية");
  await tap(page,"تعديل الاختيار");
  await expect(area.getByRole("checkbox").first()).toBeChecked();
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("picker and preview at phone size and large text",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar";
      await open(page,ar);
      const area=panel(page);
      await area.getByRole("checkbox").first().check();
      await area.getByRole("checkbox").nth(1).check();
      const audit=async(name:string)=>{
        await area.screenshot({path:info.outputPath(name+".png")});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".calendar-export").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await area.locator("button,input").all())await target.tap({trial:true,timeout:4000});
      };
      for(const size of ["phone","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:680});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await audit("choose-"+size);
        await tap(page,ar?"معاينة الملف":"Preview file");
        await audit("preview-"+size);
        await tap(page,ar?"تعديل الاختيار":"Edit selection");
      }
    });
  });
}

test("repeat preview keeps the same opaque event UID",async({page})=>{
  await open(page);
  await panel(page).getByRole("checkbox").first().check();
  await tap(page,"معاينة الملف");
  const uid=(await download(page)).match(/^UID:.+$/m)![0];
  await tap(page,"تعديل الاختيار");
  await tap(page,"معاينة الملف");
  expect(await download(page)).toContain(uid);
});
async function patch(page:Page,changes:Record<string,unknown>){
  await page.evaluate(changes=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      const req=store.get(1);
      req.onsuccess=()=>store.put({...req.result,...changes});
      tx.oncomplete=()=>resolve();
    };
  }),changes);
}
test("a newly private appointment invalidates a stale choice",async({page})=>{
  await open(page);
  await panel(page).getByRole("checkbox").first().check();
  await patch(page,{isPrivate:true});
  await tap(page,"معاينة الملف");
  await expect(panel(page).getByRole("alert")).toContainText("تغيّرت");
  await expect(panel(page)).not.toContainText("Physics");
  await expect(panel(page).getByText("حفظ ملف التقويم")).toHaveCount(0);
});
test.describe("DST",()=>{
  test.use({timezoneId:"America/New_York"});
  for(const [date,time] of [["2031-03-09","02:30"],["2031-11-02","01:30"]]){
    test("manual entry "+date,async({page})=>{
      await open(page);
      await patch(page,{date,time,duration:60,weekly:undefined});
      await page.reload();
      await tap(page,"التقويم");
      await tap(page,"تصدير المواعيد");
      const area=panel(page);
      await area.locator("input[type=date]").fill(date);
      await area.getByRole("checkbox").first().check();
      await tap(page,"معاينة الملف");
      await expect(area.locator("article")).toContainText("Physics");
      if(time==="02:30"){
        await expect(area.getByRole("alert")).toBeVisible();
        await expect(area.getByText("حفظ ملف التقويم")).toHaveCount(0);
      }else{
        await expect(area).toContainText("UTC-04:00");
        await expect(area).toContainText("UTC-05:00");
      }
    });
  }
});

test("sharing unavailable leaves a downloadable preview with explicit private consent",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"canShare",{value:()=>{throw new Error("unavailable");}}));
  await open(page);
  const area=panel(page);
  await area.getByRole("checkbox").nth(1).check();
  await area.getByRole("checkbox",{name:/إظهار العنوان/}).check();
  await tap(page,"معاينة الملف");
  await expect(area.getByText("مشاركة الملف")).toHaveCount(0);
  const file=await download(page);
  expect(file).toContain("SUMMARY:Secret");
  expect(file).toContain("DESCRIPTION:Hidden");
  expect(file).not.toContain("Physics");
});
test("returning to VIMA shows the due reminder and a later week exports only the chosen dates",async({page})=>{
  await open(page);
  const area=panel(page);
  await area.getByRole("checkbox").first().check();
  await area.locator("input[type=date]").fill("2031-06-08");
  await area.getByRole("checkbox").last().check();
  await tap(page,"معاينة الملف");
  const file=await download(page);
  expect(file).toContain("DTSTART:20310601T050000Z");
  expect(file).toContain("DTSTART:20310609T050000Z");
  expect(file).not.toContain("20310608T");
  await page.clock.setFixedTime(new Date("2031-06-01T08:01:00+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".reminder-trigger")).toBeVisible();
});