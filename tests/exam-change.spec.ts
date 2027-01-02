import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:5000});
const panel=(p:Page)=>p.locator("section.exam-change");
async function setup(page:Page,ar=true,move=false,weekly=false){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(([move,weekly])=>new Promise<void>(resolve=>{
    localStorage.setItem("vima.availability.v1",JSON.stringify([1,2,3,4,5,6,7].map(i=>({
      id:String(i),date:"2031-06-0"+i,start:540,end:660,busy:false,weekly:false
    }))));
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      store.add({goal:"Physics",action:"Exam",university:"exam",date:"2031-06-06",time:"09:00",alarms:{"2031-06-06":true}});
      store.add({goal:"Music",action:"Practice",date:"2031-06-05",time:move?"09:45":"09:00",duration:move?30:120,weekly:weekly?{days:[4],minutes:"120",exceptions:{}}:undefined});
      tx.oncomplete=()=>resolve();
    };
  }),[move,weekly]);
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"خطة التحضير":"Study plan");
  await tap(page,ar?"معاينة التحضير":"Preview preparation");
  await tap(page,ar?"عرض بدائل الأنشطة":"Show activity alternatives");
  await tap(page,ar?"اعتماد التحضير":"Approve preparation");
  await expect(page.locator("section.study [role=status]")).toContainText(ar?"اعتُمد":"approved");
}
async function edit(page:Page,date:string,ar=true){
  await page.locator(".entries .entry").filter({hasText:ar?"امتحان":"Exam"}).filter({hasNotText:ar?"تحضير":"preparation"}).tap();
  const dialog=page.getByRole("dialog");
  await dialog.locator("button.primary").first().tap();
  await dialog.locator("input[type=date]").fill(date);
  await dialog.locator("button[type=submit]").tap();
  await expect(dialog).toHaveCount(0);
}
function rows(page:Page){
  return page.evaluate(()=>new Promise<import("../src/steps").Scheduled[]>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>resolve(read.result);
    };
  }));
}
test("a new deadline survives rejection and offline reload, only the approved difference is applied",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await page.locator(".step-card").filter({hasText:"تحضير للامتحان"}).first().getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(page.locator(".finished").first()).toBeVisible();
  const before=await rows(page);
  await edit(page,"2031-06-08");
  await expect(panel(page)).toContainText("Music");
  await expect(panel(page).locator(".study-diff")).toHaveCount(2);
  const changed=await rows(page);
  expect(changed[0].date).toBe("2031-06-08");
  expect(changed[0].alarms).toEqual({"2031-06-08":true});
  expect(changed.slice(1)).toEqual(before.slice(1));
  await tap(page,"إبقاء الخطة الحالية");
  await page.reload();
  await tap(page,"التقويم");
  expect(await rows(page)).toEqual(changed);
  await tap(page,"مراجعة فروق التحضير");
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
  const after=await rows(page);
  expect(after[0].date).toBe("2031-06-08");
  expect(after[1].skippedAt).toBeFalsy();
  expect(after.slice(2,6)).toEqual(before.slice(2,6));
  expect(after[6].date).toBe("2031-06-06");
});
test("an earlier exam only removes conflicting future preparation and restores a moved activity",async({page})=>{
  await setup(page,true,true);
  expect((await rows(page))[1].time).toBe("10:00");
  await edit(page,"2031-06-04");
  await expect(panel(page)).toContainText("Music");
  await expect(panel(page)).toContainText("لا يتّسع");
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
  const after=await rows(page);
  expect(after[0].date).toBe("2031-06-04");
  expect(after[6].skippedAt).toBeTruthy();
  expect(after[1].time).toBe("09:45");
});
test("a stale restoration cannot overwrite another window",async({page})=>{
  await setup(page);
  await edit(page,"2031-06-08");
  await expect(panel(page)).toContainText("Music");
  await page.evaluate(()=>localStorage.removeItem("vima.availability.v1"));
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("alert")).toBeVisible();
  const after=await rows(page);
  expect(after[1].skippedAt).toBeTruthy();
  expect(after[6].date).toBe("2031-06-05");
});
test("weekly exception is restored without modifying the series",async({page})=>{
  await setup(page,true,false,true);
  const old=(await rows(page))[1];
  expect(old.records?.["2031-06-05"].skippedAt).toBeTruthy();
  await edit(page,"2031-06-07");
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
  const activity=(await rows(page))[1];
  expect(activity.weekly).toEqual(old.weekly);
  expect(activity.records?.["2031-06-05"]).toBeUndefined();
});
test("failed batch rolls back and the new Android alarm stays scheduled",async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(s:string)=>{localStorage.setItem("projection",s);return true;}
  }}));
  await setup(page);
  await edit(page,"2031-06-08");
  const projection=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("projection")!).items.filter((s:{university?:string})=>s.university));
  await expect.poll(projection).toEqual([expect.objectContaining({key:"1|2031-06-08|09:00",alarm:true})]);
  const before=await rows(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    let writes=0;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      if(this.name==="steps" && ++writes===2){
        IDBObjectStore.prototype.put=put;
        this.transaction.abort();
      }
      return request;
    };
  });
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("alert")).toBeVisible();
  expect(await rows(page)).toEqual(before);
  await tap(page,"إعادة المعاينة");
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("difference preview at phone size and large print",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar",form=panel(page);
      await setup(page,ar);
      await edit(page,"2031-06-08",ar);
      await expect(form.locator(".study-diff")).toHaveCount(2);
      for(const size of ["phone","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:680});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await form.screenshot({style:"nav{visibility:hidden}",path:info.outputPath(size+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("section.exam-change").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button").all())await target.tap({trial:true,timeout:4000});
      }
      await tap(page,ar?"إبقاء الخطة الحالية":"Keep current plan");
      await expect(form.getByRole("button")).toBeVisible();
    });
  });
}

test("postponing again recovers only preparation skipped by the earlier revision",async({page})=>{
  await setup(page);
  await edit(page,"2031-06-04");
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
  expect((await rows(page))[5].skippedAt).toBeTruthy();
  await edit(page,"2031-06-08");
  await expect(panel(page).locator(".study-diff")).toHaveCount(2);
  await tap(page,"اعتماد الفروق");
  await expect(panel(page).getByRole("status")).toBeVisible();
  const after=await rows(page);
  expect(after[5].skippedAt).toBeFalsy();
  expect(after[6].skippedAt).toBeFalsy();
  expect(after[1].skippedAt).toBeFalsy();
  expect(after[6].date).toBe("2031-06-06");
});
test("completed activity and a manual skip never appear as recovery suggestions",async({page})=>{
  await setup(page,true,true);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      for(const id of [2,7]){
        const request=store.get(id);
        request.onsuccess=()=>store.put({...request.result,...(id===2?
          {completedAt:"2031-06-01T04:00:00Z"}:{skippedAt:"2031-06-01T04:00:00Z"})});
      }
      tx.oncomplete=()=>resolve();
    };
  }));
  const before=await rows(page);
  await edit(page,"2031-06-08");
  await expect(panel(page)).toContainText("لا توجد تغييرات");
  await expect(panel(page).locator(".study-diff")).toHaveCount(0);
  expect((await rows(page)).slice(1)).toEqual(before.slice(1));
});