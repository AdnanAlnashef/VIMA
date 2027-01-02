export type Entry={id:string;revision:string;kind:string;title:string;place:string;from:string;to:string;notes:string};
export class CareerConflict extends Error {}

// Separate from appointments so a profile can never produce a reminder.
export function careerEntries(change?:{before:Entry;after?:undefined}|{before?:Entry;after:Entry}){
  return new Promise<Entry[]>((resolve,reject)=>{
    const open=indexedDB.open("vima-career",1);
    open.onerror=()=>reject(open.error);
    open.onupgradeneeded=()=>open.result.createObjectStore("entries",{keyPath:"id"});
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction("entries",change?"readwrite":"readonly");
        const store=tx.objectStore("entries");
        let conflict=false;
        let result:Entry[]=[];
        tx.onabort=()=>reject(conflict?new CareerConflict():tx.error);
        tx.oncomplete=()=>resolve(result);
        function read(){
          const request=store.getAll();
          request.onsuccess=()=>{result=request.result;};
        }
        if(!change){read();return;}
        const {before,after}=change;
        const id=change.after?change.after.id:change.before.id;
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
