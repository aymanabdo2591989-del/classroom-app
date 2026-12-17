/* Site adapter: provides window.claude.use('db'|'user'|'downloads') backed by this site's /api */
(()=>{
const css=`#lg{position:fixed;inset:0;background:#faf6ec;display:grid;place-items:center;z-index:9999;font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif}#lg form{background:#fff;border:1px solid #e6dcc6;border-radius:18px;padding:28px;width:min(92vw,360px);display:grid;gap:12px;text-align:center}#lg h1{font-family:'Reem Kufi',serif;margin:0;font-size:30px}#lg input{border:2px solid #e6dcc6;border-radius:10px;padding:10px;font-size:18px;text-align:center}#lg button{background:#1d1a14;color:#fff;border:0;border-radius:10px;padding:12px;font-size:17px;font-weight:700;cursor:pointer}#lg p{margin:0;color:#b23a48;min-height:1.4em}`;
function login(){return new Promise(res=>{const s=document.createElement('style');s.textContent=css;document.head.append(s);
  const d=document.createElement('div');d.id='lg';d.innerHTML='<form><h1>الإدارة الصفية</h1><label>كلمة السر<br><input type="password" autocomplete="current-password" required></label><button>دخول</button><p></p></form>';document.body.append(d);
  const f=d.querySelector('form'),i=f.querySelector('input'),p=f.querySelector('p');i.focus();
  f.onsubmit=async e=>{e.preventDefault();p.textContent='';const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:i.value})}).catch(()=>null);
    if(r&&r.ok){d.remove();s.remove();res()}else p.textContent=r&&r.status===429?'محاولات كثيرة. انتظر ربع ساعة.':'كلمة السر غير صحيحة'}})}
async function api(path,opt){let r=await fetch(path,opt);if(r.status===401){await login();r=await fetch(path,opt)}if(!r.ok){const e=new Error('http '+r.status);e.code=r.status===413?'quota_exceeded':'http';throw e}return r}
let pending=0,ver=0,listeners=[];
async function pull(){const r=await api('/api/docs');const j=await r.json();ver=j.v;const docs=j.docs.map(x=>({id:x.id,data:()=>x.data}));for(const [cb] of listeners)cb({docs,metadata:{fromCache:false}})}
async function poll(){if(pending||!listeners.length||document.hidden)return;try{const r=await api('/api/version');const j=await r.json();if(j.v!==ver&&!pending)await pull()}catch{}}
setInterval(poll,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
const col={doc:id=>({
  set:async d=>{pending++;try{const r=await api('/api/docs/'+encodeURIComponent(id),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(d)});ver=(await r.json()).v}finally{pending--}},
  delete:async()=>{pending++;try{const r=await api('/api/docs/'+encodeURIComponent(id),{method:'DELETE'});ver=(await r.json()).v}finally{pending--}}}),
  onSnapshot:(cb,err)=>{listeners.push([cb,err]);pull().catch(e=>err&&err(e));return()=>{listeners=listeners.filter(l=>l[0]!==cb)}}};
const db={collection:()=>col};
const user={id:async()=>'teacher'};
const downloads={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data],{type:/\.html$/.test(filename)?'text/html;charset=utf-8':/\.json$/.test(filename)?'application/json':'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}};
window.claude={use:async n=>({db,user,downloads})[n]};
window.__site={list:async()=>(await api('/api/backups')).json(),now:async()=>{await api('/api/backups',{method:'POST'})},restore:async day=>{pending++;try{await api('/api/restore',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({day})})}finally{pending--}await pull()}};
window.__logout=async()=>{await fetch('/api/logout',{method:'POST'});location.reload()};
})();
