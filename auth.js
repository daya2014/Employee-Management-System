/* ============================================================
 * auth.js —— 登录 / 注册 / 退出 / 会话处理（自建账号 + Edge Function 版）
 *   登录走 Edge Function login，拿到自签 JWT，再注入 db 客户端，
 *   使后续 db.from 自动带身份，RLS 生效。
 *   账号 = 用户名 + 密码，存于自建表 staff_users。
 *   依赖全局：db, FN_LOGIN, S, toast, busy（见 config.js / app.js）
 * ============================================================ */
let authTab = "login";
const SESSION_KEY = "staff_session";

/* ---------- token 工具 ---------- */
function b64urlDecode(str){
  str = str.replace(/-/g,"+").replace(/_/g,"/");
  while(str.length % 4) str += "=";
  return decodeURIComponent(escape(atob(str)));
}
function tokenExp(token){
  try{ return (JSON.parse(b64urlDecode(token.split(".")[1])).exp) || 0; }catch(e){ return 0; }
}
// 留 30 秒缓冲，避免边界期刚好过期
function tokenAlive(token){ return !!token && (tokenExp(token)*1000) > (Date.now()+30000); }

/* ---------- 本地会话 ---------- */
function getLocalSession(){
  try{
    const raw = localStorage.getItem(SESSION_KEY);
    if(!raw) return null;
    const s = JSON.parse(raw);
    if(!s || !s.user || !s.user.id || typeof s.ts !== "number"){ localStorage.removeItem(SESSION_KEY); return null; }
    if(Date.now() - s.ts > 7*24*3600*1000){ localStorage.removeItem(SESSION_KEY); return null; }
    if(!tokenAlive(s.token)){ clearLocalSession(); return null; } // token 过期则强制重登
    return s;
  }catch(e){ localStorage.removeItem(SESSION_KEY); return null; }
}
function saveLocalSession(user, token){
  const s = { user:{ id:user.id, username:user.username, user_metadata:{ full_name:user.full_name } }, token: token||null, ts: Date.now() };
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  return s;
}
function clearLocalSession(){ localStorage.removeItem(SESSION_KEY); try{ db.auth.signOut(); }catch(e){} }

/* ---------- 把 token 注入 supabase 客户端，后续请求自动带身份 ---------- */
async function applyAuth(token){
  try{
    await db.auth.setSession({ access_token: token, refresh_token: token });
  }catch(e){
    console.error("注入身份失败（token 可能不被接受）", e);
    clearLocalSession();
    throw e;
  }
}
async function restoreAuth(){
  const s = getLocalSession();
  if(s && s.token){ await applyAuth(s.token); }
}

function setAuthTab(t){
  authTab=t;
  $("tabLogin").classList.toggle("active",t==="login");
  $("tabReg").classList.toggle("active",t==="register");
  $("loginBox").classList.toggle("hidden",t!=="login");
  $("regBox").classList.toggle("hidden",t!=="register");
}

// 登录：调用 Edge Function login（服务端比对 bcrypt 并签 JWT，返回 token）
async function doLogin(){
  const name=$("liName").value.trim();
  const pass=$("liPass").value;
  if(!name||!pass) return toast("提示","请填写用户名和密码","warn");
  busy($("liBtn"),true);
  try{
    const res = await fetch(FN_LOGIN,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ username:name, password:pass })
    });
    const data = await res.json();
    busy($("liBtn"),false);
    if(!res.ok || !data || !data.ok) return toast("登录失败",(data&&data.msg)||"用户名或密码错误","err");
    if(!data.token) return toast("登录失败","登录服务未返回凭证","err");
    saveLocalSession(data.user, data.token);
    await applyAuth(data.token);
    handleSession(getLocalSession());
  }catch(e){
    busy($("liBtn"),false);
    toast("登录失败","无法连接登录服务，请检查网络后重试","err");
  }
}

// 注册：调用数据库函数 staff_register（用户名查重 + 写入哈希）
async function doRegister(){
  const name=$("rgName").value.trim(), pass=$("rgPass").value;
  if(!name||!pass) return toast("提示","请完整填写用户名和密码","warn");
  if(name.length<2) return toast("提示","用户名至少 2 个字符","warn");
  if(pass.length<6) return toast("提示","密码至少 6 位","warn");
  busy($("rgBtn"),true);
  const {data,error}=await db.rpc("staff_register",{p_username:name,p_password:pass,p_full_name:name});
  busy($("rgBtn"),false);
  if(error) return toast("注册失败",error.message,"err");
  if(!data||!data.ok) return toast("注册失败",(data&&data.msg)||"注册失败，请稍后重试","err");
  toast("注册成功","账号已创建，请登录。","ok");
  const li=$("liName"); if(li) li.value=name;
  const lp=$("liPass"); if(lp) lp.value="";
  setAuthTab("login");
}

// 退出：清除本地会话与注入的身份
function doLogout(){ clearLocalSession(); location.reload(); }

// 会话处理：渲染主界面
async function handleSession(session){
  if(!session||!session.user){ $("auth").style.display="flex"; $("shell").style.display="none"; return; }
  S.user=session.user;

  let {data:prof, error:pErr}=await db.from("employees").select("*").eq("user_id",session.user.id).maybeSingle();
  if(pErr) console.error("读取档案失败",pErr);

  if(!prof){
    const nm=(session.user.user_metadata&&session.user.user_metadata.full_name)||session.user.username||"";
    const empNo="EMP"+String(Math.floor(Math.random()*999999)).padStart(6,"0");
    const {data, error:iErr}=await db.from("employees")
      .insert({ user_id:session.user.id, employee_no:empNo, full_name:nm, status:"active", hired_on:new Date().toISOString().slice(0,10) })
      .select().maybeSingle();
    if(iErr) console.error("补建档案失败",iErr);
    prof=data;
  }

  if(!prof){ $("auth").style.display="flex"; $("shell").style.display="none";
    return toast("账号未初始化","该账号还没有档案，请联系管理员","err"); }
  S.profile=prof; S.myEmp=undefined;

  let role="employee";
  const pri={admin:3,manager:2,staff:1,employee:1};
  try{
    const {data:rRows, error:rErr}=await db.from("user_roles").select("role").eq("user_id",session.user.id);
    if(rErr) console.error("读取角色失败",rErr);
    (rRows||[]).forEach(r=>{ if((pri[r.role]||0)>(pri[role]||0)) role=r.role; });
  }catch(e){ console.error("读取角色异常",e); }
  if(prof && prof.role && (pri[prof.role]||0)>(pri[role]||0)) role=prof.role;
  S.role=role;
  S.isAdmin=(role==="admin"||role==="manager");

  const {data:deps}=await db.from("departments").select("id,name"); S.departments=deps||[];

  $("auth").style.display="none"; $("shell").style.display="block";
  renderUserBox(); buildNav();
  go(S.isAdmin?"admin":"dashboard");
}
