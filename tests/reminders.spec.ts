import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const bell=(page:Page)=>page.locator(".reminder-trigger");
const sheet=(page:Page)=>page.locator(".reminder-sheet");
const tap=(page:Page,name:string)=>sheet(page).getByRole("button",{name,exact:true}).tap({timeout:4000});
async function at(page:Page,time:string){
  await page.clock.setFixedTime(new Date(time+"+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
}
async function open(page:Page,ar=true,hidden=false,time="08:00"){
  await page.clock.setFixedTime(new Date("2031-06-01T"+time+":00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(({hidden,time})=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-01",time,goal:"Physics",action:"Read",isPrivate:hidden,
        weekly:{days:[0,1],minutes:"30",exceptions:{}}});
      tx.oncomplete=()=>resolve();
    };
  }),{hidden,time});
  await page.reload();
  await bell(page).tap({timeout:4000});
}
test("internal reminder snoozes offline without moving the eight o'clock session",async({page,context})=>{
  await open(page);
  await expect(sheet(page)).toContainText("٣٠ دقيقة");
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page)).toContainText("٨:١٥");
  await context.setOffline(true);
  await at(page,"2031-06-01T08:14:00");
  await page.reload();
  await expect(page.locator(".entries")).toContainText("٨:٠٠");
  await expect(page.locator(".entries")).toContainText("بانتظار التأكيد");
  await expect(bell(page)).toHaveCount(0);
  await at(page,"2031-06-01T08:15:00");
  await bell(page).tap();
  await tap(page,"فتح الخطوة");
  await expect(sheet(page)).toContainText("٨:٠٠");
  await tap(page,"إغلاق");
  await expect(page.locator(".entries")).toContainText("بانتظار التأكيد");
  await bell(page).tap();
  await tap(page,"تجاهل التذكير");
  await expect(sheet(page)).toContainText("تُركت");
  await page.reload();
  await expect(page.locator(".entries")).toContainText("بانتظار التأكيد");
  await expect(bell(page)).toHaveCount(0);
  await at(page,"2031-06-02T08:00:00");
  await bell(page).tap();
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await tap(page,"تراجع");
  await expect(sheet(page).getByRole("button",{name:"أنجزت",exact:true})).toBeVisible();
});

test("snoozing across midnight preserves the original session and its next occurrence",async({page})=>{
  await open(page,true,false,"23:55");
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page)).toContainText("١٢:١٠");
  await tap(page,"إغلاق");
  await at(page,"2031-06-02T00:09:00");
  await expect(bell(page)).toHaveCount(0);
  await at(page,"2031-06-02T00:10:00");
  await bell(page).tap({timeout:4000});
  await tap(page,"فتح الخطوة");
  await expect(sheet(page)).toContainText("١١:٥٥");
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await tap(page,"إغلاق");
  await at(page,"2031-06-02T23:55:00");
  await expect(bell(page)).toBeVisible();
  await expect(page.locator(".entries")).toContainText("بانتظار التأكيد");
});

test("private reminder masks details until opened and hides them again on background",async({page})=>{
  await open(page,true,true);
  await expect(page.locator("body")).not.toContainText("Physics");
  await expect(sheet(page).getByRole("button",{name:"أنجزت"})).toHaveCount(0);
  await tap(page,"فتح الخطوة");
  await expect(sheet(page)).toContainText("Physics");
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await expect(sheet(page)).toHaveCount(0);
  await bell(page).tap();
  await expect(page.locator("body")).not.toContainText("Physics");
  await tap(page,"فتح الخطوة");
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await expect(page.locator("body")).not.toContainText("Physics");
});

test("reminder write failure keeps controls usable and snooze is reversible",async({page})=>{
  await open(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(){
      IDBObjectStore.prototype.put=put;
      throw new DOMException("Full","QuotaExceededError");
    };
  });
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page).getByRole("alert")).toBeVisible();
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page)).toContainText("٨:١٥");
  await tap(page,"تراجع");
  await expect(sheet(page).locator(".reminder-due")).toHaveCount(1);
});

for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("reminder actions at phone size and large text",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      const panel=sheet(page);
      async function audit(name:string){
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".reminder-sheet").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        await panel.screenshot({path:info.outputPath(name+".png")});
      }
      await audit("due");
      await tap(page,ar?"فتح الخطوة":"Open step");
      await expect(panel.locator(".reminder-detail")).toBeVisible();
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await tap(page,ar?"ذكّرني لاحقًا":"Remind me later");
      await expect(panel.locator(".reminder-result")).toBeVisible();
      await audit("later");
      await tap(page,ar?"تراجع":"Undo");
      await tap(page,ar?"تجاهل التذكير":"Dismiss reminder");
      await expect(panel).toContainText(ar?"تُركت":"unconfirmed");
    });
  });
}

test("snooze lasts a full fifteen minutes even near a minute boundary",async({page})=>{
  await open(page);
  await at(page,"2031-06-01T08:00:59");
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page)).toContainText("٨:١٥");
  await tap(page,"إغلاق");
  await at(page,"2031-06-01T08:15:01");
  await expect(page.locator(".entries")).toContainText("٨:٠٠");
  await page.reload();
  await expect(page.locator(".entries")).toBeVisible();
  await expect(bell(page)).toHaveCount(0);
  await at(page,"2031-06-01T08:15:59");
  await expect(bell(page)).toBeVisible();
});

test("stale weekly reminder refreshes instead of marking a moved session done",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      const read=store.get(1);
      read.onsuccess=()=>store.put({...read.result,time:"09:00"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await tap(page,"أنجزت");
  await expect(sheet(page).getByRole("alert")).toContainText("تغيّرت");
  await expect(sheet(page).locator(".reminder-due")).toHaveCount(0);
  await tap(page,"إغلاق");
  await expect(page.locator(".entries")).toContainText("٩:٠٠");
});

test("reminder changes preserve a second window's unsaved edit",async({page,context})=>{
  await open(page);
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await other.locator(".entry").first().tap();
  await other.getByRole("button",{name:"تعديل الخطوة",exact:true}).tap();
  await other.locator("#edit-goal").fill("Draft title");
  await page.bringToFront();
  if(!await sheet(page).isVisible())await bell(page).tap();
  await tap(page,"ذكّرني لاحقًا");
  await expect(sheet(page)).toContainText("٨:١٥");
  await other.bringToFront();
  await expect(other.locator("#edit-goal")).toHaveValue("Draft title");
  await expect(other.locator(".reminder-trigger")).toHaveCount(0);
});
