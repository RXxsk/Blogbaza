(function(){
'use strict';
const $=id=>document.getElementById(id);
const username=decodeURIComponent(location.pathname.replace(/^\/profile\//,'').replace(/\/$/,''));
function setImage(el,url,placeholder){if(!url){el.hidden=true;if(placeholder)placeholder.hidden=false;return;}el.onload=()=>{el.hidden=false;if(placeholder)placeholder.hidden=true;};el.onerror=()=>{el.hidden=true;if(placeholder)placeholder.hidden=false;};el.src=url;}
fetch('/api/profiles/'+encodeURIComponent(username),{headers:{Accept:'application/json'},cache:'no-store'}).then(r=>r.json().then(data=>({ok:r.ok,data}))).then(({ok,data})=>{
 if(!ok||!data.success)throw new Error(data.error||'Este perfil no está disponible.');
 const p=data.profile;$('bbPublicName').textContent=p.username;$('bbPublicHandle').textContent='@'+p.username;$('bbPublicStatus').textContent=p.status||'';$('bbPublicBio').textContent=p.bio||'Este usuario todavía no ha escrito una biografía.';
 $('bbPublicBanner').style.background='linear-gradient(120deg,'+(p.bannerColor||'#315f91')+','+(p.bannerGradient||'#6686aa')+')';$('bbPublicBanner').style.setProperty('--bb-profile-accent',p.accentColor||'#107c10');
 setImage($('bbPublicAvatar'),p.avatarUrl,$('bbPublicAvatarFallback'));setImage($('bbPublicBannerImage'),p.bannerUrl,null);
 const canvas=$('bbPublicDrawing'),ctx=canvas.getContext('2d');canvas.width=960;canvas.height=260;let strokes=[];try{strokes=JSON.parse(p.bannerDrawing||'[]');}catch(_){}
 strokes.forEach(line=>{if(!line.points||!line.points.length)return;ctx.beginPath();ctx.strokeStyle=line.color;ctx.lineWidth=line.width;ctx.lineCap='round';ctx.lineJoin='round';line.points.forEach((pt,i)=>{const x=pt.x*canvas.width,y=pt.y*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();});
 const labels={youtube:'YouTube',discord:'Discord',github:'GitHub',instagram:'Instagram',x:'X',tiktok:'TikTok',twitch:'Twitch',facebook:'Facebook'};
 Object.entries(p.socials||{}).forEach(([key,url])=>{if(!url||!labels[key])return;const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=labels[key];$('bbPublicSocials').appendChild(a);});
 if(p.xbox&&p.xbox.gamertag){
  const xboxRoot=$('bbPublicXbox');xboxRoot.hidden=false;
  $('bbPublicXboxGamertag').textContent=p.xbox.gamertag;
  $('bbPublicXboxGamerscore').textContent=Number.isFinite(Number(p.xbox.gamerscore))?Number(p.xbox.gamerscore).toLocaleString('es-MX'):'—';
  const badges=$('bbPublicXboxBadges'),message=$('bbPublicXboxMessage');
  const progress=p.xbox.achievementProgress||{};
  $('bbPublicXboxPercentage').textContent=Number.isFinite(Number(progress.percentage))?Math.max(0,Math.min(100,Number(progress.percentage)))+'%':'—';
  const achievements=Array.isArray(p.xbox.achievements)?p.xbox.achievements:[];
  achievements.filter(item=>item.icon).forEach(item=>{
   const badge=document.createElement('span');badge.className='bb-public-xbox-badge-icon';
   const img=document.createElement('img');img.src=item.icon;img.alt=item.name||'Xbox Achievement';img.title=(item.name||'Xbox Achievement')+(item.description?' — '+item.description:'');img.loading='lazy';img.referrerPolicy='no-referrer';
   img.onerror=()=>badge.remove();badge.appendChild(img);badges.appendChild(badge);
  });
  if(!achievements.some(item=>item.icon)){message.hidden=false;message.textContent=p.xbox.configured===false?'La conexión de Xbox todavía no está configurada.':'No hay insignias públicas disponibles para mostrar.';}
  if(p.xbox.error){message.hidden=false;message.textContent='No se pudieron actualizar los datos de Xbox en este momento.';}
 }
 $('bbPublicCard').hidden=false;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();
}).catch(e=>{$('bbPublicErrorText').textContent=e.message;$('bbPublicError').hidden=false;if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons();});
})();