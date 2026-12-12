/* ============================================================
 * employee.js —— 员工端完整界面
 *   工作台 / 我的考勤（打卡）/ 我的薪资 / 我的资料
 *   依赖全局：db, S, ROLE_CN/EMP_CN/ATT_CN/GENDER_CN, utils
 * ============================================================ */

// 取当前登录账号绑定的员工档案（缓存）
async function ensureMyEmp(force){
  if(!force && S.myEmp!==undefined) return S.myEmp;
  const {data}=await db.from("employees").select("*").eq("linked_user",S.user.id).maybeSingle();
  S.myEmp = data || null;
  return S.myEmp;
}

/* ---------- 工作台 ---------- */
async function _view_dashboard(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const me=await ensureMyEmp();
  const p=S.profile;
  const [first,last,period]=monthRange();

  if(me){
    const [{data:att},{data:sal}]=await Promise.all([
      db.from("attendance").select("*").eq("employee_id",me.id).gte("work_date",first).lte("work_date",last),
      db.from("salaries").select("*").eq("employee_id",me.id).order("period",{ascending:false}).limit(1)
    ]);
    const recs=att||[];
    const present=recs.filter(a=>a.status==="present"||a.status==="overtime").length;
    const late=recs.filter(a=>a.status==="late").length;
    const hours=recs.reduce((s,a)=>s+Number(a.work_hours||0),0);
    const net=sal&&sal[0]?money(sal[0].net_pay):"—";
    const payState=sal&&sal[0]?(sal[0].paid?"已发放":"待发放"):"暂无";

    c.innerHTML=
      '<div class="card" style="margin-bottom:18px"><div class="pad">'
      +'<div class="hstack"><div>'
        +'<h3 style="font-size:19px">你好，'+esc(me.full_name)+'</h3>'
        +'<p class="muted" style="margin-top:4px">'+esc(deptName(me.department_id))+' · '+esc(me.position||"未设置岗位")+' · 工号 '+esc(me.employee_no)+'</p>'
      +'</div><div class="spacer"></div>'
        +'<button class="btn" onclick="go(\'mytime\')">去打卡</button>'
      +'</div></div></div>'
      +'<div class="grid g3" style="margin-bottom:18px">'
        +statCard("本月出勤",present+" 天","◷","b2","正常到岗")
        +statCard("本月迟到",late+" 次","!","b3","请按时打卡")
        +statCard("本月工时",Math.round(hours)+" h","Σ","b1","累计在岗")
      +'</div>'
      +'<div class="grid g2">'
        +'<div class="card"><div class="pad"><div class="panel-h"><h3>我的最近薪资</h3><button class="btn-ghost btn-sm" onclick="go(\'mysalary\')">查看全部</button></div>'
          +'<div class="kv"><span class="muted">周期</span><b>'+(sal&&sal[0]?sal[0].period:"-")+'</b></div>'
          +'<div class="kv"><span class="muted">实发金额</span><b style="font-size:20px">'+net+'</b></div>'
          +'<div class="kv"><span class="muted">发放状态</span><b><span class="badge '+(sal&&sal[0]&&sal[0].paid?"b-paid":"b-unpaid")+'">'+payState+'</span></b></div>'
        +'</div></div>'
        +'<div class="card"><div class="pad"><div class="panel-h"><h3>快捷入口</h3></div>'
          +'<div class="hstack" style="flex-direction:column;align-items:stretch;gap:10px">'
            +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'mytime\')">我的考勤 · 上下班打卡</button>'
            +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'mysalary\')">我的薪资 · 工资明细</button>'
            +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'profile\')">我的资料 · 联系信息与密码</button>'
          +'</div>'
        +'</div></div>'
      +'</div>';
  }else{
    c.innerHTML='<div class="card" style="margin-bottom:18px"><div class="pad">'
      +'<h3 style="font-size:19px">你好，'+esc(p.full_name||p.email)+'</h3>'
      +'<p class="muted" style="margin-top:6px">你的登录账号尚未绑定员工档案，暂时无法打卡和查看薪资。请联系管理员在「员工管理 - 编辑」中把你的账号与档案关联。</p>'
      +'<div class="hstack" style="margin-top:16px"><button class="btn" onclick="go(\'profile\')">完善我的资料</button></div>'
      +'</div></div>';
  }
}
function statCard(lbl,val,ic,cls,tag){
  return '<div class="card stat"><div class="bar '+cls+'">'+ic+'</div>'
    +'<div class="lbl">'+lbl+'</div><div class="val">'+val+'</div><div class="tag">'+(tag||"")+'</div></div>';
}
function deptName(id){ const d=S.departments.find(x=>x.id===id); return d?d.name:"未分配部门"; }

/* ---------- 我的考勤 ---------- */
async function _view_mytime(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const me=await ensureMyEmp();
  if(!me){ c.innerHTML='<div class="card"><div class="pad empty">你的账号尚未绑定员工档案，无法打卡。<br>请联系管理员在「员工管理 - 编辑」中把你的账号与档案关联。</div></div>'; return; }

  const [first,last]=monthRange();
  const {data}=await db.from("attendance").select("*").eq("employee_id",me.id).order("work_date",{ascending:false});
  const all=data||[];
  const month=all.filter(a=>a.work_date>=first&&a.work_date<=last);
  const t=todayStr();
  const rec=all.find(a=>a.work_date===t);

  const present=month.filter(a=>a.status==="present"||a.status==="overtime").length;
  const late=month.filter(a=>a.status==="late").length;
  const absent=month.filter(a=>a.status==="absent").length;
  const hours=month.reduce((s,a)=>s+Number(a.work_hours||0),0);

  let btnHtml;
  if(!rec) btnHtml='<button class="btn" onclick="punchIn()">上班打卡</button>';
  else if(rec.check_out) btnHtml='<button class="btn-plain" disabled>今日已完成打卡</button>';
  else btnHtml='<button class="btn" onclick="punchOut()">下班打卡</button>';

  c.innerHTML=
    '<div class="card" style="margin-bottom:18px"><div class="pad">'
      +'<div class="hstack"><div><h3 style="font-size:17px">'+esc(me.full_name)+'（'+esc(me.employee_no)+'）</h3>'
      +'<p class="muted" style="margin-top:4px">今天（'+t+'）状态：'+(rec?ATT_CN[rec.status]:"尚未打卡")+'</p></div>'
      +'<div class="spacer"></div>'+btnHtml+'</div>'
    +'</div></div>'
    +'<div class="grid g3" style="margin-bottom:18px">'
      +statCard("本月出勤",present+" 天","✓","b2","正常 / 加班")
      +statCard("本月迟到",late+" 次","!","b3","需改进")
      +statCard("本月工时",Math.round(hours)+" h","Σ","b1","缺勤 "+absent+" 天")
    +'</div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>日期</th><th>上班</th><th>下班</th><th>工时(h)</th><th>状态</th></tr></thead><tbody>'
      +(all.length?all.map(a=>'<tr><td>'+a.work_date+'</td><td>'+fmtTime(a.check_in)+'</td><td>'+fmtTime(a.check_out)+'</td>'
        +'<td>'+(a.work_hours!=null?a.work_hours:"-")+'</td><td><span class="badge b-'+a.status+'">'+ATT_CN[a.status]+'</span></td></tr>').join("")
        :'<tr><td colspan="5" class="empty">还没有打卡记录</td></tr>')
    +'</tbody></table></div>';
}
async function punchIn(){
  const me=await ensureMyEmp(); if(!me) return toast("提示","未绑定员工档案","warn");
  const now=new Date(); const h=now.getHours();
  const status=h>9?"late":"present";
  const r=await db.from("attendance").upsert(
    {employee_id:me.id,work_date:now.toISOString().slice(0,10),check_in:now.toISOString(),status},
    {onConflict:"employee_id,work_date"});
  if(r.error) return toast("打卡失败",r.error.message,"err");
  S.myEmp=undefined; toast("打卡成功","已记录上班打卡 "+fmtTime(now.toISOString()),"ok"); _view_mytime();
}
async function punchOut(){
  const me=await ensureMyEmp(); if(!me) return toast("提示","未绑定员工档案","warn");
  const now=new Date(); const day=now.toISOString().slice(0,10);
  const {data:rec}=await db.from("attendance").select("check_in").eq("employee_id",me.id).eq("work_date",day).maybeSingle();
  let hours=null;
  if(rec && rec.check_in){ hours=Math.max(0,(new Date(now)-new Date(rec.check_in))/3600000); hours=Math.round(hours*10)/10; }
  const r=await db.from("attendance").update({check_out:now.toISOString(),work_hours:hours,status:"present"}).eq("employee_id",me.id).eq("work_date",day);
  if(r.error) return toast("打卡失败",r.error.message,"err");
  S.myEmp=undefined; toast("打卡成功","已记录下班打卡","ok"); _view_mytime();
}

/* ---------- 我的薪资 ---------- */
async function _view_mysalary(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const me=await ensureMyEmp();
  if(!me){ c.innerHTML='<div class="card"><div class="pad empty">账号未绑定员工档案，暂无法查看薪资。请联系管理员。</div></div>'; return; }
  const {data}=await db.from("salaries").select("*").eq("employee_id",me.id).order("period",{ascending:false});
  const rows=data||[];
  const total=rows.filter(r=>r.paid).reduce((s,r)=>s+Number(r.net_pay||0),0);
  const pending=rows.filter(r=>!r.paid).reduce((s,r)=>s+Number(r.net_pay||0),0);
  c.innerHTML=
    '<div class="grid g3" style="margin-bottom:18px">'
      +statCard("累计已发",money(total),"¥","b2","历史实发合计")
      +statCard("待发放",money(pending),"?","b3","尚未到账")
      +statCard("工资单数",rows.length+" 份","≡","b1","全部周期")
    +'</div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>周期</th><th>基本工资</th><th>奖金</th><th>扣款</th><th>实发</th><th>状态</th></tr></thead><tbody>'
      +(rows.length?rows.map(r=>'<tr><td>'+r.period+'</td><td>'+money(r.base)+'</td><td>'+money(r.bonus)+'</td>'
        +'<td>'+money(r.deduction)+'</td><td><b>'+money(r.net_pay)+'</b></td>'
        +'<td><span class="badge '+(r.paid?"b-paid":"b-unpaid")+'">'+(r.paid?"已发放":"待发放")+'</span></td></tr>').join("")
        :'<tr><td colspan="6" class="empty">暂无薪资记录</td></tr>')
    +'</tbody></table></div>';
}

/* ---------- 我的资料 ---------- */
async function _view_profile(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const me=await ensureMyEmp(); const p=S.profile;
  const empHtml = me ?
      '<div class="kv"><span class="muted">工号</span><b>'+esc(me.employee_no)+'</b></div>'
    + '<div class="kv"><span class="muted">部门</span><b>'+esc(deptName(me.department_id))+'</b></div>'
    + '<div class="kv"><span class="muted">岗位</span><b>'+esc(me.position||"-")+'</b></div>'
    + '<div class="kv"><span class="muted">在职状态</span><b><span class="badge b-'+me.status+'">'+EMP_CN[me.status]+'</span></b></div>'
    + '<div class="kv"><span class="muted">入职日期</span><b>'+fmtDate(me.hired_on)+'</b></div>'
    + '<div class="kv"><span class="muted">基本工资</span><b>'+money(me.base_salary)+'</b></div>'
    : '<p class="muted" style="padding:8px 0">尚未绑定员工档案。请联系管理员把你的账号与档案关联后，这里会显示你的工号、部门、岗位等信息。</p>';

  c.innerHTML='<div class="grid g2">'
    +'<div class="card"><div class="pad"><h3 style="margin-bottom:16px">联系信息（可编辑）</h3>'
      +ff("姓名","pf_name",p.full_name,"你的姓名")
      +'<div style="height:12px"></div>'
      +ff("手机号","pf_phone",p.phone,"13800000000")
      +'<div style="height:12px"></div>'
      +'<div><label>邮箱（登录账号，不可改）</label><input value="'+esc(p.email||"")+'" disabled></div>'
      +'<button class="btn" style="margin-top:18px" onclick="saveProfile()">保存资料</button>'
    +'</div></div>'
    +'<div class="card"><div class="pad"><h3 style="margin-bottom:16px">我的档案</h3>'+empHtml
      +'<h3 style="margin:18px 0 8px">修改密码</h3>'
      +ff("新密码","pf_pass","","至少 6 位","password")
      +'<button class="btn-plain" style="margin-top:12px" onclick="changePass()">更新密码</button>'
    +'</div></div></div>';
}
async function saveProfile(){
  const r=await db.from("profiles").update({full_name:$("pf_name").value.trim(),phone:$("pf_phone").value.trim()||null}).eq("id",S.user.id);
  if(r.error) return toast("保存失败",r.error.message,"err");
  S.profile.full_name=$("pf_name").value.trim(); S.profile.phone=$("pf_phone").value.trim()||null;
  renderUserBox(); toast("已保存","资料已更新","ok");
}
async function changePass(){
  const np=$("pf_pass").value; if(np.length<6) return toast("提示","密码至少 6 位","warn");
  const {error}=await db.auth.updateUser({password:np});
  if(error) return toast("修改失败",error.message,"err"); toast("已修改","密码已更新","ok");
}
