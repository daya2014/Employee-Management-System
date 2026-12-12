/* ============================================================
 * auth.js —— 登录 / 注册 / 退出 / 会话处理
 * ============================================================ */
let authTab="login";
function setAuthTab(t){
  authTab=t;
  $("tabLogin").classList.toggle("active",t==="login");
  $("tabReg").classList.toggle("active",t==="register");
  $("loginBox").classList.toggle("hidden",t!=="login");
  $("regBox").classList.toggle("hidden",t!=="register");
}
async function doLogin(){
  const email=$("liEmail").value.trim(), pass=$("liPass").value;
  if(!email||!pass) return toast("提示","请填写邮箱和密码","warn");
  busy($("liBtn"),true);
  const {error}=await db.auth.signInWithPassword({email,password:pass});
  busy($("liBtn"),false);
  if(error) return toast("登录失败",error.message,"err");
}
async function doRegister(){
  const name=$("rgName").value.trim(), email=$("rgEmail").value.trim(), pass=$("rgPass").value;
  if(!name||!email||!pass) return toast("提示","请完整填写","warn");
  if(pass.length<6) return toast("提示","密码至少 6 位","warn");
  busy($("rgBtn"),true);
  const {error}=await db.auth.signUp({email,password:pass,options:{data:{full_name:name}}});
  busy($("rgBtn"),false);
  if(error) return toast("注册失败",error.message,"err");
  toast("注册成功","已创建账号。若未关闭邮箱确认，请到邮箱验证后再登录","ok");
  setAuthTab("login");
}
async function doLogout(){ await db.auth.signOut(); location.reload(); }

async function handleSession(session){
  if(!session||!session.user){ $("auth").style.display="flex"; $("shell").style.display="none"; return; }
  S.user=session.user;
  let {data:prof}=await db.from("profiles").select("*").eq("id",session.user.id).maybeSingle();
  if(!prof){
    const nm=(session.user.user_metadata&&session.user.user_metadata.full_name)||"";
    const {data}=await db.from("profiles").insert({id:session.user.id,email:session.user.email,full_name:nm}).select().maybeSingle();
    prof=data;
  }
  if(!prof){ $("auth").style.display="flex"; $("shell").style.display="none";
    return toast("账号未初始化","该账号还没有档案，请联系管理员","err"); }
  S.profile=prof; S.isAdmin=(prof.role==="admin"); S.myEmp=undefined;

  // 预载部门表，供各视图查询部门名
  const {data:deps}=await db.from("departments").select("id,name"); S.departments=deps||[];

  $("auth").style.display="none"; $("shell").style.display="block";
  renderUserBox(); buildNav();
  go(S.isAdmin?"admin":"dashboard");
}
