import {scaled} from "./money";
import type {Scheduled,Transition} from "./steps";
import type {Wallet,Goal} from "./wallet";

export type Fund={balance:string;currency:string;added:string;entry:number;extra?:string};
export function latest(years?:Record<string,Transition>){
 const end=Object.keys(years??{}).filter(k=>years?.[k].fund).sort().at(-1);
 return end?years![end].fund:undefined;
}
export function carry(w:Wallet,g:Goal){
 const prior=latest(g.years);
 if(!prior)return;
 const added=w.entries.slice(prior.entry).reduce((sum,e)=>sum+(e.shares?.[g.id]??0n),0n);
 return {prior,added:added>0n?added:0n};
}
export function legacyAdded(row:Scheduled){
 const prior=latest(row.years);
 const value=scaled(row.funding?.extra||"0")-scaled(prior?.extra||"0");
 return value>0n?value:0n;
}
