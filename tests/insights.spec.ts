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
        rows.forEach(row=>tx.objectStore("steps").add(row));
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
  await expect(panel).toContainText(en?"Completed sessions 1":"الجلسات المنجزة ١");
  await expect(panel).toContainText(en?"Late 1":"متأخرة ١");
  await expect(panel).toContainText("2026-12-31T11:00");
  await expect(panel).toContainText(en?"Books finished 1":"الكتب المنتهية ١");
  await expect(panel).toContainText(en?"Stages 1 / 2":"المراحل ١ / ٢");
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
  await expect(panel).toContainText("2027-01-03T10:00 →");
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
  await expect(panel).toContainText("2026-12-01 – 2026-12-31");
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
