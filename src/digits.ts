// Translate digits as characters, never as floating-point numbers. This also
// preserves leading zeroes, phone numbers and exact monetary amounts.
export function latinDigits(text:string){
  if(!/[\u0660-\u0669\u06f0-\u06f9٫٬٪]/.test(text))return text;
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)&15))
    .replaceAll("٫",".").replaceAll("٬",",").replaceAll("٪","%");
}

// Run before React reads the edit. setRangeText keeps the native value
// tracker intact. Both forms of each digit occupy one UTF-16 code unit.
export function normalizeInput(event:Event){
  const field=event.target;
  if(!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement))return;
  if(field instanceof HTMLInputElement && !["text","tel","search","url","email"].includes(field.type))return;
  if(event instanceof InputEvent && event.isComposing)return;
  const value=latinDigits(field.value);
  if(value===field.value)return;
  const start=field.selectionStart,end=field.selectionEnd,direction=field.selectionDirection;
  if(start!==null && end!==null){
    field.setRangeText(value,0,field.value.length);
    field.setSelectionRange(start,end,direction??"none");
  }else{
    // E-mail controls have no selection API.
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;
    setter?.call(field,value);
  }
}
