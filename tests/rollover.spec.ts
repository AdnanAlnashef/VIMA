import {test,expect} from "@playwright/test";
for(const ar of [true,false])test("annual choices preserve records and remove archived reminders "+ar,async({page:p})=>{
 await p.clock.setFixedTime(new Date("2031-06-01T09:00:00+03:00"));
 await p.addInitScript(ar=>{
  localStorage.setItem("vima.display",JSON.stringify({language:ar?"ar":"en",theme:ar?"dark":"light"}));
  localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2030-05-01",end:"2031-05-31"}));
 },ar);
 await p.goto("http://localhost:4186/VIMA/");
 await p.locator("#goal").waitFor();
 await p.evaluate(()=>new Promise<void>(resolve=>{
  const db=indexedDB.open("vima");
  db.onsuccess=()=>{
   const tx=db.result.transaction("steps","readwrite");
   for(const goal of ["Read","Train","Walk"])tx.objectStore("steps").add({goal,action:"Practice",date:"2031-06-01",time:"14:00",memory:{note:"Keep",revision:1}});
   tx.oncomplete=()=>{db.result.close();resolve();};
  };
 }));
 await p.reload();
 const tap=(name:string)=>p.getByRole("button",{name,exact:true}).click();
 await tap(ar?"الحصاد":"Highlights");
 await p.locator(".annual-open,button.private-access").filter({hasText:"VIMA"}).first().click();
 const panel=p.locator(".rollover");
 await expect(panel).toHaveCount(1,{timeout:2500});
 await panel.locator("summary").click();
 for(const [i,text] of (ar?["متابعة","تعديل","أرشفة"]:["Continue","Edit","Archive"]).entries()){
  const group=panel.locator("fieldset").filter({hasText:["Read","Train","Walk"][i]});
  await group.getByRole("button",{name:text,exact:true}).click();
  if(i===1)await group.locator("input").fill("Run");
  await group.getByRole("button",{name:ar?"تأكيد القرار":"Confirm choice"}).click();
  await expect(panel.locator("form")).toHaveCount(0);
  await expect(group.getByRole("button",{name:text,exact:true})).toHaveCount(0);
 }
 await p.context().setOffline(true);await p.reload();
 await expect(p.locator("body")).toContainText("Run");
 await expect(p.locator("body")).not.toContainText("Walk");
 const actual=await p.evaluate(()=>new Promise(resolve=>{
  const db=indexedDB.open("vima");db.onsuccess=()=>{
   const r=db.result.transaction("steps").objectStore("steps").getAll();
   r.onsuccess=()=>resolve(r.result.map(s=>[s.goal,s.memory.note,!!s.archivedAt,!!s.completedAt,!!s.skippedAt]));
  };
 }));
 expect(actual).toEqual([["Read","Keep",false,false,false],["Run","Keep",false,false,false],["Walk","Keep",true,false,false]]);
});
test("archive a migrated goal with its appointment without spending cash",async({page:p})=>{
 await p.addInitScript(()=>{
  localStorage.setItem("vima.display",JSON.stringify({language:"en"}));
  localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2025-01-01",end:"2025-12-31"}));
 });
 await p.goto("http://localhost:4186/VIMA/");await p.locator("#goal").waitFor();
 await p.evaluate(()=>new Promise<void>(resolve=>{
  const db=indexedDB.open("vima");db.onsuccess=()=>{
   const tx=db.result.transaction("steps","readwrite");
   tx.objectStore("steps").put({id:1,goal:"Car",action:"Inspect",date:"2031-06-01",time:"14:00",goalCurrency:"USD",finance:{income:"0",currency:"USD",version:1,variable:false}});
   tx.oncomplete=()=>{db.result.close();resolve();};
  };
 }));
 await p.reload();await p.locator(".wallet-key").click();
 const d=p.locator(".wallet");
 await d.locator("[name=opening]").fill("200");
 await d.getByText("Review balance").click();await d.getByText("Approve").click();
 await expect(d.locator(".cash-grid")).toBeVisible();
 await d.getByText("Close").click();await p.getByRole("button",{name:"Highlights",exact:true}).click();
 await p.getByText("Your year in VIMA").click();await p.locator(".rollover summary").click();
 await p.locator(".rollover fieldset").last().getByText("Archive",{exact:true}).click();
 await expect(p.locator(".rollover fieldset")).toHaveCount(1);
 await p.getByText("Confirm choice").click();await expect(p.locator(".rollover [role=status]")).toContainText("Archive");
 await p.reload();await expect(p.locator(".cash-summary")).toContainText("200 USD");
 await expect(p.locator(".cash-summary")).not.toContainText("Car");
});
