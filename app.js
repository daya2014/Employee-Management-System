/* ============================================================
 * app.js —— 全局状态、导航、路由、启动入口
 * ============================================================ */
const S = { user:null, profile:null, isAdmin:false, view:"", myEmp:undefined, departments:[] };

const NAV_ADMIN=[
  {k:"admin",t:"管理后台",i:"▦",grp:"系统"},
  {k:"profile",t:"我的资料",i:"☺",grp:"个人"},
];
const NAV_EMP=[
  {k:"dashboard",t:"工作台",i:"◎",grp:"总览"},
  {k:"mytime",t:"我的考勤",i:"◷",grp:"我的服务"},
  {k:"mysalary",t:"我的薪资",i:"¥"},
  {k:"profile",t:"我的资料",i:"☺",grp:"个人"},
];
const TITLE={admin:["管理后台","系统"],dashboard:["工作台","总览"],mytime:["我的考勤","服务"],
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
  const p=S.profile; const ini=(p.full_name||p.email||"U").trim().charAt(0).toUpperCase();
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

/* 管理后台占位页 —— 管理员模块下一轮以多文件交付 */
function _view_admin(){
  const c=$("content");
  c.innerHTML='<div class="card"><div class="pad" style="text-align:center;padding:60px 20px">'
    +'<h3 style="margin:6px 0 8px">管理后台开发中</h3>'
    +'<p class="muted">你当前角色为「'+esc(ROLE_CN[S.profile.role])+'」。<br>员工仪表盘、员工 / 部门 / 考勤 / 薪资管理、账号权限与操作日志将在下一轮多文件交付。<br>本轮已交付并验证「员工端」完整功能。</p>'
    +'<button class="btn" style="margin-top:18px" onclick="go(\'profile\')">先完善我的资料</button>'
    +'</div></div>';
}

/* ---------- 启动 ---------- */
async function boot(){
  const {data:{session}}=await db.auth.getSession();
  await handleSession(session);
  db.auth.onAuthStateChange((_e,ss)=>handleSession(ss));
}
boot();
