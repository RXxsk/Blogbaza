(function(){
'use strict';
const $=id=>document.getElementById(id),card=$('bbProfileCard'),login=$('bbProfileLogin'),form=$('bbProfileForm'),save=$('bbProfileSave'),cancel=$('bbProfileCancel'),status=$('bbProfileStatus'),draw=$('bbProfileDrawCanvas'),ctx=draw.getContext('2d');
const ids=['bbProfileUsername','bbProfileStatusInput','bbProfileBio','bbProfileAvatarUrl','bbProfileBannerUrl','bbProfileAvatarAdult','bbProfileBannerAdult','bbProfileBannerColor','bbProfileBannerGradient','bbProfileAccentColor','bbProfileVisibility'];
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
  const nav=document.querySelector('.bb-profile-settings-nav');
  const links=Array.from(nav.querySelectorAll('a[href^="#"]'));
  const sections=links.map(a=>$(a.getAttribute('href').slice(1))).filter(Boolean);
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
function renderSocialPreview(){const root=$('bbProfilePreviewSocials');root.replaceChildren();let count=0;const socials=getSocials();keys.forEach(k=>{const url=socials[k];if(!url)return;const a=document.createElement('a');a.textContent=labels[k];a.href=url;a.target='_blank';a.rel='noopener noreferrer';root.appendChild(a);count++;});if(!count){const empty=document.createElement('span');empty.className='bb-profile-social-empty';empty.textContent='Tus redes aparecerán aquí.';root.appendChild(empty);}}
function preview(){render(draw,ctx,strokes);const name=f.bbProfileUsername.value.trim()||'Tu nombre';$('bbProfileDisplayName').textContent=name;$('bbProfileHandle').textContent='@'+(f.bbProfileUsername.value.trim()||'usuario');$('bbProfilePreviewStatus').textContent=f.bbProfileStatusInput.value.trim();$('bbProfilePreviewBio').textContent=f.bbProfileBio.value.trim()||'Tu biografía aparecerá aquí.';setImage($('bbProfileAvatarImage'),f.bbProfileAvatarAdult.checked?'':(f.bbProfileAvatarUrl.value.trim()||defaultAvatar),$('bbProfileAvatarFallback'));setImage($('bbProfileBannerImage'),f.bbProfileBannerAdult.checked?'':f.bbProfileBannerUrl.value.trim(),null);$('bbProfileBanner').style.background='linear-gradient(120deg,'+f.bbProfileBannerColor.value+','+f.bbProfileBannerGradient.value+')';$('bbProfileBanner').style.setProperty('--bb-profile-accent',f.bbProfileAccentColor.value);$('bbProfilePreviewCard').style.setProperty('--bb-profile-accent',f.bbProfileAccentColor.value);render($('bbProfileBannerCanvas'),$('bbProfileBannerCanvas').getContext('2d'),strokes);renderSocialPreview();setDirty();}
function pos(e){const r=draw.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
draw.addEventListener('pointerdown',e=>{e.preventDefault();draw.setPointerCapture(e.pointerId);active={color:$('bbProfileDrawColor').value,width:Number($('bbProfileDrawWidth').value),points:[pos(e)]};strokes.push(active);preview();});
draw.addEventListener('pointermove',e=>{if(!active)return;active.points.push(pos(e));preview();});
['pointerup','pointercancel','lostpointercapture'].forEach(t=>draw.addEventListener(t,()=>{active=null;preview();}));
$('bbProfileUndo').addEventListener('click',()=>{strokes.pop();preview();});
$('bbProfileClear').addEventListener('click',()=>{strokes=[];preview();});
ids.forEach(id=>{f[id].addEventListener('input',preview);f[id].addEventListener('change',preview);});
keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).addEventListener('input',preview));
function socialsValid(){return keys.every(k=>{const v=$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value.trim();if(!v)return true;try{const u=new URL(v);return u.protocol==='https:'&&hosts[k].some(h=>u.hostname===h||u.hostname.endsWith('.'+h));}catch(_){return false;}});}
function imageUrl(v){if(!v.trim())return true;try{return new URL(v).protocol==='https:';}catch(_){return false;}}
function restore(snapshotText){const data=JSON.parse(snapshotText);ids.forEach(id=>{const el=f[id],v=data.values[id];if(el.type==='checkbox')el.checked=!!v;else el.value=v;});keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value=data.socials[k]||'');strokes=data.strokes||[];render(draw,ctx,strokes);preview();}
cancel.addEventListener('click',()=>{if(!savedSnapshot)return;if(!confirm('¿Descartar todos los cambios que aún no has guardado?'))return;restore(savedSnapshot);setStatus('Se descartaron tus cambios.','');});
window.addEventListener('beforeunload',e=>{if(savedSnapshot&&snapshot()!==savedSnapshot){e.preventDefault();e.returnValue='';}});
fetch('/api/auth/profile',{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'}).then(r=>{if(r.status===401){login.hidden=false;return null;}if(!r.ok)throw new Error('No se pudo cargar tu perfil.');return r.json();}).then(d=>{if(!d||!d.profile)return;const p=d.profile;defaultAvatar=p.defaultAvatarUrl||'';const safeText=value=>(typeof value==='string'&&value!=='[object Object]'?value:(typeof value==='number'?String(value):''));f.bbProfileUsername.value=safeText(p.username);f.bbProfileAvatarUrl.value=safeText(p.avatarUrl);f.bbProfileBannerUrl.value=safeText(p.bannerUrl);f.bbProfileStatusInput.value=safeText(p.status);f.bbProfileBio.value=safeText(p.bio);f.bbProfileBannerColor.value=p.bannerColor||'#315f91';f.bbProfileBannerGradient.value=p.bannerGradient||'#6686aa';f.bbProfileAccentColor.value=p.accentColor||'#107c10';f.bbProfileVisibility.value=p.visibility||'public';f.bbProfileAvatarAdult.checked=!!p.avatarAdult;f.bbProfileBannerAdult.checked=!!p.bannerAdult;keys.forEach(k=>$('bbSocial'+k[0].toUpperCase()+k.slice(1)).value=(p.socials||{})[k]||'');try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){strokes=[];}render(draw,ctx,strokes);card.hidden=false;loading=false;savedSnapshot=snapshot();preview();$('bbProfilePublicLink').href='/profile/'+encodeURIComponent(p.username||'');$('bbProfilePublicLink').textContent=location.origin+'/profile/'+(p.username||'');if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();}).catch(e=>{loading=false;setStatus(e.message,'error');card.hidden=false;});
form.addEventListener('submit',async e=>{e.preventDefault();const username=f.bbProfileUsername.value.trim(),bio=f.bbProfileBio.value.trim(),state=f.bbProfileStatusInput.value.trim();if(!/^[A-Za-z0-9_.-]{3,32}$/.test(username)){setStatus('El nombre debe tener entre 3 y 32 caracteres válidos.','error');return;}if(blockedText(bio)||blockedText(state)){alert('Este texto contiene palabras prohibidas por las reglas de Blogbaza. Publicarlo puede provocar sanciones o un baneo.');setStatus('Corrige el texto antes de guardar.','error');return;}if(!imageUrl(f.bbProfileAvatarUrl.value)||!imageUrl(f.bbProfileBannerUrl.value)){setStatus('Las imágenes deben usar enlaces HTTPS válidos.','error');return;}if(!socialsValid()){setStatus('Revisa los enlaces: solo se aceptan dominios oficiales HTTPS.','error');return;}save.disabled=true;cancel.disabled=true;setStatus('Guardando cambios…','');try{const r=await fetch('/api/auth/profile',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({username,avatarUrl:f.bbProfileAvatarUrl.value.trim(),bannerUrl:f.bbProfileBannerUrl.value.trim(),status,bio,socials:getSocials(),visibility:f.bbProfileVisibility.value,bannerColor:f.bbProfileBannerColor.value,bannerGradient:f.bbProfileBannerGradient.value,accentColor:f.bbProfileAccentColor.value,bannerDrawing:strokes,avatarAdult:f.bbProfileAvatarAdult.checked,bannerAdult:f.bbProfileBannerAdult.checked})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'No se pudieron guardar los cambios.');savedSnapshot=snapshot();$('bbProfilePublicLink').href='/profile/'+encodeURIComponent(username);$('bbProfilePublicLink').textContent=location.origin+'/profile/'+username;setStatus('Perfil actualizado correctamente.','success');preview();}catch(err){if(/palabras|pornográf|explícito/i.test(err.message))alert(err.message);setStatus(err.message||'Error al guardar.','error');}finally{setDirty();}});
})();