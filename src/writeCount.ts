export function recordWrite(){
 try{
  if(localStorage.getItem("vima.remind")!=="yes")return;
  localStorage.setItem("vima.writes",String(Number(localStorage.getItem("vima.writes"))+1));
  window.dispatchEvent(new Event("backup-change"));
 }catch{/* Optional reminders cannot invalidate a committed record. */}
}
