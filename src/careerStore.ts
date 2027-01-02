export type Entry={id:string;revision:string;kind:string;status?:string;title:string;place:string;from:string;to:string;notes:string};
export class CareerConflict extends Error {}

// Separate from appointments so a profile can never produce a reminder.
type Change<T>={before:T;after?:undefined}|{before?:T;after:T};
export type Phrase=Partial<Record<"role"|"work"|"tool"|"verb"|"count"|"result"|"custom",string>>;
export type Disclosure=Record<string,string>;
export type Version={disclosure?:Disclosure;language?:"ar"|"en";phrases?:Record<string,Partial<Record<"ar"|"en",Phrase>>>;id:string;revision:string;name:string;purpose:string;sections:{kind:string;ids:string[]}[]};
export function careerEntries(change?:Change<Entry>){
  return records<Entry>("vima-career",change);
}
export function versions(change?:Change<Version>){
  return records<Version>("vima-cv",change);
}
function records<T extends {id:string;revision:string}>(database:string,change?:Change<T>){
  return new Promise<T[]>((resolve,reject)=>{
    const open=indexedDB.open(database,1);
    open.onerror=()=>reject(open.error);
    open.onupgradeneeded=()=>{
      const store=open.result.createObjectStore("entries",{keyPath:"id"});
      if(database==="vima-cv")store.createIndex("name","name",{unique:true});
    };
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction("entries",change?"readwrite":"readonly");
        const store=tx.objectStore("entries");
        let conflict=false;
        let result:T[]=[];
        tx.onabort=()=>reject(conflict?new CareerConflict():tx.error);
        tx.oncomplete=()=>{if(change)recordWrite();resolve(result);};
        function read(){
          const request=store.getAll();
          request.onsuccess=()=>{result=request.result;};
        }
        if(!change){read();return;}
        const {before,after}=change;
        const id=change.after?.id??change.before?.id;
        if(!id){tx.abort();return;}
        const current=store.get(id);
        current.onsuccess=()=>{
          if(current.result?.revision!==before?.revision){
            conflict=true;tx.abort();return;
          }
          if(after)store.put({...after,revision:crypto.randomUUID()});
          else store.delete(id);
          read();
        };
      }catch(error){reject(error);}
      finally{db.close();}
    };
  });
}
import {recordWrite} from "./writeCount";
