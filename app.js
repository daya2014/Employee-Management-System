/* ============================================================
 * app.js —— 全局状态、导航、路由、启动入口
 * ============================================================ */
const S = { user:null, profile:null, role:"employee", isAdmin:false, view:"", myEmp:undefined, departments:[] };

const NAV_ADMIN=[
  {k:"admin",t:"管理后台",i:"\u25A6",grp:"系统"},
  {k:"staff",t:"员工管理",i:"\u2630",grp:"管理"},
  {k:"dept",t:"部门管理",i:"\u25A7",grp:"管理"},
  {k:"attendance",t:"考勤审核",i:"\u25F7",grp:"管理"},
  {k:"salary",t:"薪资发放",i:"\u00A5",grp:"管理"},
  {k:"announce",t:"公告发布",i:"\u25A4",grp:"管理"},
  {k:"perf",t:"业绩排行",i:"\u2191",grp:"管理"},
  {k:"profile",t:"我的资料",i:"\u263A",grp:"个人"},
];
const NAV_EMP=[
  {k:"dashboard",t:"工作台",i:"\u25CE",grp:"总览"},
  {k:"mytime",t:"我的考勤",i:"\u25F7",grp:"我的服务"},
  {k:"mysalary",t:"我的薪资",i:"\u00A5",grp:"我的服务"},
  {k:"announce",t:"公司公告",i:"\u25A4",grp:"我的服务"},
  {k:"perf",t:"业绩排行",i:"\u2191",grp:"我的服务"},
  {k:"profile",t:"我的资料",i:"\u263A",grp:"个人"},
];
const TITLE={admin:["管理后台","系统"],staff:["员工管理","管理"],dept:["部门管理","管理"],
  attendance:["考勤审核","管理"],salary:["薪资发放","管理"],
  dashboard:["工作台","总览"],mytime:["我的考勤","服务"],
  announce:["公告栏","总览"], perf:["业绩排行","总览"],
  mysalary:["我的薪资","服务"],profile:["我的资料","个人"]};

function buildNav(){
  const items=S.isAdmin?NAV_ADMIN:NAV_EMP;
  let h="";
  items.forEach(it=>{
    if(it.grp) h+='<div class="grp">'+it.grp+'</div>';
    h+='<a data-k="'+it.k+'" onclick="go(\''+it.k+'\')" class="'+(S.view===it.k?"active":"")+'">'+
       '<span class="ic">'+it.i+'</span>'+it.t+'</a>';
  });
  $("nav").innerHTML=h;
}
function renderUserBox(){
  const p=S.profile; if(!p) return;
  const ini=((p.full_name||"").trim().charAt(0).toUpperCase()) || "U";
  $("uAvatar").textContent=ini; $("uAvatar2").textContent=ini;
  $("uName").textContent=p.full_name||"未命名"; $("uRole").textContent=ROLE_CN[p.role]||p.role;
}
function go(view){
  S.view=view; buildNav();
  const t=TITLE[view]||["",""];
  $("pageTitle").textContent=t[0]; $("pageCrumb").textContent=t[1];
  $("side").classList.remove("show");
  const fn=window["_view_"+view];
  if(fn) fn(); else $("content").innerHTML='<div class="empty">页面不存在</div>';
}
function refreshCurrent(){ const fn=window["_view_"+S.view]; if(fn){ fn(); toast("已刷新","数据已重新拉取","ok"); } }

/* ---------- 启动 ---------- */
async function boot(){
  const s=getLocalSession();
  if(s){
    try{ await restoreAuth(); }   // 把保存的 token 注入客户端，刷新后仍带身份
    catch(e){ handleSession(null); return; }
    handleSession(s);
  }else { $("auth").style.display="flex"; $("shell").style.display="none"; }
}
boot();
