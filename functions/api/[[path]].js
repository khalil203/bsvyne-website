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
  if(!["GET","POST","PATCH"].includes(request.method))return json({error:"Method not allowed"},405);
  if(request.method!=="GET"&&request.headers.get("origin")!==u.origin)return json({error:"Origin rejected"},403);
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

  if(request.method==="GET"&&["projects","tasks","support","campaigns","proposals","documents","reports"].includes(route)){
   const broad=["owner","admin","manager"].includes(user.role);
   if(route==="projects"){
    const q=broad?env.DB.prepare("SELECT * FROM projects ORDER BY created_at DESC LIMIT 200"):env.DB.prepare("SELECT * FROM projects WHERE owner_id=? OR created_by=? ORDER BY created_at DESC LIMIT 200").bind(user.id,user.id);
    return json({projects:(await q.all()).results});
   }
   if(route==="tasks"){
    const q=broad?env.DB.prepare("SELECT * FROM tasks ORDER BY created_at DESC LIMIT 300"):env.DB.prepare("SELECT * FROM tasks WHERE assigned_to=? OR created_by=? ORDER BY created_at DESC LIMIT 300").bind(user.id,user.id);
    return json({tasks:(await q.all()).results});
   }
   if(route==="support"){
    const q=broad?env.DB.prepare("SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 200"):env.DB.prepare("SELECT * FROM support_tickets WHERE assigned_to=? OR created_by=? ORDER BY created_at DESC LIMIT 200").bind(user.id,user.id);
    return json({tickets:(await q.all()).results});
   }
   if(route==="campaigns"){
    const q=broad?env.DB.prepare("SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 200"):env.DB.prepare("SELECT * FROM campaigns WHERE created_by=? ORDER BY created_at DESC LIMIT 200").bind(user.id);
    return json({campaigns:(await q.all()).results});
   }
   if(route==="proposals"){
    const q=broad?env.DB.prepare("SELECT * FROM proposals ORDER BY created_at DESC LIMIT 200"):env.DB.prepare("SELECT * FROM proposals WHERE created_by=? ORDER BY created_at DESC LIMIT 200").bind(user.id);
    return json({proposals:(await q.all()).results});
   }
   if(route==="documents"){
    const rows=broad?await env.DB.prepare("SELECT id,title,category,client_id,project_id,file_url,mime_type,notes,created_by,created_at FROM documents ORDER BY created_at DESC LIMIT 200").all():await env.DB.prepare("SELECT id,title,category,client_id,project_id,file_url,mime_type,notes,created_by,created_at FROM documents WHERE created_by=? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();
    return json({documents:rows.results});
   }
   if(route==="reports"){
    if(!["owner","admin","finance","manager"].includes(user.role))return json({error:"Report access required"},403);
    const [leads,clients,projects,tasks,invoices,expenses]=await Promise.all([
     env.DB.prepare("SELECT status,COUNT(*) AS count,COALESCE(SUM(estimated_value),0) AS value FROM leads GROUP BY status").all(),
     env.DB.prepare("SELECT status,COUNT(*) AS count FROM clients GROUP BY status").all(),
     env.DB.prepare("SELECT status,COUNT(*) AS count FROM projects GROUP BY status").all(),
     env.DB.prepare("SELECT status,COUNT(*) AS count FROM tasks GROUP BY status").all(),
     env.DB.prepare("SELECT status,COUNT(*) AS count,COALESCE(SUM(total),0) AS total FROM invoices GROUP BY status").all(),
     ["owner","admin","finance"].includes(user.role)?env.DB.prepare("SELECT category,COUNT(*) AS count,COALESCE(SUM(amount),0) AS total FROM expenses GROUP BY category").all():Promise.resolve({results:[]})
    ]);
    return json({leads:leads.results,clients:clients.results,projects:projects.results,tasks:tasks.results,invoices:invoices.results,expenses:expenses.results});
   }
  }
  if(request.method==="POST"&&["projects","tasks","invoices","expenses","support","campaigns","proposals","documents"].includes(route)){
   const roles={
    projects:["owner","admin","manager"],tasks:["owner","admin","manager","employee"],
    invoices:["owner","admin","finance"],expenses:["owner","admin","finance"],
    support:["owner","admin","manager","employee"],campaigns:["owner","admin","manager"],
    proposals:["owner","admin","manager"],documents:["owner","admin","manager","employee"]
   };
   if(!roles[route].includes(user.role))return json({error:"Your role cannot create this record"},403);
   let x;try{x=await request.json()}catch{return json({error:"Invalid JSON"},400)}
   const id=crypto.randomUUID();
   if(route==="projects"){
    const name=String(x.name||"").trim();if(!name||name.length>180)return json({error:"Project name is required"},400);
    await env.DB.prepare("INSERT INTO projects(id,name,client_id,description,status,budget,start_date,due_date,owner_id,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id,name,x.client_id||null,String(x.description||"").slice(0,4000),["planning","active","in_progress","on_hold","completed","cancelled"].includes(x.status)?x.status:"planning",Math.max(0,Number(x.budget)||0),x.start_date||null,x.due_date||null,x.owner_id||user.id,user.id).run();
   }else if(route==="tasks"){
    const title=String(x.title||"").trim();if(!title||title.length>180)return json({error:"Task title is required"},400);
    await env.DB.prepare("INSERT INTO tasks(id,project_id,title,description,status,priority,due_date,assigned_to,created_by) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,x.project_id||null,title,String(x.description||"").slice(0,4000),["todo","in_progress","review","completed","cancelled"].includes(x.status)?x.status:"todo",["low","normal","high","urgent"].includes(x.priority)?x.priority:"normal",x.due_date||null,x.assigned_to||user.id,user.id).run();
   }else if(route==="invoices"){
    if(!x.invoice_number||!String(x.invoice_number).trim())return json({error:"Invoice number is required"},400);
    await env.DB.prepare("INSERT INTO invoices(id,client_id,project_id,invoice_number,status,currency,subtotal,tax,total,issued_at,due_date,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,x.client_id||null,x.project_id||null,String(x.invoice_number).slice(0,60),["draft","sent","paid","overdue","void"].includes(x.status)?x.status:"draft","THB",Math.max(0,Number(x.subtotal)||0),Math.max(0,Number(x.tax)||0),Math.max(0,Number(x.total)||0),x.issued_at||null,x.due_date||null,String(x.notes||"").slice(0,3000),user.id).run();
   }else if(route==="expenses"){
    const category=String(x.category||"").trim(),description=String(x.description||"").trim(),amount=Number(x.amount);
    if(!category||!description||!Number.isFinite(amount)||amount<0)return json({error:"Category, description and a valid amount are required"},400);
    await env.DB.prepare("INSERT INTO expenses(id,category,description,vendor,amount,currency,spent_on,receipt_path,created_by) VALUES(?,?,?,?,?,'THB',?,?,?)").bind(id,category.slice(0,100),description.slice(0,300),String(x.vendor||"").slice(0,160),amount,x.spent_on||new Date().toISOString().slice(0,10),String(x.receipt_path||"").slice(0,500),user.id).run();
   }else if(route==="support"){
    const subject=String(x.subject||"").trim();if(!subject||subject.length>180)return json({error:"Ticket subject is required"},400);
    await env.DB.prepare("INSERT INTO support_tickets(id,client_id,subject,description,status,priority,assigned_to,created_by) VALUES(?,?,?,?,?,?,?,?)").bind(id,x.client_id||null,subject,String(x.description||"").slice(0,4000),["open","in_progress","waiting","resolved","closed"].includes(x.status)?x.status:"open",["low","normal","high","urgent"].includes(x.priority)?x.priority:"normal",x.assigned_to||user.id,user.id).run();
   }else if(route==="campaigns"){
    const name=String(x.name||"").trim();if(!name||name.length>180)return json({error:"Campaign name is required"},400);
    await env.DB.prepare("INSERT INTO campaigns(id,name,client_id,platform,objective,status,budget,start_date,end_date,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,name,x.client_id||null,String(x.platform||"Other").slice(0,60),String(x.objective||"").slice(0,180),["planned","active","paused","completed","cancelled"].includes(x.status)?x.status:"planned",Math.max(0,Number(x.budget)||0),x.start_date||null,x.end_date||null,String(x.notes||"").slice(0,3000),user.id).run();
   }else if(route==="proposals"){
    const title=String(x.title||"").trim(),number=String(x.quote_number||"").trim();if(!title||!number)return json({error:"Proposal title and quote number are required"},400);
    await env.DB.prepare("INSERT INTO proposals(id,quote_number,client_id,project_id,title,status,currency,subtotal,tax,total,valid_until,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,number.slice(0,60),x.client_id||null,x.project_id||null,title.slice(0,180),["draft","sent","accepted","rejected","expired"].includes(x.status)?x.status:"draft","THB",Math.max(0,Number(x.subtotal)||0),Math.max(0,Number(x.tax)||0),Math.max(0,Number(x.total)||0),x.valid_until||null,String(x.notes||"").slice(0,3000),user.id).run();
   }else{
    const title=String(x.title||"").trim(),url=String(x.file_url||"").trim();if(!title||!url)return json({error:"Document title and secure file URL are required"},400);
    let parsed;try{parsed=new URL(url)}catch{return json({error:"Invalid document URL"},400)}
    if(parsed.protocol!=="https:")return json({error:"Only HTTPS document links are accepted"},400);
    await env.DB.prepare("INSERT INTO documents(id,title,category,client_id,project_id,file_url,mime_type,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,title.slice(0,180),String(x.category||"general").slice(0,80),x.client_id||null,x.project_id||null,url.slice(0,1000),String(x.mime_type||"").slice(0,120),String(x.notes||"").slice(0,2000),user.id).run();
   }
   return json({id},201);
  }
  if(request.method==="PATCH"){
   const match=route.match(/^(projects|tasks|support|campaigns|proposals|invoices|leads|clients)\/([a-zA-Z0-9-]+)$/);
   if(!match)return json({error:"Not found"},404);
   const tableName=match[1],recordId=match[2];
   const access={
    projects:["owner","admin","manager"],tasks:["owner","admin","manager","employee"],support:["owner","admin","manager","employee"],
    campaigns:["owner","admin","manager"],proposals:["owner","admin","manager"],invoices:["owner","admin","finance"],
    leads:["owner","admin","manager","employee"],clients:["owner","admin","manager","employee"]
   };
   if(!access[tableName].includes(user.role))return json({error:"Your role cannot update this record"},403);
   let x;try{x=await request.json()}catch{return json({error:"Invalid JSON"},400)}
   const allowed={
    projects:["name","client_id","description","status","budget","start_date","due_date","owner_id"],
    tasks:["project_id","title","description","status","priority","due_date","assigned_to"],
    support:["client_id","subject","description","status","priority","assigned_to"],
    campaigns:["name","client_id","platform","objective","status","budget","start_date","end_date","notes"],
    proposals:["quote_number","client_id","project_id","title","status","subtotal","tax","total","valid_until","notes"],
    invoices:["client_id","project_id","status","subtotal","tax","total","due_date","issued_at","paid_at","notes"],
    leads:["full_name","company_name","email","phone","service_interest","source","status","estimated_value","notes","assigned_to"],
    clients:["company_name","contact_name","email","phone","website","industry","status","notes","owner_id"]
   };
   const entries=Object.entries(x).filter(([k])=>allowed[tableName].includes(k));
   if(!entries.length)return json({error:"No editable fields supplied"},400);
   const sets=entries.map(([k])=>k+"=?").join(",");
   const values=entries.map(([k,v])=>["budget","subtotal","tax","total","estimated_value"].includes(k)?Math.max(0,Number(v)||0):(v===null?null:String(v).slice(0,4000)));
   const actualTable=tableName==="support"?"support_tickets":tableName;
   let where="id=?";const scope=[];
   if(user.role==="employee"&&["tasks","support","leads","clients"].includes(tableName)){
    if(tableName==="clients")where+=" AND (owner_id=? OR created_by=?)";
    else if(tableName==="leads")where+=" AND (assigned_to=? OR created_by=?)";
    else where+=" AND (assigned_to=? OR created_by=?)";
    scope.push(user.id,user.id);
   }
   const result=await env.DB.prepare("UPDATE "+actualTable+" SET "+sets+",updated_at=CURRENT_TIMESTAMP WHERE "+where).bind(...values,recordId,...scope).run();
   if(!result.meta?.changes)return json({error:"Record not found or not assigned to you"},404);
   return json({updated:true,id:recordId});
  }
  return json({error:"Not found"},404);
 }catch(e){if(e instanceof Response)return e;console.error("CRM API failure",e);return json({error:"Server error. Check Cloudflare logs."},500);}
}
