import { useEffect, useRef, useState, type ReactNode } from "react";
import { DreamGroup } from "./Dream";
import { DragHandle } from "./DragHandle";
import { Tally } from "./Completion";
import { Icon } from "./icons";
import { dayLabel, timeLabel, type Language } from "./labels";
import { DreamPhoto } from "./PhotoPicker";
import type { Scheduled } from "./steps";
import "./board.css";

const words = {
  ar: { title:"ترتيب اللوحة", save:"حفظ الترتيب", cancel:"إلغاء", earlier:"تقديم", later:"تأخير",
    expand:"تكبير", shrink:"تصغير", hint:"اسحب من المقبض أو استخدم الأسهم. اختر حجم كل بطاقة.",
    failed:"تعذّر حفظ الترتيب. أعد المحاولة أو ألغِ التغييرات.", saved:"حُفظ ترتيب اللوحة",
    wide:"كبيرة", regular:"عادية", position:"الموضع", inside:"أهداف الحلم" },
  en: { title:"Arrange board", save:"Save layout", cancel:"Cancel", earlier:"Move up", later:"Move down",
    expand:"Enlarge", shrink:"Shrink", hint:"Drag the handle or use the arrows. Choose each card’s size.",
    failed:"Couldn’t save the layout. Try again or cancel changes.", saved:"Board layout saved",
    wide:"Large", regular:"Standard", position:"Position", inside:"Dream goals" },
};
type Layout = { order:number[]; large:number[] };
type Tile = { group?:boolean; id:number; title:string; goals:Scheduled[] };
const key = "vima.board.v1";

function readLayout():Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(saved?.order) && Array.isArray(saved.large)) return saved;
  } catch { /* Local preferences may be unavailable. */ }
  return {order:[],large:[]};
}

function groupCards(steps:Scheduled[], order:number[]) {
  const rank = new Map(order.map((id,i)=>[id,i]));
  const position = (step:Scheduled)=>rank.get(step.id) ?? order.length;
  const groups = new Map<string|number, Tile>();
  for (const step of [...steps].sort((a,b)=>position(a)-position(b))) {
    const name = step.dream ?? step.id;
    const group = groups.get(name);
    if (group) group.goals.push(step);
    else groups.set(name,{group:!!step.dream,id:step.id,title:step.dream ?? step.goal,goals:[step]});
  }
  return [...groups.values()];
}

type Props = { steps:Scheduled[]; lang:Language; now:string; children:(step:Scheduled)=>ReactNode };

export function Board({steps, lang, now, children}:Props) {
  const [layout,setLayout] = useState(readLayout);
  const [editing,setEditing] = useState(false);
  const [saved,setSaved] = useState(false);
  const groups = groupCards(steps,layout.order);
  const text = words[lang];
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setEditing(false);
    trigger.current?.focus({preventScroll:true});
  }
  function tile(step:Scheduled) {
    return <div key={step.id} className={layout.large.includes(step.id) ? "tile large" : "tile"}>
      {children(step)}
    </div>;
  }
  return <>
    <div className="board-tools">
    <Tally steps={steps} lang={lang}/>
    <button className="arrange-button" ref={trigger} aria-haspopup="dialog" onClick={()=>{setSaved(false);setEditing(true);}}>
      <Icon name="arrange"/>{text.title}
    </button>
    </div>
    <span className="sr-complete" aria-live="polite">{saved && text.saved}</span>
    <div className="collection">
      {groups.map(({id,title,goals,group})=>group ?
        <DreamGroup key={id} name={title} goals={goals} lang={lang} now={now}>
          <div className="collection">{goals.map(tile)}</div>
        </DreamGroup> : tile(goals[0]))}
    </div>
    {editing && <Arrange lang={lang} groups={groups} layout={layout} cancel={close}
      save={value=>{setLayout(value);setSaved(true);close();}}/>}
  </>;
}

function Arrange({lang,groups,layout,cancel,save}:{
  lang:Language;groups:Tile[];layout:Layout;cancel:()=>void;save:(value:Layout)=>void;
}) {
  const t = words[lang];
  const modal = useRef<HTMLDialogElement>(null);
  const [items,setItems] = useState(groups);
  const [large,setLarge] = useState(layout.large);
  const [error,setError] = useState(false);
  const [notice,setNotice] = useState("");
  useEffect(()=>{ modal.current?.showModal(); },[]);

  function dismiss() {
    modal.current?.close();
    cancel();
  }

  function commit() {
    const order = items.flatMap(item=>item.goals.map(goal=>goal.id));
    const value = {order, large:large.filter(id=>order.includes(id))};
    try { localStorage.setItem(key,JSON.stringify(value)); }
    catch { setError(true); return; }
    modal.current?.close();
    save(value);
  }

  function list(rows:Tile[],parent?:Tile) {
    function move(from:number,to:number) {
      if (from===to || to<0 || to>=rows.length) return;
      const copy = [...rows];
      const [row] = copy.splice(from,1);
      copy.splice(to,0,row);
      if (parent) setItems(items.map(item=>item===parent ? {...item,goals:copy.flatMap(child=>child.goals)} : item));
      else setItems(copy);
      requestAnimationFrame(()=>{
        const focused = document.activeElement;
        if (focused && modal.current?.contains(focused)) focused.scrollIntoView({block:"nearest"});
      });
      setNotice(row.title+" · "+t.position+" "+(to+1)+" / "+rows.length);
    }
    return <ol className="sort-list">
      {rows.map(({title,id,goals,group},index)=>{
        const big = large.includes(id);
        const first = goals[0];
        const duplicate = rows.some(other=>other.id!==id && other.title===title);
        const description = duplicate ? [first.action,dayLabel(first.date,lang),timeLabel(first.time,lang),index+1].join(" · ") : "";
        const name = duplicate ? title+" · "+description : title;
        return <li key={id}>
          <div className="sort-title">
            {first.photo && !group ? <DreamPhoto image={first.photo} lang={lang}/> : <Icon name={group?"dream":"goal"}/>}
            <div><bdi>{title}</bdi>{description && <small>{description}</small>}</div>
            {rows.length>1 && <DragHandle move={to=>move(index,to)}/>}
          </div>
          <div className="sort-tools">
            <button type="button" aria-label={t.earlier+" "+name} aria-disabled={!index}
              onClick={()=>move(index,index-1)}><Icon name="earlier"/></button>
            <button type="button" aria-label={t.later+" "+name} aria-disabled={index===rows.length-1}
              onClick={()=>move(index,index+1)}><Icon name="later"/></button>
            {!group && <button type="button" className="resize" aria-label={(big?t.shrink:t.expand)+" "+name}
              onClick={()=>{
                setLarge(big ? large.filter(value=>value!==id) : [...large,id]);
                setNotice(title+" · "+(big?t.regular:t.wide));
              }}><Icon name={big?"shrinkCard":"expandCard"}/>{big?t.shrink:t.expand}</button>}
          </div>
        </li>;
      })}
    </ol>;
  }
  return <dialog className="arranger" ref={modal} aria-labelledby="arrange-title" onCancel={dismiss}>
    <h2 id="arrange-title"><Icon name="arrange"/>{t.title}</h2>
    <p>{t.hint}</p>
    <div className="sort-scroll">
      {list(items)}
      {items.filter(item=>item.group).map(item=><section key={item.id}>
        <h3>{t.inside} · <bdi>{item.title}</bdi></h3>
        {list(item.goals.map(goal=>({id:goal.id,title:goal.goal,goals:[goal]})),item)}
      </section>)}
    </div>
    <span className="sr-complete" aria-live="polite">{notice}</span>
    {error && <p role="alert">{t.failed}</p>}
    <div className="actions">
      <button className="primary" onClick={commit}><Icon name="check"/>{t.save}</button>
      <button className="cancel" onClick={dismiss}>{t.cancel}</button>
    </div>
  </dialog>;
}
