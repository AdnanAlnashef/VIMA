import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
async function open(page:Page,ar=true,granted=false){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.addInitScript(granted=>{
    let state=localStorage.getItem("test-mode")??"off";
    Object.assign(window,{VimaAlerts:{
      status:()=>state,
      hasStartupSettings:()=>true,
      startup:()=>localStorage.setItem("startup-open","1"),
      exact:()=>localStorage.getItem("test-exact")==="1",
      timing:()=>{localStorage.setItem("test-exact","1");window.dispatchEvent(new Event("vima-alerts"));},
      enable:()=>{state=granted?"on":"blocked";localStorage.setItem("test-mode",state);window.dispatchEvent(new Event("vima-alerts"));},
      disable:()=>{state="off";window.dispatchEvent(new Event("vima-alerts"));},
      settings:()=>localStorage.setItem("test-settings","1"),
      sync:(payload:string)=>{localStorage.setItem("test-plan",payload);return true;},
      events:()=>localStorage.getItem("test-events")??"[]",
      ack:()=>localStorage.removeItem("test-events")
    }});
  },granted);
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      store.add({date:"2031-06-01",time:"08:00",goal:"Physics",action:"Read"});
      store.add({date:"2031-06-01",time:"08:00",isPrivate:true,goal:"Secret",action:"Hidden"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"إشعارات أندرويد":"Android notifications");
}
test("permission explanation precedes opt-in, denial keeps appointments and never prompts again",async({page})=>{
  await open(page);
  await expect(page.locator(".android-alerts")).toContainText("إغلاق");
  expect(await page.evaluate(()=>localStorage.getItem("test-mode"))).toBeNull();
  await tap(page,"تفعيل الإشعارات");
  await expect(page.locator(".android-alerts")).toContainText("الإعدادات");
  await expect(page.locator(".entries")).toContainText("Physics");
  await page.reload();
  await expect(page.locator(".entries")).toContainText("Physics");
  await tap(page,"التقويم");
  await tap(page,"إشعارات أندرويد");
  await tap(page,"فتح الإعدادات");
  expect(await page.evaluate(()=>localStorage.getItem("test-settings"))).toBe("1");
});
test("private projection, snooze, open and completion survive replay",async({page})=>{
  await open(page,true,true);
  await tap(page,"تفعيل الإشعارات");
  await expect(page.locator(".android-alerts")).toContainText("التوقيت تقريبي");
  await tap(page,"إعدادات المنبّهات والتذكيرات");
  await expect(page.locator(".android-alerts")).toContainText("التوقيت الدقيق متاح");
  await tap(page,"إعدادات التشغيل التلقائي");
  expect(await page.evaluate(()=>localStorage.getItem("startup-open"))).toBe("1");
  const plan=()=>page.evaluate(()=>localStorage.getItem("test-plan"));
  await expect.poll(plan).toContain("Physics");
  expect(await plan()).not.toMatch(/Secret|Hidden/);
  const event=async(type:string)=>{
    await page.evaluate(type=>{
      const when=Date.parse("2031-06-01T08:01:00+03:00");
      localStorage.setItem("test-events",JSON.stringify([{key:"1|2031-06-01|08:00",type,when,hidden:false,token:type}]));
      window.dispatchEvent(new Event("vima-alerts"));
    },type);
    await expect.poll(()=>page.evaluate(()=>localStorage.getItem("test-events"))).toBeNull();
  };
  await event("later");
  await expect.poll(plan).toContain(String(Date.parse("2031-06-01T08:16:00+03:00")));
  await page.clock.setFixedTime(new Date("2031-06-02T08:20:00+03:00"));
  await page.reload();
  await event("open");
  await expect(page.locator("dialog[open]")).toContainText("Physics");
  await event("done");
  await event("done");
  await expect.poll(plan).not.toContain("Physics");
  expect(JSON.parse((await plan())!).items).toEqual([]);
});

for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("notification controls offline and at large text",async({page,context},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar,true);
      await context.setOffline(true);
      await tap(page,ar?"تفعيل الإشعارات":"Enable notifications");
      const panel=page.locator(".android-alerts");
      await expect(panel).toContainText(ar?"التوقيت تقريبي":"Timing is approximate");
      for(const size of ["phone","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:680});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await panel.screenshot({path:info.outputPath(size+".png")});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(".android-alerts").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>v.id)).toEqual([]);
        for(const button of await panel.locator("button").all()){
          await button.tap({trial:true,timeout:4000});
        }
      }
      await tap(page,ar?"إيقاف الإشعارات":"Disable notifications");
      await expect(panel.getByRole("button",{name:ar?"تفعيل الإشعارات":"Enable notifications",exact:true})).toBeVisible();
    });
  });
}
