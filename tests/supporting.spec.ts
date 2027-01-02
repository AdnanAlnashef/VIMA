import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const action=(p:Page,name:string)=>p.getByRole('button',{name}).first().tap({timeout:5000});
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:5000});
async function open(page:Page,ar=true,withHours=true,second=false){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(({withHours,second})=>new Promise<void>(resolve=>{
    const date="2031-06-01";
    if(withHours)localStorage.setItem("vima.availability.v1",JSON.stringify([
      {id:"a",date,start:600,end:780,busy:false,weekly:false},
      {id:"b",date,start:720,end:840,busy:false,weekly:false},
      {id:"c",date,start:660,end:720,busy:true,weekly:false}
    ]));
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      store.add({date,time:"16:00",goal:"Study",action:"Read"});
      store.add({date,time:"12:00",goal:"Hidden",action:"Private",isPrivate:true});
      if(second)store.add({date,time:"18:00",goal:"Music",action:"Sing"});
      tx.oncomplete=()=>resolve();
    };
  }),{withHours,second});
  await page.reload();
  await page.locator(".entry").filter({hasText:"Study"}).tap();
  await tap(page,ar?"مقارنة الوقت":"Compare time");
}
async function compare(page:Page,ar=true,hours="٤"){
  await page.getByLabel(ar?"الساعات المطلوبة":"Hours needed",{exact:true}).fill(hours);
  await tap(page,ar?"حساب المتاح":"Check availability");
}
test("supporting goal explains four vs two, ignoring writes nothing and approval never books",async({page,context})=>{
  await open(page);
  await compare(page);
  const panel=page.locator(".supporting");
  await expect(panel).toContainText("العجز · ساعتان");
  await expect(panel).not.toContainText("Hidden");
  await tap(page,"تجاهل الاقتراح");
  await expect(page.locator(".linked-goal")).toHaveCount(0);
  await tap(page,"مقارنة الوقت");
  await compare(page);
  await action(page,"تحرير وقت");
  await context.setOffline(true);
  await tap(page,"إضافة الهدف المساند");
  await expect(page.locator(".linked-goal")).toHaveCount(1);
  await page.reload();
  await tap(page,"لوحتي");
  await expect(page.locator(".linked-goal")).toContainText("تحرير وقت");
  await tap(page,"التقويم");
  await expect(page.locator(".entries .step-card")).toHaveCount(1);
  await tap(page,"توزيع الوقت");
  await expect(page.locator(".free-list")).toContainText("المتاح 120 دقيقة");
});

test.describe("english",()=>{
  test.use({locale:"en"});
test("incomplete days are unknown, fully occupied time is zero",async({page})=>{
  await open(page,false,false);
  await compare(page,false,"4");
  const panel=page.locator(".supporting");
  await expect(panel.getByRole("alert")).toContainText("missing");
  await expect(panel).not.toContainText("Shortfall");
  await page.evaluate(()=>localStorage.setItem("vima.availability.v1",JSON.stringify([
    {id:"a",date:"2031-06-01",start:720,end:780,busy:false,weekly:false}
  ])));
  await page.getByLabel("Through date",{exact:true}).fill("2031-06-02");
  await tap(page,"Check availability");
  await expect(panel.getByRole("alert")).toContainText("missing");
  await page.getByLabel("Through date",{exact:true}).fill("2031-06-01");
  await tap(page,"Check availability");
  await expect(panel).toContainText("Available · 0 min");
  await expect(panel).toContainText("Shortfall · 4 h");
});

test("stale comparison never links an obsolete suggestion",async({page})=>{
  await open(page,false);
  await compare(page,false,"4");
  await action(page,"Extend deadline");
  await page.evaluate(()=>localStorage.setItem("vima.availability.v1",JSON.stringify([
    {id:"a",date:"2031-06-01",start:540,end:900,busy:false,weekly:false}
  ])));
  await tap(page,"Add supporting goal");
  await expect(page.locator(".supporting [role=alert]")).toContainText("changed");
  await expect(page.locator(".linked-goal")).toHaveCount(0);
  await tap(page,"Check availability");
  await expect(page.locator(".supporting")).toContainText("enough");
  await expect(page.locator(".support-route")).toHaveCount(0);
});

test("failed write retains the draft and prevents repeated active goals",async({page})=>{
  await open(page,false);
  await compare(page,false,"3.5");
  await action(page,"Reduce scope");
  await page.getByLabel("Supporting goal name").fill("Focus on chapter one");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(){
      IDBObjectStore.prototype.put=put;
      throw new DOMException("Full","QuotaExceededError");
    };
  });
  await tap(page,"Add supporting goal");
  await expect(page.locator(".supporting [role=alert]")).toBeVisible();
  await expect(page.getByLabel("Supporting goal name")).toHaveValue("Focus on chapter one");
  await tap(page,"Add supporting goal");
  const linked=page.locator("dialog .linked-goal");
  await expect(linked).toContainText("Focus on chapter one");
  await tap(page,"Compare time");
  await compare(page,false,"3.5");
  await action(page,"Reduce scope");
  await page.getByLabel("Supporting goal name").fill("Focus on chapter one");
  await tap(page,"Add supporting goal");
  await expect(page.locator(".supporting [role=alert]")).toContainText("already");
  await expect(linked).toHaveCount(1);
  await tap(page,"Ignore suggestion");
  await action(page,"Complete supporting goal");
  await action(page,"Undo supporting goal completion");
  await expect(linked.getByRole("button")).toHaveText("Complete supporting goal");
});


test("undo cannot revive a duplicate active goal",async({page})=>{
  await open(page,false);
  for(let i=0;i<2;i++){
    if(i) await tap(page,"Compare time");
    await compare(page,false,"4");
    await page.locator(".support-route").first().tap();
    await tap(page,"Add supporting goal");
    await expect(page.locator("dialog .linked-goal")).toHaveCount(i+1);
    if(!i)await page.locator("dialog .linked-goal button").tap();
  }
  await page.locator("dialog .linked-goal button").first().tap();
  await expect(page.locator("dialog .linked-goal [role=alert]")).toContainText("already");
});

test("a delayed write never replaces a different goal in the dialog",async({page})=>{
  await open(page,false,true,true);
  await compare(page,false,"4");
  await page.locator(".support-route").first().tap();
  await page.evaluate(()=>{
    const proto=IDBTransaction.prototype;
    const complete=Object.getOwnPropertyDescriptor(proto,"oncomplete")!;
    Object.defineProperty(proto,"oncomplete",{...complete,set(fn){
      if(this.mode!=="readwrite") return complete.set!.call(this,fn);
      Object.defineProperty(proto,"oncomplete",complete);
      complete.set!.call(this,()=>window.addEventListener("finish-write",()=>fn.call(this),{once:true}));
    }});
  });
  await tap(page,"Add supporting goal");
  await page.keyboard.press("Escape");
  await page.locator(".entry").filter({hasText:"Music"}).tap();
  await page.evaluate(async()=>{window.dispatchEvent(new Event("finish-write"));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  await expect(page.locator("dialog[open] dd").first()).toHaveText("Music");
  await expect(page.locator("dialog[open] .linked-goal")).toHaveCount(0);
});

});
for(const locale of ["ar","en"]) for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("supporting evidence and choices stay accessible at large sizes",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      const panel=page.locator(".supporting");
      async function audit(name:string){
        expect(await page.locator("dialog[open]").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".supporting").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        await page.locator("dialog[open]").screenshot({path:info.outputPath(name+".png")});
      }
      await compare(page,ar,"0");
      await expect(panel.getByRole("alert")).toBeVisible();
      await audit("invalid");
      await compare(page,ar,ar?"٣٫٥":"3.5");
      await expect(panel.locator(".support-route")).toHaveCount(3);
      await audit("proof");
      await action(page,ar?"تمديد المهلة":"Extend deadline");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await tap(page,ar?"إضافة الهدف المساند":"Add supporting goal");
      await expect(page.locator("dialog .linked-goal")).toHaveCount(1);
      await action(page,ar?"إنهاء الهدف المساند":"Complete supporting goal");
      await expect(page.locator("dialog .linked-goal")).toContainText(ar?"مكتمل":"Completed");
    });
  });
}
