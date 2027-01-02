import {Career} from './Career';
import {searchHistory} from './searchHistory';
import {JobSites,JobResult} from "./JobSearch";
import {IncomeGoalCard} from "./IncomeGoal";
import {Budget} from "./BudgetPanel";
import {CostTotal,Equivalent} from "./ExchangeFields";
import {latest,legacyAdded} from "./carry";
import {raw} from "./wallet";
import {WalletDialog,WalletSummary} from "./WalletDialog";
import {readWallet} from "./steps";
import type {Wallet} from "./wallet";
import {latestFinance} from "./money";
import {FundingSummary} from "./FundingFields";
import {BookDates} from "./BookDatesPanel";
import {Editions} from "./Editions";
import {LanguageResult,readingTotals} from "./LanguageResult";
import {BookProgress} from "./BookEditor";
import {ExamChange} from "./ExamChangePanel";
import {StudyPlan} from "./StudyPlan";
import {University,universityLabels} from "./University";
import {CalendarExport} from "./CalendarExport";
import {AlarmChoice} from "./AlarmChoice";
import {useAndroidAlerts} from "./AndroidAlerts";
import {Reminders} from "./Reminders";
import {Supporting,LinkedGoals} from "./Supporting";
import {ActivityBreak} from "./ActivityBreak";
import {TemporaryPlan} from "./TemporaryPlan";
import {Clashes} from "./ClashPanel";
import {normalizeInput} from "./digits";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useState, useRef, useEffect, useMemo } from "react";
import "@fontsource-variable/readex-pro";
import { Completion, Tally, useCompletion } from "./Completion";
import { PrivateShelf, VisibilityAction, privacy } from "./Privacy";
import { publicSteps, sameDream, loadCatalog, localDay, type Scheduled } from "./steps";
import { copy, dayLabel } from "./labels";
import { Offline } from "./Offline";
import { GoalDemo } from "./GoalDemo";
import { PlanningYear } from "./PlanningYear";
import { TodayCover, PinControl, todayPlan } from "./Today";
import { Board } from "./Board";
import { GoalProgress, When } from "./Dream";
import { DreamPhoto } from "./PhotoPicker";
import { Availability } from "./Availability";
import { Editor } from "./Editor";
import { Icon, Wordmark } from "./icons";
import { WeekStrip,durationLabel } from "./Weekly";
import { history, datesFrom,weekOf,sessions,nextSession,stepKey,stepActionId } from "./weeks";
import {GoalManager} from "./GoalManager";
import {recover,interrupted} from "./restore";
import {Welcome} from "./Welcome";
import {Backup} from "./BackupPanel";
import {SharePreview} from "./SharePreview";
import {Award} from "./Award";
import {YearStory} from "./YearStory";
import {Insights} from "./Insights";
import { Review } from "./Review";
import { Outcome } from "./Measurement";
import { Quantity } from "./Quantity";
import { Comparison } from "./Comparison";
import { useKeyboardVisible } from "./useKeyboardVisible";
import { FirstChoice, SupportDialog, savedMessage, type Address } from "./Support";
import { Display, useDisplay } from "./Display";
import "./style.css";

const destinations = ["today", "board", "add", "calendar", "harvest"] as const;
type Destination = Exclude<typeof destinations[number], "add">;

function localMinute() {
  const now = new Date();
  return localDay(now) + "T" + now.toTimeString().slice(0,5);
}

function App() {
  const keyboardVisible = useKeyboardVisible();
  const display = useDisplay();
  const [support, openSupport] = useState<Address>();
  const { lang } = display;
  const text = copy[lang];
  const [active, setActive] = useState<Destination>("today");
  const [wallet,setWallet]=useState<Wallet>();
  const [walletPage,openWallet]=useState<"home"|"goal">();
  const [storedSteps, setAllSteps] = useState<Scheduled[]>();
  const [archived,setArchived]=useState<Scheduled[]>([]);
  function applyCatalog(rows:Scheduled[]){
    setAllSteps(rows.filter(s=>!s.archivedAt));
    setArchived(rows.filter(s=>s.archivedAt));
  }
  const allSteps=useMemo(()=>storedSteps && universityLabels(storedSteps,lang),[storedSteps,lang]);
  const finance=latestFinance(allSteps??[]);
  const base=finance?.currency??"";
  const steps = allSteps && publicSteps(allSteps);
  const [notice, setNotice] = useState<"hidden"|"visible">();
  const channel = useRef<BroadcastChannel>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [now, setNow] = useState(localMinute);
  const today = now.slice(0,10);
  const [boardDates,setBoardDates]=useState<Record<number,string>>({});
  const [selectedWeek,setWeek]=useState<string>();
  const week=selectedWeek ?? weekOf(today);
  const firstDraft=useRef(false);
  const [creatingStep, setCreatingStep] = useState(false);
  const [reviewExam,setReviewExam]=useState<number>();
  const [detail, setDetail] = useState<Scheduled>();
  const [saved, setSaved] = useState<false | "new" | "changed">(false);
  const [editingStep, setEditingStep] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const readingGoal=detail?.reading?(steps?.find(s=>s.id===detail.id)??detail):undefined;
  const totals=useMemo(()=>readingTotals(publicSteps(allSteps??[])),[allSteps]);
  const pin = steps?.find(row=>row.pinned);
  const android=useAndroidAlerts(allSteps,lang,today,setAllSteps,wallet,openWallet);
  const attempts=useMemo(()=>searchHistory(allSteps??[]),[allSteps]);
  const completion = useCompletion(allSteps, setAllSteps, heading, lang);

  useEffect(()=>{
    if(android.summary && !document.querySelector("dialog[open]") && !creatingStep)navigate("today");
  },[android.summary]);

  function clearView() {
    modal.current?.close();
    setDetail(undefined);
    setSaved(false);
    setNotice(undefined);
    completion.reset();
  }

  function refresh() {
    setUnavailable(false);
    Promise.all([loadCatalog(),readWallet()]).then(([catalog,value])=>{applyCatalog(catalog);setWallet(value);}, () => setUnavailable(true));
  }
  useEffect(() => {
    refresh();
    function invalidate() {
      clearView();
      // Keep the add editor mounted while removing stale views and suggestions.
      setAllSteps([]);setArchived([]);
      refresh();
    }
    const resume = (e:PageTransitionEvent)=>{if(e.persisted) invalidate();};
    window.addEventListener("pageshow",resume);
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("vima-privacy");
      channel.current.onmessage = event=>{
        if(event.data==="restore"){location.reload();return;}
        // When another tab creates the first goal, keep this draft open so
        // validation and transaction conflicts remain visible.
        if(event.data==="finance" && firstDraft.current)setCreatingStep(true);
        if(["reminder","edition","finance"].includes(event.data))refresh();
        else invalidate();
      };
    }
    const updateClock = () => setNow(localMinute());
    const timer = window.setInterval(updateClock, 1000);
    window.addEventListener("focus", updateClock);
    return () => {
      channel.current?.close();
      window.removeEventListener("pageshow",resume);
      clearInterval(timer);
      window.removeEventListener("focus", updateClock);
    };
  }, []);

  const first = active === "today" && allSteps?.length === 0 && !archived.length && !wallet;
  const showForm = first || creatingStep;
  useEffect(()=>{if(!first)firstDraft.current=false;},[first]);
  // Async saves keep the navigation intent captured by the submitting editor.
  const navigation=useRef(0);
  const submittedFrom=navigation.current;
  function navigate(section: Destination) {
    navigation.current++;
    completion.reset();
    setNotice(undefined);
    setBoardDates({});
    setActive(section);
    setWeek(undefined);
    setSaved(false);
    setCreatingStep(false);
    window.scrollTo(0, 0);
  }

  function add() {
    completion.reset();
    setNotice(undefined);
    setSaved(false);
    // Focus inside the original tap, never after typing has moved to another field.
    flushSync(() => setCreatingStep(!first));
    document.getElementById("goal")?.focus();
  }

  function changed(rows:Scheduled[], hide:boolean) {
    clearView();
    setAllSteps(rows);
    setNotice(hide ? "hidden" : "visible");
    channel.current?.postMessage("refresh");
    requestAnimationFrame(()=>heading.current?.focus());
  }

  function financialSaved(step:Scheduled){
    if(step.finance)channel.current?.postMessage("finance");
  }
  function onSave(step: Scheduled, rows:Scheduled[]) {
    financialSaved(step);
    setAllSteps(rows);
    const date = localDay();
    setNow(localMinute());
    if(navigation.current!==submittedFrom){
      if(step.isPrivate)channel.current?.postMessage("refresh");
      return;
    }
    navigate(step.weekly && !step.isPrivate?"calendar":step.date === date ? "today" : "board");
    if(step.weekly) setWeek(weekOf(nextSession(step,step.date).date));
    if(step.isPrivate) changed(rows,true);
    else setSaved("new");
  }

  const board = active === "board";
  const hasWeekly=steps?.some(row=>row.weekly);
  const expanded=active==="harvest"?history(steps ?? []):(steps ?? []).flatMap(row=>{
    if(board){
      // Keep undo and memory on the same card until the person leaves the board.
      const date=boardDates[row.id];
      const held=date && row.records?.[date]?.completedAt && sessions(row,weekOf(date)).find(s=>s.date===date);
      return [held || nextSession(row,today)];
    }
    if(active==="calendar" && hasWeekly && !row.weekly && weekOf(row.date)!==week) return [];
    return sessions(row,active==="calendar"?week:weekOf(today));
  });
  const visible = expanded.filter(step =>
    (active !== "harvest" || step.completedAt) && (active !== "today" || step.date === today));
  visible.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const day = active==="today" && !showForm && !!steps;
  const publicFinance=steps?.some(row=>row.finance);
  function budgetSaved(rows:Scheduled[]){setAllSteps(rows);channel.current?.postMessage("finance");}
  const budget=(all:boolean)=>finance && <Budget rows={(all?allSteps:steps)??[]} all={all} finance={finance} lang={lang} today={today}
    saved={budgetSaved}/>;
  const plan = todayPlan(visible,now,lang);
  function card(step: Scheduled) {
    return (
      <div key={step.id} className={"step-card"+(day && plan.priority===step?" priority":"")}>
        <button disabled={completion.busy === step.id} className={board && step.photo ? "entry pictured" : "entry"} onClick={e => {
          trigger.current = e.currentTarget;
          setDetail(step);
          modal.current?.showModal();
        }}>
          {board && step.photo && <DreamPhoto image={step.photo} lang={lang} framed />}
          <Icon name={step.reading?"books":step.university?"university":board ? "goal" : "clock"} />
          <span id={stepActionId(step)}>
            {day && <span className="day-status">{plan.label(step)}</span>}
            <bdi>{board ? step.action : step.goal}</bdi>
            <strong dir="auto">{board ? step.goal : step.action}</strong>
            <When step={step} lang={lang} />
            {step.reading && <BookProgress reading={step.reading} title={step.action} lang={lang}/>}
            {step.duration && step.university!=="submission" && <small>{durationLabel(step.duration,lang)}</small>}
          </span>
          <Icon name="arrow" />
        </button>
        {board && (step.dream || step.goalProgress !== undefined) && <GoalProgress step={step} lang={lang}/>}
        {step.goalCurrency && <small className="money-unit">{lang==="ar"?"هدف مالي":"Financial goal"} · {step.goalCurrency}</small>}
        {step.goalCurrency && step.funding && latest(step.years) && <small className="carry">
          {lang==="ar"?"الرصيد المرحّل":"Carried forward"} · {latest(step.years)?.balance} {step.goalCurrency} · {lang==="ar"?"المضاف خلال الفترة":"Added this period"} · {raw(legacyAdded(step))} {step.goalCurrency}
        </small>}
        {step.goalCurrency && step.funding && <FundingSummary value={step.funding} currency={step.goalCurrency} lang={lang}/>}
        {step.goalCurrency && step.funding && <Equivalent value={step.funding} currency={step.goalCurrency} base={base} lang={lang}/>}
        {step.stages && <Outcome step={step} lang={lang} saved={completion.saved}/>}
        {step.jobSites && <JobSites links={step.jobSites} lang={lang}/> }
        <Quantity step={step} saved={completion.saved} lang={lang}/>
        <Completion lang={lang} step={step} state={completion} onTimed={()=>{
          setSaved(false);
          if(board && step.weekly) setBoardDates(dates=>({...dates,[step.id]:step.date}));
        }} onChange={() => {
          setSaved(false);
          if(board && step.weekly) setBoardDates(dates=>({...dates,[step.id]:step.date}));
          completion.change(step, active === "harvest");
        }}/>
        {step.jobSites && <JobResult activity={attempts(step)} key={stepKey(step)+'-job-'+(step.completedAt??'')} step={step} lang={lang} saved={completion.saved}/>}
        <LanguageResult key={stepKey(step)} step={step} lang={lang} totals={totals} saved={editionSaved}/>
        {board && <IncomeGoalCard rows={allSteps??[]} saved={budgetSaved} row={step} lang={lang}/> }
        {board && <LinkedGoals parent={step} lang={lang}/>}
        {board && !step.stages && <Outcome step={step} lang={lang} saved={completion.saved}/>}
      </div>
    );
  }
  function editionSaved(row:Scheduled){
    setAllSteps(rows=>rows?.map(r=>r.id===row.id?{...r,reading:row.reading,records:row.records}:r));
    setDetail(current=>current?.id===row.id?sessions(row,weekOf(current.date)).find(s=>s.date===current.date)??current:current);
    channel.current?.postMessage("edition");
  }
  function linkedChanged(row:Scheduled){
    setAllSteps(rows=>rows?.map(r=>r.id===row.id?{...r,supporting:row.supporting}:r));
    setDetail(current=>current?.id===row.id?{...current,supporting:row.supporting}:current);
    channel.current?.postMessage("refresh");
  }
  const empty = { board: text.noPlans, today: text.noToday, calendar: text.noEvents, harvest: text.noHarvest };
  return <>
    <header>
      <Wordmark />
      <PlanningYear today={today} lang={lang} steps={steps && [...steps,...publicSteps(archived)]} retry={unavailable ? refresh : undefined} />
      <div className="tools">
        <button className="tune wallet-key" disabled={!allSteps || unavailable} aria-haspopup="dialog" aria-label={lang==="ar"?"المحفظة":"Wallet"} onClick={()=>openWallet("home")}>
          <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 7L17 2V7M3 7H21V21H3ZM21 11H15V17H21"/><circle cx="18" cy="14" r=".6"/></svg>
          <small>{lang==="ar"?"المحفظة":"Wallet"}</small>
        </button>
        <button className="tune" aria-haspopup="dialog" aria-label={text.support} title={text.support}
          onClick={() => openSupport(display.values.address)}><Icon name="support" /></button>
        <Display display={display} />
      </div>
      {!!allSteps?.length && <Reminders requested={android.requested} rows={allSteps} now={now} lang={lang} refresh={refresh} saved={row=>{
        completion.saved(row);setSaved(false);channel.current?.postMessage("reminder");
      }}/>}
    </header>
    {walletPage && storedSteps && <WalletDialog key={wallet?.version??0} create={walletPage==="goal"} rows={storedSteps} today={today} lang={lang} wallet={wallet} close={()=>openWallet(undefined)}
      stepsSaved={budgetSaved} saved={next=>{setWallet(next);if(wallet)openWallet("home");refresh();channel.current?.postMessage("finance");}}/>}
    {support && <SupportDialog display={display} initial={support} close={() => openSupport(undefined)} />}
    <main className={board && !showForm && visible.length ? "vision" : undefined}>
      {day ? <TodayCover plan={plan} pin={pin} steps={steps} heading={heading} lang={lang}
        openBoard={()=>navigate("board")}/> : <div className="cover">
        {showForm && <GoalDemo lang={lang} />}
        <h1 ref={heading} tabIndex={-1}>{first ? text.hero : creatingStep ? text.title : text[active]}</h1>
      </div>}
      <div className="content">
        {unavailable && <div role="alert">{text.unavailable}
          <button className="primary" onClick={refresh}>{text.retry}</button>
        </div>}
        {steps && <div hidden={!showForm} onChangeCapture={()=>{if(first)firstDraft.current=true;}}>
          {first && <Welcome display={display}/>}
          {first && display.values.address === "unset" && <FirstChoice display={display} open={openSupport} />}
          <Editor startWallet={!wallet?()=>openWallet("goal"):undefined} walletGoal={wallet?()=>openWallet("goal"):undefined} appointments={allSteps??[]} lang={lang} steps={steps ?? []} active={showForm} onSave={onSave} cancel={creatingStep ? () => setCreatingStep(false) : undefined}/>
          <p className="privacy">{text.privacy}</p>
        </div>}
        {steps && !showForm && <>
          {notice && <p className="saved" role="status"><Icon name="check"/>{privacy[lang][notice]}</p>}
          {wallet && (day || board || active==="harvest") && <WalletSummary w={wallet} today={today} lang={lang} report={active==="harvest"} open={()=>openWallet("home")}/>}
          {(day || board) && publicFinance && budget(false)}
          {(day || board) && <CostTotal rows={steps} base={base} lang={lang}/>}
          {board && <PrivateShelf budgetSaved={budgetSaved} budget={budget(true)} financialSaved={financialSaved} editionSaved={editionSaved} now={now} lang={lang} steps={allSteps ?? []} changed={changed} update={setAllSteps}/>}
          {saved && <p className="saved" role="status"><Icon name="check" />{saved === "changed" ? text.changed : savedMessage(lang, display.values)}</p>}
          {day && visible.some(row=>row.weekly) && <WeekStrip rows={steps.filter(s=>visible.some(v=>v.id===s.id))} week={weekOf(today)} lang={lang}/>}
          {active==="calendar" && allSteps && <ExamChange rows={allSteps} lang={lang} now={now}
            selected={reviewExam} select={setReviewExam} saved={rows=>{
              setAllSteps(rows);setSaved(false);channel.current?.postMessage("refresh");
            }}/>}
          {active==="calendar" && <University lang={lang} steps={steps} onSave={(appointment,rows)=>{
            setSaved(false);setAllSteps(rows);setWeek(weekOf(appointment.date));channel.current?.postMessage("reminder");
          }}/>}
          {active==="calendar" && /iPhone|iPad|iPod/.test(navigator.userAgent) &&
            <CalendarExport refresh={setAllSteps} rows={allSteps??[]} today={today} lang={lang}/>}
          {active==="calendar" && android.panel}
          {active==="calendar" && android.quiet}
          {active==="calendar" && <Availability appointments={allSteps??[]} date={today} lang={lang}/>}
          {active==="calendar" && <StudyPlan rows={steps} lang={lang} now={now} saved={(rows,first)=>{
            setSaved(false);setAllSteps(rows);setWeek(weekOf(first));channel.current?.postMessage("refresh");
          }}/>}
          {active==="calendar" && <TemporaryPlan lang={lang} now={now} saved={(rows,first)=>{
            setSaved(false);setAllSteps(rows);setWeek(weekOf(first));channel.current?.postMessage("refresh");
          }}/>}
          {active==="calendar" && <ActivityBreak rows={steps} lang={lang} now={now} saved={(rows,first)=>{
            setSaved(false);setAllSteps(rows);setWeek(weekOf(first));channel.current?.postMessage("refresh");
          }}/>}
          {active==="calendar" && <Clashes week={hasWeekly?week:undefined} visible={visible} rows={allSteps??[]} lang={lang} now={now}
            saved={rows=>{setSaved(false);setAllSteps(rows);channel.current?.postMessage("refresh");}}/>}
          {active==="calendar" && hasWeekly && <WeekStrip rows={steps} week={week} lang={lang}
            move={delta=>setWeek(delta?datesFrom(week,delta):undefined)}/>}
          {visible.length > 0 && !board && <Tally lang={lang} steps={active === "harvest" ? expanded : visible} />}
          {active==="harvest" && <Backup ar={lang==="ar"}/>}
          {active==="harvest" && <SharePreview lang={lang} wallet={wallet} rows={storedSteps??[]}/>}
          {active==="harvest" && <Award lang={lang} wallet={wallet} rows={[...(storedSteps??[]),...archived]}/>}
          {active==="harvest" && <YearStory wallet={wallet} refreshGoals={()=>{refresh();channel.current?.postMessage("refresh");}} saved={completion.saved} rows={[...(allSteps??[]),...archived]} lang={lang} now={now}/>}
          {active==="harvest" && !!steps.length && <Insights tone={display.values.tone} all={allSteps??[]} update={items=>{setAllSteps(items);channel.current?.postMessage("refresh");}} saved={completion.saved} rows={steps} now={now} lang={lang}/>}
          {active === "harvest" && <Review all={allSteps??[]} rows={steps} now={now} lang={lang} saved={completion.saved}/>}
          {active === "harvest" && visible.length > 0 && <Comparison steps={expanded} lang={lang}/>}
          <div className="sr-complete" aria-live="polite" aria-atomic="true">{completion.notice}</div>
          {visible.length === 0 ? day || (wallet?.goals.length && (board || active==="harvest")) ? null : <div className="empty">
            <Icon name={active} /><p>{board && allSteps?.length ? privacy[lang].emptyBoard : empty[active]}</p>
            {active !== "harvest" && <button className="primary" onClick={add}>
              <Icon name="add" />{text.newGoal}</button>}
          </div> : <div className="entries">
            {board ? <Board now={now} steps={visible} lang={lang}>{card}</Board> :
              visible.map((step, index) => <div key={stepKey(step)}>
                {active === "calendar" && visible[index - 1]?.date !== step.date &&
                  <h2>{dayLabel(step.date, lang, true)}</h2>}
                {card(step)}
              </div>)}
          </div>}
          {board && !!(storedSteps?.length || archived.length) && <GoalManager lang={lang} rows={[...(storedSteps??[]),...archived].sort((a,b)=>a.id-b.id)} changed={rows=>{
            clearView();applyCatalog(rows);channel.current?.postMessage("refresh");
          }}/>}
          {board && <Career lang={lang}/>}
        </>}
      </div>
      {import.meta.env.PROD && steps && <Offline lang={lang} />}
    </main>
    <dialog ref={modal} aria-labelledby="details-title" onClose={event => {
      if (event.target !== event.currentTarget) return;
      setEditingStep(false);
      setDetail(undefined);
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
      else heading.current?.focus();
    }}>
      {detail && (editingStep ? <>
        <h2 id="details-title">{text.edit}</h2>
        <Editor walletGoal={wallet?()=>openWallet("goal"):undefined} appointments={allSteps??[]} lang={lang} steps={steps ?? []} initial={detail.university?detail:steps?.find(row=>row.id===detail.id) ?? detail} cancel={() => setEditingStep(false)} onSave={(updated,rows) => {
          if(updated.isPrivate) return changed(rows,true);
          // Close only after the list reflects the new date, so focus never returns to a removed row.
          if(updated.university){
            setWeek(weekOf(updated.date));
            if(updated.reviewFrom){setActive("calendar");setReviewExam(updated.id);}
            channel.current?.postMessage("reminder");
          }
          financialSaved(updated);
          flushSync(() => setAllSteps(rows));
          modal.current?.close();
          setSaved("changed");
        }} />
      </> : <>
        <h2 id="details-title">{text.details}</h2>
        {detail.photo && <DreamPhoto image={detail.photo} lang={lang} />}
        {readingGoal?.reading && <BookProgress reading={readingGoal.reading} lang={lang} details={{step:readingGoal,now}}/>}
        <dl>
          <dt>{text.goal}</dt><dd dir="auto">{detail.goal}</dd>
          <dt>{text.step}</dt><dd dir="auto">{detail.action}</dd>
          <dt>{text.date}</dt><dd><When step={detail} lang={lang} /></dd>
        </dl>
        <button autoFocus className="primary" onClick={() => { setSaved(false); setEditingStep(true); }}>
          <Icon name="edit"/>{text.edit}
        </button>
        {readingGoal?.reading && <BookDates step={readingGoal} lang={lang} saved={editionSaved}/>}
        {readingGoal?.reading && <Editions step={readingGoal} lang={lang} saved={editionSaved}/>}
        {detail.jobSites && <JobSites links={detail.jobSites} lang={lang}/> }
        <AlarmChoice slot={detail} now={now} lang={lang} saved={row=>{
          setAllSteps(rows=>rows?.map(r=>r.id===row.id?{...r,alarms:row.alarms}:r));
          setDetail(current=>current?.id===row.id?{...current,alarms:row.alarms}:current);
          channel.current?.postMessage("reminder");
        }}/>
        <Supporting key={detail.id} parent={detail} lang={lang} today={today} saved={linkedChanged}/>
        <LinkedGoals parent={detail} lang={lang} update={linkedChanged}/>
        <PinControl lang={lang} step={steps?.find(row=>row.id===detail.id) ?? detail} update={setAllSteps}/>
        <VisibilityAction lang={lang} steps={steps?.filter(row=>sameDream(row,detail)) ?? []} hide changed={changed}/>
        <button className="cancel" onClick={() => modal.current?.close()}>{text.close}</button>
      </>)}
    </dialog>
    <nav hidden={keyboardVisible} aria-label={text.nav}>
      {destinations.map(name => <button key={name} disabled={name === "add" && !steps}
        aria-current={active === name ? "page" : undefined}
        onClick={() => name === "add" ? add() : navigate(name)}>
        <span><Icon name={name} /></span>{text[name]}
      </button>)}
    </nav>
  </>;
}

const root=document.getElementById("root")!;
root.addEventListener("input",normalizeInput,true);
root.addEventListener("compositionend",normalizeInput,true);
function mount(){createRoot(root).render(<App />);}
if(interrupted())recover().then(mount).catch(()=>{root.textContent="تعذّر استرجاع السجل. وفّر مساحة وأعد الفتح. / Free storage and reopen to recover.";});
else mount();
