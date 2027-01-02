import {Fragment} from "react";
import {latinDigits} from "./digits";

function text(value:unknown):unknown{
  if(typeof value==="string")return latinDigits(value);
  return Array.isArray(value)?value.map(text):value;
}

// Map only strings about to be displayed, including older user content.
// Preserve component data, option identifiers, link destinations and keys.
export function displayProps(type:unknown,props:unknown){
  if((typeof type!=="string" && type!==Fragment) || !props)return props;
  const source=props as Record<string,unknown>;
  const result={...source};
  if("children" in source)result.children=text(source.children);
  for(const name of ["title","alt","placeholder","aria-label","aria-description","aria-valuetext"]){
    if(typeof source[name]==="string")result[name]=latinDigits(source[name]);
  }
  if(type==="textarea" || (type==="input" && !["radio","checkbox","hidden","file"].includes(String(source.type)))){
    for(const name of ["value","defaultValue"]){
      if(typeof source[name]==="string")result[name]=latinDigits(source[name]);
    }
  }
  return result;
}
