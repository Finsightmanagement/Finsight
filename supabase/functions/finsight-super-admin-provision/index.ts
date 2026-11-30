import { createClient } from "npm:@supabase/supabase-js@2.49.10";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,x-client-info"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return json({});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try {
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!secret)throw Error("Server configuration is incomplete.");
  const jwt=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!jwt)return json({error:"Sign in as Super Admin."},401);
  const callerClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+jwt}},auth:{autoRefreshToken:false,persistSession:false}});
  const {data:{user},error:authError}=await callerClient.auth.getUser();
  if(authError||!user)return json({error:"Invalid session."},401);
  const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:permission,error:permError}=await admin.from("finsight_platform_admins").select("user_id").eq("user_id",user.id).maybeSingle();
  if(permError)throw permError;
  if(!permission)return json({error:"Super Admin permission required."},403);
  const input=await req.json();
  const name=String(input.name||"").trim(),country=String(input.country||"Kenya").trim(),currency=String(input.currency||"KES").trim().toUpperCase();
  const email=String(input.owner_email||"").trim().toLowerCase();
  if(name.length<2||name.length>120||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!(/^[A-Z]{3}$/.test(currency)))
   return json({error:"Provide a valid company, currency and owner email."},400);
  // Do not create credentials in the browser. Existing Auth users may be reused.
  let existing=false;
  let page=1;
  while(page<=100){
   const {data,error}=await admin.auth.admin.listUsers({page,perPage:1000});
   if(error)throw error;
   const users=data.users||[];
   if(users.some(u=>u.email?.toLowerCase()===email)){existing=true;break;}
   if(users.length<1000)break;
   page++;
  }
  if(page>100)return json({error:"User lookup limit reached. Contact support."},503);
  let invited=false;
  if(!existing){
   const {error}=await admin.auth.admin.inviteUserByEmail(email,{data:{created_by_finsight_super_admin:true}});
   if(error)return json({error:"Unable to create owner invitation: "+error.message},400);
   invited=true;
  }
  const {data:company,error:companyError}=await callerClient.rpc("finsight_platform_company_admin",{
   p_action:"create",p_company:null,p_data:{name,country,currency,owner_email:email,accounting_enabled:!!input.accounting_enabled,pos_enabled:!!input.pos_enabled}
  });
  if(companyError)return json({error:companyError.message,owner_invited:invited,notice:invited?"The owner invitation was sent, but company creation did not complete. Contact Super Admin before retrying.":undefined},400);
  return json({success:true,company_id:company?.company_id,owner_email:email,invitation_sent:invited});
 }catch(err){console.error("Super Admin provisioning failure",err);return json({error:"Unable to provision the company. Check the server logs."},500);}
});
