import {amount,scaled,FinanceConflict} from "./money";
import {monthAt} from "./income";
import {saveBudget} from "./steps";
import {useId,useState,useEffect} from "react";
import {moneyText,type BudgetPlan} from "./budget";
import {dayLabel,locales,type Language} from "./labels";
import type {Finance} from "./money";
import type {Scheduled} from "./steps";
import {priorityPlan} from "./priority";
import {distribute,deadlines,signature,fingerprint,type Decision,type Inputs} from "./parallel";
import "./parallel.css";

type Props={stored:BudgetPlan;rows:Scheduled[];finance:Finance;plan:BudgetPlan;today:string;lang:Language;all:boolean;saved:(rows:Scheduled[])=>void};
export function PlanComparison(props:Props){
  const {rows,finance,plan,today,lang,all}=props;
  const ar=lang==="ar";
  const [open,toggle]=useState(false);
  if(rows.filter(r=>r.goalCurrency && !r.achievedAt).length<2)return null;
  const data=open && priorityPlan(rows,finance.currency,plan,finance.income,today.slice(0,7));
  return <div className="compare-plans">
    <button type="button" className="dream-toggle" aria-expanded={open} onClick={()=>toggle(!open)}>
      {all?(ar?"مقارنة الخطتين لجميع الأهداف بما فيها الخاصة":"Compare all goals including private ones"):
        (ar?"مقارنة خطتي الأولوية والمواعيد":"Compare priority and deadlines")}
    </button>
    {data && (!data.payments?<p>{ar?"أكمل التكلفة وسعر الصرف عند الحاجة":"Check cost and exchange rate"} · <bdi>{data.missing}</bdi></p>:
      !data.payments.length?<p>{ar?"لا توجد دفعات متوقعة خلال ستة أشهر.":"No payments expected over six months."}</p>:
      <Compare key={signature(data)} {...props} data={data}/>)}
  </div>;
}

function Compare({data,lang,finance,all,today,plan,stored,saved}:Props & {data:Inputs}){
  const ar=lang==="ar";
  const id=useId();
  const [position,move]=useState(0);
  const {payments,targets}=data;
  const index=Math.min(position,payments.length-1);
  const number=(n:number)=>n.toLocaleString(locales[lang]);
  const money=(n:bigint)=><bdi dir="ltr">{moneyText(n,finance.currency,lang)}</bdi>;
  const labels=ar?["الأولوية","المواعيد"]:["Priority","Deadlines"];
  const until=monthAt(today.slice(0,7),6)+"-01";
  const scope=all?"all":"public";
  const inputs=signature(data);
  const previous=plan.decisions?.[scope];
  const [digest,setDigest]=useState<string>();
  useEffect(()=>{
    let live=true;
    fingerprint(inputs).then(value=>{if(live)setDigest(value);},()=>{if(live)setDigest("");});
    return ()=>{live=false;};
  },[inputs]);
  const active=digest && previous?.inputs===digest?previous:undefined;
  const initial=active?.limit??"";
  const [draft,change]=useState<{text:string;version:number}>();
  const [busy,lock]=useState(false);
  const [error,warn]=useState("");
  const [notice,report]=useState("");
  const text=draft?.text??initial;
  const raw=amount(text);
  const dated=deadlines(data,until);
  const nearest=dated[0];
  const max=nearest && payments.filter(p=>p.date<=nearest.date).reduce((n,p)=>p.amount>n?p.amount:n,0n);
  const invalid=!!text && (!raw || !nearest || scaled(raw)>max);
  const plans=[distribute(data,false,until),distribute(data,true,until,raw && !invalid?scaled(raw):undefined)];
  const early=plans[0].goals[0].finish;
  const better=nearest && plans[1].goals[nearest.i].gap<plans[0].goals[nearest.i].gap;
  const tied=targets[0].priority===targets[1].priority || (nearest && nearest.date===dated[1]?.date);
  async function commit(method?:Decision["method"]){
    if(busy || !digest || (method && invalid))return;
    const choice=method?{method,inputs:digest,limit:method==="deadlines"?raw:undefined}:undefined;
    lock(true);warn("");report("");
    try{
      if(draft && draft.version!==finance.version)throw new FinanceConflict();
      const next={...stored,decisions:{...stored.decisions,[scope]:choice}};
      saved(await saveBudget(finance,next,rows=>{
        const fresh=priorityPlan(all?rows:rows.filter(r=>!r.isPrivate),finance.currency,plan,finance.income,today.slice(0,7));
        return !!fresh.payments && signature(fresh)===inputs;
      }));
      change(undefined);
      report(method?(ar?"حُفظ الاختيار":"Choice saved"):(ar?"أُلغي الاعتماد":"Choice removed"));
    }catch(e){
      warn(e instanceof FinanceConflict?(ar?"تغيّرت البيانات. أعد تحميل الصفحة.":"Data changed. Reload before saving."):
        (ar?"تعذّر الحفظ. حاول مجددًا.":"Could not save. Try again."));
    }finally{lock(false);}
  }
  if(digest===undefined)return <p role="status">{ar?"جارٍ إعداد المقارنة":"Preparing comparison"}</p>;
  if(!digest)return <p role="alert">{ar?"تعذّر التحقق من المدخلات. أعد فتح التطبيق.":"Unable to verify inputs. Reopen the app."}</p>;
  return <div className="plan-comparison">
    <small>{all?(ar?"كل الأهداف":"All goals"):(ar?"الأهداف العامة فقط":"Public goals only")} · {ar?"توقعات ستة أشهر دون تغيير المدّخرات":"Six-month forecast. Savings stay unchanged."}</small>
    {active && <p className="approved">{ar?"الخطة المعتمدة":"Approved plan"} · {labels[active.method==="priority"?0:1]}
      {active.limit && <> · {money(scaled(active.limit))}</>}</p>}
    {previous && !active && <p>{ar?"تغيّرت المدخلات. راجع الخطة قبل اعتمادها مجددًا.":"Inputs changed. Review before approving again."}</p>}
    <p>{early>=0 && targets[0].need>0n && <>{ar?"تموّل الأولوية":"Priority funds"} <bdi>{targets[0].title}</bdi> {ar?"في الدفعة":"at payment"} {number(early+1)}. </>}
      {better && !tied && !invalid?<>{ar?"نقترح خطة المواعيد لأنها تقلّل العجز عند الموعد الأقرب":"We suggest deadlines to reduce the earliest shortfall"} · <bdi>{targets[nearest.i].title}</bdi> · {labels[0]} {money(plans[0].goals[nearest.i].gap)} · {labels[1]} {money(plans[1].goals[nearest.i].gap)}</>:
        (ar?"الاختيار لك. قارن أثر الخطتين على أهدافك.":"Your choice. Compare the impact on each goal.")}</p>
    {draft && <small>{ar?"معاينة التعديل فقط. لم يُحفظ بعد.":"Preview only. Edits are not saved yet."}</small>}
    <details><summary>{ar?"طريقة المقارنة":"How plans are compared"}</summary>
      <p>{ar?"نبدأ بالمدخرات ونوزّع المتاح نفسه بعد حماية النفقات والاحتياطي. الأولوية تكمل الهدف الأعلى أولًا. المواعيد تقسم المطلوب للأجل الأقرب بنسبة المتاح حتى ذلك اليوم، ثم توزّع الباقي. العجز عند الأجل لا يتغيّر بدفعات لاحقة.":"Both use opening savings and the same funds after expenses and reserve. Priority fills the highest-ranked goal first. Deadlines reserve the nearest need in proportion to capacity through its date, then distribute the rest. Later payments cannot erase a missed deadline."}</p>
    </details>
    {nearest && <div>
      <label htmlFor={id}>{ar?"حصة الهدف الأقرب من كل دفعة":"Nearest goal share per payment"}</label>
      <small id={id+"hint"}><bdi>{targets[nearest.i].title}</bdi> · {finance.currency} · {ar?"اتركها فارغة للحساب التلقائي. نقيّد الحصة بالمتاح والمتبقي حتى الأجل.":"Leave blank for automatic allocation. Shares are capped by availability and remaining need through the deadline."}</small>
      <input id={id} inputMode="decimal" dir="ltr" autoComplete="off" aria-invalid={invalid} aria-describedby={id+"hint"} disabled={busy} value={text}
        onChange={e=>{change({text:e.target.value,version:draft?.version??finance.version});warn("");report("");}}/>
      {invalid && <p role="alert">{ar?"أدخل مبلغًا من صفر حتى":"Enter an amount from zero to"} {money(max)}</p>}
      {draft!==undefined && <button type="button" className="dream-toggle" disabled={busy} onClick={()=>{change(undefined);warn("");}}>{ar?"إلغاء التعديل":"Discard edit"}</button>}
    </div>}
    {!invalid && <><div className="priority-actions">
      <button type="button" className="dream-toggle" disabled={!index} onClick={()=>move(index-1)}>{ar?"الدفعة السابقة":"Previous payment"}</button>
      <button type="button" className="dream-toggle" disabled={index===payments.length-1} onClick={()=>move(index+1)}>{ar?"الدفعة التالية":"Next payment"}</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <strong>{ar?"الدفعة":"Payment"} {number(index+1)} / {number(payments.length)} · {dayLabel(payments[index].date,lang)}</strong>
      <p>{ar?"المتاح":"Available"} · {money(payments[index].amount)}</p>
      {targets.map((g,i)=><div key={g.id} className="compare-goal">
        <strong><bdi>{g.title}</bdi></strong>
        <small>{g.deadline?dayLabel(g.deadline,lang):ar?"دون أجل":"No deadline"}</small>
        <div className="plan-pair">{plans.map((plan,k)=>{
          const goal=plan.goals[i],p=goal.timeline[index];
          return <div key={k} className={k?"parallel":"sequential"}>
            <strong>{labels[k]}</strong>
            <p>{ar?"نصيب الدفعة":"Share"} · {money(p.share)}</p>
            <p>{ar?"الرصيد":"Balance"} · {money(p.balance)}</p>
            <p>{p.left?<>{ar?"المتبقي":"Remaining"} · {money(p.left)}</>:ar?"اكتمل المبلغ":"Fully funded"}</p>
            {g.deadline && <small>{g.deadline>=until || g.deadline<today.slice(0,7)+"-01"?
              (ar?"الأجل خارج الفترة":"Deadline outside forecast"):
              <>{ar?"العجز عند الأجل":"Shortfall at deadline"} · {money(goal.gap)}</>}</small>}
          </div>;
        })}</div>
      </div>)}
    </div>
    {plans.map((p,k)=><p key={k} className="allocated">{ar?"إجمالي التخصيص":"Total allocated"} · {labels[k]} · {money(p.total)}</p>)}
    <button type="button" className="dream-toggle" disabled={busy} onClick={()=>commit("priority")}>{ar?"اعتماد خطة الأولوية":"Approve priority plan"}</button>
    </>}
    <button type="button" className="dream-toggle" disabled={busy || invalid} onClick={()=>commit("deadlines")}>{ar?"اعتماد خطة المواعيد":"Approve deadline plan"}</button>
    {previous && <button type="button" className="cancel" disabled={busy} onClick={()=>commit()}>{ar?"إلغاء الاعتماد":"Remove approval"}</button>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
