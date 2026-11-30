
(function(){
'use strict';
const redirect='https://finsightmanagement.github.io/Finsight/';
const el=id=>document.getElementById(id);
let client=null,gate=null,mode='login',busy=false,recoverySession=false;
const panel=()=>el('onlineRecoveryPanel');
function message(text,error=false){
 const box=el('onlineRecoveryMessage');box.textContent=text;box.className=error?'error':'success';
}
function show(next){
 mode=next;
 const active=next!=='login';
 panel().classList.toggle('active',active);
 el('onlineLoginFields').style.display=active?'none':'block';
 el('onlineRecoveryLink').style.display=active?'none':'block';
 ['onlineEmail','onlinePassword','onlineLoginBtn'].forEach(id=>el(id).disabled=active);
 el('onlineAuthGate').classList.remove('hidden');
 document.body.classList.remove('online-loading');
 el('onlineStatusBar').style.display='none';
 if(active){
  el('onlineRecoveryEmailField').style.display=next==='request'?'':'none';
  el('onlineRecoveryPasswordFields').style.display=next==='password'?'block':'none';

  // Only validate controls that belong to the currently visible recovery step.
  // A hidden required email field can otherwise block the Update Password form
  // before JavaScript receives the submit event.
  const recoveryEmail=el('onlineRecoveryEmail');
  const recoveryPassword=el('onlineRecoveryPassword');
  const recoveryConfirm=el('onlineRecoveryConfirm');
  recoveryEmail.required=next==='request';
  recoveryEmail.disabled=next!=='request';
  recoveryPassword.required=next==='password';
  recoveryPassword.disabled=next!=='password';
  recoveryConfirm.required=next==='password';
  recoveryConfirm.disabled=next!=='password';

  el('onlineRecoveryTitle').textContent=next==='password'?'Choose a new password':'Reset your password';
  el('onlineRecoveryDescription').textContent=next==='password'?'Enter and confirm your new password.':'Enter your account email and we’ll send you a secure reset link.';
  el('onlineRecoverySubmit').textContent=next==='password'?'Update password':'Send reset link';
 }
 message('');
}
async function finish(){
 recoverySession=false;
 await client.auth.signOut();
 history.replaceState(null,'',location.pathname);
 location.reload();
}
function attach(sb,authGate){
 client=sb;gate=authGate;
 el('onlineRecoveryLink').onclick=()=>{el('onlineRecoveryEmail').value=el('onlineEmail').value.trim();show('request')};
 el('onlineRecoveryBack').onclick=async()=>{
  if(busy)return;
  if(recoverySession){await finish();return}
  show('login');
 };
 el('onlineRecoveryForm').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const btn=el('onlineRecoverySubmit');busy=true;btn.disabled=true;
  const original=btn.textContent;btn.textContent='Please wait…';message('');
  try{
   if(mode==='request'){
    const email=el('onlineRecoveryEmail').value.trim();
    if(!email)throw new Error('Enter your email address.');
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:redirect});
    if(error)throw error;
    message('If this email belongs to an existing FinSight account, a reset link will be sent. If it is not registered, please contact your administrator.');
   }else if(mode==='password'){
    const password=el('onlineRecoveryPassword').value;
    if(password.length<8)throw new Error('Use at least 8 characters.');
    if(password!==el('onlineRecoveryConfirm').value)throw new Error('The passwords do not match.');
    const {error}=await client.auth.updateUser({password});
    if(error)throw error;
    message('Password updated successfully. Returning to login…');
    await new Promise(resolve=>setTimeout(resolve,1400));
    await finish();
   }
  }catch(err){message(err.message||'Unable to complete password reset.',true)}
  finally{busy=false;btn.disabled=false;btn.textContent=original}
 };
 const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
 const recovery=params.get('type')==='recovery'||hash.get('type')==='recovery'||hash.has('error')||params.has('error');
 if(recovery){
  recoverySession=true;show('password');
  if(hash.has('error')||params.has('error')){
   recoverySession=false;show('request');
   message(hash.get('error_description')||params.get('error_description')||'This reset link is invalid or expired. Request a new one.',true);
  }else{
   message('Verifying your reset link…');
   client.auth.getSession().then(({data,error})=>{
    if(error||!data.session){show('request');message('This reset link is invalid or expired. Request a new one.',true)}
    else message('Your reset link is verified. Choose a new password.');
   });
  }
 }
 client.auth.onAuthStateChange((event)=>{
  if(event==='PASSWORD_RECOVERY'){recoverySession=true;show('password');message('Your reset link is verified. Choose a new password.')}
 });
}
window.finsightPasswordRecovery={attach,isActive:()=>mode!=='login'||recoverySession};
})();
