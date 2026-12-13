(function(){
'use strict';
const $=id=>document.getElementById(id);
const username=decodeURIComponent(location.pathname.replace(/^\/profile\//,'').replace(/\/$/,''));
function setImage(el,url,placeholder){if(!url){el.hidden=true;if(placeholder)placeholder.hidden=false;return;}el.onload=()=>{el.hidden=false;if(placeholder)placeholder.hidden=true;};el.onerror=()=>{el.hidden=true;if(placeholder)placeholder.hidden=false;};el.src=url;}
fetch('/api/profiles/'+encodeURIComponent(username),{headers:{Accept:'application/json'},cache:'no-store'}).then(async r=>{
 let data;
 try{data=await r.json();}catch(_){if(r.status===404)throw new Error('Revisa si el nombre de usuario está correcto.');throw new Error('No se pudo cargar el perfil. Inténtalo de nuevo.');}
 if(!r.ok||!data.success){const message=String(data.error||'');if(r.status===404||/no encontrado|no existe|not found/i.test(message))throw new Error('Revisa si el nombre de usuario está correcto.');throw new Error(message||'Este perfil no está disponible.');}
 return data;
}).then(data=>{
 const p=data.profile;$('bbPublicName').textContent=p.username;$('bbPublicHandle').textContent='@'+p.username;const statusBubble=$('bbPublicStatus');statusBubble.textContent=p.status||'';statusBubble.hidden=!statusBubble.textContent;if(p.statusExpiresAt){const remaining=Date.parse(p.statusExpiresAt)-Date.now();if(remaining>0)window.setTimeout(()=>{statusBubble.hidden=true;},remaining);}$('bbPublicBio').textContent=p.bio||'Este usuario todavía no ha escrito una biografía.';
 $('bbPublicBanner').style.background='linear-gradient(120deg,'+(p.bannerColor||'#315f91')+','+(p.bannerGradient||'#6686aa')+')';$('bbPublicBanner').style.setProperty('--bb-profile-accent',p.accentColor||'#107c10');
 setImage($('bbPublicAvatar'),p.avatarUrl,$('bbPublicAvatarFallback'));setImage($('bbPublicBannerImage'),p.bannerUrl,null);
 const canvas=$('bbPublicDrawing'),ctx=canvas.getContext('2d');canvas.width=960;canvas.height=260;let strokes=[];try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){}
 strokes.forEach(line=>{if(!line.points||!line.points.length)return;ctx.beginPath();ctx.strokeStyle=line.color;ctx.lineWidth=line.width;ctx.lineCap='round';ctx.lineJoin='round';line.points.forEach((pt,i)=>{const x=pt.x*canvas.width,y=pt.y*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();});
 const labels={youtube:'YouTube',discord:'Discord',github:'GitHub',instagram:'Instagram',x:'X',tiktok:'TikTok',twitch:'Twitch',facebook:'Facebook'};
 Object.entries(p.socials||{}).forEach(([key,url])=>{if(!url||!labels[key])return;const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=labels[key];$('bbPublicSocials').appendChild(a);});
 $('bbPublicCard').hidden=false;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
}).catch(e=>{$('bbPublicErrorText').textContent=e.message;$('bbPublicError').hidden=false;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();});
})();