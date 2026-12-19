/* ============================================================
 * utils.js —— 公共工具：转义、格式化、提示、模态框、表单控件
 * ============================================================ */
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function $(id){ return document.getElementById(id); }
function pad(n){ return String(n).padStart(2,"0"); }
function fmtDate(d){ return d ? new Date(d).toLocaleDateString("zh-CN") : "-"; }
function fmtTime(d){ return d ? new Date(d).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}) : "-"; }
function money(n){ return "¥" + (Number(n||0)).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2}); }

// 当前月区间 [first,last,period]，格式 YYYY-MM-DD / YYYY-MM
function monthRange(d){
  const t = d || new Date();
  const y = t.getFullYear(), m = t.getMonth();
  const first = y + "-" + pad(m+1) + "-01";
  const lastD = new Date(y, m+1, 0).getDate();
  const last  = y + "-" + pad(m+1) + "-" + pad(lastD);
  return [first, last, first.slice(0,7)];
}
// 当天日期（按本地时区，避免 toISOString 的 UTC 偏移导致跨天错位）
function todayStr(){
  const t=new Date();
  return t.getFullYear()+"-"+pad(t.getMonth()+1)+"-"+pad(t.getDate());
}

/* ---------- Toast ---------- */
function toast(title,msg,type){
  const d=document.createElement("div");
  d.className="toast "+(type||"");
  d.innerHTML='<div class="t">'+esc(title)+'</div><div class="muted">'+esc(msg||"")+'</div>';
  $("toast-root").appendChild(d);
  setTimeout(()=>{d.style.opacity="0";d.style.transition=".3s";setTimeout(()=>d.remove(),300);},2600);
}
function busy(btn,on){ if(!btn)return; if(on){btn.dataset.t=btn.textContent;btn.disabled=true;btn.textContent="处理中...";}else{btn.disabled=false;if(btn.dataset.t)btn.textContent=btn.dataset.t;} }

/* ---------- Modal ---------- */
function openModal(title,body,opt){
  opt=opt||{};
  const root=$("modal-root");
  root.innerHTML='<div class="mask" onclick="closeModal()"></div>'+
    '<div class="modal '+(opt.size==="sm"?"sm":"")+'">'+
      '<div class="modal-h"><h3>'+esc(title)+'</h3><button class="modal-x" onclick="closeModal()">&times;</button></div>'+
      '<div class="modal-b" id="mBody">'+body+'</div>'+
      (opt.footer===false?"":'<div class="modal-f"><button class="btn-plain" onclick="closeModal()">取消</button>'+
        '<button class="btn '+(opt.danger?"btn-danger":"")+'" id="mOk">'+esc(opt.okText||"保存")+'</button></div>')+
    '</div>';
  root.classList.add("open");
  const ok=$("mOk"); if(ok) ok.onclick=()=>opt.onConfirm && opt.onConfirm();
}
function closeModal(){ const r=$("modal-root"); if(!r)return; r.classList.remove("open"); r.innerHTML=""; }
function confirmBox(title,msg,onYes){
  openModal(title,'<p style="font-size:15px">'+esc(msg)+'</p>',
    {size:"sm",okText:"确定",danger:true,onConfirm:()=>{closeModal();onYes();}});
}

/* ---------- 表单控件（共用）---------- */
function ff(label,id,val,ph,type){
  return '<div><label>'+label+'</label><input id="'+id+'" type="'+(type||"text")+'" value="'+esc(val||"")+'" placeholder="'+esc(ph||"")+'"></div>';
}
function ffTa(label,id,val,ph){
  return '<div><label>'+label+'</label><textarea id="'+id+'" rows="2" placeholder="'+esc(ph||"")+'">'+esc(val||"")+'</textarea></div>';
}
