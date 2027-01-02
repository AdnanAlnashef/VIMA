import {test,expect} from "@playwright/test";
import {allocate,createWallet,post,moveGoal,correct} from "../src/wallet";
import {carry} from "../src/carry";
test("AC-095 new cash is separate from reprioritization and old period",()=>{
 const w=createWallet("USD","Bank","200","2030-06-01");
 w.goals=["Car","Bike"].map(name=>({id:name,name,cost:"1000",currency:"USD",locked:0n,weight:0,tasks:[],
 years:{"2030-12-31":{choice:"keep",before:name,title:name,day:"2030-12-31",fund:{balance:name==="Car"?"200":"0",currency:"USD",added:"0",entry:1}}}}));
 const day="2031-01-01",car=w.goals[0];
 post(w,"deposit","main","40",day);
 expect(allocate(w,day)[0].funded).toBe(2400000n);
 expect(carry(w,car)?.added).toBe(400000n);
 moveGoal(w,1,0);
 expect(carry(w,w.goals[0])?.added).toBe(0n);
 moveGoal(w,1,0);
 correct(w,w.entries[1].id,"30",day);
 expect(carry(w,car)?.added).toBe(300000n);
 expect(car.years!["2030-12-31"].fund!.balance).toBe("200");
});
test("AC-095 wallet annual snapshot remains available after reopening",async({page:p})=>{
 await p.clock.setFixedTime(new Date("2031-01-01T09:00:00+03:00"));
 await p.addInitScript(()=>{
  localStorage.setItem("vima.display",JSON.stringify({language:"en"}));
  localStorage.setItem("vima.year",JSON.stringify({mode:"custom",start:"2030-01-01",end:"2030-12-31"}));
 });
 await p.goto("http://localhost:4186/VIMA/");
 const tap=(name:string)=>p.getByRole("button",{name,exact:true}).click();
 await tap("Wallet");
 const d=p.locator(".wallet");
 await d.locator("[name=base]").selectOption("USD");
 await d.locator("[name=opening]").fill("200");
 await tap("Review balance");await tap("Approve");
 await tap("New financial goal");await d.locator("[name=name]").fill("Laptop");await d.locator("[name=cost]").fill("500");
 await tap("New financial goal");await tap("Approve");await expect(d).toContainText("40%");
 await d.getByText("Close").click();await tap("Highlights");await p.getByText("Your year in VIMA").click();
 await p.locator(".rollover summary").click();await tap("Continue");await tap("Confirm choice");
 await expect(p.locator(".rollover [role=status]")).toContainText("200 USD");
 await p.locator(".annual").getByText("Close").click();await tap("Wallet");
 await tap("Record transaction");await d.locator("[name=value]").fill("40");await tap("Record transaction");await tap("Approve");
 await expect(d.locator(".cash-grid")).toBeVisible();await expect(d).toContainText("240 USD");await p.context().setOffline(true);await p.reload();await tap("Wallet");
 await expect(d.locator(".carry")).toContainText("Added this period · 40 USD");
 await expect(d.locator(".carry")).toContainText("200 USD");
});
