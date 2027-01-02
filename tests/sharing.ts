import {expect,type Page} from "@playwright/test";
export async function sharing(p:Page,ar=false){
 await p.addInitScript(ar=>localStorage.setItem("vima.display",JSON.stringify({language:ar?"ar":"en",theme:ar?"dark":"light"})),ar);
 await p.goto("http://localhost:4186/VIMA/");
 await p.locator("#goal").waitFor();
 await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
 const bytes=await p.evaluate(async()=>Array.from(new Uint8Array(await (await fetch("./vima-192.png")).arrayBuffer())));
 await p.evaluate(bytes=>new Promise<void>(resolve=>{
  const db=indexedDB.open("vima");db.onsuccess=()=>{
   const tx=db.result.transaction("steps","readwrite");
   for(const [i,goal] of ["Reading ١٢","Training","PRIVATE","MONEY"].entries()){
    tx.objectStore("steps").add({goal,photo:new Uint8Array(bytes).buffer,action:i?"=1+2":"Read",date:"2027-01-02",time:"08:00",completedAt:"2027-01-02T05:00:00Z",
     isPrivate:i===2,goalCurrency:i===3?"USD":undefined,funding:i===3?{cost:"52761",previous:"0",extra:"0",priority:"high",source:"",deadline:""}:undefined,
     memory:{note:"SecretNote"+i,revision:1}});
   }
   tx.oncomplete=()=>{db.result.close();resolve();};
  };
 }),bytes);
 await p.reload();await p.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
 await p.context().setOffline(true);
 await p.getByRole("button",{name:ar?"الحصاد":"Highlights",exact:true}).click();
 await expect(p.locator("body")).toBeVisible();
}
