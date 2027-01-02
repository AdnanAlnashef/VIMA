import {test,expect,type Page} from "@playwright/test";
import {dayLabel,monthLabel,timeLabel,locales} from "../src/labels";
import {displayMoney} from "../src/exchange";
import {editionPercent} from "../src/editionValues";
import {calendarFile} from "../src/ical";
import {advancePlan} from "../src/advance";
import type {Scheduled} from "../src/steps";

const eastern=/[٠-٩۰-۹]/;
test("Arabic dates, percentages, currencies and countdowns retain language with Latin digits",()=>{
  expect(dayLabel("2027-01-03","ar")).toBe("03/01/2027");
  expect(timeLabel("17:00","ar")).toContain("5:00");
  expect(displayMoney(123456789012345678n,"KWD","ar")).toBe("123,456,789,012,345.678 KWD");
  expect(editionPercent({title:"A",position:3,pages:4,baseline:0},"ar")).toContain("75%");
  const row:Scheduled={id:1,date:"2091-06-06",time:"14:00",goal:"البرمجة",action:"تسليم",university:"submission",advance:{days:5,time:"09:00"}};
  const reminders=advancePlan(row,"2091-06-01","ar");
  expect(reminders[0].body).toContain("5 أيام");
  expect(reminders.at(-1)?.body).toContain("2:00");
  expect(JSON.stringify(reminders)).not.toMatch(eastern);
  for(const locale of Object.values(locales))expect(new Intl.NumberFormat(locale).resolvedOptions().numberingSystem).toBe("latn");
});

test("calendar export renders old user text with English digits",()=>{
  const text=calendarFile([{start:new Date(0),end:new Date(60000),uid:"test",title:"هدف ١٢",description:"عمل ۳۴"}]);
  expect(text).toContain("SUMMARY:هدف 12");
  expect(text).toContain("DESCRIPTION:عمل 34");
});

async function visible(page:Page){
  const text=await page.evaluate(()=>[document.body.innerText,...Array.from(document.querySelectorAll("input, textarea, [aria-label], [aria-valuetext], [title]"),node=>
    [node.getAttribute("aria-label"),node.getAttribute("aria-valuetext"),node.getAttribute("title"),
      ...((node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)?[node.value,node.placeholder]:[])].join(" "))].join(" "));
  expect(text).not.toMatch(eastern);
}
for(const language of ["ar","en"]){
  test("normalizes typed and pasted digits without changing direction or losing edits "+language,async({page})=>{
    await page.addInitScript(language=>localStorage.setItem("vima.display",JSON.stringify({language})),language);
    await page.clock.setFixedTime(new Date("2031-06-01T04:00:00+03:00"));
    await page.goto("http://localhost:4186/VIMA/");
    const ar=language==="ar";
    await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
    await expect(page.locator("html")).toHaveAttribute("dir",ar?"rtl":"ltr");
    const goal=page.locator("#goal");
    await goal.fill("مرحلة ٠١٢٣٤٥٦٧٨٩");
    await expect(goal).toHaveValue("مرحلة 0123456789");
    await goal.evaluate((el:HTMLInputElement)=>el.setSelectionRange(6,8));
    await page.keyboard.insertText("۹۸");
    await expect(goal).toHaveValue("مرحلة 9823456789");
    expect(await goal.evaluate((el:HTMLInputElement)=>el.selectionStart)).toBe(8);
    await page.locator("#action").fill("Read ۱۲۳ pages");
    await page.locator("#time").fill("17:00");
    await visible(page);
    await page.getByRole("button",{name:ar?"حفظ الخطوة":"Save step",exact:true}).tap();
    await expect(page.locator(".entry").first()).toContainText("9823456789");
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator(".entry").first()).toContainText("123");
    await visible(page);
  });
}
test("old labels display in Latin digits without rewriting the saved record",async({page})=>{
  await page.clock.setFixedTime(new Date("2031-06-01T04:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-01",time:"05:00",goal:"هدف ٠١",action:"مشروع ۲۳"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  const entry=page.locator(".entry").first();
  await expect(entry).toContainText("هدف 01");
  await visible(page);
  await entry.tap();
  await expect(page.locator("dialog[open]")).toContainText("مشروع 23");
  await page.getByRole("button",{name:"تعديل الخطوة",exact:true}).tap();
  await expect(page.locator("#edit-goal")).toHaveValue("هدف 01");
  await visible(page);
  expect(await page.evaluate(()=>new Promise<string>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const get=db.result.transaction("steps").objectStore("steps").get(1);
      get.onsuccess=()=>resolve(get.result.goal);
    };
  }))).toBe("هدف ٠١");
});

test("document text uses Latin digits but link destinations keep their original identity",async()=>{
  const {wordFile}=await import("../src/cvWord");
  const {unzipSync,strFromU8}=await import("fflate");
  const file=wordFile([{text:"تجربة ١٢٣",kind:"heading"},{text:"https://example.com/٢",kind:"body",link:true}],"ar","formal");
  const parts=unzipSync(new Uint8Array(await file.arrayBuffer()));
  const xml=strFromU8(parts["word/document.xml"]);
  expect(xml).toContain("تجربة 123");
  expect(xml).not.toMatch(eastern);
  expect(strFromU8(parts["word/_rels/document.xml.rels"])).toContain("https://example.com/%D9%A2");
});

test("numeric dates keep the local day on both sides of the year boundary",async({page})=>{
  expect(monthLabel("2027-01")).toBe("01/2027");
  expect(dayLabel("2027-01-03","en")).toBe("03/01/2027");
  expect(dayLabel("2028-02-29","ar",true)).toContain("29/02/2028");
  await page.clock.setFixedTime(new Date("2026-12-31T23:55:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await page.locator("#date").fill("2027-01-03");
  await expect(page.locator(".when")).toContainText("03/01/2027");
  await expect(page.locator("#date")).toHaveValue("2027-01-03");
  await page.getByRole("button",{name:"التقويم",exact:true}).tap();
  await page.getByRole("button",{name:"موعد جامعي",exact:true}).tap();
  await expect(page.locator(".university-form")).toContainText("31/12/2026");
});
