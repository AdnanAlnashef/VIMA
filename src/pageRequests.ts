import type {Scheduled} from "./steps";

// One explicit position or review can cover several sessions for the same book.
// Undoing a page log makes its requests pending again.
export function pageRequests(row:Scheduled){
  if(!row.reading)return [];
  const answered=new Set(row.reading.editions?.flatMap(e=>e.log?.flatMap(item=>item.requests??[])??[]));
  return Object.values(row.records??{}).flatMap(record=>{
    const id=record.pageRequest;
    if(!record.completedAt || !id || !record.bookAction || answered.has(id))return [];
    return [{id,title:record.bookAction}];
  });
}

export function addressedRequests(before:Scheduled,current:Scheduled,title:string){
  const seen=new Set(pageRequests(before).filter(r=>r.title===title).map(r=>r.id));
  return pageRequests(current).filter(r=>seen.has(r.id)).map(r=>r.id);
}
