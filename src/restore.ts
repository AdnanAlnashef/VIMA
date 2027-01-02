import {collect,derive,keys,prefs,type Snapshot} from "./backup";
import {allRecords} from "./steps";

function valid(rows:unknown[],kind:string){
 const ids=new Set();
 for(const value of rows){
  if(!value||typeof value!=="object"||!("id" in value)||ids.has(value.id))throw Error();
  ids.add(value.id);
  const r=value as Record<string,unknown>;
  if(kind==="steps"){
   if(r.id===-2&&Array.isArray(r.rows)){valid(r.rows,"steps");continue;}
   if(r.id===-1&&["accounts","entries","goals","debts"].every(k=>Array.isArray(r[k]))&&typeof r.protected==="bigint")continue;
   if(typeof r.id!=="number"||!Number.isSafeInteger(r.id)||r.id<1||
     !["goal","action","date"].every(k=>typeof r[k]==="string"))throw Error();
  }else if(typeof r.id!=="string"||typeof r.revision!=="string"||
    (kind==="cv"?typeof r.name!=="string"||!Array.isArray(r.sections):typeof r.title!=="string"))throw Error();
 }
}
export async function inspect(file:File,password:string){
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(new TextDecoder().decode(bytes.slice(0,6))!=="VIMA01")throw Error();
 const key=await derive(password,bytes.slice(6,22));
 const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(22,34)},key,bytes.slice(34));
 const snapshot:Snapshot=JSON.parse(new TextDecoder().decode(data),(k,v)=>{
  if(["__proto__","prototype","constructor"].includes(k))throw Error();
  if(v&&typeof v==="object"&&Object.keys(v).length===1){
   if(typeof v.$bytes==="string")return Uint8Array.from(atob(v.$bytes),c=>c.charCodeAt(0)).buffer;
   if(typeof v.$integer==="string")return BigInt(v.$integer);
  }
  return v;
 });
 if(new Date(snapshot.created).toISOString()!==snapshot.created)throw Error();
 for(const kind of ["steps","career","cv"] as const){
  if(!Array.isArray(snapshot[kind]))throw Error();
  valid(snapshot[kind],kind);
 }
 for(const [k,v] of Object.entries(snapshot.settings)){
  if(typeof v!=="string"||(!keys.includes(k)&&!k.startsWith("vima.ics.uid.")))throw Error();
 }
 return snapshot;
}

function write(dbName:string,action:(store:IDBObjectStore)=>void){
 return new Promise<void>((resolve,reject)=>{
  const req=indexedDB.open(dbName,1);
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction(dbName==="vima"?"steps":"entries","readwrite");
    tx.onabort=()=>reject(tx.error);tx.oncomplete=()=>resolve();
    try{action(tx.objectStore(tx.objectStoreNames[0]));}catch(error){tx.abort();reject(error);}
   }catch(e){reject(e);}finally{db.close();}
  };
 });
}
const marker="vima.restoring";
async function install(s:Snapshot){
 for(const [name,rows] of [["vima-career",s.career],["vima-cv",s.cv]] as const){
  await write(name,store=>{store.clear();for(const row of rows)store.add(row);});
 }
 for(const key of Object.keys(prefs()))localStorage.removeItem(key);
 for(const [k,v] of Object.entries(s.settings))localStorage.setItem(k,v);
 // Commit the main records and remove the rollback copy in one transaction.
 await write("vima",store=>{store.clear();for(const row of s.steps)store.add(row);});
 localStorage.removeItem(marker);
}
export async function recover(){
 const journal=(await allRecords()).find(r=>r&&typeof r==="object"&&"id" in r&&r.id===-3) as {previous:Snapshot}|undefined;
 if(journal)await install(journal.previous);
 else localStorage.removeItem(marker);
}
export function interrupted(){try{return !!localStorage.getItem(marker);}catch{return false;}}
export async function replace(s:Snapshot){
 if(interrupted())throw Error();
 const previous=await collect();
 localStorage.setItem(marker,"1");
 try{
  await write("vima",store=>store.add({id:-3,previous}));
  await install(s);
 }catch(error){
  await recover();throw error;
 }
 if(typeof BroadcastChannel!=="undefined"){
  const channel=new BroadcastChannel("vima-privacy");channel.postMessage("restore");channel.close();
 }
 location.reload();
}
