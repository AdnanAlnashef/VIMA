import {careerEntries,versions} from "./careerStore";
import {allRecords} from "./steps";

export const keys=["vima.display","vima.board.v1","vima.books.v1","vima.availability.v1","vima.quiet.v1","vima.year"];
export function prefs(){
 return Object.fromEntries(Object.keys(localStorage).filter(k=>keys.includes(k)||k.startsWith("vima.ics.uid.")).map(k=>[k,localStorage.getItem(k)!]));
}
export async function collect(){
 const [steps,career,cv]=await Promise.all([allRecords(),careerEntries(),versions()]);
 return {created:new Date().toISOString(),steps,career,cv,settings:prefs()};
}
export type Snapshot=Awaited<ReturnType<typeof collect>>;
function encode(bytes:ArrayBuffer){
 let text="";
 for(let i=0;i<bytes.byteLength;i+=8192)text+=String.fromCharCode(...new Uint8Array(bytes.slice(i,i+8192)));
 return btoa(text);
}
export function pack(value:Snapshot){
 return new TextEncoder().encode(JSON.stringify(value,(_,x)=>typeof x==="bigint"?{$integer:String(x)}:x instanceof ArrayBuffer?{$bytes:encode(x)}:x));
}
export async function derive(password:string,salt:Uint8Array<ArrayBuffer>){
 const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function encrypt(password:string){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const data=pack(await collect());
 const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},await derive(password,salt),data);
 return new File(["VIMA01",salt,iv,encrypted],"VIMA-backup.vima",{type:"application/octet-stream"});
}
