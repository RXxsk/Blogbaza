(function(){
'use strict';
const $=id=>document.getElementById(id);
let username='';try{username=decodeURIComponent(location.pathname.replace(/^\/profile\//,'').replace(/\/$/,''));}catch(_){username='';}
function setImage(el,url,placeholder,priority=false){
 if(!el)return;
 let safeUrl='';try{const parsed=new URL(String(url||''),location.origin);if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.hostname.endsWith('.local')&&parsed.hostname!=='localhost'&&!/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname))safeUrl=parsed.toString();}catch(_){}
 if(!safeUrl){el.hidden=true;el.removeAttribute('src');if(placeholder)placeholder.hidden=false;return;}
 if(priority){
  el.loading='eager';el.fetchPriority='high';el.decoding='async';
  try{
   const origin=new URL(safeUrl).origin;
   if(!document.querySelector('link[rel="preconnect"][href="'+origin+'"]')){
    const hint=document.createElement('link');hint.rel='preconnect';hint.href=origin;hint.crossOrigin='anonymous';document.head.appendChild(hint);
   }
  }catch(_){}
 }
 el.onload=()=>{el.hidden=false;if(placeholder)placeholder.hidden=true;};
 el.onerror=()=>{el.hidden=true;if(placeholder)placeholder.hidden=false;};
 if(el.src!==safeUrl)el.src=safeUrl;
}
let currentPreviewImageUrl='',currentPreviewImageName='blogbaza-imagen',currentPreviewImageKind='banner';
function openImagePreview(src,alt){
 const modal=$('bbPublicImagePreview'),image=$('bbPublicImagePreviewImage');
 if(!modal||!image||!src)return;
 currentPreviewImageUrl=src;
 currentPreviewImageKind=String(alt||'').toLowerCase().includes('avatar')?'avatar':'banner';
 currentPreviewImageName='blogbaza-'+currentPreviewImageKind;
 image.src=src;image.alt=alt||'Vista previa';
 modal.hidden=false;document.body.classList.add('bb-public-preview-open');
 const close=$('bbPublicImagePreviewClose');if(close)close.focus();
}
async function downloadPreviewImage(){
 if(!currentPreviewImageUrl)return;
 const button=$('bbPublicImagePreviewDownload');
 if(button){
  button.disabled=true;button.setAttribute('aria-busy','true');
  if(!button.querySelector('.bb-public-download-spinner')){
   const spinner=document.createElement('span');spinner.className='bb-public-download-spinner';spinner.setAttribute('aria-hidden','true');button.appendChild(spinner);
  }
 }
 const saveImageBlob=(blob)=>{
  if(!blob||!blob.size)throw new Error('La imagen está vacía.');
  if(!String(blob.type||'').toLowerCase().startsWith('image/'))throw new Error('El recurso no devolvió un archivo de imagen.');
  const type=String(blob.type||'').toLowerCase();
  const extension=type.includes('png')?'png':type.includes('webp')?'webp':type.includes('gif')?'gif':type.includes('svg')?'svg':type.includes('avif')?'avif':type.includes('jpeg')||type.includes('jpg')?'jpg':'img';
  const objectUrl=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=objectUrl;link.download=currentPreviewImageName+'.'+extension;
  document.body.appendChild(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(objectUrl),2000);
 };
 try{
  // Primero intenta descargar directamente la URL que está mostrando la vista previa.
  // Si el alojamiento externo bloquea CORS, usa la ruta de descarga del Worker.
  let directError=null;
  try{
   const directResponse=await fetch(currentPreviewImageUrl,{mode:'cors',credentials:'omit',cache:'no-store'});
   if(!directResponse.ok)throw new Error('El servidor externo no permitió descargar la imagen.');
   saveImageBlob(await directResponse.blob());
   return;
  }catch(error){directError=error;}
  const response=await fetch('/api/profiles/'+encodeURIComponent(username)+'/image-download',{
   method:'POST',headers:{'Content-Type':'application/json',Accept:'application/octet-stream,application/json'},
   body:JSON.stringify({kind:currentPreviewImageKind,consent:true}),cache:'no-store'
  });
  if(!response.ok){
   let message='No se pudo descargar la imagen.';
   try{const data=await response.json();if(data.error)message=data.error;}catch(_){}
   if(response.status===404||response.status===405)message='La ruta de descarga del servidor aún no está disponible. Es necesario publicar la actualización del Worker.';
   throw new Error(message);
  }
  saveImageBlob(await response.blob());
 }catch(error){
  window.alert(error&&error.message?error.message:'No se pudo descargar la imagen. Inténtalo de nuevo.');
 }finally{
  if(button){button.disabled=false;button.removeAttribute('aria-busy');const spinner=button.querySelector('.bb-public-download-spinner');if(spinner)spinner.remove();}
 }
}
function closeImagePreview(){
 const modal=$('bbPublicImagePreview'),image=$('bbPublicImagePreviewImage');
 if(!modal||modal.hidden)return;
 modal.hidden=true;document.body.classList.remove('bb-public-preview-open');
 if(image)image.removeAttribute('src');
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
  const statusText=String(p.status||'');
  if(statusBubble._bbTypingTimer){window.clearTimeout(statusBubble._bbTypingTimer);statusBubble._bbTypingTimer=null;}
  statusBubble.textContent='';
  statusBubble.setAttribute('aria-label',statusText);
  statusBubble.hidden=!statusText;
  if(statusText){
   statusBubble.classList.remove('bb-status-typing');
   void statusBubble.offsetWidth;
   statusBubble.classList.add('bb-status-typing');
   let typed=0;
   const typeNext=()=>{
    typed++;
    statusBubble.textContent=statusText.slice(0,typed);
    if(typed<statusText.length)statusBubble._bbTypingTimer=window.setTimeout(typeNext,24);
    else statusBubble._bbTypingTimer=null;
   };
   statusBubble._bbTypingTimer=window.setTimeout(typeNext,35);
  }else{
   statusBubble.classList.remove('bb-status-typing');
   statusBubble.removeAttribute('aria-label');
  }
  if(p.statusExpiresAt){
   const remaining=Date.parse(p.statusExpiresAt)-Date.now();
   if(remaining>0)window.setTimeout(()=>{if(statusBubble._bbTypingTimer)window.clearTimeout(statusBubble._bbTypingTimer);statusBubble._bbTypingTimer=null;statusBubble.hidden=true;},remaining);
  }
 }
 const bio=$('bbPublicBio');
 if(bio)bio.textContent=p.bioPrivate?'Esta biografía es privada.':(p.bio||'Este usuario todavía no ha escrito una biografía.');
 const banner=$('bbPublicBanner');
 if(banner){
  const hasBannerImage=!!(p.bannerUrl||p.bannerAdult);
  banner.style.background=hasBannerImage?'transparent':'linear-gradient(120deg,'+(p.bannerColor||'#315f91')+','+(p.bannerGradient||'#6686aa')+')';
  banner.style.setProperty('--bb-profile-accent',p.accentColor||'#107c10');banner.style.setProperty('--bb-banner-x',(Number.isFinite(Number(p.bannerPositionX))?Math.min(100,Math.max(0,Number(p.bannerPositionX))):50)+'%');banner.style.setProperty('--bb-banner-y',(Number.isFinite(Number(p.bannerPositionY))?Math.min(100,Math.max(0,Number(p.bannerPositionY))):50)+'%');banner.style.setProperty('--bb-banner-zoom',String(Math.min(2,Math.max(1,Number(p.bannerZoom)||1))));
 }
 // Los datos principales bastan para mostrar el perfil; los adornos se cargan aparte.
 card.hidden=false;
 const error=$('bbPublicError');
 if(error)error.hidden=true;
 try{
  const avatarImage=$('bbPublicAvatar'),avatarTrigger=$('bbPublicAvatarTrigger'),bannerTrigger=$('bbPublicBannerTrigger');
  const adultOverlay=$('bbPublicAdultOverlay'),adultImage=$('bbPublicBannerImage');
  const adultKey='bb-profile-adult-warning-dismissed:'+String(p.username||username).toLowerCase();
  let remembered=false;try{remembered=localStorage.getItem(adultKey)==='1';}catch(_){}
  const adultNeeded=!!(p.bannerAdult||p.avatarAdult);
  const bannerImage=adultImage;
  const downloadPreview=$('bbPublicImagePreviewDownload');
  if(downloadPreview)downloadPreview.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();downloadPreviewImage();});
  const closePreview=$('bbPublicImagePreviewClose');
  if(closePreview)closePreview.addEventListener('click',closeImagePreview);
  const previewModal=$('bbPublicImagePreview');
  if(previewModal)previewModal.addEventListener('click',event=>{if(event.target&&event.target.hasAttribute('data-bb-preview-close'))closeImagePreview();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeImagePreview();});

  const applyAdultBlur=(showAdultPreview=true)=>{
   if(p.avatarAdult){
    const avatarFallback=$('bbPublicAvatarFallback');
    if(showAdultPreview){
     if(avatarImage){avatarImage.hidden=false;avatarImage.style.filter='blur(8px)';avatarImage.style.transform='scale(1.08)';}
     if(avatarFallback)avatarFallback.hidden=true;
     if(avatarTrigger)avatarTrigger.hidden=false;
    }else{
     if(avatarImage){avatarImage.hidden=true;avatarImage.removeAttribute('src');}
     if(avatarFallback)avatarFallback.hidden=false;
     if(avatarTrigger)avatarTrigger.hidden=true;
    }
   }else setImage(avatarImage,p.avatarUrl,$('bbPublicAvatarFallback'),true);
   if(p.bannerAdult){
    if(showAdultPreview){
     if(adultImage){adultImage.hidden=false;adultImage.style.filter='blur(3px)';setImage(adultImage,p.bannerPreviewUrl,null);}
     if(bannerTrigger)bannerTrigger.hidden=false;
    }else{
     if(adultImage){adultImage.hidden=true;adultImage.removeAttribute('src');}
     if(bannerTrigger)bannerTrigger.hidden=true;
    }
   }else setImage(adultImage,p.bannerUrl,null);
  };
  const openAdultWarning=()=>{
   if(!adultOverlay)return;
   adultOverlay.hidden=false;document.body.classList.add('bb-adult-warning-open');
  };
  const revealAdultContent=async(remember)=>{
   const continueButton=$('bbPublicAdultContinue'),dismissButton=$('bbPublicAdultDismiss');
   if(continueButton)continueButton.disabled=true;if(dismissButton)dismissButton.disabled=true;
   try{
    const response=await fetch('/api/profiles/'+encodeURIComponent(username)+'/banner',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({consent:true}),cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success)throw new Error(data.error||'No se pudo cargar el contenido.');
    if(p.bannerAdult&&data.bannerUrl){if(adultImage)adultImage.dataset.bbAdultAuthorized='1';setImage(adultImage,data.bannerUrl,null);if(adultImage)adultImage.style.filter='none';if(bannerTrigger)bannerTrigger.hidden=true;}
    if(p.avatarAdult&&data.avatarUrl){if(avatarImage)avatarImage.dataset.bbAdultAuthorized='1';setImage(avatarImage,data.avatarUrl,$('bbPublicAvatarFallback'),true);if(avatarImage)avatarImage.style.filter='none';if(avatarTrigger)avatarTrigger.hidden=true;}
    if(remember){try{localStorage.setItem(adultKey,'1');}catch(_){}}
    if(adultOverlay)adultOverlay.hidden=true;document.body.classList.remove('bb-adult-warning-open');
   }catch(_){if(continueButton)continueButton.disabled=false;if(dismissButton)dismissButton.disabled=false;}
  };
  // Si la preferencia ya está guardada, no pintar primero la vista bloqueada:
  // cargar directamente el contenido autorizado evita el destello del desenfoque.
  applyAdultBlur(!remembered);
  [bannerImage,avatarImage].forEach(image=>{
   if(!image)return;
   image.addEventListener('load',()=>{
    if(!image.hidden&&image.currentSrc&&!image.dataset.bbPreviewBound){
     image.dataset.bbPreviewBound='1';image.style.cursor='zoom-in';
     image.addEventListener('click',()=>{if((image===avatarImage&&p.avatarAdult||image===bannerImage&&p.bannerAdult)&&image.dataset.bbAdultAuthorized!=='1')return;openImagePreview(image.currentSrc,image===avatarImage?'Vista previa del avatar':'Vista previa del banner');});
    }
   });
   if(!image.hidden&&image.complete&&image.naturalWidth&&!image.dataset.bbPreviewBound){
    image.dataset.bbPreviewBound='1';image.style.cursor='zoom-in';
    image.addEventListener('click',()=>openImagePreview(image.currentSrc,image===avatarImage?'Vista previa del avatar':'Vista previa del banner'));
   }
  });
  if(adultNeeded){
   if(remembered)revealAdultContent(false);
   else{
    if(bannerTrigger)bannerTrigger.addEventListener('click',openAdultWarning);
    if(avatarTrigger)avatarTrigger.addEventListener('click',openAdultWarning);
    const continueButton=$('bbPublicAdultContinue'),dismissButton=$('bbPublicAdultDismiss');
    if(continueButton)continueButton.addEventListener('click',()=>revealAdultContent(false));
    if(dismissButton)dismissButton.addEventListener('click',()=>revealAdultContent(true));
   }
  }else if(adultOverlay)adultOverlay.hidden=true;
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