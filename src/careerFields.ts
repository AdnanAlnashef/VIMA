import type {Entry} from "./careerStore";
export const categories:Record<string,string[]>={
  courses:["الدورات","Courses"],scholarships:["المنح","Scholarships"],
  education:["التعليم","Education"],work:["العمل","Work"],projects:["المشاريع","Projects"],
  certificates:["الشهادات","Certificates"],skills:["المهارات","Skills"],
  volunteering:["التطوع","Volunteering"],research:["الأبحاث","Research"]
};

const active={ongoing:["جارٍ","Ongoing"],completed:["مكتمل","Completed"]};
export const states:Record<string,Record<string,string[]>>={
  education:{studying:["قيد الدراسة","Currently studying"],graduated:["تخرّجت","Graduated"]},
  research:{ongoing:["بحث جارٍ","Research in progress"],completed:["بحث مكتمل","Research completed"],published:["بحث منشور","Published research"]},
  courses:{ongoing:["دورة جارية","Course in progress"],completed:["دورة مكتملة","Course completed"]},
  scholarships:{goal:["هدف الحصول على منحة","Scholarship goal"],applied:["طلب مقدّم","Applied"],awarded:["منحة حصلت عليها","Scholarship awarded"]},
  work:{ongoing:["أعمل حاليًا","Currently employed"],completed:["انتهى العمل","Employment ended"]},
  projects:active,volunteering:active
};
export function expected(r:Entry){
  return ["studying","ongoing","goal","applied"].includes(r.status??"");
}
export function datesAndStatus(r:Entry,ar:boolean){
  const i=ar?0:1;
  const label=states[r.kind]?.[r.status??""]?.[i];
  const end=r.status==="studying"?["التخرج المتوقع","Expected graduation"]:
    expected(r)?["النهاية المتوقعة","Expected end"]:["إلى","To"];
  return [label,r.from && (ar?"من ":"From ")+r.from,r.to && end[i]+" · "+r.to].filter(Boolean).join(" · ");
}
