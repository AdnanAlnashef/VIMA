import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
const panel=(p:Page)=>p.locator("section.university");
async function open(page:Page,ar=true,prep=false){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  if(prep){
    await page.evaluate(()=>new Promise<void>(resolve=>{
      const db=indexedDB.open("vima");
      db.onsuccess=()=>{
        const tx=db.result.transaction("steps","readwrite");
        tx.objectStore("steps").add({date:"2031-06-01",time:"07:00",goal:"Physics",action:"Prepare",duration:30});
        tx.oncomplete=()=>resolve();
      };
    }));
    await page.reload();
  }
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"موعد جامعي":"University appointment");
}
async function draft(page:Page,ar=true,kind="submission"){
  const form=panel(page);
  await form.getByLabel(ar?"المادة":"Subject",{exact:true}).fill("Physics");
  await form.getByRole("radio",{name:kind==="exam"?(ar?"امتحان":"Exam"):(ar?"تسليم مشروع":"Project submission"),exact:true}).check();
  await form.locator("input[type=date]").fill("2031-06-01");
  await form.locator("input[type=time]").fill("08:00");
}
test("a completed preparation leaves the fixed submission pending with its own offline reminder",async({page,context})=>{
  await open(page,true,true);
  await context.setOffline(true);
  await draft(page);
  await tap(page,"حفظ الموعد");
  const card=page.locator(".step-card").filter({hasText:"تسليم مشروع"});
  await expect(card).toHaveCount(1);
  await page.locator(".step-card").filter({hasText:"Prepare"}).getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(page.locator(".step-card").filter({hasText:"Prepare"}).locator(".finished")).toBeVisible();
  await expect(card).toContainText("بانتظار التأكيد");
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.reload();
  await page.locator(".reminder-trigger").tap();
  const due=page.locator(".reminder-due");
  await expect(due).toHaveCount(1);
  await expect(due).toContainText("تسليم مشروع");
  await due.getByRole("button",{name:"تأكيد التسليم"}).tap();
  await expect(page.locator(".reminder-result")).toBeVisible();
  await page.locator(".reminder-result").getByRole("button",{name:"تراجع",exact:true}).tap();
  await expect(due).toHaveCount(1);
});

test("a fixed exam cannot be paused, moved or skipped by another plan",async({page})=>{
  await open(page);
  await draft(page,true,"exam");
  await tap(page,"حفظ الموعد");
  await tap(page,"تفاصيل التوقيت");
  await expect(page.getByRole("button",{name:"نقل الموعد"})).toHaveCount(0);
  await tap(page,"تخفيف نشاط أو إيقافه");
  await expect(page.locator(".activity-break option").filter({hasText:"Physics"})).toHaveCount(0);
  await tap(page,"خطة مؤقتة");
  await page.getByLabel("اسم الخطة",{exact:true}).fill("Finals");
  await page.getByLabel("بداية الجلسة",{exact:true}).fill("08:00");
  await tap(page,"معاينة الخطة");
  await expect(page.locator(".temporary [role=alert]")).toContainText("يتعارض");
});
test("conflicts can only change the flexible session",async({page})=>{
  await open(page,true,true);
  await draft(page,true,"exam");
  await panel(page).locator("input[type=time]").fill("07:05");
  await tap(page,"حفظ الموعد");
  await expect(panel(page).getByRole("status")).toContainText("امتحان");
  await tap(page,"موعد جامعي");
  await draft(page);
  await panel(page).locator("input[type=time]").fill("07:20");
  await tap(page,"حفظ الموعد");
  await expect(page.locator(".clash")).toHaveCount(1);
  await expect(page.locator(".clash button")).toHaveCount(0);
});

test("correct invalid and duplicate entries and retry failed storage without adding twice",async({page})=>{
  await open(page);
  const area=panel(page);
  const save=()=>tap(page,"حفظ الموعد");
  await save();
  await expect(area.getByRole("alert")).toContainText("المادة");
  await draft(page,true,"exam");
  await area.locator("input[type=time]").fill("06:59");
  await save();
  await expect(area.getByRole("alert")).toContainText("المستقبل");
  await area.locator("input[type=time]").fill("08:00");
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(){
      IDBObjectStore.prototype.add=add;
      this.transaction.abort();
      return {} as IDBRequest<IDBValidKey>;
    };
  });
  await save();
  await expect(area.getByRole("alert")).toContainText("تعذّر");
  await expect(area.getByLabel("المادة")).toHaveValue("Physics");
  await save();
  await expect(area.getByRole("status")).toContainText("امتحان");
  await tap(page,"موعد جامعي");
  await draft(page,true,"exam");
  await area.getByLabel("المادة").fill(" physics ");
  await save();
  await expect(area.getByRole("alert")).toContainText("مسجّل");
  await expect(page.locator(".entries .entry")).toHaveCount(1);
  await tap(page,"إلغاء");
  await page.locator(".entries .entry").tap();
  await tap(page,"تعديل الخطوة");
  const editor=page.locator("dialog[open] .university-form");
  await editor.locator("input[type=time]").fill("09:00");
  await tap(page,"حفظ التعديل");
  await expect(editor).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2031-06-01T08:30:00+03:00"));
  await page.reload();
  await expect(page.locator(".entry").filter({hasText:"امتحان"})).toHaveCount(1);
  await expect(page.locator(".reminder-trigger")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2031-06-01T09:00:00+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".reminder-trigger")).toBeVisible();
});
test("only flexible preparation can be skipped and Android keeps the submission reminder",async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(s:string)=>{localStorage.setItem("projection",s);return true;}
  }}));
  await open(page,true,true);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").put({id:1,date:"2031-06-01",time:"08:00",goal:"Physics",action:"Prepare",duration:30});
      tx.oncomplete=()=>resolve();
    };
  }));
  await draft(page);
  await tap(page,"حفظ الموعد");
  const actions=page.locator(".clash button");
  await expect(actions).toHaveCount(1);
  await expect(actions).toContainText("Prepare");
  await actions.tap();
  await tap(page,"تأكيد التخطّي");
  const projection=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("projection")!).items);
  await expect.poll(projection).toEqual([expect.objectContaining({key:"2|2031-06-01|08:00",title:"Physics",body:"تسليم مشروع",university:"submission"})]);
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("university form and feedback at phone size and large print",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      await draft(page,ar);
      const area=panel(page);
      const audit=async(name:string)=>{
        await area.screenshot({path:info.outputPath(name+".png")});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("section.university").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await area.locator("button,input").all())await target.tap({trial:true,timeout:4000});
      };
      await audit("phone");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await area.locator("input[type=time]").fill("06:30");
      await tap(page,ar?"حفظ الموعد":"Save appointment");
      await expect(area.getByRole("alert")).toBeVisible();
      await audit("zoom");
      await area.locator("input[type=time]").fill("08:00");
      await tap(page,ar?"حفظ الموعد":"Save appointment");
      await expect(area.getByRole("status")).toContainText(ar?"تسليم مشروع":"Project submission");
      await audit("saved");
    });
  });
}

test("switching language updates the university type and reminder",async({page})=>{
  await open(page);await draft(page);await tap(page,"حفظ الموعد");
  await expect(panel(page).getByRole("status")).toBeVisible();
  await tap(page,"اللغة والمظهر");
  await page.getByRole("radio",{name:"English"}).check();
  await tap(page,"Save preferences");
  await expect(page.locator(".entry")).toContainText("Project submission");
  await page.clock.setFixedTime(new Date("2031-06-01T08:01:00+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await page.locator(".reminder-trigger").tap();
  await expect(page.locator(".reminder-due")).toContainText("Project submission");
  await page.locator(".reminder-due").getByRole("button",{name:"Confirm submission"}).tap();
  await expect(page.locator(".reminder-result")).toBeVisible();
});
async function replaceEvent(page:Page,isPrivate:boolean){
  await page.evaluate(isPrivate=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").put({id:1,date:"2031-06-01",time:"08:00",goal:"Physics",action:"تسليم مشروع",university:"submission",duration:1,isPrivate});
      tx.oncomplete=()=>resolve();
    };
  }),isPrivate);
}
test("a stale exam card cannot confirm a replacement submission",async({page})=>{
  await open(page);await draft(page,true,"exam");await tap(page,"حفظ الموعد");
  await expect(page.locator(".entry")).toContainText("امتحان");
  await replaceEvent(page,false);
  await tap(page,"أنجزت");
  await expect(page.locator(".step-card [role=alert]")).toBeVisible();
  await page.reload();
  await expect(page.locator(".step-card")).toContainText("بانتظار التأكيد");
});
test("duplicate checks do not disclose private appointments",async({page})=>{
  await open(page);await replaceEvent(page,true);
  await draft(page);await tap(page,"حفظ الموعد");
  await expect(panel(page).getByRole("status")).toBeVisible();
  await expect(page.locator(".entry")).toHaveCount(1);
});
