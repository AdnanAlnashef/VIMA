import { useEffect, useState } from "react";
import { copy, type Language } from "./labels";
import { Icon } from "./icons";

const bundled = location.origin === "https://appassets.androidplatform.net";
const messages = {
  ar: { preparing: "جارٍ تجهيز الخطة دون اتصال", ready: "جاهز دون اتصال",
    local: "تُحفظ خطتك على هذا الجهاز. عند إضافة VIMA إلى الشاشة الرئيسية، افتحه من الأيقونة مرة واحدة مع الاتصال.",
    app: "ملفات التطبيق مضمّنة في الحزمة. تبقى خطتك على هذا الجهاز.",
    project: "صفحة المشروع على GitHub", warning: "يحتاج فتح الرابط إلى اتصال. يمكنك متابعة خطتك هنا.",
    failed: "لم يكتمل التحميل. تحقّق من الاتصال والمساحة المتاحة ثم أعد المحاولة." },
  en: { preparing: "Preparing for offline use", ready: "Ready offline",
    local: "Your plan stays on this device. After adding VIMA to your Home Screen, open it from there once while online.",
    app: "This app includes its offline files. Your plan stays on this device.",
    project: "Project on GitHub", warning: "This link needs a connection. You can continue your plan here.",
    failed: "Download incomplete. Check your connection and free space, then try again." },
};

async function prepare() {
  const registration = await navigator.serviceWorker.register("./sw.js");
  const worker = registration.active ?? registration.installing ?? registration.waiting;
  if (!worker) throw Error("No worker");
  return verify(worker);
}

function verify(worker: ServiceWorker) {
  return new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => finish(false), 45000);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", check);
      channel.port1.close();
      if (ok) resolve();
      else reject(Error("Offline files incomplete"));
    }
    function check() {
      if (worker.state === "redundant") finish(false);
      if (worker.state === "activated") {
        channel.port1.onmessage = event => finish(event.data === true);
        worker.postMessage("verify", [channel.port2]);
      }
    }
    worker.addEventListener("statechange", check);
    check();
  });
}

export function Offline({lang}: {lang: Language}) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const unavailable = () => setBlocked(true);
    const online = () => setBlocked(false);
    window.addEventListener("external-unavailable", unavailable);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("external-unavailable", unavailable);
      window.removeEventListener("online", online);
    };
  }, []);
  const [state, setState] = useState<"preparing" | "ready" | "failed">(bundled ? "ready" : "preparing");
  useEffect(() => {
    if (state !== "preparing") return;
    let active = true;
    prepare().then(() => active && setState("ready"), () => active && setState("failed"));
    return () => { active = false; };
  }, [state]);
  const text = messages[lang];
  return <section className="offline">
    {state === "failed" ? <div className="offline-error">
      <p role="alert">{text.failed}</p>
      <button onClick={() => setState("preparing")}>{copy[lang].retry}</button>
    </div> : state === "preparing" ? <div className="availability" aria-live="polite">
      <Icon name="clock"/>{text.preparing}
    </div> : <details>
      <summary className="availability">
        <Icon name="offline"/><span>{text.ready}</span><Icon name="down"/>
      </summary>
      <div className="offline-info">
        <p>{bundled ? text.app : text.local}</p>
        <a href="https://github.com/AdnanAlnashef/VIMA" target={bundled ? "_self" : "_blank"}
          rel="noopener noreferrer" onClick={event => {
            if (bundled) document.querySelector("[data-opening]")?.removeAttribute("data-opening");
            if (!navigator.onLine) event.preventDefault();
            setBlocked(!navigator.onLine);
          }}>{text.project}<Icon name="external"/></a>
        {blocked && <p role="alert">{text.warning}</p>}
      </div>
    </details>}
  </section>;
}
