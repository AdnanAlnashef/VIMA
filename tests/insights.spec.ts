import {test,expect,type Page} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const base={goal:"Library",action:"Read",date:"2026-12-29",time:"10:00"};
const done={completedAt:"2026-12-31T08:00:00Z"};
async function harvest(page:Page,rows:object[],en=false,day="2026-12-31"){
  await page.clock.setFixedTime(new Date(day+"T12:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.locator("#goal").waitFor();
  await page.evaluate(async rows=>{
    await new Promise<void>((resolve,reject)=>{
      const db=indexedDB.open("vima");
      db.onsuccess=()=>{
        const tx=db.result.transaction("steps","readwrite");
        rows.forEach(row=>{
          if("samplePhoto" in row){
            const data=document.createElement("canvas").toDataURL("image/jpeg").split(",")[1];
            const image=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
            Object.assign(row,{originalPhoto:image,photo:image,memory:{note:"Finish line",image,revision:1}});
          }
          tx.objectStore("steps").add(row);
        });
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error);
      };
    });
  },rows);
  if(en) await page.evaluate(()=>localStorage.setItem("vima.display",JSON.stringify({language:"en",theme:"dark"})));
  await page.reload();
  await page.getByRole("button",{name:en?"Highlights":"الحصاد",exact:true}).tap();
  const panel=page.locator(".insights");
  await panel.locator("summary").first().tap({timeout:3000});
  return panel;
}
for(const en of [true,false]) test("weekly evidence "+en,async({page})=>{
  const panel=await harvest(page,[{...base,...done,reading:{target:2,titles:["A"],editions:[{title:"A",baseline:0,position:30,pages:30,finishedAt:done.completedAt}]}},
    {...base,goal:"Study",stages:[{id:"1",name:"A",doneAt:done.completedAt},{id:"2",name:"B"}]},
    {...base,goal:"Hidden",isPrivate:true}],en);
  await expect(panel).toContainText(en?"Completed sessions 1":"الجلسات المنجزة 1");
  await expect(panel).toContainText(en?"Late 1":"متأخرة 1");
  await expect(panel).toContainText("31/12/2026 11:00");
  await expect(panel).toContainText(en?"Books finished 1":"الكتب المنتهية 1");
  await expect(panel).toContainText(en?"Stages 1 / 2":"المراحل 1 / 2");
  await expect(panel).not.toContainText("Hidden");
    const audit=await new AxeBuilder({page}).include(".insights").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await page.setViewportSize({width:320,height:650});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test("AC64",async({page})=>{
  const panel=await harvest(page,Array.from({length:10},(_,i)=>({...base,action:"R"+i,...(i<6?done:i<8?{skippedAt:done.completedAt}:{}),
    ...(i?{}:{reading:{target:1,titles:["A"],editions:[{title:"A",baseline:0,position:30,pages:30,finishedAt:done.completedAt}]}})})),true);
  await panel.getByText("How was this calculated?").tap({timeout:3000});
  await expect(panel).toContainText("Pending 2");
  await panel.getByRole("group",{name:"R8"}).getByText("Done").tap();
  await panel.getByRole("group",{name:"R9"}).getByText("Missed").tap();
  await expect(panel).toContainText("70%");
  await panel.getByRole("group",{name:"R0"}).getByText("Missed").tap();
  await expect(panel).toContainText("60%");
  await expect(panel).toContainText("Books finished 1");
});

test("AC65",async({page})=>{
  const date="2027-01-03";
  await page.addInitScript(()=>localStorage.setItem("vima.availability.v1",JSON.stringify([{id:"a",date:"2027-01-03",start:600,end:840,busy:false,weekly:false}])));
  const panel=await harvest(page,[{...base,date},{...base,date,goal:"Training",action:"Run"}],true);
  await panel.getByText("Ignore", {exact:true}).tap({timeout:3000});
  await panel.getByText("Reconsider").tap();
  await panel.getByText("Move Read").tap();
  await panel.locator("select").selectOption({index:1});
  await panel.getByText("Preview move").tap();
  await expect(panel).toContainText("03/01/2027 10:00 →");
  await panel.getByText("Confirm move").tap();
  await expect(panel).toContainText("Move saved");
});

test("AC66",async({page})=>{
  const rows=Array.from({length:12},(_,i)=>{
    const date=new Date(Date.UTC(2026,10,29+Math.floor(i/3)*7+i%3)).toISOString().slice(0,10);
    return {...base,date,completedAt:date+"T07:00:00Z"};
  });
  const panel=await harvest(page,[...rows,...[1,2].map(i=>({...base,...done,goal:"Work",jobResult:{count:0,revision:String(i)}}))],true);
  await expect(panel).toContainText("12 sessions across 4 full weeks");
  await expect(panel).toContainText("2 search sessions");
  await expect(panel).toContainText("another job title");
});

test("AC67",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("vima.availability.v1",JSON.stringify([{id:"a",date:"2026-12-31",start:780,end:900,busy:false,weekly:false}])));
  const panel=await harvest(page,[base],true);
  await panel.getByText("Compare time").tap({timeout:3000});
  await panel.getByLabel("Hours needed").fill("4");
  await panel.getByText("Check availability").tap();
  await expect(panel).toContainText("Shortfall · 2 h");
  await panel.getByText("Free up time",{exact:true}).tap();
  await panel.getByText("Add supporting goal",{exact:true}).tap();
  await expect(panel).toContainText("Supporting goal added without a booking");
});

test("AC68",async({page})=>{
  const panel=await harvest(page,[{...base,reading:{target:1,titles:["A"],editions:[{title:"A",baseline:40,position:55,pages:200,
    log:[{at:done.completedAt,added:15},{at:done.completedAt,added:0}]}]}}],true);
  await panel.getByText("Monthly review").tap({timeout:3000});
  await expect(panel).toContainText("01/12/2026 – 31/12/2026");
  await expect(panel).toContainText("New pages 15");
  await expect(panel).toContainText("55 / 200");
  await panel.getByText("Earlier month").tap();
  await expect(panel).toContainText("New pages 0");
});

test("AC69",async({page})=>{
  const panel=await harvest(page,training(),true);
  await panel.getByText("Growth in adherence").tap({timeout:3000});
  await expect(panel).toContainText("6 / 12");
  await expect(panel).toContainText("10 / 12");
  await expect(panel).toContainText("33.3 percentage points");
});
function training(){
  return Array.from({length:24},(_,i)=>{
    const date=new Date(Date.UTC(2026,10,1+Math.floor(i/3)*7+i%3)).toISOString().slice(0,10);
    return {...base,date,...(i<6 || i>=12 && i<22?{completedAt:date+"T07:00:00Z"}:{skippedAt:date+"T09:00:00Z"})};
  });
}
test("AC69 unequal",async({page})=>{
  const panel=await harvest(page,training().slice(1),true);
  await panel.getByText("Growth in adherence").tap({timeout:3000});
  await expect(panel).not.toContainText("percentage points");
});

test("AC70",async({page})=>{
  const panel=await harvest(page,training(),true);
  await panel.getByText("Link a trait").tap({timeout:3000});
  await panel.getByLabel("Trait name").fill("Persistence");
  await panel.getByText("Save link").tap();
  await panel.getByText("Persistence · Read").tap();
  await expect(panel.locator("details").filter({hasText:"Persistence · Read"}).last()).toContainText("33.3 percentage points");
  await page.context().setOffline(true);
  await page.reload();
  await page.getByRole("button",{name:"Highlights",exact:true}).tap();
  await panel.locator("summary").first().tap();
  await expect(panel.getByText("Persistence · Read")).toBeVisible();
});

test("AC71",async({page})=>{
  const miss={...base,skippedAt:done.completedAt};
  const panel=await harvest(page,[{...miss,date:"2026-12-01"},{...base,date:"2026-12-04",completedAt:"2026-12-04T07:00:00Z"},
    miss,{...base,...done,date:"2026-12-31"},{...miss,goal:"Restart"},{...base,goal:"Unknown"},
    {...miss,goal:"Planned",planned:done.completedAt,activityBreak:true}],true);
  await expect(panel).toContainText("Returned to Read");
  await expect(panel).toContainText("3 days");
  await expect(panel).toContainText("2 days");
  await expect(panel.getByText("Start with five minutes",{exact:false})).toHaveCount(1);
});

test("AC72",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2025-07-01",end:"2026-06-30"})));
  const event={...base,date:"2026-06-30",completedAt:"2026-06-30T06:00:00Z",achievedAt:"2026-06-30T06:00:00Z"};
  await harvest(page,[event,{...event,isPrivate:true,goal:"Secret",samplePhoto:true},
    {...base,...done,action:"Outside"}],true,"2026-06-30");
  await expect(page.getByText("Finish line")).toHaveCount(0);
  await page.getByText("Your year in VIMA").tap({timeout:3000});
  const story=page.getByRole("dialog");
  await expect(story).toContainText("Finish line");
  await expect(story).not.toContainText("Outside");
  await expect(story).toContainText("What I imagined");
  await expect(story.locator("img")).toHaveCount(2);
  await expect.poll(()=>story.locator("img").evaluateAll(images=>images.every(img=>(img as HTMLImageElement).naturalWidth>0))).toBe(true);
  await story.getByText("Text only").tap();
  await expect(story.locator("img")).toHaveCount(0);
  await story.getByText("Detailed report").tap();
  await expect(story).toContainText("01/07/2025");
  await story.getByText("Close", {exact:true}).tap();
  await expect(page.getByText("Finish line")).toHaveCount(0);
});

for(const day of ["2026-06-29","2026-06-30"])test("AC72 Arabic text "+day,async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2025-07-01",end:"2026-06-30"})));
  await harvest(page,[{...base,date:"2026-06-28",completedAt:"2026-06-28T07:00:00Z",memory:{note:"تجربة نصية",revision:1}}],false,day);
  const trigger=page.getByRole("button",{name:/عامك في VIMA/});
  if(day.endsWith("29"))return expect(trigger).toHaveCount(0);
  await trigger.tap();
  const dialog=page.locator(".annual");
  await expect(dialog).toContainText("تجربة نصية");
  await expect(dialog.locator("img")).toHaveCount(0);
  await expect(dialog).not.toContainText("ما حقّقته");
  await dialog.getByText("التقرير التفصيلي",{exact:true}).tap();
  const audit=await new AxeBuilder({page}).include(".annual").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await page.setViewportSize({width:320,height:640});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

async function year(page:Page,rows:object[]){
  await page.addInitScript(()=>localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2026-01-01",end:"2026-12-31"})));
  await harvest(page,rows,true);
  await page.getByText("Your year in VIMA").tap();
}
test("AC73",async({page})=>{
  await year(page,[{...base,...done,goal:"Books",memory:{note:"Kept",revision:1},reading:{target:1,titles:["Novel"],editions:[{title:"Novel",finishedAt:done.completedAt,pages:20,baseline:0,position:20}]}},base,{...base,action:"Study"}]);
  const report=page.locator(".annual");
  await report.getByText("Detailed report").tap();
  await expect(report).toContainText("Unconfirmed sessions 2");
  await expect(report).toContainText("100%");
  await expect(report).toContainText("Novel");
  await page.context().setOffline(true);
  await report.getByRole("button",{name:"Confirm done"}).first().tap();
  await expect(report).toContainText("Unconfirmed sessions 1");
  await report.getByRole("button",{name:"Confirm missed"}).tap();
  await expect(report).toContainText("66.7%");
  await expect(report).toContainText("Kept");
  await expect(report).toContainText("Novel");
});

test("AC73 preserves a corrected execution time on failed write and retry",async({page})=>{
  await year(page,[base]);
  const report=page.locator(".annual");
  await report.getByText("Detailed report").tap();
  const stamp=report.getByLabel("Actual execution time");
  const done=report.getByRole("button",{name:"Confirm done"});
  await stamp.fill("2027-01-01T10:00");
  await done.tap();
  await expect(report.getByRole("alert")).toBeVisible();
  await stamp.fill("2026-12-30T09:10");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await done.tap();
  await expect(report.getByRole("alert")).toContainText("Could not save");
  await expect(stamp).toHaveValue("2026-12-30T09:10");
  await done.tap();
  await expect(report).toContainText("Executed 30/12/2026 09:10");
  await expect(report).toContainText("Overall adherence · 100%");
});

test("AC74",async({page})=>{
  await year(page,[{...base,...done,duration:30}]);
  await page.locator(".annual").getByText("Close",{exact:true}).tap();
  const link=page.locator(".year-link");
  const dialog=page.locator("dialog.year");
  await link.tap();
  await page.locator("#year-end").fill("2026-12-30");
  await expect(dialog).toContainText("Leaving · Read · 30 min");
  await dialog.getByText("Cancel",{exact:true}).tap();
  await link.tap();
  await expect(page.locator("#year-end")).toHaveValue("2026-12-31");
  await page.locator("#year-start").fill("2026-06-01");
  await expect(dialog).toContainText("Both periods combined · 1 · 30 min");
  await page.locator("#year-end").fill("2026-12-30");
  await dialog.getByText("Save period",{exact:true}).tap();
  await page.getByText("Your year in VIMA").tap();
  const story=page.locator(".annual");
  await story.getByText("Detailed report").tap();
  await expect(story).toContainText("Executed during the period 0");
  await expect(story).toContainText("Executed 31/12/2026 11:00");
});

test("AC74 overlapping periods count weekly sessions once and protect private outcomes",async({page})=>{
  await year(page,[{...base,weekly:{days:[2,3],minutes:"30",exceptions:{}},records:{
    "2026-12-29":{time:"10:00",duration:30,completedAt:"2026-12-29T07:00:00Z"},
    "2026-12-30":{time:"10:00",duration:30,completedAt:"2026-12-30T07:00:00Z"}}},
    {...base,...done,action:"Confidential",isPrivate:true,duration:20}]);
  await page.locator(".annual").getByText("Close",{exact:true}).tap();
  await page.locator(".year-link").tap();
  await page.locator("#year-start").fill("2026-12-30");
  const dialog=page.locator("dialog.year");
  await expect(dialog).toContainText("Both periods combined · 2 · 60 min");
  await expect(dialog).not.toContainText("Confidential");
  await dialog.getByText("Save period",{exact:true}).tap();
  await page.getByText("Your year in VIMA").tap();
  await page.locator(".annual").getByText("Detailed report").tap();
  await expect(page.locator(".annual")).toContainText("Recorded minutes 50");
});

test("AC75",async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(payload:string)=>{localStorage.setItem("alertPlan",payload);return true;}
  }}));
  await harvest(page,[{...base,date:"2026-12-30",weekly:{days:[3,4],minutes:"30",exceptions:{}},
    records:{"2026-12-30":{time:"10:00",duration:30,completedAt:"2026-12-30T07:00:00Z",memory:{note:"First chapter",revision:1}}}},
    {...base,goal:"Other",action:"Run",date:"2027-01-03"}],true);
  const plan=()=>page.evaluate(()=>localStorage.getItem("alertPlan"));
  await expect.poll(plan).toContain("Library");
  await expect(page.locator(".reminder-trigger")).toBeVisible();
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  const manage=page.getByText("Manage goals and archive",{exact:true});
  await manage.tap({timeout:3000});
  const dialog=page.locator(".goal-manager");
  await dialog.getByText("Library",{exact:true}).tap();
  await dialog.getByText("Delete permanently",{exact:true}).tap();
  await expect(dialog).toContainText("Exports and older backups");
  await dialog.getByText("Cancel",{exact:true}).tap();
  await expect(dialog).toContainText("First chapter");
  await dialog.getByText("Archive goal",{exact:true}).tap();
  await dialog.getByText("Confirm archive",{exact:true}).tap();
  await expect.poll(plan).not.toContain("Library");
  await expect(page.locator(".reminder-trigger")).toHaveCount(0);
  await expect.poll(plan).toContain("Other");
  await page.context().setOffline(true);
  await page.reload();
  await page.getByRole("button",{name:"Today",exact:true}).tap();
  await expect(page.getByText("Library",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  await manage.tap();
  await dialog.getByText("Library",{exact:true}).tap();
  await expect(dialog).toContainText("First chapter");
  await dialog.getByText("Delete permanently",{exact:true}).tap();
  await dialog.getByText("Confirm permanent deletion",{exact:true}).tap();
  await expect(dialog.getByText("Library",{exact:true})).toHaveCount(0);
  await expect(dialog).toContainText("Other");
});

test("AC75 prevents a stale deletion and preserves the newer note",async({page})=>{
  await harvest(page,[{...base,...done,memory:{note:"Original",revision:1}}],true);
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  await page.getByText("Manage goals and archive",{exact:true}).tap();
  const dialog=page.locator(".goal-manager");
  await dialog.getByText("Library",{exact:true}).tap();
  await dialog.getByText("Delete permanently",{exact:true}).tap();
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      const store=tx.objectStore("steps");
      const read=store.get(1);
      read.onsuccess=()=>store.put({...read.result,memory:{note:"Newer",revision:2}});
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
    };
  }));
  await dialog.getByText("Confirm permanent deletion",{exact:true}).tap();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  await page.getByText("Manage goals and archive",{exact:true}).tap();
  await dialog.getByText("Library",{exact:true}).tap();
  await expect(dialog).toContainText("Newer");
});

test("AC75 private archive stays protected and its memory survives in the private year",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2026-01-01",end:"2026-12-31"})));
  await harvest(page,[base,{...base,...done,isPrivate:true,goal:"سري",memory:{note:"ذكرى خاصة",revision:1}}]);
  await page.getByRole("button",{name:"لوحتي",exact:true}).tap();
  await page.getByText("إدارة الأهداف والأرشيف").tap();
  const dialog=page.locator(".goal-manager");
  await expect(dialog).not.toContainText("سري");
  await dialog.getByText("فتح الأهداف الخاصة").tap();
  await dialog.getByText("سري",{exact:true}).tap();
  await dialog.getByText("أرشفة الهدف").tap();
  const result=await new AxeBuilder({page}).include(".goal-manager").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(result.violations).toEqual([]);
  await page.setViewportSize({width:320,height:640});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await dialog.getByText("تأكيد الأرشفة").tap();
  await expect(dialog.getByRole("status")).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("ذكرى خاصة");
  await page.getByRole("button",{name:"الحصاد",exact:true}).tap();
  await page.getByText("عامك في VIMA").tap();
  await expect(page.locator(".annual")).toContainText("ذكرى خاصة");
});

test("AC75 archiving the last goal stops active scheduling without losing the archive",async({page})=>{
  await harvest(page,[{...base,date:"2026-12-31"}],true);
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  const open=page.getByText("Manage goals and archive",{exact:true});
  await open.tap();
  const dialog=page.locator(".goal-manager");
  await dialog.getByText("Library",{exact:true}).tap();
  await dialog.getByText("Archive goal",{exact:true}).tap();
  await dialog.getByText("Confirm archive",{exact:true}).tap();
  await expect(dialog.getByRole("status")).toContainText("Goal archived");
  await page.reload();
  await expect(page.locator(".reminder-trigger")).toHaveCount(0);
  await page.getByRole("button",{name:"Calendar",exact:true}).tap();
  await expect(page.getByText("Library",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"My board",exact:true}).tap();
  await open.tap();
  await expect(dialog.getByText("Library",{exact:true})).toBeVisible();
});
