(function(){
'use strict';
const $=id=>document.getElementById(id),card=$('bbProfileCard'),login=$('bbProfileLogin'),enablePanel=$('bbProfileEnable'),enableButton=$('bbProfileEnableButton'),enableStatus=$('bbProfileEnableStatus'),deleteButton=$('bbProfileDelete'),form=$('bbProfileForm'),save=$('bbProfileSave'),cancel=$('bbProfileCancel'),status=$('bbProfileStatus'),draw=$('bbProfileDrawCanvas'),ctx=draw.getContext('2d');
const ids=['bbProfileAlias','bbProfileUsername','bbProfileStatusInput','bbProfileStatusDuration','bbProfileBio','bbProfileAvatarUrl','bbProfileBannerUrl','bbProfileAvatarAdult','bbProfileBannerAdult','bbProfileBannerColor','bbProfileBannerGradient','bbProfileAccentColor','bbProfileVisibility','bbProfileBioVisibility','bbProfileStatusVisibility','bbProfileSocialsVisibility','bbProfileAvatarVisibility','bbProfileBannerVisibility'];
const f=Object.fromEntries(ids.map(id=>[id,$(id)])),keys=['youtube','discord','github','instagram','x','tiktok','twitch','facebook'];
const hosts={youtube:['youtube.com','youtu.be'],discord:['discord.com','discord.gg'],github:['github.com'],instagram:['instagram.com'],x:['x.com','twitter.com'],tiktok:['tiktok.com'],twitch:['twitch.tv'],facebook:['facebook.com']};
const labels={youtube:'YouTube',discord:'Discord',github:'GitHub',instagram:'Instagram',x:'X',tiktok:'TikTok',twitch:'Twitch',facebook:'Facebook'};
const blocked=['pornografia','pornografico','pornografica','porn','porno','xxx','nsfw','nudes','desnudo','desnuda','desnudos','desnudas','desnudez','sexo','sexual','erotico','erotica','onlyfans','camgirl','prostitucion','prostituta','prostituto','putas','puta','puto','pene','vagina','verga','chingar','follar','masturbacion','orgasmo','escort'];
let defaultAvatar='',strokes=[],active=null,savedSnapshot=null,loading=true;
function setStatus(t,s){status.textContent=t||'';status.dataset.state=s||'';}
function normalize(v){return String(v||'').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[0-9@]/g,c=>({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a'}[c]||c)).replace(/[._-]+/g,' ');}
function blockedText(v){const t=' '+normalize(v).replace(/[^a-z]+/g,' ')+' ';return blocked.some(w=>t.includes(' '+w+' '));}
function getSocials(){const o={};keys.forEach(k=>o[k]=$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value.trim());return o;}
function snapshot(){const values={};ids.forEach(id=>{const el=f[id];values[id]=el.type==='checkbox'?el.checked:el.value;});return JSON.stringify({values,socials:getSocials(),strokes});}

function initProfileTabs(){
  const previewToggle=$('bbProfilePreviewToggle');
  const previewPanel=$('bbProfilePreviewPanel');
  const previewClose=$('bbProfilePreviewClose');
  function setPreviewOpen(open){
    previewPanel.hidden=!open;
    previewToggle.setAttribute('aria-expanded',String(open));
    previewToggle.setAttribute('aria-label',open?'Ocultar vista previa del perfil':'Mostrar vista previa del perfil');
    previewToggle.title=open?'Ocultar vista previa':'Vista previa del perfil';
    if(open&&window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
  }
  previewToggle.addEventListener('click',()=>setPreviewOpen(previewPanel.hidden));
  previewClose.addEventListener('click',()=>setPreviewOpen(false));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!previewPanel.hidden)setPreviewOpen(false);});

  const nav=document.querySelector('.bb-profile-settings-nav');
  const links=Array.from(nav.querySelectorAll('a[href^="#"]'));
  const sections=links.map(a=>$(a.getAttribute('href').slice(1))).filter(Boolean);
  const toggle=$('bbProfileNavToggle');
  const layout=document.querySelector('.bb-profile-editor-layout');
  toggle.addEventListener('click',()=>{
    const expanded=toggle.getAttribute('aria-expanded')!=='true';
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.setAttribute('aria-label',expanded?'Contraer menú del perfil':'Expandir menú del perfil');
    toggle.title=expanded?'Contraer menú':'Expandir menú';
    layout.classList.toggle('is-nav-expanded',expanded);
  });
  function activate(id){
    sections.forEach(section=>{section.hidden=section.id!==id;});
    links.forEach(link=>{
      const selected=link.getAttribute('href')==='#'+id;
      link.classList.toggle('is-current',selected);
      if(selected)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
  }
  links.forEach(link=>link.addEventListener('click',event=>{
    event.preventDefault();
    const id=link.getAttribute('href').slice(1);
    activate(id);
  }));
  activate('bbProfileIdentity');
}
initProfileTabs();
function setDirty(){const dirty=!loading&&snapshot()!==savedSnapshot;$('bbProfileChangeState').dataset.dirty=String(dirty);$('bbProfileChangeText').textContent=dirty?'Tienes cambios sin guardar':'Sin cambios pendientes';cancel.disabled=!dirty;save.disabled=loading||!dirty;}
function setImage(el,url,placeholder){if(!url){el.hidden=true;el.removeAttribute('src');if(placeholder)placeholder.hidden=false;return;}el.onload=()=>{el.hidden=false;if(placeholder)placeholder.hidden=true;};el.onerror=()=>{el.hidden=true;if(placeholder)placeholder.hidden=false;};el.src=url;}
function render(canvas,c,list){c.clearRect(0,0,canvas.width,canvas.height);list.forEach(line=>{if(!line.points||!line.points.length)return;c.beginPath();c.strokeStyle=line.color;c.lineWidth=line.width;c.lineCap='round';c.lineJoin='round';line.points.forEach((p,i)=>{const x=p.x*canvas.width,y=p.y*canvas.height;i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();});}
function safeSocialUrl(key,value){try{const url=new URL(String(value||'').trim()),host=url.hostname.toLowerCase();return url.protocol==='https:'&&!url.username&&!url.password&&hosts[key].some(domain=>host===domain||host.endsWith('.'+domain))?url.toString():'';}catch(_){return '';}}
function renderSocialPreview(){const root=$('bbProfilePreviewSocials');root.replaceChildren();let count=0;const socials=getSocials();keys.forEach(k=>{const url=safeSocialUrl(k,socials[k]);if(!url)return;const a=document.createElement('a');a.textContent=labels[k];a.href=url;a.target='_blank';a.rel='noopener noreferrer';root.appendChild(a);count++;});if(!count){const empty=document.createElement('span');empty.className='bb-profile-social-empty';empty.textContent='Tus redes aparecerán aquí.';root.appendChild(empty);}}
function preview(){render(draw,ctx,strokes);const name=f.bbProfileAlias.value.trim()||f.bbProfileUsername.value.trim()||'Tu nombre';$('bbProfileDisplayName').textContent=name;$('bbProfileHandle').textContent='@'+(f.bbProfileUsername.value.trim()||'usuario');const bubble=$('bbProfilePreviewStatus');bubble.textContent=f.bbProfileStatusInput.value.trim();bubble.hidden=!bubble.textContent;$('bbProfilePreviewBio').textContent=f.bbProfileBio.value.trim()||'Tu biografía aparecerá aquí.';setImage($('bbProfileAvatarImage'),f.bbProfileAvatarAdult.checked?'':(f.bbProfileAvatarUrl.value.trim()||defaultAvatar),$('bbProfileAvatarFallback'));setImage($('bbProfileBannerImage'),f.bbProfileBannerUrl.value.trim(),null);$('bbProfileBannerImage').style.filter=f.bbProfileBannerAdult.checked?'blur(9px)':'none';$('bbProfileBanner').style.background='linear-gradient(120deg,'+f.bbProfileBannerColor.value+','+f.bbProfileBannerGradient.value+')';$('bbProfileBanner').style.setProperty('--bb-profile-accent',f.bbProfileAccentColor.value);$('bbProfilePreviewCard').style.setProperty('--bb-profile-accent',f.bbProfileAccentColor.value);render($('bbProfileBannerCanvas'),$('bbProfileBannerCanvas').getContext('2d'),strokes);renderSocialPreview();setDirty();}
function pos(e){const r=draw.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
draw.addEventListener('pointerdown',e=>{e.preventDefault();draw.setPointerCapture(e.pointerId);active={color:$('bbProfileDrawColor').value,width:Number($('bbProfileDrawWidth').value),points:[pos(e)]};strokes.push(active);preview();});
draw.addEventListener('pointermove',e=>{if(!active)return;active.points.push(pos(e));preview();});
['pointerup','pointercancel','lostpointercapture'].forEach(t=>draw.addEventListener(t,()=>{active=null;preview();}));
$('bbProfileStatusDelete').addEventListener('click',async()=>{if(!f.bbProfileStatusInput.value.trim())return;const button=$('bbProfileStatusDelete');button.disabled=true;try{const r=await fetch('/api/auth/profile/status',{method:'DELETE',credentials:'same-origin',headers:{Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'No se pudo eliminar el estado.');f.bbProfileStatusInput.value='';f.bbProfileStatusDuration.value='never';preview();if(savedSnapshot){const baseline=JSON.parse(savedSnapshot);baseline.values.bbProfileStatusInput='';baseline.values.bbProfileStatusDuration='never';savedSnapshot=JSON.stringify(baseline);}setStatus('Mensaje de estado eliminado.','success');}catch(error){setStatus(error.message||'No se pudo eliminar el estado.','error');}finally{button.disabled=false;setDirty();}});
$('bbProfileUndo').addEventListener('click',()=>{strokes.pop();preview();});
$('bbProfileClear').addEventListener('click',()=>{strokes=[];preview();});
ids.forEach(id=>{f[id].addEventListener('input',preview);f[id].addEventListener('change',preview);});
keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).addEventListener('input',preview));
function socialsValid(){return keys.every(k=>{const v=$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value.trim();if(!v)return true;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&hosts[k].some(h=>u.hostname===h||u.hostname.endsWith('.'+h));}catch(_){return false;}});}
function imageUrl(v){if(!v.trim())return true;if(v.startsWith('data:image/webp;base64,'))return true;try{return new URL(v).protocol==='https:';}catch(_){return false;}}
async function convertProfileImage(file,kind){
 if(!file)return '';
 const limits=kind==='avatar'?{bytes:200*1024,width:512,height:512}:{bytes:500*1024,width:1600,height:600};
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Selecciona una imagen JPG, PNG o WebP.');
 if(file.size>8*1024*1024)throw new Error('La imagen original supera el límite de 8 MB.');
 let bitmap;
 try{bitmap=await createImageBitmap(file);}catch(_){throw new Error('No se pudo abrir la imagen seleccionada.');}
 try{
  const scale=Math.min(1,limits.width/bitmap.width,limits.height/bitmap.height);
  const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d');if(!context)throw new Error('Tu navegador no pudo procesar la imagen.');
  context.drawImage(bitmap,0,0,width,height);
  let quality=0.86,data='';
  for(let attempt=0;attempt<7;attempt++){
   data=canvas.toDataURL('image/webp',quality);
   const encoded=data.slice(data.indexOf(',')+1);
   if(encoded.length*0.75<=limits.bytes)return data;
   quality-=0.09;
  }
  throw new Error('La imagen convertida sigue siendo demasiado grande. Usa una imagen más pequeña.');
 }finally{bitmap.close?.();}
}
async function handleProfileImage(fileInput,hiddenInput,kind){
 const file=fileInput.files&&fileInput.files[0];if(!file)return;
 const oldValue=hiddenInput.value;fileInput.disabled=true;
 setStatus('Convirtiendo imagen a WebP…','');
 try{hiddenInput.value=await convertProfileImage(file,kind);preview();setStatus('Imagen convertida a WebP y lista para guardar.','success');}
 catch(error){hiddenInput.value=oldValue;fileInput.value='';setStatus(error.message||'No se pudo convertir la imagen.','error');}
 finally{fileInput.disabled=false;setDirty();}
}
$('bbProfileAvatarFile').addEventListener('change',()=>handleProfileImage($('bbProfileAvatarFile'),f.bbProfileAvatarUrl,'avatar'));
$('bbProfileBannerFile').addEventListener('change',()=>handleProfileImage($('bbProfileBannerFile'),f.bbProfileBannerUrl,'banner'));
$('bbProfileAvatarClear').addEventListener('click',()=>{f.bbProfileAvatarUrl.value='';$('bbProfileAvatarFile').value='';preview();});
$('bbProfileBannerClear').addEventListener('click',()=>{f.bbProfileBannerUrl.value='';$('bbProfileBannerFile').value='';preview();});
function restore(snapshotText){const data=JSON.parse(snapshotText);ids.forEach(id=>{const el=f[id],v=data.values[id];if(el.type==='checkbox')el.checked=!!v;else el.value=v;});keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value=data.socials[k]||'');strokes=data.strokes||[];render(draw,ctx,strokes);preview();}
cancel.addEventListener('click',()=>{if(!savedSnapshot)return;if(!confirm('¿Descartar todos los cambios que aún no has guardado?'))return;restore(savedSnapshot);setStatus('Se descartaron tus cambios.','');});
window.addEventListener('beforeunload',e=>{if(savedSnapshot&&snapshot()!==savedSnapshot){e.preventDefault();e.returnValue='';}});
fetch('/api/auth/profile',{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'}).then(r=>{if(r.status===401){login.hidden=false;return null;}if(!r.ok)throw new Error('No se pudo cargar tu perfil.');return r.json();}).then(d=>{if(!d)return;if(!d.enabled||!d.profile){enablePanel.hidden=false;card.hidden=true;loading=false;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();return;}const p=d.profile;defaultAvatar=p.defaultAvatarUrl||'';const safeText=value=>(typeof value==='string'&&value!=='[object Object]'?value:(typeof value==='number'?String(value):''));f.bbProfileUsername.value=safeText(p.username);f.bbProfileAlias.value=safeText(p.alias);f.bbProfileAvatarUrl.value=safeText(p.avatarUrl);f.bbProfileBannerUrl.value=safeText(p.bannerUrl);f.bbProfileStatusInput.value=safeText(p.status);f.bbProfileStatusDuration.value=p.statusDuration||'never';f.bbProfileBio.value=safeText(p.bio);f.bbProfileBannerColor.value=p.bannerColor||'#315f91';f.bbProfileBannerGradient.value=p.bannerGradient||'#6686aa';f.bbProfileAccentColor.value=p.accentColor||'#107c10';f.bbProfileVisibility.value=p.visibility||'public';f.bbProfileBioVisibility.value=p.bioVisibility||'public';f.bbProfileStatusVisibility.value=p.statusVisibility||'public';f.bbProfileSocialsVisibility.value=p.socialsVisibility||'public';f.bbProfileAvatarVisibility.value=p.avatarVisibility||'public';f.bbProfileBannerVisibility.value=p.bannerVisibility||'public';f.bbProfileAvatarAdult.checked=!!p.avatarAdult;f.bbProfileBannerAdult.checked=!!p.bannerAdult;keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value=(p.socials||{})[k]||'');try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){strokes=[];}render(draw,ctx,strokes);card.hidden=false;loading=false;savedSnapshot=snapshot();preview();$('bbProfilePublicLink').href='/profile/'+encodeURIComponent(p.username||'');$('bbProfilePublicLink').textContent=location.origin+'/profile/'+(p.username||'');if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();}).catch(e=>{loading=false;setStatus(e.message,'error');card.hidden=false;});
enableButton.addEventListener('click',async()=>{enableButton.disabled=true;enableStatus.textContent='Habilitando perfil…';enableStatus.dataset.state='';try{const r=await fetch('/api/auth/profile/enable',{method:'POST',credentials:'same-origin',headers:{Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'No se pudo habilitar el perfil.');enablePanel.hidden=true;const refreshed=await fetch('/api/auth/profile',{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'});const data=await refreshed.json();if(!refreshed.ok||!data.enabled||!data.profile)throw new Error('El perfil se creó, pero no se pudo cargar. Recarga la página.');const p=data.profile;defaultAvatar=p.defaultAvatarUrl||'';f.bbProfileUsername.value=p.username||'';f.bbProfileAlias.value=p.alias||'';f.bbProfileAvatarUrl.value=p.avatarUrl||'';f.bbProfileBannerUrl.value=p.bannerUrl||'';f.bbProfileStatusInput.value=p.status||'';f.bbProfileStatusDuration.value=p.statusDuration||'never';f.bbProfileBio.value=p.bio||'';f.bbProfileBannerColor.value=p.bannerColor||'#315f91';f.bbProfileBannerGradient.value=p.bannerGradient||'#6686aa';f.bbProfileAccentColor.value=p.accentColor||'#107c10';f.bbProfileVisibility.value=p.visibility||'public';f.bbProfileBioVisibility.value=p.bioVisibility||'public';f.bbProfileStatusVisibility.value=p.statusVisibility||'public';f.bbProfileSocialsVisibility.value=p.socialsVisibility||'public';f.bbProfileAvatarVisibility.value=p.avatarVisibility||'public';f.bbProfileBannerVisibility.value=p.bannerVisibility||'public';f.bbProfileAvatarAdult.checked=!!p.avatarAdult;f.bbProfileBannerAdult.checked=!!p.bannerAdult;keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value=(p.socials||{})[k]||'');try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){strokes=[];}card.hidden=false;loading=false;savedSnapshot=snapshot();preview();$('bbProfilePublicLink').href='/profile/'+encodeURIComponent(p.username||'');$('bbProfilePublicLink').textContent=location.origin+'/profile/'+(p.username||'');if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();setStatus('Perfil habilitado correctamente.','success');}catch(error){enablePanel.hidden=false;enableStatus.textContent=error.message||'No se pudo habilitar el perfil.';enableStatus.dataset.state='error';}finally{enableButton.disabled=false;}});
deleteButton.addEventListener('click',async()=>{if(!confirm('¿Eliminar tu perfil de Blogbaza? Se borrarán el perfil y sus personalizaciones, pero tu conexión con Discord seguirá activa.'))return;deleteButton.disabled=true;setStatus('Eliminando perfil…','');try{const r=await fetch('/api/auth/profile',{method:'DELETE',credentials:'same-origin',headers:{Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'No se pudo eliminar el perfil.');card.hidden=true;enablePanel.hidden=false;enableStatus.textContent='Perfil eliminado. Tu cuenta de Discord continúa conectada.';enableStatus.dataset.state='success';savedSnapshot=null;loading=true;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();}catch(error){setStatus(error.message||'No se pudo eliminar el perfil.','error');}finally{deleteButton.disabled=false;}});
form.addEventListener('submit',async e=>{e.preventDefault();const username=f.bbProfileUsername.value.trim(),bio=f.bbProfileBio.value.trim(),state=f.bbProfileStatusInput.value.trim();if(!/^[A-Za-z0-9_.-]{3,32}$/.test(username)){setStatus('El nombre debe tener entre 3 y 32 caracteres válidos.','error');return;}if(blockedText(bio)||blockedText(state)){alert('Este texto contiene palabras prohibidas por las reglas de Blogbaza. Publicarlo puede provocar sanciones o un baneo.');setStatus('Corrige el texto antes de guardar.','error');return;}if(!imageUrl(f.bbProfileAvatarUrl.value)||!imageUrl(f.bbProfileBannerUrl.value)){setStatus('Las imágenes deben usar enlaces HTTPS válidos.','error');return;}if(!socialsValid()){setStatus('Revisa los enlaces: solo se aceptan dominios oficiales HTTPS.','error');return;}if(strokes.length>80||JSON.stringify(strokes).length>24000){setStatus('El dibujo de la portada supera el límite permitido. Deshaz algunos trazos o limpia el lienzo.','error');return;}const submittedSnapshot=snapshot();save.disabled=true;cancel.disabled=true;setStatus('Guardando cambios…','');try{const r=await fetch('/api/auth/profile',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({username,alias:f.bbProfileAlias.value.trim(),avatarUrl:f.bbProfileAvatarUrl.value.trim(),bannerUrl:f.bbProfileBannerUrl.value.trim(),status:state,statusDuration:f.bbProfileStatusDuration.value,bio,socials:getSocials(),visibility:f.bbProfileVisibility.value,bioVisibility:f.bbProfileBioVisibility.value,statusVisibility:f.bbProfileStatusVisibility.value,socialsVisibility:f.bbProfileSocialsVisibility.value,avatarVisibility:f.bbProfileAvatarVisibility.value,bannerVisibility:f.bbProfileBannerVisibility.value,bannerColor:f.bbProfileBannerColor.value,bannerGradient:f.bbProfileBannerGradient.value,accentColor:f.bbProfileAccentColor.value,bannerDrawing:strokes,avatarAdult:f.bbProfileAvatarAdult.checked,bannerAdult:f.bbProfileBannerAdult.checked})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'No se pudieron guardar los cambios.');savedSnapshot=submittedSnapshot;$('bbProfilePublicLink').href='/profile/'+encodeURIComponent(username);$('bbProfilePublicLink').textContent=location.origin+'/profile/'+username;setStatus('Perfil actualizado correctamente.','success');preview();}catch(err){if(/palabras|pornográf|explícito/i.test(err.message))alert(err.message);setStatus(err.message||'Error al guardar.','error');}finally{setDirty();}});
})();