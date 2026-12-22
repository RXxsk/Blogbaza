(function(){
'use strict';
const $=id=>document.getElementById(id);
let username='';try{username=decodeURIComponent(location.pathname.replace(/^\/profile\//,'').replace(/\/$/,''));}catch(_){username='';}
function setImage(el,url,placeholder){
 if(!el)return;
 let safeUrl='';try{const parsed=new URL(String(url||''),location.origin);if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.hostname.endsWith('.local')&&parsed.hostname!=='localhost'&&!/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname))safeUrl=parsed.toString();}catch(_){}
 if(!safeUrl){el.hidden=true;el.removeAttribute('src');if(placeholder)placeholder.hidden=false;return;}
 el.onload=()=>{el.hidden=false;if(placeholder)placeholder.hidden=true;};
 el.onerror=()=>{el.hidden=true;if(placeholder)placeholder.hidden=false;};
 el.src=safeUrl;
}
function showError(message){
 const error=$('bbPublicError'),errorText=$('bbPublicErrorText');
 if(errorText)errorText.textContent=message;
 if(error)error.hidden=false;
 if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
}
fetch('/api/profiles/'+encodeURIComponent(username),{headers:{Accept:'application/json'},cache:'no-store'})
.then(async response=>{
 let data;
 try{data=await response.json();}
 catch(_){if(response.status===404)throw new Error('Revisa si el nombre de usuario está correcto.');throw new Error('No se pudo cargar el perfil. Inténtalo de nuevo.');}
 if(!response.ok||!data.success||!data.profile){
  if(response.status===403&&data.code==='PROFILE_PRIVATE')return {__private:true};
  if(response.status===404){window.location.replace('/profile-unavailable');throw new Error('Perfil no encontrado.');}
  throw new Error(String(data.error||'No se pudo cargar el perfil. Inténtalo de nuevo.'));
 }
 return data.profile;
})
.then(p=>{
 if(p&&p.__private){
  const privateView=$('bbPublicPrivate');
  if(privateView)privateView.hidden=false;
  if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
  return;
 }
 const name=$('bbPublicName'),handle=$('bbPublicHandle'),card=$('bbPublicCard');
 if(!name||!handle||!card)throw new Error('No se pudo mostrar el perfil. Inténtalo de nuevo.');
 name.textContent=p.alias||p.username||username;
 handle.textContent='@'+(p.username||username);
 const statusBubble=$('bbPublicStatus');
 if(statusBubble){
  statusBubble.textContent=p.status||'';
  statusBubble.hidden=!statusBubble.textContent;
  if(p.statusExpiresAt){
   const remaining=Date.parse(p.statusExpiresAt)-Date.now();
   if(remaining>0)window.setTimeout(()=>{statusBubble.hidden=true;},remaining);
  }
 }
 const bio=$('bbPublicBio');
 if(bio)bio.textContent=p.bioPrivate?'Esta biografía es privada.':(p.bio||'Este usuario todavía no ha escrito una biografía.');
 const banner=$('bbPublicBanner');
 if(banner){
  const hasBannerImage=!!(p.bannerUrl||p.bannerAdult);
  banner.style.background=hasBannerImage?'transparent':'linear-gradient(120deg,'+(p.bannerColor||'#315f91')+','+(p.bannerGradient||'#6686aa')+')';
  banner.style.setProperty('--bb-profile-accent',p.accentColor||'#107c10');
 }
 // Los datos principales bastan para mostrar el perfil; los adornos se cargan aparte.
 card.hidden=false;
 const error=$('bbPublicError');
 if(error)error.hidden=true;
 try{
  setImage($('bbPublicAvatar'),p.avatarUrl,$('bbPublicAvatarFallback'));
  const adultOverlay=$('bbPublicAdultOverlay'),adultImage=$('bbPublicBannerImage');
  if(adultOverlay&&adultOverlay.parentElement!==document.body)document.body.appendChild(adultOverlay);
  if(adultImage)adultImage.style.filter='none';
  const revealAdultBanner=async()=>{
   const continueButton=$('bbPublicAdultContinue'),dismissButton=$('bbPublicAdultDismiss');
   if(continueButton)continueButton.disabled=true;
   if(dismissButton)dismissButton.disabled=true;
   try{
    const response=await fetch('/api/profiles/'+encodeURIComponent(username)+'/banner',{
     method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
     body:JSON.stringify({consent:true}),cache:'no-store'
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success||!data.bannerUrl)throw new Error(data.error||'No se pudo cargar el banner.');
    setImage(adultImage,data.bannerUrl,null);
    if(adultImage)adultImage.style.filter='none';
    if(adultOverlay)adultOverlay.hidden=true;
    document.body.classList.remove('bb-adult-warning-open');
    return true;
   }catch(_){
    if(continueButton)continueButton.disabled=false;
    if(dismissButton)dismissButton.disabled=false;
    return false;
   }
  };
  if(p.bannerAdult){
   if(adultOverlay){
    adultOverlay.hidden=false;document.body.classList.add('bb-adult-warning-open');
    const skipKey='bb-profile-adult-warning-dismissed';
    let dismissed=false;try{dismissed=localStorage.getItem(skipKey)==='1';}catch(_){}
    const continueButton=$('bbPublicAdultContinue'),dismissButton=$('bbPublicAdultDismiss');
    if(continueButton)continueButton.addEventListener('click',()=>{revealAdultBanner();});
    if(dismissButton)dismissButton.addEventListener('click',async()=>{
     if(await revealAdultBanner()){try{localStorage.setItem(skipKey,'1');}catch(_){}}
    });
    if(dismissed)revealAdultBanner();
   }
  }else{
   setImage(adultImage,p.bannerUrl,null);
   if(adultOverlay)adultOverlay.hidden=true;
  }
 }catch(_){}
 try{
  const canvas=$('bbPublicDrawing'),ctx=canvas&&canvas.getContext&&canvas.getContext('2d');
  if(canvas&&ctx){
   canvas.width=960;canvas.height=260;ctx.clearRect(0,0,canvas.width,canvas.height);
   let strokes=[];try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){}
   if(Array.isArray(strokes))strokes.forEach(line=>{
    if(!line||!Array.isArray(line.points)||!line.points.length||!/^#[0-9a-f]{6}$/i.test(String(line.color||'')))return;
    const width=Number(line.width);if(!Number.isFinite(width)||width<1||width>18)return;
    const points=line.points.filter(pt=>pt&&Number.isFinite(Number(pt.x))&&Number.isFinite(Number(pt.y))&&Number(pt.x)>=0&&Number(pt.x)<=1&&Number(pt.y)>=0&&Number(pt.y)<=1);
    if(!points.length)return;
    ctx.beginPath();ctx.strokeStyle=line.color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';
    points.forEach((pt,i)=>{const x=Number(pt.x)*canvas.width,y=Number(pt.y)*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
    ctx.stroke();
   });
  }
 }catch(_){}
 try{
  const socials=$('bbPublicSocials');
  if(socials){
   socials.replaceChildren();
   const platforms={
    youtube:{label:'YouTube',slug:'youtube',color:'FF0033',hosts:['youtube.com','youtu.be']},
    discord:{label:'Discord',slug:'discord',color:'5865F2',hosts:['discord.com','discord.gg']},
    github:{label:'GitHub',slug:'github',color:'FFFFFF',hosts:['github.com']},
    instagram:{label:'Instagram',slug:'instagram',color:'E4405F',hosts:['instagram.com']},
    x:{label:'X',slug:'x',color:'FFFFFF',hosts:['x.com','twitter.com']},
    tiktok:{label:'TikTok',slug:'tiktok',color:'FFFFFF',hosts:['tiktok.com']},
    twitch:{label:'Twitch',slug:'twitch',color:'9146FF',hosts:['twitch.tv']},
    facebook:{label:'Facebook',slug:'facebook',color:'0866FF',hosts:['facebook.com']}
   };
   Object.entries(p.socials||{}).forEach(([key,rawUrl])=>{
    const platform=platforms[key];
    let url='';try{const parsed=new URL(String(rawUrl||'')),host=parsed.hostname.toLowerCase();if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&platform&&platform.hosts.some(domain=>host===domain||host.endsWith('.'+domain)))url=parsed.toString();}catch(_){}
    if(!url||!platform)return;
    const a=document.createElement('a');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    const icon=document.createElement('img');
    icon.className='bb-public-social-icon';
    icon.src='https://cdn.simpleicons.org/'+platform.slug+'/'+platform.color;
    icon.alt='';icon.setAttribute('aria-hidden','true');
    icon.loading='lazy';
    icon.onerror=()=>{icon.hidden=true;};
    const label=document.createElement('span');
    label.textContent=platform.label;
    a.append(icon,label);
    socials.appendChild(a);
   });
   socials.hidden=!socials.children.length;
  }
 }catch(_){}
 if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
})
.catch(error=>showError(error.message||'No se pudo cargar el perfil. Inténtalo de nuevo.'));
})();