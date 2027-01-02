import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

async function open(page:Page,mode="on",ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.addInitScript(mode=>{
    Object.assign(window,{VimaAlerts:{
      status:()=>mode,exact:()=>false,hasStartupSettings:()=>false,
      alarmStatus:()=>localStorage.getItem("audio")??"ready",
      events:()=>"[]",sync:(payload:string)=>{localStorage.setItem("plan",payload);return true;}
    }});
  },mode);
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-01",time:"08:00",goal:"Physics",action:"Read",
        weekly:{days:[0,1],minutes:"30",exceptions:{}}});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await page.locator(".entry").filter({hasText:"Physics"}).first().tap();
}
const selected=(p:Page)=>p.evaluate(()=>JSON.parse(localStorage.getItem("plan")!).items.filter((x:{alarm?:boolean})=>x.alarm).map((x:{key:string})=>x.key));
test("only one weekly occurrence uses an audible alarm and it can be reverted offline",async({page,context})=>{
  await open(page);
  const control=page.getByRole("switch",{name:"منبّه صوتي لهذا الموعد"});
  await expect(control).toHaveAttribute("aria-checked","false");
  await expect.poll(()=>selected(page)).toEqual([]);
  await control.tap();
  await expect.poll(()=>selected(page)).toEqual(["1|2031-06-01|08:00"]);
  await expect(page.locator(".alarm-choice")).toContainText("تقريبي");
  await context.setOffline(true);
  await page.reload();
  await page.locator(".entry").filter({hasText:"Physics"}).first().tap();
  await expect(control).toHaveAttribute("aria-checked","true");
  await control.tap();
  await expect.poll(()=>selected(page)).toEqual([]);
});

test("permission denial and failed storage keep the appointment available",async({page})=>{
  await open(page,"blocked");
  const control=page.getByRole("switch");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(){
      IDBObjectStore.prototype.put=put;
      throw new DOMException("Full","QuotaExceededError");
    };
  });
  await control.tap();
  await expect(page.locator(".alarm-choice [role=alert]")).toBeVisible();
  await expect(control).toHaveAttribute("aria-checked","false");
  await control.tap();
  await expect(page.locator(".alarm-choice")).toContainText("يبقى التذكير داخل التطبيق");
  await expect(page.getByRole("button",{name:"إعدادات الإشعارات"})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("plan"))).toBeNull();
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("muted sound and blocked alarm fallback at phone size and large print",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,"on",ar);
      const panel=page.locator(".alarm-choice");
      await page.evaluate(()=>localStorage.setItem("audio","muted"));
      await panel.getByRole("switch").tap();
      await expect(panel).toContainText(ar?"مكتوم":"muted");
      await page.evaluate(()=>{
        localStorage.setItem("audio","blocked");
        window.dispatchEvent(new Event("vima-alerts"));
      });
      await expect(panel).toContainText(ar?"الإشعار العادي":"regular notification");
      for(const size of ["phone","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:680});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await panel.screenshot({path:info.outputPath(size+".png")});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(".alarm-choice").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>v.id)).toEqual([]);
        for(const button of await panel.locator("button").all())await button.tap({trial:true,timeout:4000});
      }
    });
  });
}

test("blocking only regular notifications keeps the selected alarm",async({page})=>{
  await open(page);
  await page.evaluate(()=>{
    Object.assign(window.VimaAlerts!,{regularEnabled:()=>false});
    window.dispatchEvent(new Event("vima-alerts"));
  });
  await page.locator(".alarm-choice [role=switch]").tap();
  await expect.poll(()=>selected(page)).toEqual(["1|2031-06-01|08:00"]);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("plan")!).items.length)).toBe(1);
  await expect(page.locator(".alarm-choice")).toContainText("الإشعارات العادية محجوبة");
});
test("removing a weekly day forgets its alarm",async({page})=>{
  await open(page);
  await page.locator(".alarm-choice [role=switch]").tap();
  await expect.poll(()=>selected(page)).toHaveLength(1);
  for(const name of ["تعديل الخطوة","الأحد","حفظ التعديل"])
    await page.locator("dialog[open]").getByRole("button",{name,exact:true}).tap({timeout:4000});
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const alarms=await page.evaluate(()=>new Promise(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").get(1);
      read.onsuccess=()=>resolve(read.result.alarms);
    };
  }));
  expect(alarms).toEqual({});
});
