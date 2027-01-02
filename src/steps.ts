import {allocate,raw,type Goal,type Wallet} from "./wallet";
import {carry,legacyAdded,type Fund} from "./carry";
import {totals as fundingTotals} from "./funding";
import type {BudgetPlan} from "./budget";
import {balanceKey,BalanceAllocated,FundingConflict,type Funding} from "./funding";
import {latestFinance,FinanceConflict,type Finance} from './money';
import {suggestRecovery,removeExtensions,reconcileExtensions,type ReadingRecovery} from "./readingRecovery";
import {addressedRequests} from "./pageRequests";
import {readingWindow,validDates,type BookPlan} from "./bookDates";
import {effectKey,revise,type Revision,type StudyEffect} from "./examChange";
import {studyPlan,type StudyPreview} from "./study";
import {occurrence,sameReminder,type AlertState} from "./reminderTimes";
import {compareTime,AlreadyLinked,EvidenceChanged,type LinkedGoal} from "./timeEvidence";
import {applyBreak,type BreakPreview} from "./pause";
import {propose,newSession,type Preview} from "./temporary";
import {alternative,signature,reviewTimes} from "./clashes";
import {clock,gaps,minute,periodsFor,readPeriods,reservations} from "./freeTime";
import { stillFree, TimeTaken } from "./freeTime";
import { datesFrom,minutes,hasRecords, sessions, weekOf, type Weekly } from "./weeks";

export type Measure = {name:string; unit:string; amount:string; target?:string; targetName?:string; rule?:"minimum"|"maximum"|"interval"; upper?:string};

export type Stage={id:string;name:string;doneAt?:string};
export type UniversityKind="exam"|"submission";
export type Edition={title:string;pages:number;baseline:number;position:number;finishedAt?:string;log?:{at:string;added:number;requests?:string[]}[]};
export interface Step {
  soundAlarm?:boolean;
  advance?:{days:number;time:string};
  jobSites?:string[];
  jobWeek?:{link:string;path:WorkPath};
  finance?:Finance;
  funding?:Funding;
  goalCurrency?:string;
  reading?:{target:number;titles:string[];editions?:Edition[];plan?:BookPlan};
  studyFor?:number;
  university?:UniversityKind;
  temporary?:{first:string;last:string};
  duration?:number;
  stages?:Stage[];
  weekly?:Weekly;
  measure?: Measure;
  goal: string;
  action: string;
  date: string;
  time: string;
  // JPEG bytes keep the step and its image atomic, even in WebKit stores that reject Blobs.
  photo?: ArrayBuffer;
  dream?: string;
  isPrivate?: boolean;
  pinned?: boolean;
  goalProgress?: number;
}

export type Memory = {note:string; image?:ArrayBuffer; revision:number};
type TimingData={application?:{waiting:boolean;revision:string};jobResult?:{count:number;revision:string};languageResult?:{target:number;words:number;revision:string};recovery?:string;extras?:Record<string,number>;pageRequest?:string;activityBreak?:boolean;planned?:string;originalAt?:string;recordedAt?:string;localTimes?:{actual:string;logged:string}};
type SessionRecord=TimingData & {bookAction?:string;skippedAt?:string;time:string;duration:number;completedAt?:string;memory?:Memory};
export type Measurements=Pick<Step,"stages"|"weekly"|"measure">;
export type Scheduled = Step & TimingData & {
  years?:Record<string,Transition>;
  archivedAt?:string;
  archivedWith?:number;
  traits?:{action:string;name:string}[];
  studyEffects?:Record<string,StudyEffect>;
  studySettings?:{margin:number;daily:boolean};
  reviewFrom?:string;
  studyPaused?:string;
  incomeGoal?:IncomeGoal;
  supporting?:LinkedGoal[];
  alarms?:Record<string,boolean>;
  reminders?:Record<string,AlertState>;
  moved?:Record<string,string>;
  skippedAt?:string;
  achievedAt?:string;
  inactive?:Measurements;
  records?:Record<string,SessionRecord>;
  startedOn?:string; originalPhoto?:ArrayBuffer; photoOrder?:number; memory?:Memory; id: number; completedAt?: string };

// Use the calendar the person sees, even when the UTC date is different.
export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("vima", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("steps", { keyPath: "id", autoIncrement: true });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("steps", mode);
        const request = operation(tx.objectStore("steps"));
        tx.oncomplete = () => {if(mode==="readwrite")recordWrite();resolve(request.result);};
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

// Every planner reads the same active snapshot, including writes that recheck
// reservations in a transaction. The archive stays in the original database.
function activeRequest(store:IDBObjectStore){
  const read=store.getAll(IDBKeyRange.lowerBound(0));
  read.addEventListener("success",()=>{
    const rows:Scheduled[]=read.result;
    let active=0;
    for(const row of rows)if(!row.archivedAt)rows[active++]=row;
    rows.length=active;
  });
  return read;
}

export function loadCatalog():Promise<Scheduled[]>{
  return transact("readonly",store=>store.getAll(IDBKeyRange.lowerBound(0)));
}

export function goalMembers(rows:Scheduled[],target:Scheduled){
  return rows.filter(s=>s.id===target.id || (
    !!s.isPrivate===!!target.isPrivate && s.archivedAt===target.archivedAt && (!s.archivedAt || s.archivedWith===target.id) &&
    (s.studyFor===target.id || (!!target.incomeGoal && s.jobWeek?.link===target.incomeGoal.id))
  ));
}

// The preview and the final write must refer to the same goals and memories.
export async function retireGoal(shown:Scheduled[],target:Scheduled,remove:boolean,annual?:{period:string;decision:Transition}){
  const fingerprint=(rows:Scheduled[])=>JSON.stringify(rows.map(s=>s.university?{...s,action:s.university}:s),(_key,value)=>
    value instanceof ArrayBuffer?value.byteLength:value);
  return transact<Scheduled[]>("readwrite",store=>{
    const read=store.getAll(IDBKeyRange.lowerBound(0));
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const current=rows.find(s=>s.id===target.id);
      if(!current || (!remove && current.archivedAt))return store.transaction.abort();
      const members=goalMembers(rows,current);
      if(fingerprint(members)!==fingerprint(shown))return store.transaction.abort();
      const ids=new Set(members.map(s=>s.id));
      const archivedAt=localMinuteOf(new Date().toISOString());
      const finance=latestFinance(rows.filter(s=>!s.archivedAt));
      const remaining=rows.find(s=>!s.archivedAt && s.finance && !ids.has(s.id));
      // Shared budget settings must outlive the particular goal that held the latest version.
      if(finance && remaining && members.some(s=>s.finance===finance)){
        remaining.finance=finance;
        store.put(remaining);
      }
      for(const row of members){
        if(remove)store.delete(row.id);
        else {
          if(annual && row.id===current.id)row.years={...row.years,[annual.period]:annual.decision};
          row.archivedAt=archivedAt;
          row.archivedWith=current.id;
          row.reminders=undefined;
          row.alarms=undefined;
          row.pinned=false;
          store.put(row);
        }
      }
      if(remove)for(let i=rows.length-1;i>=0;i--)if(ids.has(rows[i].id))rows.splice(i,1);
    };
    return read;
  });
}

export function loadSteps(): Promise<Scheduled[]> {
  return transact("readonly", store => activeRequest(store));
}

// Read and patch in one transaction so another window's newer fields survive.
async function updateStep(id: number, patch: (current: Scheduled) => Scheduled) {
  let updated: Scheduled | undefined;
  let conflict:unknown;
  await transact("readwrite", store => {
    const read = store.get(id);
    read.onsuccess = () => {
      if (!read.result || read.result.archivedAt) return store.transaction.abort();
      try { updated = patch(read.result); }
      catch (error) { conflict = error; return; }
      store.put(updated);
    };
    return read;
  });
  if (conflict) throw conflict;
  if (!updated) throw Error("Missing step");
  return updated;
}

export class MemoryConflict extends Error {
  constructor(readonly latest?:Scheduled) { super("Memory changed"); }
}

// Retain the original slot if undo would otherwise drop or move it after a schedule edit.
function updateSession(step:Scheduled,patch:(session:Scheduled)=>Scheduled){
  return updateStep(step.id,row=>{
    if(!row.weekly && !step.weekly) return patch(row);
    const session=sessions(row,weekOf(step.date)).find(s=>s.date===step.date);
    if(session?.duration===undefined || session.duration!==step.duration || session.time!==step.time) throw new ReviewConflict();
    const {completedAt,recordedAt,localTimes,skippedAt,memory,pageRequest,jobResult,application}=patch(session);
    if(!completedAt && session.languageResult?.revision!==step.languageResult?.revision)throw new ReviewConflict();
    if(session.recovery!==step.recovery)throw new ReviewConflict();
    const records=session.recovery && !skippedAt?
      removeExtensions(row,step.date,localMinuteOf(new Date().toISOString())):{...row.records};
    const planned=sessions({...row,records:undefined},weekOf(step.date)).find(s=>s.date===step.date);
    if(session.originalAt || completedAt || skippedAt || memory || planned?.time!==session.time || planned.duration!==session.duration) records[step.date]={
      ...(completedAt && application?{application}:{}),
      ...(completedAt && jobResult?{jobResult}:{}),
      ...(session.languageResult && completedAt?{languageResult:session.languageResult}:{}),
      ...(session.extras?{extras:session.extras}:{}),
      ...(session.recovery && skippedAt?{recovery:session.recovery}:{}),
      ...(pageRequest?{pageRequest}:{}),bookAction:row.reading?session.action:undefined,activityBreak:session.activityBreak,planned:session.planned,originalAt:session.originalAt,time:session.time,duration:session.duration,completedAt,recordedAt,localTimes,skippedAt,memory};
    else delete records[step.date];
    return {...row,records};
  });
}

export function saveMemory(step:Scheduled, note:string, image?:ArrayBuffer) {
  return updateSession(step, current=>{
    if (!current.completedAt || current.completedAt!==step.completedAt ||
        !!current.isPrivate!==!!step.isPrivate || current.memory?.revision!==step.memory?.revision) {
      throw new MemoryConflict(!!current.isPrivate===!!step.isPrivate ? current : undefined);
    }
    return {...current,memory:{note,image,revision:(current.memory?.revision ?? 0)+1}};
  });
}

export class MeasureChanged extends Error {
  constructor(readonly latest?:Measure){super("Measure changed");}
}

function sameMeasure(a?:Measure,b?:Measure){
  return a?.name===b?.name && a?.unit===b?.unit && a?.amount===b?.amount &&
    a?.upper===b?.upper && a?.rule===b?.rule && a?.target===b?.target && a?.targetName===b?.targetName;
}

export function saveAmount(step:Scheduled, amount:string){
  return updateStep(step.id,current=>{
    if(!current.measure || !!current.isPrivate!==!!step.isPrivate ||
      !sameMeasure(current.measure,step.measure)) throw new MeasureChanged();
    return {...current,measure:{...current.measure,amount}};
  });
}

export function setCompletion(step: Scheduled, done: boolean) {
  return reviewStep(step,done?"done":"pending");
}

export type Decision="done"|"skipped"|"pending";
export class ReviewConflict extends Error {}
export function reviewStep(step:Scheduled,decision:Decision,execution?:string,fromReminder=false,when=Date.now()){
  const now=new Date(when).toISOString();
  return updateSession(step,current=>{
    if((fromReminder || current.university || step.university) && !sameReminder(current,step)) throw new ReviewConflict();
    if(!!current.isPrivate!==!!step.isPrivate || current.date!==step.date || current.time!==step.time ||
      current.recordedAt!==step.recordedAt || current.completedAt!==step.completedAt || current.skippedAt!==step.skippedAt) throw new ReviewConflict();
    const recorded=current.recordedAt??current.completedAt??now;
    const logged=current.localTimes?.logged??localMinuteOf(recorded);
    const actual=execution?localMinuteOf(execution):current.localTimes?.actual??localMinuteOf(current.completedAt??now);
    if(actual>logged) throw Error("After registration");
    if(decision!=="done" && (current.application?.revision!==step.application?.revision ||
      current.jobResult?.revision!==step.jobResult?.revision))throw new ReviewConflict();
    return {...current,application:decision==="done"?current.application:undefined,
      jobResult:decision==="done"?current.jobResult:undefined,pageRequest:decision==="done" && current.reading?
        current.pageRequest??(fromReminder?crypto.randomUUID():undefined):undefined,
      completedAt:decision==="done"?execution??current.completedAt??now:undefined,
      localTimes:decision==="done"?{actual,logged}:undefined,
      recordedAt:decision==="done"?recorded:undefined,
      skippedAt:decision==="skipped"?current.skippedAt??now:decision==="pending"?current.planned:undefined};
  });
}

export function setTrait(row:Scheduled,action:string,name?:string){
  return updateStep(row.id,current=>{
    if(current.isPrivate || current.goal!==row.goal || current.action!==row.action ||
      JSON.stringify(current.traits)!==JSON.stringify(row.traits))throw new ReviewConflict();
    const traits=(current.traits??[]).filter(t=>t.action!==action);
    if(name)traits.push({action,name});
    return {...current,traits};
  });
}

export function publicSteps(steps: Scheduled[]) {
  return steps.filter(step => !step.isPrivate);
}

export function sameDream(a: Scheduled, b: Scheduled) {
  return a.id === b.id || (!!a.dream && a.dream === b.dream);
}

// Every member carries the preference so moving one goal cannot move the whole pin.
export async function pinDream(target:Scheduled, pinned:boolean):Promise<Scheduled[]> {
  return transact("readwrite", store=>{
    const read = activeRequest(store);
    read.onsuccess = ()=>{
      const rows:Scheduled[] = read.result;
      const current = rows.find(row=>row.id===target.id);
      if (!current || current.isPrivate || current.dream!==target.dream || !!current.pinned===pinned) {
        store.transaction.abort();
        return;
      }
      for (const row of rows) {
        const next = pinned && !row.isPrivate && sameDream(row,current);
        if (!!row.pinned===next) continue;
        row.pinned = next;
        store.put(row);
      }
    };
    return read;
  });
}

// Membership and visibility are checked inside the same transaction as the write.
export async function changeVisibility(selected: Scheduled[], hide: boolean) {
  const request = await transact("readwrite", store => {
    const read = activeRequest(store);
    read.onsuccess = () => {
      const current: Scheduled[] = read.result;
      const members = current.filter(step => sameDream(step, selected[0]));
      if (members.length !== selected.length || members.some(step =>
        !!step.isPrivate === hide || !selected.some(old => old.id === step.id && old.dream === step.dream))) {
        store.transaction.abort();
        return;
      }
      for (const step of members) {
        step.isPrivate = hide;
        if (hide) step.pinned = false;
        store.put(step);
      }
    };
    return read;
  });
  return request as Scheduled[];
}

export class OutcomeConflict extends Error {}

export function setOutcome(step:Scheduled){
  return updateStep(step.id,current=>{
    if(current.measure || current.weekly || current.stages || !!current.isPrivate!==!!step.isPrivate ||
      current.achievedAt!==step.achievedAt || current.goal!==step.goal) throw new OutcomeConflict();
    return {...current,achievedAt:step.achievedAt?undefined:new Date().toISOString()};
  });
}

export function setStage(step:Scheduled,stage:Stage){
  const doneAt=stage.doneAt?undefined:new Date().toISOString();
  return updateStep(step.id,current=>{
    const latest=current.stages?.find(item=>item.id===stage.id);
    if(!latest || !!current.isPrivate!==!!step.isPrivate || latest.name!==stage.name || latest.doneAt!==stage.doneAt)
      throw new OutcomeConflict();
    return {...current,stages:current.stages!.map(item=>item.id===stage.id?{...item,doneAt}:item)};
  });
}

export class DuplicateAppointment extends Error {}
export class AppointmentConflict extends Error {}
export class WeeklyConflict extends Error {}

export async function schedule(value:Step, initial?:Scheduled,dates:string[]=[]) {
  const existingId=initial?.id;
  let conflict:BalanceAllocated|FundingConflict|FinanceConflict|DuplicateAppointment|TimeTaken|AppointmentConflict|MeasureChanged|WeeklyConflict|OutcomeConflict|undefined;
  let saved: Scheduled | undefined;
  const rows = await transact("readwrite", store => {
    const wallet=store.get(-1);
    const read = activeRequest(store);
    read.onsuccess = () => {
      const steps: Scheduled[] = read.result;
      const previous = steps.find(row=>row.id === existingId);
      if (existingId !== undefined && (!previous || !!previous.isPrivate !== !!value.isPrivate)) {
        store.transaction.abort();
        return;
      }
      if(previous?.goalCurrency!==initial?.goalCurrency || (previous?.finance && !value.finance)){
        conflict=new FinanceConflict();return;
      }
      if(previous && JSON.stringify(previous.jobSites)!==JSON.stringify(initial?.jobSites)){conflict=new OutcomeConflict();return;}
      if(JSON.stringify(previous?.funding)!==JSON.stringify(initial?.funding)){
        conflict=new FundingConflict();return;
      }
      if(wallet.result && (value.finance || value.goalCurrency || value.funding)){
        conflict=new FinanceConflict();return;
      }
      if(value.finance){
        // Check all allocations, including hidden goals, in the same write transaction.
        const source=value.funding?.source;
        const currency=previous?.goalCurrency??value.goalCurrency??value.finance.currency;
        if(source && steps.some(row=>row.id!==existingId && row.goalCurrency===currency &&
          row.funding?.source && balanceKey(row.funding.source)===balanceKey(source))){
          conflict=new BalanceAllocated();return;
        }
        const current=latestFinance(steps);
        if(value.finance.version!==(current?.version??0)){
          conflict=new FinanceConflict();return;
        }
        // Keep the original unit on old goals. Serialize settings and the goal
        // together so an aborted save never changes the next default.
        const same=current && current.currency===value.finance.currency &&
          current.income===value.finance.income && current.variable===value.finance.variable;
        value={...value,goalCurrency:previous?.goalCurrency??value.goalCurrency??value.finance.currency,
          finance:same?current:{...value.finance,version:value.finance.version+1}};
      }
      if(previous && (JSON.stringify(previous.reading)!==JSON.stringify(initial?.reading) ||
         previous.reading?.editions?.some(e=>e.finishedAt && !value.reading?.titles.includes(e.title)))){
        conflict=new OutcomeConflict();return;
      }
      if(previous?.university && (!value.university || previous.university!==initial?.university || JSON.stringify(previous.advance)!==JSON.stringify(initial?.advance) ||
         previous.goal!==initial?.goal || previous.completedAt || previous.skippedAt)){
        conflict=new OutcomeConflict();return;
      }
      if(value.university){
        // Fixed dates can conflict with flexible sessions. Resolve those on the calendar.
        if(value.date+"T"+value.time<=localMinuteOf(new Date().toISOString())){
          conflict=new AppointmentConflict();return;
        }
        const subject=value.goal.normalize().toLowerCase();
        if(steps.some(s=>s.id!==existingId && !!s.isPrivate===!!value.isPrivate && s.university===value.university && s.date===value.date &&
           s.time===value.time && s.goal.normalize().toLowerCase()===subject)){
          conflict=new DuplicateAppointment();return;
        }
      }
      try{
        if(!value.university && !stillFree(value,dates,steps,existingId)){conflict=new TimeTaken(steps);return;}
      }catch{store.transaction.abort();return;}
      let originalAt=previous?.originalAt;
      if(previous && !previous.weekly && !value.weekly){
        const before=previous.date+"T"+previous.time;
        const after=value.date+"T"+value.time;
        if(previous.duration!==initial?.duration || before!==initial?.date+"T"+initial?.time){
          conflict=new OutcomeConflict();return;
        }
        if(before!==after){
          const now=localMinuteOf(new Date().toISOString());
          if(previous.completedAt || previous.skippedAt || before<=now || after<=now){
            conflict=new AppointmentConflict();return;
          }
          originalAt??=before;
        }
      }
      if(previous && (previous.weekly || value.weekly || initial?.weekly) &&
          ((!!previous.weekly!==!!value.weekly && hasRecords(previous)) ||
           JSON.stringify(previous.weekly)!==JSON.stringify(initial?.weekly) ||
           previous.date!==initial?.date || previous.time!==initial?.time)){
        conflict=new WeeklyConflict();
        return;
      }
      if(previous && (previous.achievedAt!==initial?.achievedAt ||
          JSON.stringify(previous.stages)!==JSON.stringify(initial?.stages))){
        conflict=new OutcomeConflict();
        return;
      }
      let measure=value.measure;
      if(previous && !sameMeasure(previous.measure,initial?.measure)){
        if(!!previous.measure!==!!initial?.measure || !!initial?.measure!==!!measure){
          conflict=new OutcomeConflict();
          return;
        }
        if(!sameMeasure(measure,initial?.measure)){
          conflict=new MeasureChanged(previous.measure);
          return;
        }
        measure=previous.measure;
      }
      const siblings = value.dream ? steps.filter(row=>row.dream === value.dream && row.id !== existingId) : [];
      const isPrivate = !!value.isPrivate || siblings.some(row=>row.isPrivate);
      if (isPrivate) {
        for (const row of siblings) {
          if (!row.isPrivate) {
            row.isPrivate = true;
            row.pinned = false;
            store.put(row);
          }
        }
      }
      const pinned = !isPrivate && (siblings.some(row=>row.pinned) || (previous?.dream===value.dream && !!previous?.pinned));
      // A replacement keeps the first picture. Explicit removal clears both.
      const originalPhoto = value.photo && (previous?.originalPhoto ?? previous?.photo ?? value.photo);
      // Legacy photos use creation order. Allocate later additions in transaction order.
      const photoOrder = !value.photo ? undefined : previous?.photo ? previous.photoOrder ?? previous.id :
        steps.reduce((max,row)=>Math.max(max,row.photoOrder ?? row.id),0)+1;
      // Only a previously committed measurement can become history, never a discarded draft.
      const inactive={
        stages:value.stages?undefined:previous?.stages ?? previous?.inactive?.stages,
        measure:measure?undefined:previous?.measure ?? previous?.inactive?.measure,
        weekly:value.weekly?undefined:previous?.weekly ?? previous?.inactive?.weekly
      };
      if(previous && !!previous.soundAlarm!==!!initial?.soundAlarm){
        conflict=new WeeklyConflict();return;
      }
      if(!value.weekly && !value.temporary)value.soundAlarm=undefined;
      const resetSeries=value.weekly && !!previous?.soundAlarm!==!!value.soundAlarm;
      if(resetSeries && JSON.stringify(previous?.alarms)!==JSON.stringify(initial?.alarms)){
        conflict=new WeeklyConflict();return;
      }
      const alarms:Record<string,boolean>=resetSeries?{}:{...previous?.alarms};
      if(previous && !previous.weekly && !value.weekly && alarms[previous.date]!==undefined){
        const selected=alarms[previous.date];
        delete alarms[previous.date];
        alarms[value.date]=selected;
      }
      const data = {...value, years:previous?.years, alarms, application:previous?.application, jobResult:previous?.jobResult, reminders:previous?.reminders, supporting:previous?.supporting, incomeGoal:previous?.incomeGoal, inactive, moved:previous?.moved, originalAt, localTimes:previous?.localTimes, records:previous?.records, measure, originalPhoto, photoOrder, startedOn:previous ? previous.startedOn : localDay(),
        isPrivate, pinned, memory:previous?.memory, recordedAt:previous?.recordedAt, activityBreak:previous?.activityBreak, planned:previous?.planned, skippedAt:previous?.skippedAt, completedAt:previous?.completedAt};
      if (previous) {
        if(previous.university && (previous.date!==value.date || previous.time!==value.time)){
          data.reminders=undefined;
          if(steps.some(s=>s.studyFor===previous.id && !s.isPrivate) ||
             steps.some(s=>Object.values(s.studyEffects??{}).some(e=>e.exam===previous.id))){
            previous.reviewFrom??=previous.date+"T"+previous.time;
          }
        }
        Object.assign(previous, data);
        if(previous.reading)previous.records=reconcileExtensions(previous,localMinuteOf(new Date().toISOString())).records;
        for(const date of Object.keys(alarms)){
          if(occurrence(previous,date)?.date!==date)delete alarms[date];
        }
        saved = previous;
        store.put(previous);
      } else {
        const insert = store.add(data);
        insert.onsuccess = () => {
          saved = {...data,id:Number(insert.result)};
          steps.push(saved);
        };
      }
    };
    return read;
  });
  if(conflict) throw conflict;
  if (!saved) throw Error("Save failed");
  return {step:saved, rows:rows as Scheduled[]};
}

export function localMinuteOf(instant:string){
  const date=new Date(instant);
  return localDay(date)+"T"+date.toTimeString().slice(0,5);
}

export function onTime(step:Scheduled){
  return !!step.completedAt && (step.localTimes?.actual??localMinuteOf(step.completedAt))<=step.date+"T"+step.time;
}

export class OccupiedDate extends Error {}
export function moveAppointment(step:Scheduled,target:string){
  return updateStep(step.id,row=>relocate(row,step,target));
}

function relocate(row:Scheduled,step:Scheduled,target:string){
    const current=row.weekly?sessions(row,weekOf(step.date)).find(s=>s.date===step.date):row;
    const now=localMinuteOf(new Date().toISOString());
    const from=step.date+"T"+step.time;
    if(row.university || !current || !!row.weekly!==!!step.weekly || !!row.isPrivate!==!!step.isPrivate ||
      current.date!==step.date || current.time!==step.time || current.originalAt!==step.originalAt ||
      current.completedAt || current.skippedAt || from<=now || target<=now) throw new ReviewConflict();
    const [date,time]=target.split("T");
    const originalAt=current.originalAt??from;
    const reminders={...row.reminders};
    delete reminders[step.date];
    delete reminders[date];
    const alarms={...row.alarms};
    const selected=alarms[step.date];
    delete alarms[step.date];
    delete alarms[date];
    if(selected!==undefined)alarms[date]=selected;
    if(!row.weekly) return {...row,date,time,originalAt,reminders,alarms};
    if(date!==step.date && sessions(row,weekOf(date)).some(s=>s.date===date)) throw new OccupiedDate();
    const records={...row.records};
    delete records[step.date];
    records[date]={time,originalAt,duration:current.duration!,memory:current.memory,extras:current.extras};
    const moved={...row.moved};
    const origin=originalAt.slice(0,10);
    if(date===origin) delete moved[origin];
    else moved[origin]=date;
    return reconcileExtensions({...row,records,moved,reminders,alarms},now);
}
// Validate both displayed occurrences and the opening in the same write transaction.
export async function resolveClash(pair:Scheduled[],step:Scheduled,target?:string,review=false){
  return transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const now=localMinuteOf(new Date().toISOString());
      for(const shown of pair){
        const row=rows.find(r=>r.id===shown.id);
        const current=row && sessions(row,weekOf(shown.date)).find(s=>s.date===shown.date);
        if(!current || signature(current)!==signature(shown) || current.date+"T"+current.time<=now)
          return store.transaction.abort();
      }
      const index=rows.findIndex(r=>r.id===step.id);
      const row=rows[index];
      if(row.university)return store.transaction.abort();
      if(target){
        if(review?!reviewTimes(step,rows,now).includes(target):alternative(step,rows,readPeriods(),now)!==target) return store.transaction.abort();
        rows[index]=relocate(row,step,target);
      }else{
        const skippedAt=new Date().toISOString();
        rows[index]=row.weekly?{...row,records:{...row.records,[step.date]:{
          ...row.records?.[step.date],bookAction:row.reading?step.action:undefined,time:step.time,duration:step.duration!,skippedAt
        }}}:{...row,skippedAt};
      }
      store.put(rows[index]);
    };
    return read;
  }) as Promise<Scheduled[]>;
}

// Apply only the displayed diff. One abort rolls back every insertion and exception.
export async function approvePlan(preview:Preview|StudyPreview){
  let changed=false;
  const rows=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      try{
        const rows:Scheduled[]=read.result;
        const instant=new Date().toISOString();
        const current="estimate" in preview
          ? studyPlan(preview.estimate,rows,readPeriods(),localMinuteOf(instant))
          : propose(preview.draft,rows,readPeriods(),localMinuteOf(instant));
        if(!current || typeof current==="string" || JSON.stringify(current)!==JSON.stringify(preview)){
          changed=true;
          return;
        }
        const updated=new Set<number>();
        if("estimate" in current){
          const index=rows.findIndex(s=>s.id===current.estimate.id);
          rows[index]={...rows[index],studySettings:{margin:current.estimate.margin,daily:!!current.estimate.days}};
          updated.add(index);
        }
        const days="estimate" in current?current.days:current.days.map(day=>({...day,slots:[newSession(current.draft,day.date)]}));
        for(const {date,changes,slots} of days){
          for(const change of changes){
            const index=rows.findIndex(r=>r.id===change.id);
            const row=rows[index];
            const slot=sessions(row,weekOf(date)).find(s=>s.date===date)!;
            if(change.after) rows[index]=relocate(row,slot,date+"T"+change.after);
            else if(row.weekly){
              const record={...row.records?.[date],time:slot.time,duration:slot.duration!,skippedAt:instant,planned:instant};
              rows[index]={...row,records:{...row.records,[date]:record}};
            }else rows[index]={...row,skippedAt:instant,planned:instant};
            if("estimate" in current){
              const result=occurrence(rows[index],date)!;
              rows[index].studyEffects={...row.studyEffects,[date]:{exam:current.estimate.id,
                before:slot.time,originalAt:slot.originalAt,hadRecord:!!row.records?.[date],expected:effectKey(result)}};
            }
            updated.add(index);
          }
          for(const slot of slots){
            const data={...slot,startedOn:localDay()};
            const add=store.add(data);
            add.onsuccess=()=>rows.push({...data,id:Number(add.result)});
          }
        }
        for(const index of updated) store.put(rows[index]);
      }catch{store.transaction.abort();}
    };
    return read;
  });
  if(changed) throw new ReviewConflict();
  return rows as Scheduled[];
}

export async function saveBreak(preview:BreakPreview,paused:string[]){
  let failure:unknown;
  const rows=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      try{
        const rows:Scheduled[]=read.result;
        const instant=new Date().toISOString();
        const updated=applyBreak(rows,preview,paused,localMinuteOf(instant),instant);
        rows[rows.findIndex(r=>r.id===updated.id)]=updated;
        store.put(updated);
      }catch(e){failure=e;}
    };
    return read;
  });
  if(failure) throw failure;
  return rows as Scheduled[];
}

function duplicateGoal(linked:LinkedGoal[],goal:LinkedGoal){
  return linked.some(g=>!g.doneAt && g.path===goal.path && g.reason.first===goal.reason.first &&
    g.reason.last===goal.reason.last && g.title===goal.title);
}

// Recheck the evidence with the latest appointments before linking an unscheduled goal.
export async function linkGoal(parent:Scheduled,goal:LinkedGoal){
  let failure:unknown;
  const result=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const row=rows.find(r=>r.id===parent.id);
      try{
        if(!row || row.isPrivate || row.goal!==parent.goal || goal.parent!==row.id) throw new EvidenceChanged();
        const {first,last,needed}=goal.reason;
        const latest=compareTime({first,last,needed},rows,localMinuteOf(new Date().toISOString()));
        if(typeof latest==="string" || latest.available>=needed ||
            JSON.stringify(latest)!==JSON.stringify(goal.reason)) throw new EvidenceChanged();
        const linked=row.supporting??[];
        if(duplicateGoal(linked,goal)) throw new AlreadyLinked();
        row.supporting=[...linked,goal];
        store.put(row);
      }catch(e){failure=e;}
    };
    return read;
  });
  if(failure) throw failure;
  return (result as Scheduled[]).find(row=>row.id===parent.id)!;
}

export function toggleLinkedGoal(parent:Scheduled,goal:LinkedGoal){
  return updateStep(parent.id,row=>{
    const current=row.supporting?.find(g=>g.id===goal.id);
    if(row.isPrivate || !current || current.doneAt!==goal.doneAt) throw new EvidenceChanged();
    if(current.doneAt && duplicateGoal(row.supporting!,current)) throw new AlreadyLinked();
    return {...row,supporting:row.supporting?.map(g=>g.id===goal.id?
      {...g,doneAt:g.doneAt?undefined:new Date().toISOString()}:g)};
  });
}

export function audible(slot:Scheduled){
  return slot.alarms?.[slot.date]??!!slot.soundAlarm;
}

export function setAlarm(shown:Scheduled,enabled:boolean){
  return updateStep(shown.id,row=>{
    const slot=occurrence(row,shown.date);
    if(!slot || !sameReminder(slot,shown) || slot.completedAt || slot.skippedAt ||
       slot.date+"T"+slot.time<=localMinuteOf(new Date().toISOString()) ||
       audible(slot)!==audible(shown))throw new ReviewConflict();
    const alarms={...row.alarms};
    if(enabled!==!!row.soundAlarm)alarms[slot.date]=enabled;
    else delete alarms[slot.date];
    return {...row,alarms};
  });
}

export function changeReminder(shown:Scheduled,mode:"later"|"dismiss"|"undo",previous?:AlertState,event?:{when:number;token:string}){
  return updateStep(shown.id,row=>{
    const slot=occurrence(row,shown.date);
    if(!slot || !sameReminder(slot,shown) || slot.completedAt || slot.skippedAt) throw new ReviewConflict();
    const reminders={...row.reminders};
    if(mode==="undo"){
      if(previous) reminders[shown.date]=previous;
      else delete reminders[shown.date];
    }else{
      const wake=mode==="later"?(event?.when??Date.now())+15*60_000:undefined;
      const until=wake?localMinuteOf(new Date(wake).toISOString()):undefined;
      reminders[shown.date]={time:shown.time,until,wake,revision:event?.token??crypto.randomUUID()};
    }
    return {...row,reminders};
  });
}

export async function approveRevision(preview:Revision){
  let stale=false;
  const rows=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      try{
        const instant=new Date().toISOString();
        const result=revise(preview.exam,read.result,readPeriods(),localMinuteOf(instant),instant);
        if(!result || JSON.stringify(result.revision)!==JSON.stringify(preview)){
          stale=true;
          return;
        }
        const rows:Scheduled[]=read.result;
        for(const [id,row] of result.updates){
          rows[rows.findIndex(r=>r.id===id)]=row;
          store.put(row);
        }
      }catch{store.transaction.abort();}
    };
    return read;
  });
  if(stale)throw new ReviewConflict();
  return rows as Scheduled[];
}

// The baseline is not a reading event. A correction cannot replace later page logs.
function checkedEdition(current:Scheduled,step:Scheduled,title:string,before:Edition|undefined){
  const reading=current.reading;
  const editions=reading?.editions??[];
  const latest=editions.find(e=>e.title===title);
  if(!reading?.titles.includes(title) || !!current.isPrivate!==!!step.isPrivate ||
     JSON.stringify(latest)!==JSON.stringify(before))
    throw new OutcomeConflict();
  return {reading,editions,latest};
}
export function saveEdition(step:Scheduled,title:string,pages:number,baseline:number){
  return updateStep(step.id,current=>{
    const before=step.reading?.editions?.find(e=>e.title===title);
    const {reading,editions,latest}=checkedEdition(current,step,title,before);
    if(latest?.log?.length || latest?.position!==latest?.baseline)throw new OutcomeConflict();
    if(!Number.isSafeInteger(pages) || pages<=0 || !Number.isSafeInteger(baseline) || baseline<0 || baseline>pages)
      throw new RangeError("Invalid book position");
    const entry:Edition={title,pages,baseline,position:baseline};
    return {...current,reading:{...reading,editions:[...editions.filter(e=>e.title!==title),entry]}};
  });
}

export function approveBookDates(id:number,source:string,plan:Omit<BookPlan,"from">){
  return updateStep(id,current=>{
    const now=localMinuteOf(new Date().toISOString());
    const window=readingWindow(current,now,plan.end);
    if(!current.reading || !window || window.source!==source || !validDates(window,plan.dates))
      throw new OutcomeConflict();
    return reconcileExtensions({...current,reading:{...current.reading,plan:{...plan,
      dates:[...window.elapsed,...plan.dates],from:current.reading.plan?.from??now}}},now);
  });
}

export function recordPages(step:Scheduled,entry:Edition,action:number|"review"|"undo",reminderTitle?:string){
  return updateStep(step.id,current=>{
    const {reading,editions,latest}=checkedEdition(current,step,entry.title,entry);
    if(!latest)throw new OutcomeConflict();
    const log=[...latest.log??[]];
    let position=latest.position;
    if(action==="undo"){
      const last=log.pop();
      if(!last || (latest.finishedAt && last.added>0))throw new OutcomeConflict();
      position-=last.added;
    }else{
      const added=action==="review"?0:action;
      if(action==="review"?position===0:!Number.isSafeInteger(added) || added<=0 || added>latest.pages-position)
        throw new RangeError("Invalid page count");
      position+=added;
      const requests=addressedRequests(step,current,reminderTitle??entry.title);
      log.push({at:new Date().toISOString(),added,...(requests.length?{requests}:{})});
    }
    const updated={...latest,log,position};
    return {...current,reading:{...reading,editions:editions.map(e=>e===latest?updated:e)}};
  });
}

export function setBookFinished(step:Scheduled,entry:Edition,finished:boolean){
  return updateStep(step.id,current=>{
    const {reading,editions,latest}=checkedEdition(current,step,entry.title,entry);
    if(!latest || latest.position!==latest.pages || latest.position<=latest.baseline ||
       !!latest.finishedAt===finished)throw new OutcomeConflict();
    const updated={...latest,finishedAt:finished?new Date().toISOString():undefined};
    return {...current,reading:{...reading,editions:editions.map(e=>e===latest?updated:e)}};
  });
}

export async function acceptReadingRecovery(draft:ReadingRecovery){
  let updated:Scheduled|undefined;
  let conflict=false;
  await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const now=localMinuteOf(new Date().toISOString());
      const row=rows.find(r=>r.id===draft.id);
      const latest=suggestRecovery(rows,draft.id,draft.date,now);
      if(!row || !latest?.changes.length || JSON.stringify(latest)!==JSON.stringify(draft)){
        conflict=true;return;
      }
      const records={...row.records};
      const token=crypto.randomUUID();
      records[draft.date]={...records[draft.date],bookAction:latest.title,recovery:token};
      for(const change of latest.changes){
        const record=records[change.date];
        records[change.date]={...record,time:change.time,duration:change.before+change.extra,
          extras:{...record?.extras,[draft.date]:change.extra}};
      }
      updated={...row,records};
      store.put(updated);
    };
    return read;
  });
  if(conflict)throw new ReviewConflict();
  if(!updated)throw Error("Missing recovery");
  return updated;
}

export function undoReadingRecovery(slot:Scheduled){
  return updateStep(slot.id,row=>{
    const record=row.records?.[slot.date];
    if(!slot.recovery || record?.recovery!==slot.recovery ||
      !!row.isPrivate!==!!slot.isPrivate || record.skippedAt!==slot.skippedAt)throw new ReviewConflict();
    const records=removeExtensions(row,slot.date,localMinuteOf(new Date().toISOString()));
    records[slot.date]={...record,recovery:undefined};
    return {...row,records};
  });
}

export function languageTarget(row:Scheduled){
  return !row.reading && !row.university && !row.studyFor && !row.temporary;
}

// The only persisted result belongs to the confirmed occurrence. Never create
// another appointment, modify a book position, or increment a manual measure.
export async function saveLanguageResult(shown:Scheduled,target?:Scheduled,words?:number){
  let updated:Scheduled|undefined;
  let conflict=false;
  await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const row=rows.find(r=>r.id===shown.id);
      const record=row?.records?.[shown.date];
      const destination=target && rows.find(r=>r.id===target.id);
      if(!row?.reading || !record?.completedAt || record.completedAt!==shown.completedAt ||
        record.languageResult?.revision!==shown.languageResult?.revision ||
        !!row.isPrivate!==!!shown.isPrivate || record.time!==shown.time || record.duration!==shown.duration ||
        (target && (!destination || !languageTarget(destination) || destination.goal!==target.goal ||
          destination.action!==target.action || destination.date!==target.date || destination.time!==target.time ||
          !!destination.isPrivate!==!!row.isPrivate ||
          !words || !Number.isSafeInteger(words) || words<1))){
        conflict=true;return;
      }
      const next={...record};
      if(destination && words)next.languageResult={target:destination.id,words,revision:crypto.randomUUID()};
      else delete next.languageResult;
      updated={...row,records:{...row.records,[shown.date]:next}};
      store.put(updated);
    };
    return read;
  });
  if(conflict)throw new OutcomeConflict();
  if(!updated)throw Error("Missing reading session");
  return updated;
}

// Change the shared settings once, in the transaction that checks their version.
export async function saveBudget(shown:Finance,plan:BudgetPlan,valid?:(rows:Scheduled[])=>boolean){
  let saved=false;
  const rows=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const current=latestFinance(rows);
      if(!current || current.version!==shown.version || current.currency!==shown.currency)return;
      if(valid && !valid(rows))return;
      const owner=rows.find(row=>row.finance===current)!;
      owner.finance={...current,version:current.version+1,budgets:{...current.budgets,[current.currency]:plan}};
      store.put(owner);
      saved=true;
    };
    return read;
  });
  if(!saved)throw new FinanceConflict();
  return rows as Scheduled[];
}

export type IncomeGoal={
  id:string;parent:number;createdAt:string;
  reason:{gap:string;currency:string;due:string;all:boolean};
};

// Check both the budget version and the contributing goals in the same transaction.
export async function changeIncomeGoal(parent:Scheduled,decide:(rows:Scheduled[])=>IncomeGoal|undefined){
  let failure:unknown;
  const result=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const rows:Scheduled[]=read.result;
      const row=rows.find(r=>r.id===parent.id);
      try{
        if(!row || row.goal!==parent.goal || row.isPrivate!==parent.isPrivate ||
          row.incomeGoal?.id!==parent.incomeGoal?.id)throw new EvidenceChanged();
        const goal=decide(rows);
        if(goal){
          if(row.incomeGoal || row.achievedAt || goal.parent!==row.id)throw new EvidenceChanged();
          row.incomeGoal=goal;
        }else delete row.incomeGoal;
        store.put(row);
      }catch(e){failure=e;}
    };
    return read;
  });
  if(failure)throw failure;
  return result as Scheduled[];
}

function sameJobSession(current:Scheduled,shown:Scheduled){
  return !!current.jobSites && !!current.completedAt && current.completedAt===shown.completedAt &&
    current.date===shown.date && current.time===shown.time && !!current.isPrivate===!!shown.isPrivate &&
    current.goal===shown.goal && current.dream===shown.dream;
}

export function saveApplication(shown:Scheduled,waiting:boolean){
  return updateSession(shown,current=>{
    if(!sameJobSession(current,shown) ||
      (waiting && current.achievedAt) ||
      current.application?.revision!==shown.application?.revision)throw new ReviewConflict();
    return {...current,application:{waiting,revision:crypto.randomUUID()}};
  });
}

export function saveJobResult(shown:Scheduled,count?:number){
  return updateSession(shown,current=>{
    if(!sameJobSession(current,shown) ||
      current.jobResult?.revision!==shown.jobResult?.revision ||
      (count!==undefined && (!Number.isInteger(count) || count<0 || count>999999999)))throw new ReviewConflict();
    return {...current,jobResult:count===undefined?undefined:{count,revision:crypto.randomUUID()}};
  });
}
export type WorkPath="better"|"side"|"freelance";
export type WorkSlot={date:string;time:string;length:string};

export async function approveJobWeek(parent:Scheduled,path:WorkPath,title:string,action:string,choices:WorkSlot[]){
  let conflict=false;
  const added:Scheduled[]=[];
  const rows=await transact("readwrite",store=>{
    const wallet=parent.id===-1?store.get(-1):undefined;
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const all:Scheduled[]=read.result;
      const goal=(wallet?.result as Wallet|undefined)?.goals.find(g=>!g.done && g.support && g.support===parent.incomeGoal?.id);
      const source=goal?{...parent,goal:goal.name,isPrivate:goal.private}:all.find(r=>r.id===parent.id);
      const link=source?.incomeGoal?.id;
      const now=localMinuteOf(new Date().toISOString());
      const until=datesFrom(now.slice(0,10),6);
      if(!source || !link || source.achievedAt || link!==parent.incomeGoal?.id ||
        source.isPrivate!==parent.isPrivate || source.goal!==parent.goal || all.some(r=>r.jobWeek?.link===link) ||
        !choices.length){
        conflict=true;return;
      }
      const groups:{first:WorkSlot;weekly:Weekly}[]=[];
      const periods=readPeriods();
      let previousEnd="";
      for(const c of choices){
        const day=new Date(c.date).getUTCDay();
        const start=minute(c.time),size=minutes(c.length);
        if(c.date+"T"+c.time<previousEnd || c.date+"T"+c.time<=now || c.date>until || !size ||
          !gaps(periodsFor(periods,c.date),reservations(all,c.date)).some(f=>f.start<=start && start+size<=f.end)){
          conflict=true;return;
        }
        previousEnd=c.date+"T"+(start+size===1440?"24:00":clock(start+size));
        let group=groups.find(g=>!g.weekly.days.includes(day));
        if(!group){
          group={first:c,weekly:{until,days:[],minutes:c.length,exceptions:{}}};
          groups.push(group);
        }
        const {weekly}=group;
        weekly.days.push(day);
        weekly.exceptions[day]={time:c.time,minutes:c.length};
      }
      for(const {first,weekly} of groups){
        const value={goal:title,action,date:first.date,time:first.time,weekly,jobSites:[],
          jobWeek:{link,path},isPrivate:!!source.isPrivate,startedOn:now.slice(0,10)};
        const insert=store.add(value);
        insert.onsuccess=()=>{
          const created={...value,id:Number(insert.result)};
          added.push(created);all.push(created);
        };
      }
    };
    return read;
  });
  if(conflict || !added.length)throw new TimeTaken(rows as Scheduled[]);
  return {rows:rows as Scheduled[],added};
}

export async function undoJobWeek(added:Scheduled[]){
  let removed=false;
  const rows=await transact("readwrite",store=>{
    const read=activeRequest(store);
    read.onsuccess=()=>{
      const all:Scheduled[]=read.result;
      const now=localMinuteOf(new Date().toISOString());
      // Only undo the entire untouched batch before its first reminder.
      if(!added.length || added.some(r=>!r.jobWeek || r.date+"T"+r.time<=now ||
        JSON.stringify(all.find(s=>s.id===r.id))!==JSON.stringify(r)))return;
      for(const row of added){
        store.delete(row.id);
        all.splice(all.findIndex(s=>s.id===row.id),1);
      }
      removed=true;
    };
    return read;
  });
  if(!removed)throw new TimeTaken(rows as Scheduled[]);
  return rows as Scheduled[];
}

// Negative keys share the transaction boundary without joining the appointment sequence.
export function readWallet():Promise<Wallet|undefined>{
  return transact("readonly",store=>store.get(-1));
}
export function legacyBackup():Promise<{rows:Scheduled[]}|undefined>{
  return transact("readonly",store=>store.get(-2));
}
export function financialRows(rows:Scheduled[]){
  return rows.filter(s=>!s.archivedAt && (s.finance || s.goalCurrency));
}
export async function commitWallet(next:Wallet,shown:Scheduled[],retired?:Goal){
  const saved={...next,version:next.version+1};
  await transact("readwrite",store=>{
    const current=store.get(-1);
    current.onsuccess=()=>{
      if((current.result?.version??0)!==next.version)return store.transaction.abort();
      if(current.result){
        store.put(saved);
        if(retired){
          const read=activeRequest(store);
          read.onsuccess=()=>{
            const rows:Scheduled[]=read.result;
            const linked=(all:Scheduled[])=>all.filter(s=>!s.archivedAt &&
              (s.id===retired.legacy || (retired.support && s.jobWeek?.link===retired.support)));
            const targets=linked(rows);
            if(JSON.stringify(targets)!==JSON.stringify(linked(shown)))return store.transaction.abort();
            for(const target of targets)for(const row of goalMembers(rows,target)){
              store.put({...row,archivedAt:localMinuteOf(new Date().toISOString()),archivedWith:target.id,
                pinned:false,reminders:undefined,alarms:undefined});
            }
          };
        }
        return;
      }
      const read=activeRequest(store);
      read.onsuccess=()=>{
        const rows=financialRows(read.result);
        if(JSON.stringify(rows)!==JSON.stringify(financialRows(shown)))return store.transaction.abort();
        store.add({id:-2,rows});
        for(const row of rows){
          delete row.finance;delete row.goalCurrency;delete row.funding;
          store.put(row);
        }
        store.add(saved);
      };
    };
    return current;
  });
  return saved;
}

export type Transition={fund?:Fund;choice:"keep"|"edit"|"archive";day:string;before:string;title:string};
export async function applyAnnualChoice(item:Scheduled|Goal,rows:Scheduled[],wallet:Wallet|undefined,period:string,decision:Transition){
  if("goal" in item){
    if(item.funding && item.goalCurrency){
      decision.fund={balance:raw(fundingTotals(item.funding).saved),currency:item.goalCurrency,entry:0,
        extra:item.funding.extra,added:raw(legacyAdded(item))};
    }
    if(decision.choice==="archive"){
      await retireGoal(goalMembers(rows,item),item,false,{period,decision});
      return;
    }
    await updateStep(item.id,current=>{
      if(JSON.stringify(current.funding)!==JSON.stringify(item.funding) || current.goal!==item.goal || current.isPrivate!==item.isPrivate || current.achievedAt || current.years?.[period])throw new EvidenceChanged();
      return {...current,goal:decision.title,years:{...current.years,[period]:decision}};
    });
    return;
  }
  if(!wallet || item.done || item.years?.[period])throw new EvidenceChanged();
  const next=structuredClone(wallet);
  const g=next.goals.find(g=>g.id===item.id);
  if(!g)throw new EvidenceChanged();
  const slot=allocate(next,decision.day).find(s=>s.goal===g)!;
  decision.fund={balance:raw(slot.funded),currency:next.base,entry:next.entries.length,
    added:raw(carry(next,g)?.added??next.entries.reduce((a,e)=>a+(e.shares?.[g.id]??0n),0n))};
  g.years={...g.years,[period]:decision};
  g.name=decision.title;
  if(decision.choice==="archive"){
    if(g.locked)throw new EvidenceChanged();
    next.archive=[...next.archive??[],g];
    next.goals=next.goals.filter(x=>x.id!==g.id);
  }
  await commitWallet(next,rows,decision.choice==="archive"?g:undefined);
}
import {recordWrite} from "./writeCount";
export function allRecords(){return transact<unknown[]>("readonly",s=>s.getAll());}
