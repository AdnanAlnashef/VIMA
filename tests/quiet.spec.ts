import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T06:00:00+03:00"));
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(s:string)=>{localStorage.setItem("projection",s);return true;}
  }}));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      for(const isPrivate of [true,false])tx.objectStore("steps").add({date:"2031-06-01",time:"08:00",isPrivate,goal:isPrivate?"Secret":"Physics",action:isPrivate?"Hidden":"Read"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"الهدوء والملخص الصباحي":"Quiet hours and morning summary");
}
const plan=(p:Page)=>p.evaluate(()=>JSON.parse(localStorage.getItem("projection")!));
test("optional summary and overnight quiet hours persist offline without private titles",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  const panel=page.locator(".quiet-hours");
  await expect(panel.getByRole("switch").first()).toHaveAttribute("aria-checked","false");
  expect((await plan(page)).items).toHaveLength(2);
  await panel.getByRole("switch").first().tap();
  await panel.getByRole("switch").last().tap();
  await tap(page,"حفظ الإعدادات");
  await expect.poll(async()=>(await plan(page)).quiet).toEqual({start:1320,end:420});
  const payload=await plan(page);
  expect(JSON.stringify(payload)).not.toMatch(/Secret|Hidden/);
  expect(payload.items.filter((x:{summary?:number})=>x.summary)).toEqual([
    expect.objectContaining({summary:2,at:Date.parse("2031-06-01T07:00:00+03:00")})]);
  await page.reload();
  await tap(page,"التقويم");
  await tap(page,"الهدوء والملخص الصباحي");
  for(const toggle of await panel.getByRole("switch").all()){
    await expect(toggle).toHaveAttribute("aria-checked","true");
    await toggle.tap();
  }
  await tap(page,"حفظ الإعدادات");
  await expect.poll(async()=>(await plan(page)).items.length).toBe(2);
  expect((await plan(page)).quiet).toBeUndefined();
});

test("invalid ranges, storage failure and retry preserve the last valid settings",async({page})=>{
  await open(page);
  const panel=page.locator(".quiet-hours");
  for(const toggle of await panel.getByRole("switch").all())await toggle.tap();
  const end=panel.getByLabel("نهاية الهدوء");
  const save=()=>tap(page,"حفظ الإعدادات");
  const error=panel.getByRole("alert");
  await end.fill("22:00");await save();
  await expect(error).toContainText("مختلفين");
  await end.fill("07:01");await save();
  await expect(error).toContainText("خارج");
  const morning=panel.getByLabel("وقت الملخص");
  await morning.fill("12:00");await save();
  await expect(error).toContainText("الظهر");
  await morning.fill("07:01");
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="vima.quiet.v1"){
        Storage.prototype.setItem=write;
        throw new DOMException("Full","QuotaExceededError");
      }
      write.call(this,key,value);
    };
  });
  await save();
  await expect(error).toContainText("لم تُحفظ");
  expect((await plan(page)).quiet).toBeUndefined();
  await save();
  await expect.poll(async()=>(await plan(page)).quiet.end).toBe(421);
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("quiet and summary settings at phone size and large text",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      const panel=page.locator(".quiet-hours");
      for(const toggle of await panel.getByRole("switch").all())await toggle.tap();
      for(const size of ["phone","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:680});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await panel.screenshot({path:info.outputPath(size+".png")});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(".quiet-hours").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button,input").all())await target.tap({trial:true,timeout:4000});
      }
    });
  });
}

test("summary counts a dismissed but unfinished appointment",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-01",time:"05:30",goal:"Draw",action:"Art",
        reminders:{"2031-06-01":{time:"05:30",revision:"dismissed"}}});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,"التقويم");
  await tap(page,"الهدوء والملخص الصباحي");
  await page.getByRole("switch",{name:"ملخص صباحي"}).tap();
  await tap(page,"حفظ الإعدادات");
  await expect.poll(async()=>(await plan(page)).items.find((x:{summary?:number})=>x.summary)?.summary).toBe(3);
  expect((await plan(page)).items).toHaveLength(3);
});
test("failed sync shows a warning at the settings and can be retried",async({page})=>{
  await open(page);
  await page.evaluate(()=>{
    const bridge=window.VimaAlerts!;
    const sync=bridge.sync;
    bridge.sync=()=>{bridge.sync=sync;return false;};
  });
  const panel=page.locator(".quiet-hours");
  await panel.getByRole("switch").first().tap();
  await tap(page,"حفظ الإعدادات");
  await expect(panel.getByRole("alert")).toContainText("الهاتف");
  await expect(panel.getByRole("status")).toHaveCount(0);
  await tap(page,"حفظ الإعدادات");
  await expect.poll(async()=>(await plan(page)).quiet).toEqual({start:1320,end:420});
});
