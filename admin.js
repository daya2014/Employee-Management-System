/* ============================================================
 * admin.js —— 管理员终端
 *   管理后台首页 / 员工管理 / 部门管理 / 考勤审核 / 薪资发放
 *   依赖全局：db, S, utils(esc/$/toast/openModal/confirmBox/ff), employee.js 的 statCard/deptName
 *   路由约定：go("xxx") 自动调用 window._view_xxx（函数名对上即可，勿加 export）
 * ============================================================ */

/* ---------- 公共：最近12个月的周期下拉 ---------- */
function monthOptions(sel){
  const arr=[]; const now=new Date();
  for(let i=0;i<12;i++){
    const d=new Date(now.getFullYear(), now.getMonth()-i, 1);
    const p=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
    arr.push('<option value="'+p+'"'+(p===sel?" selected":"")+'>'+p+'</option>');
  }
  return arr.join("");
}
function periodRange(p){
  const y=+p.slice(0,4), m=+p.slice(5,7);
  const first=y+"-"+String(m).padStart(2,"0")+"-01";
  const lastD=new Date(y,m,0).getDate();
  const last=y+"-"+String(m).padStart(2,"0")+"-"+String(lastD).padStart(2,"0");
  return [first,last];
}
async function empMap(){
  const {data}=await db.from("employees").select("id,full_name,employee_no,department_id,base_salary,status");
  const m={}; (data||[]).forEach(e=>m[e.id]=e); return m;
}

/* ---------- 管理后台首页 ---------- */
async function _view_admin(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const p0=monthRange()[2];
  const [{data:emps},{data:deps},{data:att}]=await Promise.all([
    db.from("employees").select("id,status"),
    db.from("departments").select("id"),
    db.from("attendance").select("id").eq("work_date",todayStr())
  ]);
  const all=emps||[], active=all.filter(e=>e.status==="active"||e.status==="probation").length;
  const today=(att||[]).length;
  c.innerHTML=
    '<div class="grid g3" style="margin-bottom:18px">'
      +statCard("员工总数",all.length+" 人","☰","b1","含全部状态")
      +statCard("在职员工",active+" 人","✓","b2","在职+试用期")
      +statCard("今日打卡",today+" 条","◷","b3",todayStr())
    +'</div>'
    +'<div class="grid g2">'
      +'<div class="card"><div class="pad"><div class="panel-h"><h3>系统管理</h3></div>'
        +'<div class="hstack" style="flex-direction:column;align-items:stretch;gap:10px">'
          +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'staff\')">员工管理 · 新增 / 编辑 / 关联账号 / 停用</button>'
          +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'dept\')">部门管理 · 新增 / 改名 / 删除</button>'
          +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'attendance\')">考勤审核 · 查异常 / 补卡 / 改状态</button>'
          +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'salary\')">薪资发放 · 生成工资单 / 标记发放</button>'
    +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'roles\')">角色权限 · 分配 admin / manager / staff</button>'
    +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'announce\')">公告发布 · 发布 / 置顶 / 删除公告</button>'
    +'<button class="btn-plain" style="justify-content:flex-start" onclick="go(\'perf\')">业绩排行 · 录入业绩 / 查看排行榜</button>'
        +'</div></div></div>'
      +'<div class="card"><div class="pad"><div class="panel-h"><h3>当前账号</h3></div>'
        +'<div class="kv"><span class="muted">用户名</span><b>'+esc(S.profile.full_name||S.user.username||"-")+'</b></div>'
        +'<div class="kv"><span class="muted">角色</span><b><span class="badge b-active">'+esc(ROLE_CN[S.profile.role]||S.profile.role)+'</span></b></div>'
        +'<div class="kv"><span class="muted">登录账号</span><b>'+esc(S.user.username||"-")+'</b></div>'
      +'</div></div>'
    +'</div>';
}

/* ---------- 员工管理 ---------- */
let _staffKw="";
async function _view_staff(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  if(!S.departments||!S.departments.length){
    const {data}=await db.from("departments").select("id,name"); S.departments=data||[];
  }
  const {data,error}=await db.from("employees").select("*").order("id");
  if(error) return c.innerHTML='<div class="card"><div class="pad empty">读取失败：'+esc(error.message)+'</div></div>';
  const rows=data||[];
  _lastStaff=rows;
  const kw=_staffKw.trim().toLowerCase();
  const show=kw?rows.filter(r=>((r.full_name||"")+(r.employee_no||"")+(r.position||"")).toLowerCase().includes(kw)):rows;

  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack">'
      +'<input id="stKw" placeholder="搜索姓名 / 工号 / 岗位" value="'+esc(_staffKw)+'" oninput="_staffKw=this.value;_staffRenderRows()" style="flex:1;max-width:320px">'
      +'<div class="spacer"></div>'
      +'<button class="btn" onclick="empEdit(null)">+ 新增员工</button>'
    +'</div></div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>工号</th><th>姓名</th><th>部门</th><th>岗位</th><th>基本工资</th><th>状态</th><th>角色</th><th>操作</th></tr></thead><tbody id="stBody">'
      +staffRows(show)
    +'</tbody></table></div>';
}
let _lastStaff=[];
function staffRows(rows){
  if(!rows.length) return '<tr><td colspan="8" class="empty">没有匹配的员工</td></tr>';
  return rows.map(r=>'<tr>'
    +'<td>'+esc(r.employee_no||"-")+'</td>'
    +'<td><b>'+esc(r.full_name||"-")+'</b></td>'
    +'<td>'+esc(deptName(r.department_id))+'</td>'
    +'<td>'+esc(r.position||"-")+'</td>'
    +'<td>'+money(r.base_salary)+'</td>'
    +'<td><span class="badge b-'+r.status+'">'+(EMP_CN[r.status]||r.status)+'</span></td>'
    +'<td>'+esc(ROLE_CN[r.role]||r.role||"-")+'</td>'
    +'<td class="hstack" style="gap:6px">'
      +'<button class="btn-ghost btn-sm" onclick="empEdit('+r.id+')">编辑</button>'
      +'<button class="btn-ghost btn-sm" style="color:#c0392b" onclick="empDel('+r.id+')">删除</button>'
    +'</td></tr>').join("");
}
function _staffRenderRows(){
  const kw=_staffKw.trim().toLowerCase();
  const rows=kw?_lastStaff.filter(r=>((r.full_name||"")+(r.employee_no||"")+(r.position||"")).toLowerCase().includes(kw)):_lastStaff;
  const b=$("stBody"); if(b) b.innerHTML=staffRows(rows);
}

// 新增/编辑弹窗。emp=null 为新增
async function empEdit(id){
  const emp=id?_lastStaff.find(x=>x.id===id)||null:null;
  const {data:users}=await db.from("staff_users").select("id,username").order("username");
  const opts=(users||[]).map(u=>'<option value="'+u.id+'" '+(emp&&emp.user_id===u.id?"selected":"")+'>'+esc(u.username)+'</option>').join("");
  const depOpts=(S.departments||[]).map(d=>'<option value="'+d.id+'" '+(emp&&emp.department_id===d.id?"selected":"")+'>'+esc(d.name)+'</option>').join("");
  const stOpts2=Object.keys(EMP_CN).map(k=>'<option value="'+k+'"'+(emp&&emp.status===k?" selected":(!emp&&k==="active"?" selected":""))+'>'+EMP_CN[k]+'</option>').join("");
  const roOpts=Object.keys(ROLE_CN).map(k=>'<option value="'+k+'"'+(emp&&emp.role===k?" selected":(!emp&&k==="employee"?" selected":""))+'>'+ROLE_CN[k]+'</option>').join("");

  const body='<div class="form-grid">'
    +ff("姓名","em_name",emp&&emp.full_name,"员工姓名")
    +ff("工号","em_no",emp&&emp.employee_no,"留空自动生成")
    +'<div><label>部门</label><select id="em_dep"><option value="">未分配</option>'+depOpts+'</select></div>'
    +ff("岗位","em_pos",emp&&emp.position,"如：前端开发")
    +'<div><label>在职状态</label><select id="em_st">'+stOpts2+'</select></div>'
    +'<div><label>系统角色</label><select id="em_ro">'+roOpts+'</select></div>'
    +ff("基本工资","em_sal",emp&&emp.base_salary,"数字，如 6000","number")
    +ff("入职日期","em_hire",(emp&&emp.hired_on)||todayStr(),"","date")
    +'<div><label>关联登录账号</label><select id="em_uid"><option value="">不关联</option>'+opts+'</select></div>'
    +'</div><p class="muted" style="font-size:12px;margin-top:8px">提示：若你的员工表关联列名不是 user_id（例如叫 linked_user），把本文件里 em_uid 写入的字段名改成对应列即可。</p>';

  openModal(emp?"编辑员工":"新增员工",body,{okText:"保存",onConfirm:async()=>{
    const nm=$("em_name").value.trim();
    if(!nm) return toast("提示","姓名不能为空","warn");
    const v=$("em_sal").value;
    const row={
      full_name:nm,
      employee_no:$("em_no").value.trim()||("EMP"+String(Math.floor(Math.random()*999999)).padStart(6,"0")),
      department_id:$("em_dep").value?Number($("em_dep").value):null,
      position:$("em_pos").value.trim()||null,
      status:$("em_st").value,
      role:$("em_ro").value,
      base_salary:v===""?null:Number(v),
      hired_on:$("em_hire").value||null,
      user_id:$("em_uid").value||null
    };
    let r;
    if(emp) r=await db.from("employees").update(row).eq("id",emp.id);
    else    r=await db.from("employees").insert(row);
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已保存",emp?"员工信息已更新":"员工已创建","ok"); _view_staff();
  }});
}
function empDel(id){
  const e=_lastStaff.find(x=>x.id===id); if(!e) return;
  confirmBox("删除员工","确定删除「"+(e.full_name||"该员工")+"」？该操作不可恢复。",async()=>{
    const r=await db.from("employees").delete().eq("id",id);
    if(r.error) return toast("删除失败",r.error.message,"err");
    toast("已删除","员工档案已移除","ok"); _view_staff();
  });
}

/* ---------- 部门管理 ---------- */
async function _view_dept(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const [{data:deps},{data:emps}]=await Promise.all([
    db.from("departments").select("*").order("id"),
    db.from("employees").select("department_id")
  ]);
  S.departments=deps||[];
  const cnt={}; (emps||[]).forEach(e=>{ if(e.department_id!=null) cnt[e.department_id]=(cnt[e.department_id]||0)+1; });
  const rows=deps||[];
  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack">'
      +ff("部门名称","dp_name","","如：技术部")
      +'<div class="spacer"></div><button class="btn" style="align-self:flex-end;margin-bottom:2px" onclick="deptAdd()">+ 新增</button>'
    +'</div></div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>ID</th><th>部门名称</th><th>在职人数</th><th>操作</th></tr></thead><tbody>'
      +(rows.length?rows.map(d=>'<tr><td>'+d.id+'</td><td><b>'+esc(d.name)+'</b></td><td>'+(cnt[d.id]||0)+'</td>'
        +'<td class="hstack" style="gap:6px">'
          +'<button class="btn-ghost btn-sm" onclick="deptRename('+d.id+',\''+esc(d.name).replace(/'/g,"\\'")+'\')">改名</button>'
          +'<button class="btn-ghost btn-sm" style="color:#c0392b" onclick="deptDel('+d.id+',\''+esc(d.name)+'\')">删除</button>'
        +'</td></tr>').join("")
        :'<tr><td colspan="4" class="empty">还没有部门</td></tr>')
    +'</tbody></table></div>';
}
async function deptAdd(){
  const nm=$("dp_name").value.trim(); if(!nm) return toast("提示","请输入部门名称","warn");
  const r=await db.from("departments").insert({name:nm});
  if(r.error) return toast("新增失败",r.error.message,"err");
  $("dp_name").value=""; toast("已新增","部门「"+nm+"」已创建","ok"); _view_dept();
}
function deptRename(id,name){
  openModal("部门改名",ff("部门名称","dr_name",name,"新的部门名称"),{okText:"保存",onConfirm:async()=>{
    const nm=$("dr_name").value.trim(); if(!nm) return toast("提示","名称不能为空","warn");
    const r=await db.from("departments").update({name:nm}).eq("id",id);
    if(r.error) return toast("失败",r.error.message,"err");
    closeModal(); toast("已保存","部门已改名","ok"); _view_dept();
  }});
}
function deptDel(id,name){
  confirmBox("删除部门","确定删除「"+name+"」？若仍有员工挂在该部门下会删除失败，请先调整员工。",async()=>{
    const r=await db.from("departments").delete().eq("id",id);
    if(r.error) return toast("删除失败",r.error.message,"err");
    toast("已删除","部门已移除","ok"); _view_dept();
  });
}

/* ============================================================
 * 考勤审核
 *   按月/部门/状态筛选，标记异常，补卡 / 改状态 / 删除记录
 *   依赖表：attendance(employee_id,work_date,check_in,check_out,work_hours,status)
 * ============================================================ */
let _attPeriod=monthRange()[2];   // YYYY-MM
let _attDept="";                  // 部门id 或 ""
let _attSt="";                    // 状态过滤 或 ""
async function _view_attendance(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  if(!S.departments||!S.departments.length){ const {data}=await db.from("departments").select("id,name"); S.departments=data||[]; }
  const [first,last]=periodRange(_attPeriod);
  const [{data:att},{data:emps}]=await Promise.all([
    db.from("attendance").select("*").gte("work_date",first).lte("work_date",last).order("work_date",{ascending:false}),
    db.from("employees").select("id,full_name,employee_no,department_id,status")
  ]);
  const map={}; (emps||[]).forEach(e=>map[e.id]=e);
  let rows=(att||[]).filter(a=>map[a.employee_id]);
  if(_attDept) rows=rows.filter(a=>String(map[a.employee_id].department_id||"")===String(_attDept));
  if(_attSt) rows=rows.filter(a=>a.status===_attSt);

  const all=(att||[]).filter(a=>map[a.employee_id]);
  const miss=all.filter(a=>a.status==="absent").length;
  const late=all.filter(a=>a.status==="late").length;
  const half=all.filter(a=>(a.check_in&&!a.check_out)||(!a.check_in&&a.check_out)).length;

  const depOpts=(S.departments||[]).map(d=>'<option value="'+d.id+'"'+(String(_attDept)===String(d.id)?" selected":"")+'>'+esc(d.name)+'</option>').join("");
  const stOpts=Object.keys(ATT_CN).map(k=>'<option value="'+k+'"'+(_attSt===k?" selected":"")+'>'+ATT_CN[k]+'</option>').join("");

  _lastAtt=rows; _lastAttMap=map;
  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack" style="flex-wrap:wrap;gap:10px">'
      +'<div><label>月份</label><select id="atPer" onchange="_attPeriod=this.value;_view_attendance()">'+monthOptions(_attPeriod)+'</select></div>'
      +'<div><label>部门</label><select id="atDep" onchange="_attDept=this.value;_view_attendance()"><option value="">全部部门</option>'+depOpts+'</select></div>'
      +'<div><label>状态</label><select id="atSt" onchange="_attSt=this.value;_view_attendance()"><option value="">全部状态</option>'+stOpts+'</select></div>'
      +'<div class="spacer"></div>'
      +'<button class="btn" onclick="attManual()">+ 补卡 / 新增记录</button>'
    +'</div></div>'
    +'<div class="grid g3" style="margin-bottom:18px">'
      +statCard("缺勤",miss+" 天","×","b3","status=absent")
      +statCard("迟到",late+" 次","!","b3","status=late")
      +statCard("缺卡",half+" 条","?","b3","上下班只打了一半")
    +'</div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>日期</th><th>员工</th><th>部门</th><th>上班</th><th>下班</th><th>工时(h)</th><th>状态</th><th>操作</th></tr></thead><tbody>'
      +(rows.length?rows.map(a=>{
        const e=map[a.employee_id]; const half2=(a.check_in&&!a.check_out)||(!a.check_in&&a.check_out);
        return '<tr>'
          +'<td>'+a.work_date+'</td>'
          +'<td><b>'+esc(e.full_name)+'</b> <span class="muted">'+esc(e.employee_no||"")+'</span></td>'
          +'<td>'+esc(deptName(e.department_id))+'</td>'
          +'<td>'+fmtTime(a.check_in)+'</td>'
          +'<td>'+fmtTime(a.check_out)+'</td>'
          +'<td>'+(a.work_hours!=null?a.work_hours:"-")+'</td>'
          +'<td><span class="badge b-'+a.status+'">'+(ATT_CN[a.status]||a.status)+'</span>'+(half2?' <span class="badge b3">缺卡</span>':'')+'</td>'
          +'<td class="hstack" style="gap:6px">'
            +'<button class="btn-ghost btn-sm" onclick="attEdit('+a.id+')">修正</button>'
            +'<button class="btn-ghost btn-sm" style="color:#c0392b" onclick="attDel('+a.id+')">删除</button>'
          +'</td></tr>';
      }).join("")
      :'<tr><td colspan="8" class="empty">该条件下没有考勤记录</td></tr>')
    +'</tbody></table></div>';
}
let _lastAtt=[]; let _lastAttMap={};

// 修正某条考勤记录（改状态 / 上下班时间 / 工时）
function attEdit(id){
  const a=_lastAtt.find(x=>x.id===id); if(!a) return;
  const e=_lastAttMap[a.employee_id]||{};
  const toLocalInput=iso=>{ if(!iso)return""; const d=new Date(iso); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")+"T"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); };
  const stOpts=Object.keys(ATT_CN).map(k=>'<option value="'+k+'"'+(a.status===k?" selected":"")+'>'+ATT_CN[k]+'</option>').join("");
  const body='<p class="muted" style="margin-bottom:10px">'+esc(e.full_name||"")+' · '+esc(a.work_date)+'</p>'
    +'<div class="form-grid">'
      +'<div><label>状态</label><select id="ae_st">'+stOpts+'</select></div>'
      +ff("上班打卡","ae_in",toLocalInput(a.check_in),"","datetime-local")
      +ff("下班打卡","ae_out",toLocalInput(a.check_out),"","datetime-local")
      +ff("工时(h)","ae_h",a.work_hours,"数字","number")
    +'</div>';
  openModal("修正考勤",body,{okText:"保存",onConfirm:async()=>{
    const ci=$("ae_in").value?new Date($("ae_in").value).toISOString():null;
    const co=$("ae_out").value?new Date($("ae_out").value).toISOString():null;
    let hh=$("ae_h").value===""?null:Number($("ae_h").value);
    if(hh==null&&ci&&co) hh=Math.max(0,Math.round((new Date(co)-new Date(ci))/3600000*10)/10);
    const r=await db.from("attendance").update({status:$("ae_st").value,check_in:ci,check_out:co,work_hours:hh}).eq("id",id);
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已修正","考勤记录已更新","ok"); _view_attendance();
  }});
}
// 手动补卡 / 新增一条记录
function attManual(){
  const opts=Object.keys(_lastAttMap).map(k=>'<option value="'+k+'">'+esc(_lastAttMap[k].full_name)+'（'+esc(_lastAttMap[k].employee_no||"-")+'）</option>').join("");
  const stOpts=Object.keys(ATT_CN).map(k=>'<option value="'+k+'"'+(k==="present"?" selected":"")+'>'+ATT_CN[k]+'</option>').join("");
  const body='<div class="form-grid">'
    +'<div><label>员工</label><select id="am_emp">'+opts+'</select></div>'
    +ff("日期","am_date",todayStr(),"","date")
    +'<div><label>状态</label><select id="am_st">'+stOpts+'</select></div>'
    +ff("上班打卡","am_in","","","datetime-local")
    +ff("下班打卡","am_out","","","datetime-local")
    +ff("工时(h)","am_h","","自动计算","number")
  +'</div>';
  openModal("补卡 / 新增考勤",body,{okText:"保存",onConfirm:async()=>{
    if(!opts) return toast("提示","没有可用员工","warn");
    const empId=Number($("am_emp").value), day=$("am_date").value;
    if(!empId||!day) return toast("提示","请选择员工和日期","warn");
    const ci=$("am_in").value?new Date($("am_in").value).toISOString():null;
    const co=$("am_out").value?new Date($("am_out").value).toISOString():null;
    let hh=$("am_h").value===""?null:Number($("am_h").value);
    if(hh==null&&ci&&co) hh=Math.max(0,Math.round((new Date(co)-new Date(ci))/3600000*10)/10);
    const r=await db.from("attendance").upsert(
      {employee_id:empId,work_date:day,check_in:ci,check_out:co,work_hours:hh,status:$("am_st").value},
      {onConflict:"employee_id,work_date"});
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已保存","考勤记录已写入","ok"); _view_attendance();
  }});
}
function attDel(id){
  const a=_lastAtt.find(x=>x.id===id); if(!a) return;
  const e=_lastAttMap[a.employee_id]||{};
  confirmBox("删除考勤","确定删除「"+(e.full_name||"")+"」在 "+a.work_date+" 的记录？",async()=>{
    const r=await db.from("attendance").delete().eq("id",id);
    if(r.error) return toast("删除失败",r.error.message,"err");
    toast("已删除","记录已移除","ok"); _view_attendance();
  });
}

/* ============================================================
 * 薪资发放
 *   按月生成全员工资单，可结合考勤扣款；支持编辑、标记发放、批量发放
 *   依赖表：salaries(employee_id,period,base,bonus,deduction,net_pay,paid)
 * ============================================================ */
let _salPeriod=monthRange()[2];
async function _view_salary(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  if(!S.departments||!S.departments.length){ const {data}=await db.from("departments").select("id,name"); S.departments=data||[]; }
  const [{data:sal},{data:emps}]=await Promise.all([
    db.from("salaries").select("*").eq("period",_salPeriod).order("employee_id"),
    db.from("employees").select("id,full_name,employee_no,department_id,base_salary,status")
  ]);
  const map={}; (emps||[]).forEach(e=>map[e.id]=e);
  const rows=(sal||[]).filter(s=>map[s.employee_id]);
  _lastSal=rows; _lastSalMap=map;

  const totalPay=rows.reduce((s,r)=>s+Number(r.net_pay||0),0);
  const paid=rows.filter(r=>r.paid).reduce((s,r)=>s+Number(r.net_pay||0),0);
  const unpaid=totalPay-paid;

  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack" style="flex-wrap:wrap;gap:10px">'
      +'<div><label>薪资周期</label><select id="saPer" onchange="_salPeriod=this.value;_view_salary()">'+monthOptions(_salPeriod)+'</select></div>'
      +'<div class="spacer"></div>'
      +'<button class="btn-plain" onclick="salGenerate(false)">按考勤重新生成</button>'
      +'<button class="btn-plain" onclick="salGenerate(true)">仅补未生成员工</button>'
      +'<button class="btn" onclick="salPayAll()">全部标记已发放</button>'
    +'</div></div>'
    +'<div class="grid g3" style="margin-bottom:18px">'
      +statCard("应发合计",money(totalPay),"Σ","b1",_salPeriod+" 全员")
      +statCard("已发放",money(paid),"✓","b2","已到账")
      +statCard("待发放",money(unpaid),"?","b3","尚未发放")
    +'</div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>员工</th><th>部门</th><th>基本工资</th><th>奖金</th><th>扣款</th><th>实发</th><th>状态</th><th>操作</th></tr></thead><tbody>'
      +(rows.length?rows.map(s=>{
        const e=map[s.employee_id];
        return '<tr>'
          +'<td><b>'+esc(e.full_name)+'</b> <span class="muted">'+esc(e.employee_no||"")+'</span></td>'
          +'<td>'+esc(deptName(e.department_id))+'</td>'
          +'<td>'+money(s.base)+'</td>'
          +'<td>'+money(s.bonus)+'</td>'
          +'<td>'+money(s.deduction)+'</td>'
          +'<td><b>'+money(s.net_pay)+'</b></td>'
          +'<td><span class="badge '+(s.paid?"b-paid":"b-unpaid")+'">'+(s.paid?"已发放":"待发放")+'</span></td>'
          +'<td class="hstack" style="gap:6px">'
            +'<button class="btn-ghost btn-sm" onclick="salEdit('+s.employee_id+')">编辑</button>'
            +'<button class="btn-ghost btn-sm" onclick="salToggle('+s.employee_id+')">'+(s.paid?"撤销发放":"标记发放")+'</button>'
            +'<button class="btn-ghost btn-sm" style="color:#c0392b" onclick="salDel('+s.employee_id+')">删除</button>'
          +'</td></tr>';
      }).join("")
      :'<tr><td colspan="8" class="empty">该周期还没有工资单，点上方「按考勤重新生成」创建</td></tr>')
    +'</tbody></table></div>';
}
let _lastSal=[]; let _lastSalMap={};

// 生成 / 重算本月工资单。onlyMissing=true 时只给没生成过的员工建，已存在的不动
async function salGenerate(onlyMissing){
  const [first,last]=periodRange(_salPeriod);
  const emps=Object.values(_lastSalMap).filter(e=>e.status==="active"||e.status==="probation");
  if(!emps.length) return toast("提示","没有在职员工","warn");
  const {data:att}=await db.from("attendance").select("employee_id,status").gte("work_date",first).lte("work_date",last);
  const agg={}; (att||[]).forEach(a=>{ (agg[a.employee_id]=agg[a.employee_id]||{absent:0}).absent+= (a.status==="absent"?1:0); });

  const exists={}; _lastSal.forEach(s=>exists[s.employee_id]=s);
  const list=[];
  for(const e of emps){
    if(onlyMissing&&exists[e.id]) continue;
    const base=Number(e.base_salary||0);
    const daily=base/21.75;
    const ded=Math.round((agg[e.id]?agg[e.id].absent:0)*daily*100)/100;
    list.push({employee_id:e.id,period:_salPeriod,base,bonus:0,deduction:ded,net_pay:Math.round((base+0-ded)*100)/100,paid:false});
  }
  if(!list.length) return toast("提示","没有需要生成的工资单","warn");
  const r=await db.from("salaries").upsert(list,{onConflict:"employee_id,period"});
  if(r.error) return toast("生成失败",r.error.message,"err");
  toast("已生成","共写入 "+list.length+" 份 "+_salPeriod+" 工资单","ok");
  _view_salary();
}
function salEdit(empId){
  const s=_lastSal.find(x=>x.employee_id===empId); if(!s) return;
  const e=_lastSalMap[empId]||{};
  const body='<p class="muted" style="margin-bottom:10px">'+esc(e.full_name||"")+' · '+esc(s.period)+'</p>'
    +'<div class="form-grid">'
      +ff("基本工资","se_base",s.base,"","number")
      +ff("奖金","se_bonus",s.bonus,"","number")
      +ff("扣款","se_ded",s.deduction,"","number")
      +'<div><label>实发(自动)</label><input id="se_net" type="number" value="'+(s.net_pay||0)+'" readonly></div>'
    +'</div>';
  openModal("编辑工资单",body,{okText:"保存",onConfirm:async()=>{
    const b=Number($("se_base").value||0),bo=Number($("se_bonus").value||0),de=Number($("se_ded").value||0);
    const net=Math.round((b+bo-de)*100)/100;
    const r=await db.from("salaries").update({base:b,bonus:bo,deduction:de,net_pay:net}).eq("employee_id",empId).eq("period",_salPeriod);
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已保存","工资单已更新","ok"); _view_salary();
  }});

  // 改基本/奖金/扣款时实时重算实发
  setTimeout(function(){ ["se_base","se_bonus","se_ded"].forEach(function(id){ var el=$(id); if(el) el.oninput=function(){ var b=Number($("se_base").value||0),bo=Number($("se_bonus").value||0),de=Number($("se_ded").value||0),ne=$("se_net"); if(ne) ne.value=Math.round((b+bo-de)*100)/100; }; }); },0);
}
async function salToggle(empId){
  const s=_lastSal.find(x=>x.employee_id===empId); if(!s) return;
  const r=await db.from("salaries").update({paid:!s.paid}).eq("employee_id",empId).eq("period",_salPeriod);
  if(r.error) return toast("失败",r.error.message,"err");
  toast("已更新",(s.paid?"已撤销发放":"已标记发放"),"ok"); _view_salary();
}
function salDel(empId){
  const s=_lastSal.find(x=>x.employee_id===empId); if(!s) return;
  const e=_lastSalMap[empId]||{};
  confirmBox("删除工资单","确定删除「"+(e.full_name||"")+"」的 "+s.period+" 工资单？",async()=>{
    const r=await db.from("salaries").delete().eq("employee_id",empId).eq("period",_salPeriod);
    if(r.error) return toast("删除失败",r.error.message,"err");
    toast("已删除","工资单已移除","ok"); _view_salary();
  });
}
function salPayAll(){
  if(!_lastSal.filter(s=>!s.paid).length) return toast("提示","没有待发放的工资单","warn");
  confirmBox("批量发放","确定把 "+_salPeriod+" 的全部工资单标记为「已发放」？",async()=>{
    const r=await db.from("salaries").update({paid:true}).eq("period",_salPeriod).eq("paid",false);
    if(r.error) return toast("失败",r.error.message,"err");
    toast("已完成",_salPeriod+" 已全部标记发放","ok"); _view_salary();
  });
}


/* ============================================================
 * 角色权限管理
 *   为已关联登录账号的员工分配系统角色（admin / manager / staff / employee）
 *   同时写入 user_roles（驱动 RLS 与 is_admin()）与 employees.role（驱动员工管理页展示）
 *   安全约束：不允许修改自己的角色，避免管理员自我降权后无法进入后台
 * ============================================================ */
async function _view_roles(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const [{data:emps,err1},{data:roles,err2}]=await Promise.all([
    db.from("employees").select("id,full_name,employee_no,department_id,user_id,role").order("id"),
    db.from("user_roles").select("user_id,role")
  ]);
  if(err1||err2) return c.innerHTML='<div class="card"><div class="pad empty">读取失败：'+esc((err1||err2).message)+'</div></div>';

  const rmap={}; (roles||[]).forEach(r=>rmap[r.user_id]=r.role);
  const myUid=(S.user&&S.user.id)||null;
  const rows=(emps||[]).filter(e=>e.user_id);   // 仅列出已关联登录账号的员工
  _lastRoles=rows; _lastRoleMap=rmap;

  // 角色候选：优先用系统已有 ROLE_CN，确保 manager/admin/staff 可选
  const roleKeys=[];
  if(typeof ROLE_CN!=="undefined"){ Object.keys(ROLE_CN).forEach(k=>roleKeys.push(k)); }
  ["manager","admin","staff"].forEach(k=>{ if(roleKeys.indexOf(k)<0) roleKeys.push(k); });
  if(!roleKeys.length) roleKeys.push("admin","manager","staff");

  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad">'
      +'<div class="panel-h"><h3>角色权限管理</h3></div>'
      +'<p class="muted" style="font-size:12px">为已关联登录账号的员工分配角色。'
        +'admin=超级管理员（全部权限）；manager=部门主管（仅可查看本部门考勤与薪资）；staff/employee=普通员工。'
        +'出于安全，你不能修改自己的角色。</p>'
    +'</div></div>'
    +'<div class="tbl-wrap"><table><thead><tr><th>工号</th><th>姓名</th><th>部门</th><th>当前角色</th><th>分配角色</th></tr></thead><tbody>'
      +(rows.length?rows.map(e=>{
        const cur=rmap[e.user_id]||e.role||"未分配";
        const isSelf=(e.user_id===myUid);
        const opts=roleKeys.map(k=>'<option value="'+k+'"'+(k===cur?" selected":"")+'>'+roleCn(k)+'</option>').join("");
        return '<tr>'
          +'<td>'+esc(e.employee_no||"-")+'</td>'
          +'<td><b>'+esc(e.full_name)+'</b>'+(isSelf?' <span class="badge b-active">你</span>':'')+'</td>'
          +'<td>'+esc(deptName(e.department_id))+'</td>'
          +'<td><span class="badge b-active">'+esc(roleCn(cur))+'</span></td>'
          +'<td>'
            +(isSelf
              ?'<span class="muted">不可修改自己</span>'
              :'<div class="hstack" style="gap:6px"><select id="rr_'+e.id+'">'+opts+'</select>'
               +'<button class="btn btn-sm" onclick="roleSet('+e.id+',\''+e.user_id+'\')">保存</button></div>')
          +'</td></tr>';
      }).join("")
      :'<tr><td colspan="5" class="empty">还没有已关联登录账号的员工，请先在「员工管理」里关联账号</td></tr>')
    +'</tbody></table></div>';
}
let _lastRoles=[]; let _lastRoleMap={};

// 角色中文名：优先取系统 ROLE_CN，缺省回退到内置映射
function roleCn(r){
  if(typeof ROLE_CN!=="undefined"&&ROLE_CN[r]) return ROLE_CN[r];
  const m={admin:"超级管理员",manager:"部门主管",staff:"员工",employee:"员工"};
  return m[r]||r||"未分配";
}

// 保存角色：先删后插 user_roles，并同步 employees.role 保证员工管理页展示一致
async function roleSet(empId,userId){
  const sel=$("rr_"+empId); if(!sel) return;
  const nr=sel.value; if(!nr) return toast("提示","请选择角色","warn");
  if(userId===((S.user&&S.user.id)||null)) return toast("提示","不能修改自己的角色","warn");

  const d=await db.from("user_roles").delete().eq("user_id",userId);
  if(d.error) return toast("失败",d.error.message,"err");
  const a=await db.from("user_roles").insert({user_id:userId,role:nr});
  if(a.error) return toast("保存失败",a.error.message,"err");

  await db.from("employees").update({role:nr}).eq("id",empId); // 同步展示字段
  toast("已更新",esc(roleCn(nr)),"ok"); _view_roles();
}


/* ============================================================
 * 公告发布
 *   表 announcements(id,title,content,category,priority,is_pinned,publish_at,created_by)
 *   admin / manager 可发布、编辑、删除；全体员工可查看
 * ============================================================ */
const ANN_CAT={notice:"通知",activity:"活动",policy:"制度",urgent:"紧急"};
const ANN_PRI={high:"高",normal:"普通",low:"低"};
let _lastAnn=[];

// 是否具备管理权限（总经理=manager 与 董事长=admin 同权）
function canManage(){ return S.role==="admin" || S.role==="manager"; }

async function _view_announce(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  const {data,error}=await db.from("announcements").select("*")
    .order("is_pinned",{ascending:false}).order("publish_at",{ascending:false});
  if(error) return c.innerHTML='<div class="card"><div class="pad empty">读取失败：'+esc(error.message)+'</div></div>';
  const rows=data||[]; _lastAnn=rows;
  const mgr=canManage();
  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack">'
      +'<div class="panel-h" style="margin:0"><h3>公告栏</h3></div><div class="spacer"></div>'
      +(mgr?'<button class="btn" onclick="annEdit(null)">+ 发布公告</button>':'')
    +'</div></div>'
    +(rows.length?rows.map(a=>{
      const priCls=a.priority==="high"?"b-resigned":(a.priority==="low"?"b-unpaid":"b-paid");
      return '<div class="card" style="margin-bottom:12px"><div class="pad">'
        +'<div class="hstack" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">'
          +'<span class="badge b-active">'+esc(ANN_CAT[a.category]||a.category)+'</span>'
          +'<span class="badge '+priCls+'">'+esc(ANN_PRI[a.priority]||a.priority)+'优先级</span>'
          +(a.is_pinned?'<span class="badge b-paid">置顶</span>':'')
          +'<span class="spacer"></span><span class="muted" style="font-size:12px">'+fmtDate(a.publish_at)+'</span>'
        +'</div>'
        +'<h3 style="font-size:16px">'+esc(a.title)+'</h3>'
        +'<p style="margin-top:8px;white-space:pre-wrap;line-height:1.6">'+esc(a.content)+'</p>'
        +(mgr?'<div class="hstack" style="gap:6px;margin-top:12px"><button class="btn-ghost btn-sm" onclick="annEdit('+a.id+')">编辑</button><button class="btn-ghost btn-sm" style="color:#c0392b" onclick="annDel('+a.id+')">删除</button></div>':'')
      +'</div>';
    }).join(""):'<div class="card"><div class="pad empty">还没有公告</div></div>');
}
function annEdit(id){
  const a=id?_lastAnn.find(x=>x.id===id):null;
  const catOpts=Object.keys(ANN_CAT).map(k=>'<option value="'+k+'"'+(a&&a.category===k?" selected":(!a&&k==="notice"?" selected":""))+'>'+ANN_CAT[k]+'</option>').join("");
  const priOpts=Object.keys(ANN_PRI).map(k=>'<option value="'+k+'"'+(a&&a.priority===k?" selected":(!a&&k==="normal"?" selected":""))+'>'+ANN_PRI[k]+'</option>').join("");
  const toLocal=iso=>{ if(!iso) return todayStr()+"T09:00"; const d=new Date(iso); return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes()); };
  const body='<div class="form-grid">'
    +ff("标题","an_title",a&&a.title,"一句话说明公告主题")
    +'<div><label>分类</label><select id="an_cat">'+catOpts+'</select></div>'
    +'<div><label>优先级</label><select id="an_pri">'+priOpts+'</select></div>'
    +ff("发布时间","an_time",a?toLocal(a.publish_at):"","默认此刻","datetime-local")
    +'<div><label style="margin-top:22px"><input type="checkbox" id="an_pin" '+(a&&a.is_pinned?"checked":"")+'> 置顶该公告</label></div>'
    +ffTa("正文","an_content",a&&a.content,"填写公告内容...")
    +'</div>';
  openModal(a?"编辑公告":"发布公告",body,{okText:"发布",onConfirm:async()=>{
    const title=$("an_title").value.trim(); if(!title) return toast("提示","标题不能为空","warn");
    const content=$("an_content").value.trim(); if(!content) return toast("提示","正文不能为空","warn");
    const row={
      title:title, content:content,
      category:$("an_cat").value, priority:$("an_pri").value,
      is_pinned:$("an_pin").checked,
      publish_at:$("an_time").value?new Date($("an_time").value).toISOString():new Date().toISOString(),
      created_by:(S.user&&S.user.id)||null
    };
    let r;
    if(a) r=await db.from("announcements").update(row).eq("id",a.id);
    else  r=await db.from("announcements").insert(row);
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已保存",a?"公告已更新":"公告已发布","ok"); _view_announce();
  }});
}
function annDel(id){
  const a=_lastAnn.find(x=>x.id===id); if(!a) return;
  confirmBox("删除公告","确定删除「"+(a.title||"")+"」？该操作不可恢复。",async()=>{
    const r=await db.from("announcements").delete().eq("id",id);
    if(r.error) return toast("删除失败",r.error.message,"err");
    toast("已删除","公告已移除","ok"); _view_announce();
  });
}

/* ============================================================
 * 业绩排行榜
 *   表 performance_records(employee_id,period,target_amount,actual_amount,remark)
 *   admin / manager 可录入（同一员工同一月份自动覆盖）；全员查看排行
 * ============================================================ */
let _perfPeriod=monthRange()[2];
let _perfDept="";
let _perfRows=[];

async function _view_perf(){
  const c=$("content"); c.innerHTML='<div class="empty">加载中...</div>';
  if(!S.departments||!S.departments.length){ const {data}=await db.from("departments").select("id,name"); S.departments=data||[]; }
  const mgr=canManage();
  const depOpts=(S.departments||[]).map(d=>'<option value="'+d.id+'"'+(String(_perfDept)===String(d.id)?" selected":"")+'>'+esc(d.name)+'</option>').join("");
  c.innerHTML=
    '<div class="card" style="margin-bottom:14px"><div class="pad hstack" style="flex-wrap:wrap;gap:10px">'
      +'<div><label>月份</label><select id="pfPer" onchange="_perfPeriod=this.value;_loadPerf()">'+monthOptions(_perfPeriod)+'</select></div>'
      +'<div><label>部门</label><select id="pfDep" onchange="_perfDept=this.value;_loadPerf()"><option value="">全部部门</option>'+depOpts+'</select></div>'
      +'<div class="spacer"></div>'
      +(mgr?'<button class="btn" onclick="perfEdit()">+ 录入业绩</button>':'')
    +'</div></div>'
    +'<div id="pfStat" class="grid g3" style="margin-bottom:18px"></div>'
    +'<div id="pfBody"></div>';
  _loadPerf();
}
async function _loadPerf(){
  const [{data:perf},{data:emps}]=await Promise.all([
    db.from("performance_records").select("*").eq("period",_perfPeriod),
    db.from("employees").select("id,full_name,employee_no,department_id,status")
  ]);
  const map={}; (emps||[]).forEach(e=>map[e.id]=e);
  let rows=(perf||[]).filter(p=>map[p.employee_id] && (map[p.employee_id].status==="active"||map[p.employee_id].status==="probation"));
  if(_perfDept) rows=rows.filter(p=>String(map[p.employee_id].department_id||"")===String(_perfDept));
  rows.forEach(p=>{
    const t=Number(p.target_amount||0), a=Number(p.actual_amount||0);
    p._rate = t>0 ? a/t*100 : 0;
    p._emp  = map[p.employee_id];
  });
  rows.sort((x,y)=> Number(y.actual_amount||0)-Number(x.actual_amount||0));
  _perfRows=rows;

  const tt=rows.reduce((s,r)=>s+Number(r.target_amount||0),0);
  const ta=rows.reduce((s,r)=>s+Number(r.actual_amount||0),0);
  const rate=tt>0?ta/tt*100:0;
  const st=$("pfStat"); if(st) st.innerHTML=
    statCard("目标总额",money(tt),"◎","b1",_perfPeriod+" 合计")
    +statCard("实际业绩",money(ta),"↑","b2","累计完成")
    +statCard("整体达成率",rate.toFixed(1)+" %","%","b3",rows.length+" 人上榜");

  const body=$("pfBody"); if(!body) return;
  const rowsHtml=rows.length?rows.map((p,i)=>{
    const e=p._emp, top=i<3, bar=Math.max(0,Math.min(100,p._rate));
    const col=p._rate>=100?"#27ae60":(p._rate>=60?"#f39c12":"#e74c3c");
    return '<tr>'
      +'<td><b style="font-size:15px'+(top?';color:#e0a000':'')+'">'+(i+1)+'</b></td>'
      +'<td><b>'+esc(e.full_name)+'</b> <span class="muted">'+esc(e.employee_no||"")+'</span></td>'
      +'<td>'+esc(deptName(e.department_id))+'</td>'
      +'<td>'+money(p.target_amount)+'</td>'
      +'<td><b>'+money(p.actual_amount)+'</b></td>'
      +'<td><div class="hstack" style="gap:8px"><div style="flex:1;max-width:140px;height:8px;background:#eee;border-radius:4px;overflow:hidden"><div style="width:'+bar+'%;height:100%;background:'+col+'"></div></div><span>'+p._rate.toFixed(1)+'%</span></div></td>'
      +'</tr>';
  }).join(""):'<tr><td colspan="6" class="empty">该条件下还没有业绩数据'+(canManage()?'，点上方「录入业绩」':'')+'</td></tr>';
  body.innerHTML=
    '<div class="tbl-wrap"><table><thead><tr><th>排名</th><th>员工</th><th>部门</th><th>目标</th><th>实际业绩</th><th>达成率</th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div>';
}
async function perfEdit(){
  const {data:emps}=await db.from("employees").select("id,full_name,employee_no").in("status",["active","probation"]).order("full_name");
  const list=emps||[];
  if(!list.length) return toast("提示","没有在职员工","warn");
  const opts=list.map(e=>'<option value="'+e.id+'">'+esc(e.full_name)+'（'+esc(e.employee_no||"-")+'）</option>').join("");
  const body='<div class="form-grid">'
    +'<div><label>员工</label><select id="pe_emp">'+opts+'</select></div>'
    +'<div><label>月份</label><input id="pe_per" type="month" value="'+_perfPeriod+'"></div>'
    +ff("目标金额","pe_target","","数字，如 100000","number")
    +ff("实际业绩","pe_actual","","数字","number")
    +ffTa("备注","pe_remark","","可选")
    +'</div>';
  openModal("录入 / 更新业绩",body,{okText:"保存",onConfirm:async()=>{
    const row={
      employee_id:Number($("pe_emp").value),
      period:$("pe_per").value,
      target_amount:Number($("pe_target").value||0),
      actual_amount:Number($("pe_actual").value||0),
      remark:$("pe_remark").value.trim()||null
    };
    if(!row.employee_id) return toast("提示","请选择员工","warn");
    if(!row.period) return toast("提示","请选择月份","warn");
    const r=await db.from("performance_records").upsert(row,{onConflict:"employee_id,period"});
    if(r.error) return toast("保存失败",r.error.message,"err");
    closeModal(); toast("已保存","业绩已记录","ok"); _perfPeriod=row.period; _view_perf();
  }});
}
