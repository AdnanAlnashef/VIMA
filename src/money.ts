import type {BudgetPlan} from "./budget";
// Region defaults from System.Globalization.RegionInfo. Never infer a country
// from the display language when the device has no region.
const regions:Record<string,string>={
  AD:"EUR", AE:"AED", AF:"AFN", AG:"XCD", AI:"XCD", AL:"ALL", AM:"AMD", AO:"AOA",
  AR:"ARS", AS:"USD", AT:"EUR", AU:"AUD", AW:"AWG", AX:"EUR", AZ:"AZN", BA:"BAM",
  BB:"BBD", BD:"BDT", BE:"EUR", BF:"XOF", BG:"EUR", BH:"BHD", BI:"BIF", BJ:"XOF",
  BL:"EUR", BM:"BMD", BN:"BND", BO:"BOB", BQ:"USD", BR:"BRL", BS:"BSD", BT:"BTN",
  BW:"BWP", BY:"BYN", BZ:"BZD", CA:"CAD", CC:"AUD", CD:"CDF", CF:"XAF", CG:"XAF",
  CH:"CHF", CI:"XOF", CK:"NZD", CL:"CLP", CM:"XAF", CN:"CNY", CO:"COP", CR:"CRC",
  CU:"CUP", CV:"CVE", CW:"XCG", CX:"AUD", CY:"EUR", CZ:"CZK", DE:"EUR", DJ:"DJF",
  DK:"DKK", DM:"XCD", DO:"DOP", DZ:"DZD", EC:"USD", EE:"EUR", EG:"EGP", ER:"ERN",
  ES:"EUR", ET:"ETB", FI:"EUR", FJ:"FJD", FK:"FKP", FM:"USD", FO:"DKK", FR:"EUR",
  GA:"XAF", GB:"GBP", GD:"XCD", GE:"GEL", GF:"EUR", GG:"GBP", GH:"GHS", GI:"GIP",
  GL:"DKK", GM:"GMD", GN:"GNF", GP:"EUR", GQ:"XAF", GR:"EUR", GT:"GTQ", GU:"USD",
  GW:"XOF", GY:"GYD", HK:"HKD", HN:"HNL", HR:"EUR", HT:"HTG", HU:"HUF", ID:"IDR",
  IE:"EUR", IL:"ILS", IM:"GBP", IN:"INR", IO:"USD", IQ:"IQD", IR:"IRR", IS:"ISK",
  IT:"EUR", JE:"GBP", JM:"JMD", JO:"JOD", JP:"JPY", KE:"KES", KG:"KGS", KH:"KHR",
  KI:"AUD", KM:"KMF", KN:"XCD", KP:"KPW", KR:"KRW", KW:"KWD", KY:"KYD", KZ:"KZT",
  LA:"LAK", LB:"LBP", LC:"XCD", LI:"CHF", LK:"LKR", LR:"LRD", LS:"LSL", LT:"EUR",
  LU:"EUR", LV:"EUR", LY:"LYD", MA:"MAD", MC:"EUR", MD:"MDL", ME:"EUR", MF:"EUR",
  MG:"MGA", MH:"USD", MK:"MKD", ML:"XOF", MM:"MMK", MN:"MNT", MO:"MOP", MP:"USD",
  MQ:"EUR", MR:"MRU", MS:"XCD", MT:"EUR", MU:"MUR", MV:"MVR", MW:"MWK", MX:"MXN",
  MY:"MYR", MZ:"MZN", NA:"NAD", NC:"XPF", NE:"XOF", NF:"AUD", NG:"NGN", NI:"NIO",
  NL:"EUR", NO:"NOK", NP:"NPR", NR:"AUD", NU:"NZD", NZ:"NZD", OM:"OMR", PA:"PAB",
  PE:"PEN", PF:"XPF", PG:"PGK", PH:"PHP", PK:"PKR", PL:"PLN", PM:"EUR", PN:"NZD",
  PR:"USD", PS:"ILS", PT:"EUR", PW:"USD", PY:"PYG", QA:"QAR", RE:"EUR", RO:"RON",
  RS:"RSD", RU:"RUB", RW:"RWF", SA:"SAR", SB:"SBD", SC:"SCR", SD:"SDG", SE:"SEK",
  SG:"SGD", SH:"SHP", SI:"EUR", SJ:"NOK", SK:"EUR", SL:"SLE", SM:"EUR", SN:"XOF",
  SO:"SOS", SR:"SRD", SS:"SSP", ST:"STN", SV:"USD", SX:"XCG", SY:"SYP", SZ:"SZL",
  TC:"USD", TD:"XAF", TG:"XOF", TH:"THB", TJ:"TJS", TK:"NZD", TL:"USD", TM:"TMT",
  TN:"TND", TO:"TOP", TR:"TRY", TT:"TTD", TV:"AUD", TW:"TWD", TZ:"TZS", UA:"UAH",
  UG:"UGX", UM:"USD", US:"USD", UY:"UYU", UZ:"UZS", VA:"EUR", VC:"XCD", VE:"VES",
  VG:"USD", VI:"USD", VN:"VND", VU:"VUV", WF:"XPF", WS:"WST", XK:"EUR", YE:"YER",
  YT:"EUR", ZA:"ZAR", ZM:"ZMW", ZW:"USD",
};
export function deviceCurrency(){
  const locale=new Intl.Locale(navigator.language);
  const override=locale.toString().match(/-u-(?:[a-z0-9]{2,8}-)*?cu-([a-z]{3})(?:-|$)/i)?.[1].toUpperCase();
  if(override && codes.has(override))return override;
  return regions[locale.region??""]??"";
}
export type Finance={budgets?:Record<string,BudgetPlan>;currency:string;income:string;variable:boolean;version:number};
export function amount(input:string){
  const value=input.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace("٫",".");
  return /^\d{1,15}(\.\d{1,4})?$/.test(value)?value.replace(/^0+(?=\d)/,""):undefined;
}
export function latestFinance(rows:{finance?:Finance}[]){
  let latest:Finance|undefined;
  for(const {finance} of rows)if(finance && finance.version>(latest?.version??0))latest=finance;
  return latest;
}

const codes=new Set([...Object.values(regions),"BGN","ANG","ZWG","XCG","XAF","XPF","XOF","XCD"]);
const cache=new Map<string,{code:string;label:string;search:string}[]>();
export function currencyOptions(lang:"ar"|"en"){
  const cached=cache.get(lang);
  if(cached)return cached;
  const names=new Intl.DisplayNames([lang],{type:"currency"});
  const other=new Intl.DisplayNames([lang==="ar"?"en":"ar"],{type:"currency"});
  const options=[...codes].sort().map(code=>{
    const symbols=["ar","en"].flatMap(locale=>(["symbol","narrowSymbol"] as const).map(currencyDisplay=>
      new Intl.NumberFormat(locale,{style:"currency",currency:code,currencyDisplay})
        .formatToParts(1).find(part=>part.type==="currency")?.value)).join(" ");
    const label=code+" · "+names.of(code);
    return {code,label,search:normalize(label+" "+other.of(code)+" "+symbols)};
  });
  cache.set(lang,options);
  return options;
}
export function normalize(input:string){
  return input.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu,"").trim().toLowerCase();
}
export class FinanceConflict extends Error {}

// Scale validated decimal strings without passing through floating point.
export function scaled(value:string,places=4){
  const [whole,fraction=""]=value.split(".");
  return BigInt(whole+fraction.padEnd(places,"0"));
}
