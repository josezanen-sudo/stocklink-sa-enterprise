import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowRight, Boxes, Building2, CheckCircle2, ClipboardList, FileText, LayoutDashboard, LogOut, Package, Search, ShieldCheck, ShoppingCart, Truck, Users, RefreshCw } from "lucide-react";

const zar = n => new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR"}).format(Number(n||0));
const initialAuth = { email:"", password:"", full_name:"", phone:"", business_name:"", company_registration:"", account_type:"buyer" };

export default function App(){
  const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[authMode,setAuthMode]=useState("login"),[auth,setAuth]=useState(initialAuth),[authBusy,setAuthBusy]=useState(false),[authError,setAuthError]=useState(""),[notice,setNotice]=useState("");
  const [tab,setTab]=useState("home"),[query,setQuery]=useState(""),[products,setProducts]=useState([]),[orders,setOrders]=useState([]),[quotes,setQuotes]=useState([]),[profiles,setProfiles]=useState([]),[loading,setLoading]=useState(false);
  const [showQuote,setShowQuote]=useState(false),[showProduct,setShowProduct]=useState(false);
  const [productImage,setProductImage]=useState(null),[docFile,setDocFile]=useState(null),[supplierDocs,setSupplierDocs]=useState([]),[auditLogs,setAuditLogs]=useState([]),[paymentRecords,setPaymentRecords]=useState([]);
  const [adminRole,setAdminRole]=useState("user"),[managedAccounts,setManagedAccounts]=useState([]),[invite,setInvite]=useState({email:"",full_name:"",account_type:"buyer"}),[locations,setLocations]=useState([]),[sharing,setSharing]=useState(false);
  const [quote,setQuote]=useState({product_id:"",product_name:"",quantity:"1",supplier_id:"",message:""});
  const [product,setProduct]=useState({name:"",category:"General",description:"",unit:"unit",price:"",stock_quantity:"0"});
  const role=adminRole==="super_admin"?"Super Admin":adminRole==="admin"||adminRole==="staff"?"Admin":profile?.account_type==="supplier"?"Supplier":"Buyer";

  const loadProfile=useCallback(async user=>{
    if(!user){setProfile(null);return;}
    const {data,error}=await supabase.from("profiles").select("*").eq("id",user.id).maybeSingle();
    if(error){setAuthError(error.message);return;}
    setProfile(data);
    const {data:roleData}=await supabase.rpc("get_my_admin_role");
    setAdminRole(roleData||"user");
  },[]);

  useEffect(()=>{
    let alive=true;
    supabase.auth.getSession().then(async ({data})=>{
      if(!alive)return;
      setSession(data.session);
      if(data.session) await loadProfile(data.session.user);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
      setSession(next);
      if(next) setTimeout(()=>loadProfile(next.user),0); else {setProfile(null);setProducts([]);setOrders([]);setQuotes([]);}
    });
    return ()=>{alive=false;subscription.unsubscribe();};
  },[loadProfile]);

  const notify=message=>{setNotice(message);window.setTimeout(()=>setNotice(""),4000);};
  const loadWorkspace=useCallback(async()=>{
    if(!session||!profile)return;
    setLoading(true);
    const [p,o,q]=await Promise.all([
      supabase.from("products").select("*").order("created_at",{ascending:false}),
      supabase.from("orders").select("*").order("created_at",{ascending:false}),
      supabase.from("quote_requests").select("*").order("created_at",{ascending:false})
    ]);
    if(p.error)setAuthError(p.error.message);else setProducts(p.data||[]);
    if(o.error)setAuthError(o.error.message);else setOrders(o.data||[]);
    if(q.error)setAuthError(q.error.message);else setQuotes(q.data||[]);
    if(adminRole!=="user"||profile.is_admin){
      const [a,l,pay]=await Promise.all([
        supabase.from("profiles").select("*").order("created_at",{ascending:false}),
        supabase.from("admin_audit_logs").select("*").order("created_at",{ascending:false}).limit(100),
        supabase.from("payment_transactions").select("*").order("created_at",{ascending:false}).limit(100)
      ]);
      if(!a.error)setProfiles(a.data||[]);
      if(!l.error)setAuditLogs(l.data||[]);
      if(!pay.error)setPaymentRecords(pay.data||[]);
      if(adminRole==="super_admin"){
        const {data:acct,error:acctError}=await supabase.functions.invoke("admin-account-management",{body:{action:"list"}});
        if(!acctError&&acct?.accounts)setManagedAccounts(acct.accounts);
      }
    }
    if(tab==="map"){
      const {data:loc,error:locError}=await supabase.from("business_map_locations").select("*").order("updated_at",{ascending:false});
      if(!locError)setLocations(loc||[]);
    }
    setLoading(false);
  },[session,profile,adminRole,tab]);
  useEffect(()=>{loadWorkspace();},[loadWorkspace]);

  async function submitAuth(e){
    e.preventDefault();setAuthBusy(true);setAuthError("");
    try{
      if(authMode==="signup"){
        const {data,error}=await supabase.auth.signUp({email:auth.email,password:auth.password,options:{emailRedirectTo:window.location.origin,data:{full_name:auth.full_name,phone:auth.phone,business_name:auth.business_name,company_registration:auth.company_registration,account_type:auth.account_type}}});
        if(error)throw error;
        if(data.session){await loadProfile(data.user);notify("Account created. Welcome to StockLink SA.");}
        else notify("Account created. Check your email to confirm your address, then sign in.");
      }else{
        const {error}=await supabase.auth.signInWithPassword({email:auth.email,password:auth.password});
        if(error)throw error;
      }
    }catch(err){setAuthError(err.message||"Unable to authenticate.");}
    finally{setAuthBusy(false);}
  }
  async function resetPassword(){
    if(!auth.email){setAuthError("Enter your email address first.");return;}
    const {error}=await supabase.auth.resetPasswordForEmail(auth.email,{redirectTo:window.location.origin});
    if(error)setAuthError(error.message);else notify("Password reset link sent. Check your email.");
  }
  async function signOut(){await supabase.auth.signOut();setTab("home");}
  async function saveProduct(e){
    e.preventDefault();setAuthError("");
    let image_url=null;
    if(productImage){
      if(productImage.size>5*1024*1024){setAuthError("Product images must be 5 MB or smaller.");return;}
      const ext=productImage.name.split(".").pop().toLowerCase();
      const path=`${session.user.id}/${crypto.randomUUID()}.${ext}`;
      const up=await supabase.storage.from("product-images").upload(path,productImage,{contentType:productImage.type,upsert:false});
      if(up.error){setAuthError(up.error.message);return;}
      image_url=supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    const {error}=await supabase.from("products").insert({...product,image_url,supplier_id:session.user.id,price:Number(product.price),stock_quantity:Number(product.stock_quantity),is_published:profile.supplier_status==="approved"});
    if(error){setAuthError(error.message);return;}
    setShowProduct(false);setProductImage(null);setProduct({name:"",category:"General",description:"",unit:"unit",price:"",stock_quantity:"0"});notify(profile.supplier_status==="approved"?"Product saved to your catalogue.":"Product saved as a draft. It can be published after supplier approval.");loadWorkspace();
  }
  async function uploadSupplierDocument(e){
    e.preventDefault();if(!docFile)return;setAuthError("");
    if(docFile.size>10*1024*1024){setAuthError("Documents must be 10 MB or smaller.");return;}
    const safeName=docFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=`${session.user.id}/${Date.now()}_${safeName}`;
    const {error}=await supabase.storage.from("supplier-documents").upload(path,docFile,{contentType:docFile.type,upsert:false});
    if(error){setAuthError(error.message);return;}
    setDocFile(null);await loadSupplierDocuments();notify("Verification document uploaded securely.");
  }
  async function loadSupplierDocuments(){
    const {data,error}=await supabase.storage.from("supplier-documents").list(session.user.id,{limit:100,sortBy:{column:"created_at",order:"desc"}});
    if(error){setAuthError(error.message);return;}setSupplierDocs(data||[]);
  }
  async function saveQuote(e){
    e.preventDefault();setAuthError("");
    const selected=products.find(p=>p.id===quote.product_id);
    const {error}=await supabase.from("quote_requests").insert({buyer_id:session.user.id,supplier_id:quote.supplier_id||selected?.supplier_id||null,product_id:quote.product_id||null,product_name:quote.product_name||selected?.name||"General quotation",quantity:Number(quote.quantity),message:quote.message});
    if(error){setAuthError(error.message);return;}
    setShowQuote(false);setQuote({product_id:"",product_name:"",quantity:"1",supplier_id:"",message:""});notify("Quotation request submitted.");loadWorkspace();
  }
  async function createOrder(p){
    const {error}=await supabase.from("orders").insert({buyer_id:session.user.id,supplier_id:p.supplier_id,product_id:p.id,product_name:p.name,quantity:1,unit_price:p.price});
    if(error){setAuthError(error.message);return;}
    notify("Order request sent to the supplier.");loadWorkspace();
  }
  async function updateSupplier(id,status){
    const {error}=await supabase.from("profiles").update({supplier_status:status}).eq("id",id);
    if(error){setAuthError(error.message);return;}
    notify("Supplier status updated.");loadWorkspace();
  }
  async function respondToQuote(q){
    const price=window.prompt("Enter your quotation price in ZAR");
    if(price===null||!Number.isFinite(Number(price))||Number(price)<=0)return;
    const response=window.prompt("Add a note for the buyer (optional)")||"";
    const {error}=await supabase.from("quote_requests").update({quoted_price:Number(price),supplier_response:response,status:"quoted"}).eq("id",q.id);
    if(error){setAuthError(error.message);return;}
    notify("Quotation sent to the buyer.");loadWorkspace();
  }
  async function updateOrder(id,status){
    const {error}=await supabase.from("orders").update({status}).eq("id",id);
    if(error){setAuthError(error.message);return;}
    notify("Order status updated.");loadWorkspace();
  }
  const found=useMemo(()=>products.filter(p=>(p.name+" "+p.category+" "+(p.description||"")).toLowerCase().includes(query.toLowerCase())),[products,query]);
  const menu=[["home","Overview",LayoutDashboard],["catalogue","Product catalogue",Package],["orders","Orders",ShoppingCart],["quotes","Quote requests",ClipboardList],...(role==="Supplier"?[["manage","My products",Boxes],["documents","Verification documents",FileText]]:[]),...(role==="Admin"||role==="Super Admin"?[["approvals","Supplier approvals",ShieldCheck],["users","Accounts",Users],["records","Payments & audit logs",ClipboardList]]:[]),["map","Nearby businesses",Building2]];

  if(!session)return <div className="auth-shell"><div className="auth-card"><div className="brand auth-brand"><b>S</b><span>StockLink <i>SA</i><small>WHOLESALE NETWORK</small></span></div><div className="eyebrow">SOUTH AFRICAN BUSINESS MARKETPLACE</div><h1>{authMode==="login"?"Welcome back":"Create your StockLink account"}</h1><p className="auth-intro">Connect with wholesale suppliers and manage business orders in one place.</p><form onSubmit={submitAuth}>
    {authMode==="signup"&&<><Field label="Full name"><input required value={auth.full_name} onChange={e=>setAuth({...auth,full_name:e.target.value})}/></Field><Field label="Account type"><select value={auth.account_type} onChange={e=>setAuth({...auth,account_type:e.target.value})}><option value="buyer">Buyer</option><option value="supplier">Supplier</option></select></Field><Field label="Business name"><input required value={auth.business_name} onChange={e=>setAuth({...auth,business_name:e.target.value})}/></Field><Field label="Phone number"><input value={auth.phone} onChange={e=>setAuth({...auth,phone:e.target.value})}/></Field>{auth.account_type==="supplier"&&<Field label="Company registration number"><input value={auth.company_registration} onChange={e=>setAuth({...auth,company_registration:e.target.value})}/></Field>}</>}
    <Field label="Email address"><input type="email" required autoComplete="email" value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})}/></Field><Field label="Password"><input type="password" required minLength="8" autoComplete={authMode==="login"?"current-password":"new-password"} value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})}/></Field>
    {authMode==="signup"&&<label className="legal-consent"><input type="checkbox" required/> <span>I agree to the <a href="/legal.html#terms" target="_blank" rel="noreferrer">Terms & Conditions</a> and acknowledge the <a href="/legal.html#privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.</span></label>}{authError&&<p className="error">{authError}</p>}{authMode==="login"&&<button type="button" className="text-action" onClick={resetPassword}>Forgot password?</button>}<button className="primary full" disabled={authBusy}>{authBusy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button>
  </form><p className="auth-switch">{authMode==="login"?"New to StockLink SA?":"Already registered?"} <button onClick={()=>{setAuthMode(authMode==="login"?"signup":"login");setAuthError("");}}> {authMode==="login"?"Create an account":"Sign in"}</button></p><small className="auth-foot">Supplier accounts require administrator approval before products can be published. <a href="/legal.html">Legal policies</a></small></div></div>;

  return <div className="layout"><aside className="sidebar"><div className="brand"><b>S</b><span>StockLink <i>SA</i><small>WHOLESALE NETWORK</small></span></div><p className="label">WORKSPACE</p>{menu.map(([id,name,Icon])=><button className={tab===id?"nav active":"nav"} key={id} onClick={()=>setTab(id)}><Icon size={18}/>{name}</button>)}<div className="side-bottom"><Truck/><b>KZN launch region</b><small>Connecting South African businesses with suppliers.</small></div></aside><main><header><div><span className="muted">StockLink SA / </span>{menu.find(m=>m[0]===tab)?.[1]||"Workspace"}</div><div className="header-account"><span>{profile?.business_name||profile?.full_name||session.user.email} · {role}</span><button onClick={signOut} title="Sign out"><LogOut size={16}/></button></div></header><div className="content">
    {authError&&<div className="error-banner">{authError}<button onClick={()=>setAuthError("")}>×</button></div>}
    {tab==="home"&&<><section className="hero"><div className="eyebrow">KZN LAUNCH • SOUTH AFRICA</div><h1>Wholesale trading,<br/><em>made simpler.</em></h1><p>Find trusted suppliers, compare products and manage business orders in one place.</p><button className="primary" onClick={()=>setTab("catalogue")}>Explore products <ArrowRight size={17}/></button>{role==="Buyer"&&<button className="secondary" onClick={()=>setShowQuote(true)}>Request a quotation</button>}<div className="hero-art"><Boxes size={76}/><span>BUY • SELL • GROW</span></div></section><div className="stats"><Stat icon={Building2} title="Launch region" value="Durban & KZN"/><Stat icon={Package} title="Live products" value={products.filter(p=>p.is_published).length}/><Stat icon={ShoppingCart} title="Your orders" value={orders.length}/><Stat icon={ClipboardList} title="Quote requests" value={quotes.length}/></div>{role==="Supplier"&&profile.supplier_status!=="approved"&&<div className="approval-banner"><ShieldCheck/><div><b>Supplier application: {profile.supplier_status||"pending"}</b><p>Your account is awaiting administrator approval. You can prepare draft products, but they will not appear in the public catalogue until approval.</p></div></div>}<h2>Everything your business needs</h2><div className="features"><Feature icon={Search} title="Discover suppliers" body="Browse products and suppliers serving KwaZulu-Natal."/><Feature icon={ClipboardList} title="Request quotations" body="Send requirements and compare supplier responses."/><Feature icon={ShieldCheck} title="Verified supplier access" body="Suppliers are reviewed by an administrator before publishing." /></div></>}
    {tab==="catalogue"&&<><Title title="Browse wholesale products" sub="Explore published products from approved suppliers."/><div className="toolbar"><div className="search"><Search/><input placeholder="Search products or categories…" value={query} onChange={e=>setQuery(e.target.value)}/></div>{role==="Buyer"&&<button className="primary" onClick={()=>setShowQuote(true)}>Request a quote</button>}</div><div className="products">{found.filter(p=>p.is_published||p.supplier_id===session.user.id||profile.is_admin).map(p=><article className="product" key={p.id}><div className="product-art">{p.image_url?<img src={p.image_url} alt={p.name} style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<Package size={42}/>}<small>{p.category}</small></div><div className="product-body"><small>{p.unit} · {p.stock_quantity} in stock</small><h3>{p.name}</h3><p className="product-description">{p.description}</p><div className="price-row"><b>{zar(p.price)}</b>{role==="Buyer"&&p.is_published&&<button onClick={()=>createOrder(p)}>Request order</button>}</div>{!p.is_published&&<small className="pending-tag">Draft · not public</small>}</div></article>)}</div>{!found.length&&<Empty title="No matching products" body="Try another product or category search."/>}</>}
    {tab==="orders"&&<><Title title="Orders" sub="Order requests and supplier fulfilment status."/><div className="panel">{orders.length?orders.map(o=><div className="row" key={o.id}><ShoppingCart/><div><b>{o.product_name}</b><small>{o.quantity} unit(s) · {new Date(o.created_at).toLocaleDateString("en-ZA")}</small></div><strong>{zar(o.total_amount)}</strong>{(role==="Supplier"&&o.supplier_id===session.user.id||profile.is_admin)?<select value={o.status} onChange={e=>updateOrder(o.id,e.target.value)}><option value="requested">Requested</option><option value="accepted">Accepted</option><option value="processing">Processing</option><option value="dispatched">Dispatched</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select>:<span>{o.status}</span>}</div>):<Empty title="No orders yet" body="Browse the catalogue to request your first order." action={()=>setTab("catalogue")}/>}</div></>}
    {tab==="quotes"&&<><Title title="Quotation requests" sub="Track buyer requests and supplier responses."/><div className="panel">{quotes.length?quotes.map(q=><div className="row" key={q.id}><ClipboardList/><div><b>{q.product_name}</b><small>Quantity: {q.quantity} · {q.message||"No extra details"}</small></div>{q.quoted_price&&<strong>{zar(q.quoted_price)}</strong>}<span>{q.status}</span>{role==="Supplier"&&q.supplier_id===session.user.id&&q.status==="open"&&<button className="mini-action" onClick={()=>respondToQuote(q)}>Send quote</button>}</div>):<Empty title="No quotation requests" body="Create a quote request when you need supplier pricing." action={()=>setShowQuote(true)}/>}</div>{role==="Buyer"&&<button className="primary" onClick={()=>setShowQuote(true)}>New quotation request</button>}</>}
    {tab==="manage"&&<><Title title="Manage your products" sub="Create draft products and publish after approval."/><button className="primary" onClick={()=>setShowProduct(true)}>+ Add product</button><div className="panel">{products.filter(p=>p.supplier_id===session.user.id).map(p=><div className="row" key={p.id}><Package/><div><b>{p.name}</b><small>{p.category} · {p.stock_quantity} units</small></div><strong>{zar(p.price)}</strong><span>{p.is_published?"Published":"Draft"}</span></div>)}</div></>}
    {tab==="documents"&&<><Title title="Supplier verification documents" sub="Upload CIPC certificates and supporting business documents. Files are private and only you and authorised administrators can access them."/><form className="panel" onSubmit={uploadSupplierDocument}><Field label="Choose a PDF, JPG or PNG (max 10 MB)"><input type="file" accept=".pdf,image/jpeg,image/png,application/pdf" required onChange={e=>setDocFile(e.target.files?.[0]||null)}/></Field><button className="primary" disabled={!docFile}>Upload document securely</button></form><div className="panel">{supplierDocs.length?supplierDocs.map(d=><div className="row" key={d.name}><FileText/><div><b>{d.name}</b><small>{d.metadata?.size?`${Math.round(d.metadata.size/1024)} KB`:"Uploaded document"}</small></div></div>):<Empty title="No documents uploaded" body="Your private verification documents will appear here."/>}</div><button className="secondary" onClick={loadSupplierDocuments}>Refresh documents</button></>}
    {tab==="records"&&<><Title title="Payments & audit logs" sub="Review payment records and recent changes across StockLink SA."/><h2>Payment transactions</h2><div className="panel">{paymentRecords.length?paymentRecords.map(p=><div className="row" key={p.id}><ShoppingCart/><div><b>{p.provider.toUpperCase()} · {p.status}</b><small>Order {p.order_id} · {new Date(p.created_at).toLocaleString("en-ZA")}</small></div><strong>{zar(p.amount)}</strong></div>):<Empty title="No payment records yet" body="Payment records will appear here after a payment provider is integrated and verified."/>}</div><h2>Recent activity</h2><div className="panel">{auditLogs.length?auditLogs.map(a=><div className="row" key={a.id}><ShieldCheck/><div><b>{a.action.toUpperCase()} · {a.table_name}</b><small>Record {a.record_id||"—"} · {a.changed_fields?.join(", ")||"New or removed record"}</small></div><span>{new Date(a.created_at).toLocaleString("en-ZA")}</span></div>):<Empty title="No activity recorded" body="Database changes will appear here as users interact with the marketplace."/>}</div></>}
    {tab==="approvals"&&<><Title title="Supplier approvals" sub="Review supplier registrations before they can publish products."/><div className="panel">{profiles.filter(p=>p.account_type==="supplier").map(p=><div className="row" key={p.id}><Building2/><div><b>{p.business_name||p.full_name||"Supplier"}</b><small>{p.full_name} · {p.company_registration||"Registration number not provided"}</small></div><span>{p.supplier_status}</span>{p.supplier_status!=="approved"&&<button className="mini-action" onClick={()=>updateSupplier(p.id,"approved")}>Approve</button>}{p.supplier_status!=="rejected"&&<button className="mini-action danger" onClick={()=>updateSupplier(p.id,"rejected")}>Reject</button>}</div>)}</div></>}
    {tab==="users"&&<><Title title="Account management" sub="Invite users and manage access. Only the owner Super Admin can perform these actions."/>
    {adminRole==="super_admin"?<><form className="panel invite-form" onSubmit={async e=>{e.preventDefault();setAuthError("");const {data,error}=await supabase.functions.invoke("admin-account-management",{body:{action:"invite",...invite}});if(error||data?.error){setAuthError(data?.error||error.message);return;}notify("Invitation sent to "+invite.email);setInvite({email:"",full_name:"",account_type:"buyer"});loadWorkspace();}}><h3>Invite a user</h3><Field label="Full name"><input required value={invite.full_name} onChange={e=>setInvite({...invite,full_name:e.target.value})}/></Field><Field label="Email"><input required type="email" value={invite.email} onChange={e=>setInvite({...invite,email:e.target.value})}/></Field><Field label="Account type"><select value={invite.account_type} onChange={e=>setInvite({...invite,account_type:e.target.value})}><option value="buyer">Buyer</option><option value="supplier">Supplier</option><option value="admin">Administrator</option><option value="staff">Staff</option></select></Field><button className="primary">Send invitation</button></form><div className="panel">{managedAccounts.map(p=><div className="row" key={p.id}><Users/><div><b>{p.business_name||p.full_name||p.email||"Account"}</b><small>{p.email} · {p.account_type||"buyer"} · {p.role||"user"}</small></div><span>{p.account_status||"active"}</span>{p.email!=="josezanen@gmail.com"&&<><select aria-label="Change account role" value={p.role||"user"} onChange={async e=>{const {data,error}=await supabase.functions.invoke("admin-account-management",{body:{action:"set_role",user_id:p.id,role:e.target.value}});if(error||data?.error){setAuthError(data?.error||error.message);return;}notify("Account role updated.");loadWorkspace();}}><option value="user">User</option><option value="admin">Admin</option><option value="staff">Staff</option></select><button className={p.account_status==="suspended"?"mini-action":"mini-action danger"} onClick={async()=>{const status=p.account_status==="suspended"?"active":"suspended";const {data,error}=await supabase.functions.invoke("admin-account-management",{body:{action:"set_status",user_id:p.id,status}});if(error||data?.error){setAuthError(data?.error||error.message);return;}notify(status==="active"?"Account reactivated.":"Account suspended.");loadWorkspace();}}>{p.account_status==="suspended"?"Reactivate":"Suspend"}</button></>}</div>)}</div></>:<div className="approval-banner"><ShieldCheck/><div><b>Restricted area</b><p>Your account does not have Super Admin permission to invite or offboard users.</p></div></div>}</>}
    {tab==="map"&&<><Title title="Nearby businesses" sub="Only active businesses that have opted in to approximate location sharing appear here."/><div className="panel"><h3>Your location sharing</h3><p className="muted">Sharing is optional. Your exact coordinates are not displayed; the map directory rounds locations to an approximate area.</p><button className="primary" onClick={()=>{if(!navigator.geolocation){setAuthError("Location services are not supported by this browser.");return;}navigator.geolocation.getCurrentPosition(async pos=>{const {error}=await supabase.from("business_locations").upsert({user_id:session.user.id,latitude:pos.coords.latitude,longitude:pos.coords.longitude,sharing_enabled:true,updated_at:new Date().toISOString()});if(error){setAuthError(error.message);return;}setSharing(true);notify("Approximate business location sharing enabled.");loadWorkspace();},err=>setAuthError(err.message),{enableHighAccuracy:false,timeout:10000});}}>Share my approximate location</button><button className="secondary" onClick={async()=>{const {error}=await supabase.from("business_locations").update({sharing_enabled:false,updated_at:new Date().toISOString()}).eq("user_id",session.user.id);if(error){setAuthError(error.message);return;}setSharing(false);notify("Location sharing turned off.");loadWorkspace();}}>Turn sharing off</button></div><div className="map-frame"><MapContainer center={locations.length?[Number(locations[0].latitude),Number(locations[0].longitude)]:[-29.8587,31.0218]} zoom={locations.length?9:7} scrollWheelZoom style={{height:"420px",width:"100%",borderRadius:"14px"}}><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>{locations.map(l=><CircleMarker key={l.user_id} center={[Number(l.latitude),Number(l.longitude)]} radius={9}><Popup><b>{l.business_name||"StockLink business"}</b><br/>{l.account_type} · {l.province||"South Africa"}</Popup></CircleMarker>)}</MapContainer></div>}<div className="panel"><h3>Opted-in businesses ({locations.length})</h3>{locations.length?locations.map(l=><div className="row" key={l.user_id}><Building2/><div><b>{l.business_name||"StockLink business"}</b><small>{l.account_type} · {l.province||"South Africa"} · Updated {new Date(l.updated_at).toLocaleDateString("en-ZA")}</small></div><a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${l.latitude}&mlon=${l.longitude}#map=12/${l.latitude}/${l.longitude}`}>View area</a></div>):<Empty title="No businesses sharing locations yet" body="When suppliers and buyers opt in, their approximate locations will appear here."/>}</div></>}
  </div><footer><span>© 2026 StockLink SA · South African businesses · ZAR pricing</span><nav className="legal-footer"><a href="/legal.html#terms">Terms</a><a href="/legal.html#privacy">Privacy</a><a href="/legal.html#cookies">Cookies</a><a href="/legal.html#supplier">Supplier Agreement</a><a href="/legal.html#buyer">Buyer Agreement</a><a href="/legal.html#returns">Returns & Refunds</a><a href="/legal.html#delivery">Delivery</a><a href="/legal.html#complaints">Complaints</a><a href="/legal.html#paia">PAIA</a></nav></footer></main>
  {notice&&<div className="toast"><CheckCircle2 size={18}/>{notice}</div>}{loading&&<div className="loading-indicator"><RefreshCw size={14}/> Updating…</div>}
  {showQuote&&<Modal title="Request a quotation" close={()=>setShowQuote(false)}><form onSubmit={saveQuote}><Field label="Select a product (optional)"><select value={quote.product_id} onChange={e=>{const p=products.find(x=>x.id===e.target.value);setQuote({...quote,product_id:e.target.value,product_name:p?.name||"",supplier_id:p?.supplier_id||""})}}><option value="">General request</option>{products.filter(p=>p.is_published).map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></Field><Field label="Product or service needed"><input required value={quote.product_name} onChange={e=>setQuote({...quote,product_name:e.target.value})}/></Field><Field label="Quantity"><input type="number" min="1" required value={quote.quantity} onChange={e=>setQuote({...quote,quantity:e.target.value})}/></Field><Field label="Additional details"><textarea rows="3" value={quote.message} onChange={e=>setQuote({...quote,message:e.target.value})}/></Field><button className="primary full">Send quotation request</button></form></Modal>}
  {showProduct&&<Modal title="Add a product" close={()=>setShowProduct(false)}><form onSubmit={saveProduct}><Field label="Product name"><input required value={product.name} onChange={e=>setProduct({...product,name:e.target.value})}/></Field><Field label="Category"><input value={product.category} onChange={e=>setProduct({...product,category:e.target.value})}/></Field><Field label="Description"><textarea rows="3" value={product.description} onChange={e=>setProduct({...product,description:e.target.value})}/></Field><Field label="Unit"><input value={product.unit} onChange={e=>setProduct({...product,unit:e.target.value})}/></Field><Field label="Price (ZAR)"><input type="number" min="0.01" step="0.01" required value={product.price} onChange={e=>setProduct({...product,price:e.target.value})}/></Field><Field label="Stock quantity"><input type="number" min="0" required value={product.stock_quantity} onChange={e=>setProduct({...product,stock_quantity:e.target.value})}/></Field><Field label="Product image (optional, JPG/PNG/WebP, max 5 MB)"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProductImage(e.target.files?.[0]||null)}/></Field><button className="primary full">Save product</button></form></Modal>}
  </div>;
}
function Stat({icon:Icon,title,value}){return <div className="stat"><Icon/><small>{title}</small><b>{value}</b></div>}
function Feature({icon:Icon,title,body}){return <article className="feature"><Icon/><h3>{title}</h3><p>{body}</p></article>}
function Title({title,sub}){return <div className="page-title"><div className="eyebrow">STOCKLINK SA WORKSPACE</div><h1>{title}</h1><p>{sub}</p></div>}
function Empty({title,body,action}){return <div className="empty"><Package/><h3>{title}</h3><p>{body}</p>{action&&<button className="primary" onClick={action}>Get started</button>}</div>}
function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,close,children}){return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="modal"><div className="modal-head"><h2>{title}</h2><button onClick={close}>×</button></div>{children}</div></div>}
