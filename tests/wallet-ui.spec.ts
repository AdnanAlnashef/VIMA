import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
const app="http://localhost:4186/VIMA/";
const modal=(p:Page)=>p.locator("dialog.wallet");
const click=(p:Page,name:string)=>modal(p).getByRole("button",{name,exact:true}).click();
const fill=(p:Page,name:string,v:string)=>modal(p).locator('input[name="'+name+'"]:visible').fill(v);
async function start(p:Page,lang="en"){
 await p.addInitScript(language=>localStorage.setItem("vima.display",JSON.stringify({language})),lang);
 await p.clock.setFixedTime(new Date("2031-06-05T04:00:00+03:00"));
 await p.goto(app);
 await p.locator(".wallet-key:enabled").waitFor();
}
async function setup(p:Page){
 await start(p);
 await p.locator(".wallet-key").click();
 await modal(p).locator('[name="base"]').selectOption("USD");
 await fill(p,"opening","10000");
 await click(p,"Review balance");await click(p,"Approve");
 await expect(modal(p)).toContainText("10,000 USD");
}
async function goal(p:Page,name:string,value:string){
 await click(p,"New financial goal");
 await fill(p,"name",name);await fill(p,"cost",value);
 await click(p,"New financial goal");await click(p,"Approve");
 await expect(modal(p).getByText("1 · Car",{exact:true})).toBeVisible();
}
test("wallet purchase preview, cancel and offline persistence",async({page:p})=>{
 await setup(p);await goal(p,"Car","9000");await goal(p,"PC","2000");
 const d=modal(p);
 await expect(d).toContainText("50%");
 await expect(d.getByRole("button",{name:"Done",exact:true})).toHaveCount(0);
 await d.getByText("Buy or settle",{exact:true}).first().click();
 await d.locator("input[name=price]:visible").first().fill("8500");
 await click(p,"Confirm purchase");await expect(d).toContainText("1,500 USD");await click(p,"Back");
 await expect(d).toContainText("10,000 USD");
 await click(p,"Confirm purchase");await click(p,"Approve");
 await expect(d).toContainText("Achieved · Car");await expect(d).toContainText("75%");
 await p.context().setOffline(true);await p.reload();
 await expect(p.locator(".cash-summary")).toContainText("1,500 USD");
 await p.locator(".wallet-key").click();await click(p,"Transaction history");
 await expect(modal(p)).toContainText("-8,500 USD");
});
test("wallet due income, defer, receipt and correction",async({page:p})=>{
 await setup(p);await click(p,"Income and budget");
 await fill(p,"salary","800");await fill(p,"day0","5");await fill(p,"reserve","1000");
 await click(p,"Income and budget");await click(p,"Approve");
 await expect(modal(p)).toContainText("Have you received");
 await click(p,"Defer until tomorrow");await click(p,"Approve");
 await expect(modal(p).getByText(/Have you received/)).toHaveCount(0);
 await p.clock.setFixedTime(new Date("2031-06-06T08:00:00+03:00"));await p.reload();await p.locator(".wallet-key").click();
 await fill(p,"received","750");await click(p,"Confirm receipt");await click(p,"Approve");
 await expect(modal(p)).toContainText("10,750 USD");
 await click(p,"Transaction history");await modal(p).getByText("Correct",{exact:true}).first().click();
 await fill(p,"amount","500");await click(p,"Review correction");await click(p,"Approve");
 await expect(modal(p)).toContainText("10,500 USD");
 await expect(modal(p).getByText(/Have you received/)).toHaveCount(0);
});
test("wallet migration keeps a copy and isolates financial records from appointments",async({page:p})=>{
 await start(p,"ar");
 await p.evaluate(()=>new Promise<void>((resolve,reject)=>{
  const db=indexedDB.open("vima",1);
  db.onsuccess=()=>{
   const tx=db.result.transaction("steps","readwrite");
   for(const id of [1,2])tx.objectStore("steps").put({id,goal:"مشروع "+id,action:"زيارة",date:"2031-06-10",time:"1"+id+":00",goalCurrency:"USD",finance:{income:"0",version:1,currency:"USD",variable:false},funding:{previous:"100",extra:"0",cost:"200",priority:"normal",deadline:"",source:"bank"}});
   tx.oncomplete=()=>{db.result.close();resolve();};tx.onabort=()=>reject(tx.error);
  };
 }));
 await p.reload();await p.locator(".wallet-key").click();
 await expect(modal(p)).toContainText("مشروع 2");
 await fill(p,"opening","١٠٠");await click(p,"مراجعة الرصيد");await click(p,"اعتماد");
 await expect(modal(p)).toContainText("50%");
 await expect(modal(p)).not.toContainText(/[٠-٩]/);
 await click(p,"سجل العمليات");await click(p,"عرض النسخة السابقة");
 await expect(modal(p)).toContainText("مشروع 2");await click(p,"إغلاق");
 await p.reload();await expect(p.locator(".cash-summary")).toContainText("100 USD");
});

test("lock protects against withdrawals, strategy preview and substeps",async({page:p})=>{
 await setup(p);await goal(p,"Car","9000");
 await click(p,"Funding strategy");
 await modal(p).locator('[name^=locked]').fill("8000");
 await modal(p).locator('[name=mode]').selectOption("parallel");
 await modal(p).locator('[name^=weight]').fill("101");
 await click(p,"Funding strategy");
 await expect(modal(p).getByRole("alert")).toBeVisible();
 await modal(p).locator('[name^=weight]').fill("25");
 await click(p,"Funding strategy");await click(p,"Approve");
 await expect(modal(p)).toContainText("8,500 USD");
 await click(p,"Record transaction");await modal(p).locator('[name=kind]').selectOption("withdraw");
 await fill(p,"value","3000");await click(p,"Record transaction");
 await expect(modal(p).getByRole("alert")).toContainText("locked");
 await click(p,"‹ Wallet");
 await modal(p).locator("summary").filter({hasText:"Substeps"}).click();
 await fill(p,"step","Inspect");await click(p,"Add step");await click(p,"Approve");
 await modal(p).locator("summary").filter({hasText:"Substeps"}).click();
 await click(p,"Done");await click(p,"Approve");
 await expect(modal(p)).toContainText("Inspect ✓");await expect(modal(p)).toContainText("8,500 USD");
});
test("foreign account, loan, installment and report",async({page:p})=>{
 await p.emulateMedia({colorScheme:"dark"});await setup(p);
 await click(p,"Accounts and rates");await fill(p,"name","Euro");
 await modal(p).locator("[name=currency]").selectOption("EUR");
 await fill(p,"rateEUR","1.25");await fill(p,"amount","200");
 await click(p,"Add account");await click(p,"Approve");await expect(modal(p)).toContainText("10,250 USD");
 await click(p,"Debts and installments");await fill(p,"name","Bank");await fill(p,"principal","1200");await fill(p,"payment","100");
 await click(p,"Add debt");await click(p,"Approve");
 await expect(modal(p)).toContainText("10,150 USD");
 await click(p,"Debts and installments");await click(p,"Installment payment");await click(p,"Approve");
 await click(p,"Reports and outlook");await expect(modal(p)).toContainText("10,050 USD");
 await expect(modal(p)).toContainText("11/2031");
 expect(await modal(p).evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
});
test("stale approvals cannot overwrite another receipt",async({page:p})=>{
 await setup(p);await click(p,"Record transaction");await fill(p,"value","500");await click(p,"Record transaction");
 await p.evaluate(()=>new Promise<void>(resolve=>{
  const db=indexedDB.open("vima",1);db.onsuccess=()=>{
   const tx=db.result.transaction("steps","readwrite"),s=tx.objectStore("steps"),r=s.get(-1);
   r.onsuccess=()=>s.put({...r.result,version:r.result.version+1});tx.oncomplete=()=>{db.result.close();resolve();};
  };
 }));
 await click(p,"Approve");await expect(modal(p).getByRole("alert")).toBeVisible();
 await p.reload();await expect(p.locator(".cash-summary")).toContainText("10,000 USD");
});

test("wallet income goal without salary or appointment and private mode",async({page:p})=>{
 await setup(p);await goal(p,"Car","12000");
 await modal(p).getByText("Increase income through work").click();
 await click(p,"Link income goal");await click(p,"Approve");
 await modal(p).getByText("Increase income through work").click();
 await expect(modal(p).getByText("Plan first week")).toBeVisible();
 await click(p,"Edit goal");await modal(p).locator("[name=private]").check();
 await click(p,"Edit goal");await click(p,"Approve");await click(p,"Close");
 await expect(p.locator(".cash-summary")).not.toContainText("Car");
 await p.locator(".wallet-key").click();await expect(modal(p)).not.toContainText("10,000");
 await click(p,"Show private data");await expect(modal(p)).toContainText("12,000 USD");
});
test("new wallet from editor, switch rates and manual income reminders",async({page:p})=>{
 await p.addInitScript(()=>Object.assign(window,{VimaAlerts:{status:()=>"on",regularEnabled:()=>true,exact:()=>true,events:()=>"[]",sync:(payload:string)=>{sessionStorage.setItem("alerts",payload);return true;}}}));
 await start(p);
 await p.getByRole("button",{name:"Create goal in wallet",exact:true}).click();
 await fill(p,"opening","0");await click(p,"Review balance");await click(p,"Approve");
 await fill(p,"name","Laptop");await fill(p,"cost","1000");
 await click(p,"New financial goal");await click(p,"Approve");
 await click(p,"Income and budget");await fill(p,"salary","800");await fill(p,"day0","5");await click(p,"Income and budget");await click(p,"Approve");
 await expect.poll(()=>p.evaluate(()=>sessionStorage.getItem("alerts"))).toContain("wallet|2031-06-05");
 await click(p,"Confirm receipt");await click(p,"Approve");
 await expect.poll(()=>p.evaluate(()=>sessionStorage.getItem("alerts"))).not.toContain("wallet|2031-06-05");
 await expect(modal(p)).toContainText("80%");
});

test("wallet keyboard labels, accessible names and narrow screens",async({page:p})=>{
 await p.setViewportSize({width:360,height:740});
 await setup(p);await goal(p,"Car","9000");
 for(const tab of ["","Income and budget","New financial goal"]){
  if(tab)await click(p,tab);
  expect(await modal(p).evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
  const a=await new AxeBuilder({page:p}).include(".wallet").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(a.violations.map(v=>[v.id,v.nodes[0].target])).toEqual([]);
  if(tab)await click(p,"‹ Wallet");
 }
});

test("opening balance already contains the salary and should never rise twice",async({page:p})=>{
 await setup(p);await click(p,"Income and budget");
 await fill(p,"salary","800");await fill(p,"day0","5");await click(p,"Income and budget");await click(p,"Approve");
 await expect(modal(p).getByText("Already included in balance")).toBeVisible();
 await click(p,"Already included in balance");await click(p,"Approve");
 await expect(modal(p).getByRole("button",{name:"Record transaction",exact:true})).toBeVisible();
 await expect(modal(p).getByText(/Have you received/)).toHaveCount(0);
 await p.reload();await expect(p.locator(".cash-summary")).toContainText("10,000 USD");
 await p.locator(".wallet-key").click();await expect(modal(p).getByText(/Have you received/)).toHaveCount(0);
});
test("saving a financial step cannot override a newer navigation choice",async({page:p})=>{
 await start(p);
 await p.locator("#goal").fill("Car");
 await p.locator("#action").fill("Inspect");
 await p.getByRole("button",{name:"Financial goal",exact:true}).click();
 await p.getByLabel("Monthly income",{exact:true}).fill("0");
 // Select another destination synchronously, before IndexedDB can finish the save.
 const save=await p.getByRole("button",{name:"Save step",exact:true}).elementHandle();
 const board=p.getByRole("navigation").getByRole("button",{name:"My board",exact:true});
 await board.evaluate((button,submit)=>{(submit as HTMLButtonElement).click();(button as HTMLButtonElement).click();},save);
 await expect(p.getByRole("heading",{level:1})).toHaveText("My board");
 await expect(p.locator(".entry").first()).toContainText("Car");
 await expect.poll(()=>p.evaluate(()=>new Promise<number>(resolve=>{
  const db=indexedDB.open("vima",1);
  db.onsuccess=()=>{
   const r=db.result.transaction("steps").objectStore("steps").count();
   r.onsuccess=()=>{db.result.close();resolve(r.result);};
  };
 }))).toBe(1);
 await expect(p.getByRole("heading",{level:1})).toHaveText("My board");
});
