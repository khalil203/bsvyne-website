(() => {
  "use strict";
  const app = document.getElementById("app");
  const cfg = window.BSVYNE_CRM_CONFIG || {};
  const SESSION_KEY = "bsvyne_crm_session";
  const state = { session: null, user: null, role: "", profile: null, section: "Overview", leads: [], clients: [], projects: [], tasks: [], invoices: [], expenses: [], query: "" };
  const $ = (s, root=document) => root.querySelector(s);
  const esc = (v="") => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = n => new Intl.NumberFormat("en-US",{style:"currency",currency:"THB",maximumFractionDigits:0}).format(Number(n)||0);
  const date = d => d ? new Date(d).toLocaleDateString() : "—";
  const roleLabel = r => ({owner:"Owner",admin:"Administrator",manager:"Manager",employee:"Employee",finance:"Finance"}[r] || r);
  const configReady = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||"") && /^sb_publishable_[A-Za-z0-9_=-]+$/.test(cfg.supabasePublishableKey||"");
  const base = () => (cfg.supabaseUrl||"").replace(/\/$/,"");
  const headers = (token=state.session?.access_token) => ({ apikey: cfg.supabasePublishableKey, Authorization: "Bearer "+(token||cfg.supabasePublishableKey), "Content-Type":"application/json" });
  const saveSession = s => { state.session=s; sessionStorage.setItem(SESSION_KEY,JSON.stringify(s)); };
  const clearSession = () => { state.session=null; state.user=null; state.role=""; sessionStorage.removeItem(SESSION_KEY); };
  async function auth(path, body) {
    const r=await fetch(base()+"/auth/v1/"+path,{method:"POST",headers:headers(null),body:JSON.stringify(body)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(data.msg||data.message||data.error_description||"Authentication failed.");
    return data;
  }
  async function api(path, options={}) {
    const r=await fetch(base()+"/rest/v1/"+path,{method:options.method||"GET",headers:{...headers(),Prefer:options.prefer||"return=representation"},body:options.body?JSON.stringify(options.body):undefined});
    const data=await r.json().catch(()=>null);
    if(!r.ok) throw new Error(data?.message||data?.hint||data?.details||"Database request failed ("+r.status+").");
    return data;
  }
  async function refreshIfNeeded() {
    if(!state.session?.refresh_token) return false;
    if((state.session.expires_at||0)*1000>Date.now()+60000) return true;
    const s=await auth("token?grant_type=refresh_token",{refresh_token:state.session.refresh_token});
    saveSession({...s,expires_at:Math.floor(Date.now()/1000)+(s.expires_in||3600)});
    return true;
  }
  function setupScreen() {
    app.innerHTML=`<section class="login-wrap"><div class="setup-card"><div class="brand-lockup"><img src="/assets/emblem-192.png" alt="BS VYNE"><div><strong>BS VYNE</strong><small>CRM / ERM · PRIVATE WORKSPACE</small></div></div><p class="eyebrow">INITIAL SETUP REQUIRED</p><h1>Connect your business database</h1><p class="subtle">The private application has been added to the website codebase. Before anyone can sign in, connect a dedicated Supabase project and apply the database schema.</p><div class="notice info">No existing Supabase project was identified as a BS VYNE database. This screen is intentionally locked until a dedicated project is configured.</div><ol class="subtle"><li>Create a dedicated Supabase project for BS VYNE.</li><li>Apply <code>supabase/schema.sql</code>.</li><li>Set the project URL and publishable key in <code>crm/config.js</code>.</li><li>Create the first owner account and assign its trusted app role.</li></ol><p class="footnote">Never paste a service-role or secret key into this website.</p></div></section>`;
  }
  function loginScreen(message="") {
    app.innerHTML=`<section class="login-wrap"><form class="login-card" id="login-form"><div class="brand-lockup"><img src="/assets/emblem-192.png" alt="BS VYNE"><div><strong>BS VYNE</strong><small>CRM / ERM · PRIVATE WORKSPACE</small></div></div><p class="eyebrow">AUTHORIZED ACCESS ONLY</p><h1>Welcome back.</h1><p class="subtle">Sign in to manage clients, projects, operations and business performance.</p>${message?`<div class="notice">${esc(message)}</div>`:""}<div class="field"><label for="email">Business email</label><input id="email" name="email" type="email" autocomplete="username" required placeholder="name@company.com"></div><div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required placeholder="Your password"></div><button class="btn block" type="submit">Sign in securely</button><p class="footnote">Access is invitation-only. Public registration is disabled.</p></form></section>`;
    $("#login-form").addEventListener("submit", async e => {
      e.preventDefault(); const btn=e.currentTarget.querySelector("button"); btn.disabled=true; btn.textContent="Signing in…";
      try { const fd=new FormData(e.currentTarget); const s=await auth("token?grant_type=password",{email:fd.get("email"),password:fd.get("password")}); saveSession({...s,expires_at:Math.floor(Date.now()/1000)+(s.expires_in||3600)}); await bootstrap(); }
      catch(err){loginScreen(err.message);} finally {if(btn.isConnected){btn.disabled=false;btn.textContent="Sign in securely";}}
    });
  }
  const navItems = [
    ["Overview","◈","OVERVIEW"],["Leads","◎","CUSTOMERS"],["Clients","♙","CUSTOMERS"],["Projects","▣","DELIVERY"],["Tasks","✓","DELIVERY"],["Finance","＄","BUSINESS"],["Team","♧","BUSINESS"],["Support","✉","BUSINESS"],["Reports","▥","BUSINESS"],["Settings","⚙","SYSTEM"]
  ];
  function shell() {
    const name=state.profile?.full_name||state.user?.email||"Team member";
    app.innerHTML=`<div class="layout"><aside class="sidebar" id="sidebar"><div class="side-brand"><img src="/assets/emblem-192.png" alt=""><div><b>BS VYNE</b><small>CRM / ERM</small></div></div><nav class="nav" id="nav"></nav><div class="side-bottom"><div class="user-mini">${esc(name)}<small>${esc(roleLabel(state.role))} · ${esc(state.user?.email||"")}</small></div><button class="btn ghost block" id="signout" style="margin-top:13px">Sign out</button></div></aside><main class="main"><header class="topbar"><div style="display:flex;gap:12px;align-items:flex-start"><button class="btn secondary mobile-menu" id="menu" aria-label="Open navigation">☰</button><div><h1 id="page-title">Overview</h1><p id="page-subtitle">Your business at a glance.</p></div></div><div class="top-actions"><button class="btn secondary" id="refresh">↻ Refresh</button><button class="btn" id="primary-action">＋ New lead</button></div></header><section id="view"></section><p class="footnote">BS VYNE CRM / ERM · Private business workspace · All times shown in your device timezone.</p></main></div>`;
    const groups=[...new Set(navItems.map(x=>x[2]))]; let html="";
    groups.forEach(g=>{html+=`<div class="nav-label">${g}</div>`;navItems.filter(x=>x[2]===g).forEach(x=>{if(x[0]==="Finance"&& !["owner","admin","finance"].includes(state.role))return;if(x[0]==="Team"&& !["owner","admin","manager"].includes(state.role))return;html+=`<button data-section="${x[0]}" class="${state.section===x[0]?"active":""}"><span class="ico">${x[1]}</span>${x[0]}</button>`;});});
    $("#nav").innerHTML=html;
    $("#nav").addEventListener("click",e=>{const b=e.target.closest("[data-section]");if(b)showSection(b.dataset.section);});
    $("#signout").addEventListener("click",signout); $("#refresh").addEventListener("click",loadData); $("#menu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
    $("#primary-action").addEventListener("click",()=>state.section==="Clients"?openClientModal():openLeadModal());
    render();
  }
  async function bootstrap() {
    try {
      await refreshIfNeeded();
      if(!state.session?.access_token) return loginScreen();
      const r=await fetch(base()+"/auth/v1/user",{headers:headers()}); const user=await r.json(); if(!r.ok) throw new Error("Your session has expired. Please sign in again.");
      state.user=user; state.role=user.app_metadata?.role||"";
      if(!["owner","admin","manager","employee","finance"].includes(state.role)) throw new Error("Your account does not have an authorized BS VYNE team role. Ask the owner to grant access.");
      const rows=await api("profiles?select=full_name,role,active&id=eq."+encodeURIComponent(user.id));
      state.profile=rows?.[0]||{full_name:user.user_metadata?.full_name||user.email,role:state.role,active:true};
      if(state.profile.active===false) throw new Error("This team account is inactive. Contact the owner.");
      shell(); await loadData();
    } catch(err){clearSession();loginScreen(err.message);}
  }
  async function loadData() {
    if(!state.session) return;
    const view=$("#view"); if(view) view.innerHTML='<div class="panel empty">Loading business data…</div>';
    try {
      const [leads,clients,projects,tasks]=await Promise.all([
        api("leads?select=id,full_name,company_name,email,service_interest,status,estimated_value,created_at,assigned_to&order=created_at.desc&limit=100"),
        api("clients?select=id,company_name,contact_name,email,status,created_at&order=created_at.desc&limit=100"),
        api("projects?select=id,name,status,budget,due_date,client_id&order=created_at.desc&limit=100"),
        api("tasks?select=id,title,status,priority,due_date,assigned_to&order=created_at.desc&limit=100")
      ]);
      state.leads=leads||[];state.clients=clients||[];state.projects=projects||[];state.tasks=tasks||[];
      if(["owner","admin","finance"].includes(state.role)){
        const [invoices,expenses]=await Promise.all([api("invoices?select=id,total,status,due_date&order=created_at.desc&limit=100"),api("expenses?select=id,amount,category,spent_on&order=spent_on.desc&limit=100")]);
        state.invoices=invoices||[];state.expenses=expenses||[];
      }
      render();
    } catch(err){ if(view) view.innerHTML=`<div class="notice">${esc(err.message)}<br>Check that the BS VYNE schema has been applied and your team role is configured.</div>`; }
  }
  function showSection(s){state.section=s;$("#nav").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.section===s));$("#sidebar").classList.remove("open");$("#primary-action").classList.toggle("hidden",!["Leads","Clients"].includes(s));$("#primary-action").textContent=s==="Clients"?"＋ New client":"＋ New lead";render();}
  function metric(label,value,hint){return `<article class="metric"><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></article>`;}
  function pill(s){return `<span class="pill ${esc(String(s||"").toLowerCase())}">${esc(String(s||"—").replaceAll("_"," "))}</span>`;}
  function table(headers,rows,empty){return `<div class="panel"><div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows||""}</tbody></table>${rows?"":`<div class="empty">${empty||"No records yet."}</div>`}</div></div>`;}
  function leadRows(){const q=state.query.toLowerCase();return state.leads.filter(x=>[x.full_name,x.company_name,x.email,x.service_interest,x.status].join(" ").toLowerCase().includes(q)).map(x=>`<tr><td><b>${esc(x.full_name)}</b><br><span class="subtle">${esc(x.company_name||"Individual")}</span></td><td>${esc(x.service_interest||"—")}</td><td>${pill(x.status)}</td><td>${money(x.estimated_value)}</td><td>${date(x.created_at)}</td></tr>`).join("");}
  function clientRows(){const q=state.query.toLowerCase();return state.clients.filter(x=>[x.company_name,x.contact_name,x.email,x.status].join(" ").toLowerCase().includes(q)).map(x=>`<tr><td><b>${esc(x.company_name)}</b></td><td>${esc(x.contact_name||"—")}</td><td>${esc(x.email||"—")}</td><td>${pill(x.status)}</td><td>${date(x.created_at)}</td></tr>`).join("");}
  function render() {
    if(!$("#view")) return;
    const title=state.section; $("#page-title").textContent=title; $("#page-subtitle").textContent=({Overview:"Your business at a glance.",Leads:"Track enquiries, opportunities and your sales pipeline.",Clients:"Manage client relationships and account details.",Projects:"Plan delivery and track active client work.",Tasks:"Keep ownership, priorities and deadlines visible.",Finance:"Monitor invoices, expenses and cash flow.",Team:"Manage people, responsibilities and access.",Support:"Track client requests and service issues.",Reports:"Review business performance and trends.",Settings:"Configure your business workspace."})[title]||"BS VYNE business operations";
    $("#primary-action").classList.toggle("hidden",!["Leads","Clients"].includes(title));
    if(title==="Overview"){
      const won=state.leads.filter(x=>x.status==="won").length, open=state.leads.filter(x=>!["won","lost"].includes(x.status)).length, active=state.projects.filter(x=>["active","in_progress"].includes(x.status)).length;
      const revenue=state.invoices.filter(x=>x.status==="paid").reduce((a,x)=>a+Number(x.total||0),0);
      $("#view").innerHTML=`<div class="grid">${metric("TOTAL LEADS",state.leads.length,"All recorded opportunities")}${metric("OPEN OPPORTUNITIES",open,"Leads not yet closed")}${metric("ACTIVE CLIENTS",state.clients.filter(x=>x.status==="active").length,"Current client accounts")}${metric("ACTIVE PROJECTS",active,"Projects in delivery")}</div><div class="section-head"><h2>Recent leads</h2><span>${state.leads.length} records</span></div>${table(["Lead / Company","Service","Status","Est. value","Created"],leadRows().split("</tr>").slice(0,6).join("</tr>"),"Your first leads will appear here.")}<div class="section-head"><h2>Business snapshot</h2><span>Live from your database</span></div><div class="grid">${metric("WON LEADS",won,"Closed successfully")}${metric("PAID INVOICES",money(revenue),"Recorded paid revenue")}${metric("OPEN TASKS",state.tasks.filter(x=>!["completed","cancelled"].includes(x.status)).length,"Tasks requiring attention")}${metric("TOTAL CLIENTS",state.clients.length,"Client directory")}</div>`;
    } else if(title==="Leads"||title==="Clients"){
      const isLead=title==="Leads"; $("#view").innerHTML=`<div class="toolbar"><input class="search" id="record-search" placeholder="Search ${isLead?"leads":"clients"}…" value="${esc(state.query)}"><span class="subtle">${isLead?state.leads.length:state.clients.length} records</span></div>${isLead?table(["Lead / Company","Service","Status","Est. value","Created"],leadRows(),"No leads yet. Add your first opportunity."):table(["Company","Contact","Email","Status","Added"],clientRows(),"No clients yet. Add your first client.")}`;
      $("#record-search").addEventListener("input",e=>{state.query=e.target.value;render();const el=$("#record-search");el?.focus();el?.setSelectionRange(el.value.length,el.value.length);});
    } else if(title==="Projects") {
      $("#view").innerHTML=table(["Project","Status","Budget","Due date"],state.projects.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td>${pill(x.status)}</td><td>${money(x.budget)}</td><td>${date(x.due_date)}</td></tr>`).join(""),"Projects will appear here once created.");
    } else if(title==="Tasks") {
      $("#view").innerHTML=table(["Task","Priority","Status","Due date"],state.tasks.map(x=>`<tr><td><b>${esc(x.title)}</b></td><td>${pill(x.priority)}</td><td>${pill(x.status)}</td><td>${date(x.due_date)}</td></tr>`).join(""),"No tasks yet.");
    } else if(title==="Finance") {
      const inv=state.invoices.reduce((a,x)=>a+Number(x.total||0),0), paid=state.invoices.filter(x=>x.status==="paid").reduce((a,x)=>a+Number(x.total||0),0), costs=state.expenses.reduce((a,x)=>a+Number(x.amount||0),0);
      $("#view").innerHTML=`<div class="grid">${metric("INVOICED",money(inv),"Total issued invoices")}${metric("PAID",money(paid),"Received payments")}${metric("EXPENSES",money(costs),"Recorded business expenses")}${metric("NET RECORDED",money(paid-costs),"Paid revenue less expenses")}</div><div class="section-head"><h2>Recent invoices</h2></div>${table(["Invoice","Status","Total","Due"],state.invoices.map(x=>`<tr><td>${esc(x.invoice_number||"Invoice")}</td><td>${pill(x.status)}</td><td>${money(x.total)}</td><td>${date(x.due_date)}</td></tr>`).join(""),"No invoices yet.")}`;
    } else {
      const modules={Team:["People & access","Team profiles, roles, assignments, availability and onboarding.","Owner / Admin / Manager access"],Support:["Client support","Support tickets, issue ownership, response tracking and resolution history.","Ticket workflow foundation"],Reports:["Business intelligence","Sales conversion, client retention, project margins, cash flow and service performance.","Reporting foundation"],Settings:["Workspace settings","Business profile, service catalogue, pipeline stages, currencies and notifications.","Configuration foundation"]};
      const m=modules[title];$("#view").innerHTML=`<div class="module-grid"><article class="module-card"><div class="symbol">◈</div><h3>${m[0]}</h3><p>${m[1]}</p><div class="state">${m[2]}</div></article><article class="module-card"><div class="symbol">🔒</div><h3>Access controlled</h3><p>Data access is enforced by Supabase authentication and row-level security, not by hiding this page.</p><div class="state">PRIVATE WORKSPACE</div></article></div>`;
    }
  }
  function modal(title,body,onSubmit) {
    const wrap=document.createElement("div");wrap.className="modal-backdrop";wrap.innerHTML=`<form class="modal" id="record-form"><div class="modal-head"><h2>${title}</h2><button type="button" class="btn ghost" id="close-modal">✕</button></div>${body}<div class="modal-actions"><button type="button" class="btn secondary" id="cancel-modal">Cancel</button><button class="btn" type="submit">Save record</button></div></form>`;app.appendChild(wrap);const close=()=>wrap.remove();$("#close-modal",wrap).onclick=close;$("#cancel-modal",wrap).onclick=close;wrap.addEventListener("click",e=>{if(e.target===wrap)close();});$("#record-form",wrap).addEventListener("submit",async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('[type="submit"]');btn.disabled=true;try{await onSubmit(new FormData(e.currentTarget));close();await loadData();}catch(err){let n=$(".notice",wrap);if(!n){n=document.createElement("div");n.className="notice";e.currentTarget.prepend(n);}n.textContent=err.message;btn.disabled=false;}});}
  function openLeadModal(){modal("Create new lead",`<div class="form-grid"><div class="field"><label>Contact name *</label><input name="full_name" required maxlength="140"></div><div class="field"><label>Company</label><input name="company_name" maxlength="160"></div><div class="field"><label>Email</label><input name="email" type="email"></div><div class="field"><label>Phone</label><input name="phone" type="tel"></div><div class="field"><label>Service interest</label><select name="service_interest"><option>Social Media Management</option><option>Facebook Ads & Marketing</option><option>Content Creation</option><option>Branding & Design</option><option>IT Solutions & Support</option><option>Business Consulting</option><option>Other</option></select></div><div class="field"><label>Lead source</label><select name="source"><option>Website</option><option>Facebook</option><option>Instagram</option><option>TikTok</option><option>Referral</option><option>WhatsApp</option><option>Other</option></select></div><div class="field"><label>Estimated value (THB)</label><input name="estimated_value" type="number" min="0" step="0.01" value="0"></div><div class="field"><label>Status</label><select name="status"><option value="new">New</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option><option value="proposal">Proposal</option><option value="won">Won</option><option value="lost">Lost</option></select></div><div class="field wide"><label>Notes</label><textarea name="notes" rows="3"></textarea></div></div>`,async f=>{await api("leads",{method:"POST",body:{full_name:f.get("full_name"),company_name:f.get("company_name"),email:f.get("email"),phone:f.get("phone"),service_interest:f.get("service_interest"),source:f.get("source"),estimated_value:Number(f.get("estimated_value")||0),status:f.get("status"),notes:f.get("notes"),created_by:state.user.id,assigned_to:state.user.id}});});}
  function openClientModal(){modal("Add client",`<div class="form-grid"><div class="field"><label>Company name *</label><input name="company_name" required maxlength="160"></div><div class="field"><label>Contact person</label><input name="contact_name" maxlength="140"></div><div class="field"><label>Email</label><input name="email" type="email"></div><div class="field"><label>Phone</label><input name="phone" type="tel"></div><div class="field"><label>Website</label><input name="website" type="url" placeholder="https://"></div><div class="field"><label>Industry</label><input name="industry"></div><div class="field"><label>Status</label><select name="status"><option value="active">Active</option><option value="prospect">Prospect</option><option value="inactive">Inactive</option></select></div><div class="field wide"><label>Notes</label><textarea name="notes" rows="3"></textarea></div></div>`,async f=>{await api("clients",{method:"POST",body:{company_name:f.get("company_name"),contact_name:f.get("contact_name"),email:f.get("email"),phone:f.get("phone"),website:f.get("website"),industry:f.get("industry"),status:f.get("status"),notes:f.get("notes"),created_by:state.user.id,owner_id:state.user.id}});});}
  async function signout(){try{await fetch(base()+"/auth/v1/logout",{method:"POST",headers:headers()});}catch(_){}clearSession();loginScreen();}
  async function start(){
    if(!configReady()){setupScreen();return;}
    try{const raw=sessionStorage.getItem(SESSION_KEY);if(raw){state.session=JSON.parse(raw);await bootstrap();}else loginScreen();}
    catch(_){clearSession();loginScreen();}
  }
  start();
})();