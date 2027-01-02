import {jsxDEV as render} from "react/jsx-dev-runtime";
import {displayProps} from "./displayProps";
export {Fragment,type JSX} from "react/jsx-dev-runtime";

export const jsxDEV:typeof render=(type,props,...rest)=>render(type,displayProps(type,props),...rest);
