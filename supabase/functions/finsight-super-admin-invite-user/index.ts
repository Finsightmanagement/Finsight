import { createClient } from "npm:@supabase/supabase-js@2.49.10";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Content-Type":"application/json"};
const response=(payload:unknown,status=200)=>new Response(JSON.stringify(payload),{status,headers:cors});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return response({});
 if(req.method!=="POST")return response({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!key)throw Error("Missing server configuration.");
  const jwt=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!jwt)return response({error:"Sign in as Super Admin."},401);
  const caller=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+jwt}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await caller.auth.getUser();
  if(authError||!user)return response({error:"Invalid session."},401);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:access,error:accessError}=await admin.from("finsight_platform_admins").select("user_id").eq("user_id",user.id).maybeSingle();
  if(accessError)throw accessError;
  if(!access)return response({error:"Super Admin permission required."},403);
  const body=await req.json(),company=String(body.company_id||"");
  const email=String(body.email||"").trim().toLowerCase(),role=String(body.role||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["owner","admin","accountant","manager","viewer","clerk"].includes(role)||!company)
   return response({error:"Enter a valid email, company and role."},400);
  const {data:companyExists,error:companyError}=await admin.from("companies").select("id").eq("id",company).maybeSingle();
  if(companyError)throw companyError;
  if(!companyExists)return response({error:"Company not found."},404);
  let exists=false;
  for(let page=1;page<=100;page++){
   const {data,error}=await admin.auth.admin.listUsers({page,perPage:1000});
   if(error)throw error;
   const users=data.users||[];
   if(users.some(u=>u.email?.toLowerCase()===email)){exists=true;break;}
   if(users.length<1000)break;
   if(page===100)return response({error:"User lookup limit reached."},503);
  }
  let invited=false;
  if(!exists){
   const {error}=await admin.auth.admin.inviteUserByEmail(email,{data:{created_by_finsight_super_admin:true}});
   if(error)return response({error:"Unable to invite user: "+error.message},400);
   invited=true;
  }
  const {data:result,error:assignError}=await caller.rpc("finsight_platform_company_admin",{
   p_action:"assign_member",p_company:company,p_data:{email,role}
  });
  if(assignError)return response({error:assignError.message,invitation_sent:invited},400);
  return response({success:true,user_id:result?.user_id,invitation_sent:invited});
 }catch(e){console.error("User provisioning error",e);return response({error:"User provisioning failed. Review server logs."},500)}
});
