import {useState} from "react";
import {latinDigits} from "./digits";
import {numericDate,type Language} from "./labels";
import {completedIn,milestones,performed} from "./periodFacts";
import type {Scheduled} from "./steps";
import type {Wallet} from "./wallet";
import {LocalFile} from "./LocalFile";
import "./sharing.css";

function card(name:string,date:string,ar:boolean){
 const canvas=document.createElement("canvas");canvas.width=canvas.height=1080;
 const c=canvas.getContext("2d")!;
 const gradient=c.createLinearGradient(0,0,880,1080);
 gradient.addColorStop(0,"#103344");gradient.addColorStop(1,"#006e62");
 c.fillStyle=gradient;c.fillRect(0,0,1080,1080);
 c.strokeStyle="#83e7d3";c.lineWidth=3;
 for(let i=0;i<10;i++){
  c.beginPath();c.arc(1010,110,80+22*i,0,Math.PI*2);c.stroke();
 }
 c.fillStyle="#edc27f";c.beginPath();c.arc(540,220,90,0,Math.PI*2);c.fill();
 c.strokeStyle="#103344";c.lineWidth=16;c.lineCap="round";
 c.beginPath();c.moveTo(500,220);c.lineTo(530,248);c.lineTo(584,190);c.stroke();
 c.textAlign="center";c.direction=ar?"rtl":"ltr";c.fillStyle="#fff";
 c.font='600 44px "Readex Pro Variable",sans-serif';c.fillText(ar?"من إنجازاتي":"A milestone",540,395);
 c.font='700 68px "Readex Pro Variable",sans-serif';
 const lines:string[]=[];let line="";
 for(const ch of name){
  if(c.measureText(line+ch).width>900){lines.push(line);line="";}
  line+=ch;
 }
 lines.push(line);
 const h=Math.min(90,300/lines.length);
 c.save();c.translate(540,590);c.scale(h/90,h/90);
 lines.forEach((v,i)=>c.fillText(v,0,(i-(lines.length-1)/2)*90+20));c.restore();
 c.fillStyle="#a4f3e1";c.font="500 44px sans-serif";c.direction="ltr";
 c.fillText(numericDate(date),540,834);c.font="bold 46px sans-serif";c.fillText("V I M A",540,978);
 return canvas.toDataURL("image/png");
}
export function Award({rows,wallet,lang}:{rows:Scheduled[];wallet?:Wallet;lang:Language}){
 const ar=lang==="ar";
 const allowed=rows.filter(r=>!r.isPrivate && !r.finance && !r.goalCurrency && !r.funding &&
   ![...wallet?.goals??[],...wallet?.archive??[]].some(g=>g.legacy===r.id));
 const items=[...milestones(allowed),...completedIn(allowed,{start:"0001",end:"9999"}).map(s=>({name:s.goal,date:performed(s).slice(0,10)}))]
  .map(x=>({...x,name:latinDigits(x.name)})).filter((x,i,a)=>a.findIndex(y=>y.name===x.name && y.date===x.date)===i);
 const [choice,choose]=useState<{key:string;url:string}>();
 const key=(x:typeof items[number])=>JSON.stringify([x.date,x.name]);
 const item=items.find(x=>key(x)===choice?.key);
 if(!items.length)return null;
 return <details className="share-panel award" onToggle={e=>{if(!e.currentTarget.open)choose(undefined);}}>
  <summary>{ar?"بطاقة إنجاز":"Achievement card"}</summary>
  <p>{ar?"تضم البطاقة العنوان والتاريخ فقط. راجع العنوان قبل الحفظ.":"Only the title and date appear. Check the title before saving."}</p>
  <label>{ar?"الإنجاز":"Achievement"}<select value={item?choice?.key:""} onChange={e=>{
   const found=items.find(x=>key(x)===e.target.value);
   choose(found?{key:key(found),url:card(found.name,found.date,ar)}:undefined);
  }}><option value="">{ar?"اختر إنجازًا":"Choose an achievement"}</option>
  {items.map(x=><option key={key(x)} value={key(x)}>{x.name} · {numericDate(x.date)}</option>)}</select></label>
  {item && choice && <div key={choice.key}><img src={choice.url} alt={item.name+" · "+numericDate(item.date)}/>
   <LocalFile ar={ar} label={ar?"حفظ صورة PNG":"Save PNG"} file={()=>new File([Uint8Array.from(atob(choice.url.split(",")[1]),c=>c.charCodeAt(0))],"VIMA-card.png",{type:"image/png"})}/>
  </div>}
 </details>;
}
