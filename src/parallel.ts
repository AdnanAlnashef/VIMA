import type {priorityPlan} from "./priority";

export type Inputs=Extract<ReturnType<typeof priorityPlan>,{payments:unknown}>;
const min=(a:bigint,b:bigint)=>a<b?a:b;
const sum=(a:bigint,b:bigint)=>a+b;

export function deadlines({targets,payments}:Inputs,dataEnd:string){
  return targets.map((goal,i)=>({i,date:goal.deadline}))
    .filter(({i,date})=>date && targets[i].need && date>=payments[0].date && date<dataEnd)
    .sort((a,b)=>a.date.localeCompare(b.date));
}

// Reserve earlier deadlines first across the capacity still free before each date.
// The cumulative fraction avoids losing a rounding remainder on the last payday.
export function distribute(data:Inputs,parallel:boolean,until:string,limit?:bigint){
  const {payments,targets}=data;
  const free=payments.map(p=>p.amount);
  const owed=targets.map(g=>g.need);
  const shares=targets.map(()=>payments.map(()=>0n));
  function grant(i:number,j:number,amount:bigint){
    shares[i][j]+=amount;
    owed[i]-=amount;
    free[j]-=amount;
  }
  const dated=deadlines(data,until);
  if(parallel){
    for(const {i,date} of dated){
      const end=payments.filter(p=>p.date<=date).length;
      const capacity=free.slice(0,end).reduce(sum,0n);
      if(!capacity)continue;
      const need=min(owed[i],capacity);
      let prior=0n;
      for(let j=0;j<end;j++){
        const through=prior+free[j];
        const portion=through*need/capacity-prior*need/capacity;
        const amount=limit!==undefined && i===dated[0].i?min(limit,min(free[j],owed[i])):portion;
        grant(i,j,amount);
        prior=through;
      }
    }
  }
  for(let j=0;j<free.length;j++){
    for(let i=0;i<owed.length && free[j];i++){
      if(parallel && limit!==undefined && i===dated[0]?.i && payments[j].date<=dated[0].date)continue;
      grant(i,j,min(free[j],owed[i]));
    }
  }
  const total=payments.reduce((n,p,j)=>n+p.amount-free[j],0n);
  const goals=targets.map((goal,i)=>{
    let left=goal.need;
    let gap=goal.need;
    const timeline=shares[i].map((share,j)=>{
      left-=share;
      if(payments[j].date<=goal.deadline)gap=left;
      return {share,left,balance:goal.saved+goal.need-left};
    });
    return {timeline,gap,finish:timeline.findIndex(p=>!p.left)};
  });
  return {total,goals};
}

export type Decision={method:"priority"|"deadlines";limit?:string;inputs:string};
export function signature(data:Inputs){
  return JSON.stringify(data,(_,v)=>typeof v==="bigint"?v.toString():v);
}

export async function fingerprint(inputs:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(inputs));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}
