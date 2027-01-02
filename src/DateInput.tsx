import type {ComponentProps} from "react";
import {numericDate,numericStamp} from "./labels";
import {Icon} from "./icons";

// Native controls keep validation, keyboard navigation and the mobile picker.
// Browsers disagree on the visible order even with the same document language.
type Props=Omit<ComponentProps<"input">,"type"|"value"> & {type:"date"|"datetime-local";value?:string};
export function DateInput(props:Props){
  const value=props.type==="date"?numericDate(props.value??""):numericStamp(props.value??"");
  return <span className="field numeric-date">
    <Icon name="calendar"/>
    <bdi aria-hidden="true" dir="ltr">{value || "—"}</bdi>
    <input {...props} dir="ltr"/>
  </span>;
}
