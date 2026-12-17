const HTML = __HTML__;
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function hmac(key, msg){const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64u(await crypto.subtle.sign('HMAC',k,enc.encode(msg)))}
function eq(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}
const json=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...h}});
async function authed(req,env){const c=(req.headers.get('cookie')||'').match(/(?:^|;\s*)s=([^;]+)/);if(!c)return false;const [exp,sig]=c[1].split('.');if(!exp||!sig||+exp<Date.now())return false;return eq(sig,await hmac(env.SECRET||env.PASSWORD,'s'+exp))}
async function ver(env){const r=await env.DB.prepare('SELECT COALESCE(MAX(updated),0) v, COUNT(*) n FROM docs').first();return r.v+':'+r.n}
let READY=false;
async function ready(env){if(READY)return;await env.DB.batch([env.DB.prepare('CREATE TABLE IF NOT EXISTS backups (day TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(day,id))')]);READY=true}
const kday=(t=Date.now())=>new Date(t+3*3600e3).toISOString().slice(0,10);
async function snapshot(env,day){await ready(env);const old=kday(Date.now()-14*864e5);
  await env.DB.batch([env.DB.prepare('DELETE FROM backups WHERE day=?').bind(day),env.DB.prepare('INSERT INTO backups(day,id,data) SELECT ?,id,data FROM docs').bind(day),env.DB.prepare("DELETE FROM backups WHERE day<? AND day NOT LIKE 'r%'").bind(old)])}
async function daily(env){await ready(env);const d=kday();const r=await env.DB.prepare('SELECT 1 FROM backups WHERE day=? LIMIT 1').bind(d).first();if(!r){const n=await env.DB.prepare('SELECT COUNT(*) n FROM docs').first();if(n.n)await snapshot(env,d)}}
const SEC={'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};
export default {
  async scheduled(ev,env){await snapshot(env,kday())},
  async fetch(req, env){
    const u=new URL(req.url),p=u.pathname;
    if(!p.startsWith('/api/'))return new Response(HTML,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache',...SEC}});
    if(!env.PASSWORD)return json({error:'PASSWORD secret not set'},500);
    if(p==='/api/login'&&req.method==='POST'){
      const ip=req.headers.get('cf-connecting-ip')||'?',now=Date.now();
      await env.DB.prepare('DELETE FROM fails WHERE t<?').bind(now-15*60e3).run();
      const f=await env.DB.prepare('SELECT COUNT(*) n FROM fails WHERE ip=?').bind(ip).first();
      if(f.n>=10)return json({error:'too many'},429);
      let pw='';try{pw=String((await req.json()).password||'')}catch{}
      if(!eq(await hmac('pw',pw),await hmac('pw',env.PASSWORD))){await env.DB.prepare('INSERT INTO fails(ip,t) VALUES(?,?)').bind(ip,now).run();return json({error:'bad'},401)}
      const exp=now+90*864e5;return json({ok:true},200,{'set-cookie':`s=${exp}.${await hmac(env.SECRET||env.PASSWORD,'s'+exp)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${90*86400}`});
    }
    if(p==='/api/logout')return json({ok:true},200,{'set-cookie':'s=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'});
    if(!await authed(req,env))return json({error:'login'},401);
    if(p==='/api/backups'&&req.method==='GET'){await ready(env);const r=await env.DB.prepare('SELECT day,COUNT(*) n FROM backups GROUP BY day ORDER BY day DESC').all();return json({today:kday(),list:r.results})}
    if(p==='/api/backups'&&req.method==='POST'){await snapshot(env,kday());return json({ok:true})}
    if(p==='/api/restore'&&req.method==='POST'){let day='';try{day=String((await req.json()).day||'')}catch{}await ready(env);
      const c=await env.DB.prepare('SELECT COUNT(*) n FROM backups WHERE day=?').bind(day).first();if(!c.n)return json({error:'no backup'},404);
      await snapshot(env,'r'+new Date(Date.now()+3*3600e3).toISOString().slice(0,16).replace('T',' '));
      await env.DB.batch([env.DB.prepare('DELETE FROM docs'),env.DB.prepare('INSERT INTO docs(id,data,updated) SELECT id,data,? FROM backups WHERE day=?').bind(Date.now(),day)]);return json({ok:true,v:await ver(env)})}
    if(p==='/api/version')return json({v:await ver(env)});
    if(p==='/api/docs'&&req.method==='GET'){const r=await env.DB.prepare('SELECT id,data FROM docs').all();return json({v:await ver(env),docs:r.results.map(x=>({id:x.id,data:JSON.parse(x.data)}))})}
    const m=p.match(/^\/api\/docs\/([^/]+)$/);
    if(m){const id=decodeURIComponent(m[1]);if(!/^[\w\u0600-\u06FF-]{1,200}$/.test(id))return json({error:'id'},400);
      if(req.method==='PUT'){await daily(env);const t=await req.text();if(t.length>900000)return json({error:'too big'},413);try{JSON.parse(t)}catch{return json({error:'json'},400)}
        await env.DB.prepare('INSERT INTO docs(id,data,updated) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(id,t,Date.now()).run();return json({v:await ver(env)})}
      if(req.method==='DELETE'){await daily(env);await env.DB.prepare('DELETE FROM docs WHERE id=?').bind(id).run();return json({v:await ver(env)})}}
    return json({error:'not found'},404);
  }
};
