import { useEffect, useRef, type PointerEvent } from "react";
import { Icon } from "./icons";

// Capture only the grip. Everywhere else the list scrolls normally.
export function DragHandle({move}:{move:(index:number)=>void}) {
  const active = useRef<{id:number; update:(y:number)=>void; finish:(drop:boolean)=>void} | undefined>(undefined);
  useEffect(()=>()=>active.current?.finish(false),[]);

  function start(event:PointerEvent<HTMLSpanElement>) {
    if (!event.isPrimary || event.button!==0 || active.current) return;
    event.preventDefault();
    const grip = event.currentTarget;
    const row = grip.closest("li")!;
    const panel = grip.closest<HTMLElement>(".sort-scroll")!;
    const rows = Array.from(row.parentElement!.children);
    const origin = event.clientY;
    const scroll = panel.scrollTop;
    let pointer = origin;
    let target:Element = row;
    let frame = 0;
    grip.setPointerCapture(event.pointerId);

    function paint() {
      const area = panel.getBoundingClientRect();
      const direction = pointer < area.top+32 ? -1 : pointer > area.bottom-32 ? 1 : 0;
      if (direction) panel.scrollTop += direction*7;
      row.style.translate = "0 "+(pointer-origin+panel.scrollTop-scroll)+"px";
      target.classList.remove("drop-here");
      target = rows.find(element=>{
        if (element===row) return false;
        const rect = element.getBoundingClientRect();
        return pointer>=rect.top-5 && pointer<=rect.bottom+5;
      }) ?? row;
      if (target!==row) target.classList.add("drop-here");
      frame = requestAnimationFrame(paint);
    }

    active.current = {
      id:event.pointerId,
      update(y) {
        pointer=y;
        if (!frame && Math.abs(y-origin)>7) {
          row.classList.add("lifting");
          paint();
        }
      },
      finish(drop) {
        active.current=undefined;
        if (frame && drop) {
          cancelAnimationFrame(frame);
          paint();
        }
        cancelAnimationFrame(frame);
        row.style.translate="";
        row.classList.remove("lifting");
        target.classList.remove("drop-here");
        if (drop && frame && target!==row) move(rows.indexOf(target));
      },
    };
  }
  return <span className="drag-handle" aria-hidden="true" onPointerDown={start}
    onPointerMove={e=>{if(active.current?.id===e.pointerId) active.current.update(e.clientY);}}
    onPointerUp={e=>{
      if(active.current?.id!==e.pointerId) return;
      active.current.update(e.clientY);
      active.current.finish(true);
    }}
    onPointerCancel={()=>active.current?.finish(false)}
    onLostPointerCapture={()=>active.current?.finish(false)}>
    <Icon name="grip"/>
  </span>;
}
