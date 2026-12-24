const ISSUER="https://dawn-credit-f732.cloudflareaccess.com";
let jwks=null,jwksAt=0;
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const decode=s=>JSON.parse(new TextDecoder().decode(bytes(s)));
async function identity(req,env){
 const token=req.headers.get("cf-access-jwt-assertion");if(!token)throw new Response("Access login required",{status:401});
 const p=token.split(".");if(p.length!==3)throw new Response("Invalid identity token",{status:401});
 const h=decode(p[0]),v=decode(p[1]),aud=Array.isArray(v.aud)?v.aud:[v.aud];
 if(h.alg!=="RS256"||v.iss!==ISSUER||!aud.includes(env.ACCESS_AUD)||!v.email||!v.exp||v.exp*1000<Date.now())throw new Response("Identity token rejected",{status:401});
 if(!jwks||Date.now()-jwksAt>300000){const r=await fetch(ISSUER+"/cdn-cgi/access/certs");if(!r.ok)throw new Response("Identity service unavailable",{status:503});jwks=await r.json();jwksAt=Date.now();}
 const j=jwks.keys.find(k=>k.kid===h.kid);if(!j)throw new Response("Unknown signing key",{status:401});
 const key=await crypto.subtle.importKey("jwk",j,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,bytes(p[2]),new TextEncoder().encode(p[0]+"."+p[1])))throw new Response("Identity signature invalid",{status:401});
 return String(v.email).toLowerCase();
}
export async function onRequest({request,env,next}){
 const u=new URL(request.url);if(!u.pathname.startsWith("/api/"))return next();
 if(!env.DB||!env.ACCESS_AUD||env.ACCESS_AUD==="SET_AFTER_ACCESS_APP_CREATION")return json({error:"CRM backend setup is incomplete."},503);
 try{
  if(!["GET","POST"].includes(request.method))return json({error:"Method not allowed"},405);
  if(request.method==="POST"&&request.headers.get("origin")!==u.origin)return json({error:"Origin rejected"},403);
  const email=await identity(request,env);
  const user=await env.DB.prepare("SELECT id,email,full_name,role,active FROM profiles WHERE email=? COLLATE NOCASE").bind(email).first();
  if(!user||!user.active)return json({error:"Your account is not provisioned. Contact the BS VYNE owner."},403);
  const route=u.pathname.slice(5).replace(/^\/+|\/+$/g,"");
  if(request.method==="GET"&&route==="me")return json({profile:user});
  if(request.method==="GET"&&route==="dashboard"){
   const fullScope=["owner","admin","manager"].includes(user.role);
   const [l,c,p,t,i,e]=await Promise.all([
    fullScope?env.DB.prepare("SELECT id,full_name,company_name,email,service_interest,status,estimated_value,created_at FROM leads ORDER BY created_at DESC LIMIT 100").all():env.DB.prepare("SELECT id,full_name,company_name,email,service_interest,status,estimated_value,created_at FROM leads WHERE assigned_to=? OR created_by=? ORDER BY created_at DESC LIMIT 100").bind(user.id,user.id).all(),
    fullScope?env.DB.prepare("SELECT id,company_name,contact_name,email,status,created_at FROM clients ORDER BY created_at DESC LIMIT 100").all():env.DB.prepare("SELECT id,company_name,contact_name,email,status,created_at FROM clients WHERE owner_id=? OR created_by=? ORDER BY created_at DESC LIMIT 100").bind(user.id,user.id).all(),
    fullScope?env.DB.prepare("SELECT id,name,status,budget,due_date,client_id FROM projects ORDER BY created_at DESC LIMIT 100").all():env.DB.prepare("SELECT id,name,status,budget,due_date,client_id FROM projects WHERE owner_id=? OR created_by=? ORDER BY created_at DESC LIMIT 100").bind(user.id,user.id).all(),
    fullScope?env.DB.prepare("SELECT id,title,status,priority,due_date FROM tasks ORDER BY created_at DESC LIMIT 100").all():env.DB.prepare("SELECT id,title,status,priority,due_date FROM tasks WHERE assigned_to=? OR created_by=? ORDER BY created_at DESC LIMIT 100").bind(user.id,user.id).all(),
    ["owner","admin","finance"].includes(user.role)?env.DB.prepare("SELECT id,invoice_number,total,status,due_date FROM invoices ORDER BY created_at DESC LIMIT 100").all():Promise.resolve({results:[]}),
    ["owner","admin","finance"].includes(user.role)?env.DB.prepare("SELECT id,amount,category,spent_on FROM expenses ORDER BY spent_on DESC LIMIT 100").all():Promise.resolve({results:[]})
   ]);
   return json({leads:l.results,clients:c.results,projects:p.results,tasks:t.results,invoices:i.results,expenses:e.results});
  }
  if(request.method==="GET"&&route==="team"){
   if(!["owner","admin"].includes(user.role))return json({error:"Administrator access required"},403);
   const rows=await env.DB.prepare("SELECT id,email,full_name,role,active,created_at FROM profiles ORDER BY full_name").all();return json({team:rows.results});
  }
  if(request.method==="POST"&&(route==="leads"||route==="clients")){
   if(!["owner","admin","manager","employee"].includes(user.role))return json({error:"Your role cannot create CRM records"},403);
   const size=Number(request.headers.get("content-length")||0);if(size>16000)return json({error:"Request too large"},413);
   let x;try{x=await request.json()}catch{return json({error:"Invalid JSON"},400)}
   const id=crypto.randomUUID();
   if(route==="leads"){
    const full=String(x.full_name||"").trim();if(!full||full.length>140)return json({error:"Contact name is required (max 140 characters)"},400);
    const status=["new","contacted","qualified","proposal","won","lost"].includes(x.status)?x.status:"new";
    await env.DB.prepare("INSERT INTO leads(id,full_name,company_name,email,phone,service_interest,source,status,estimated_value,notes,assigned_to,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,full,String(x.company_name||"").slice(0,160),String(x.email||"").slice(0,180),String(x.phone||"").slice(0,50),String(x.service_interest||"").slice(0,100),String(x.source||"").slice(0,80),status,Math.max(0,Number(x.estimated_value)||0),String(x.notes||"").slice(0,3000),user.id,user.id).run();
    await env.DB.prepare("INSERT INTO activities(id,lead_id,activity_type,title,created_by) VALUES(?,?,'created','Lead created',?)").bind(crypto.randomUUID(),id,user.id).run();
   }else{
    const company=String(x.company_name||"").trim();if(!company||company.length>160)return json({error:"Company name is required (max 160 characters)"},400);
    await env.DB.prepare("INSERT INTO clients(id,company_name,contact_name,email,phone,website,industry,status,notes,owner_id,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,company,String(x.contact_name||"").slice(0,140),String(x.email||"").slice(0,180),String(x.phone||"").slice(0,50),String(x.website||"").slice(0,250),String(x.industry||"").slice(0,100),["active","prospect","inactive"].includes(x.status)?x.status:"active",String(x.notes||"").slice(0,3000),user.id,user.id).run();
    await env.DB.prepare("INSERT INTO activities(id,client_id,activity_type,title,created_by) VALUES(?,?,'created','Client created',?)").bind(crypto.randomUUID(),id,user.id).run();
   }
   return json({id},201);
  }
  if(request.method==="GET"&&route==="finance"){
   if(!["owner","admin","finance"].includes(user.role))return json({error:"Finance access required"},403);
   const [i,e]=await Promise.all([env.DB.prepare("SELECT * FROM invoices ORDER BY created_at DESC LIMIT 100").all(),env.DB.prepare("SELECT * FROM expenses ORDER BY spent_on DESC LIMIT 100").all()]);return json({invoices:i.results,expenses:e.results});
  }
  return json({error:"Not found"},404);
 }catch(e){if(e instanceof Response)return e;console.error("CRM API failure",e);return json({error:"Server error. Check Cloudflare logs."},500);}
}
