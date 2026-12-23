(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = '/api';
  let currentTicketId = '';
  let ticketCache = null;
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function dateLabel(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'});
  }
  async function request(url, options) {
    const response = await fetch(api + url, Object.assign({credentials:'same-origin',headers:{Accept:'application/json'}},options || {}));
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) throw new Error('AUTH_REQUIRED');
    if (!response.ok || !data.success) throw new Error(data.error || 'No se pudo completar la solicitud.');
    return data;
  }
  function refreshIcons() { if (window.lucide) window.lucide.createIcons(); }
  function openNoticePreview(item) {
    const dialog=$('bbNoticePreview'); if(!dialog) return;
    $('bbNoticePreviewTitle').textContent=item.title||'Aviso de Blogbaza';
    $('bbNoticePreviewDate').textContent=dateLabel(item.created_at);
    $('bbNoticePreviewMessage').textContent=item.message||'';
    const link=$('bbNoticePreviewLink');
    if(item.url){link.href=item.url;link.hidden=false;}else{link.removeAttribute('href');link.hidden=true;}
    if(typeof dialog.showModal==='function'&&!dialog.open) dialog.showModal(); else dialog.setAttribute('open','');
    lockReportPreviewBackground();
    refreshIcons();
  }
  function showEmpty(container, text) { container.innerHTML = '<p class="bb-notifications-empty-text">'+escapeHtml(text)+'</p>'; }
  function reportStatusText(status) {
    return ({open:'Recibido',reviewing:'En revisión',resolved:'Resuelto',dismissed:'Descartado'})[String(status||'').toLowerCase()] || 'Actualización';
  }
  function reportReasonText(reason) {
    const value=String(reason||'').replace(/[_-]+/g,' ').trim();
    return value ? value.charAt(0).toLocaleUpperCase('es-MX')+value.slice(1) : 'No especificado';
  }
  async function openReportPreview(item) {
    const dialog=$('bbReportPreview'),content=$('bbReportPreviewContent');
    if(!dialog||!content) return;
    $('bbReportPreviewTitle').textContent='Reporte de '+(item.title||'repositorio').replace(/^Reporte\s*/i,'');
    content.innerHTML='<p class="bb-notifications-empty-text">Cargando los detalles del reporte…</p>';
    if(typeof dialog.showModal==='function'&&!dialog.open) dialog.showModal(); else dialog.setAttribute('open','');
    refreshIcons();
    if(!item.report_id) {
      content.innerHTML='<div class="bb-report-preview-status"><span>Estado</span><strong>'+escapeHtml(reportStatusLabel(item)||'Actualización del reporte')+'</strong></div><section class="bb-report-preview-block"><h3>Actualización</h3><p>'+escapeHtml(item.message||'No hay más detalles disponibles para este aviso.')+'</p></section><p class="bb-report-preview-date">'+escapeHtml(dateLabel(item.created_at))+'</p>';
      return;
    }
    try {
      const data=await request('/reports/'+encodeURIComponent(item.report_id));
      const report=data.report||{};
      const status=reportStatusText(report.status);
      content.innerHTML='<article class="bb-report-sheet"><div class="bb-report-sheet-brand"><span class="bb-report-sheet-mark"><i data-lucide="file-text"></i></span><div><span>DOCUMENTO DE SOPORTE</span><strong>Blogbaza · Reporte de repositorio</strong></div></div><div class="bb-report-sheet-title"><div><span>REPORTE</span><h3>'+escapeHtml(report.repo_title||'Repositorio sin nombre')+'</h3></div><span class="bb-report-sheet-status">'+escapeHtml(status)+'</span></div><dl class="bb-report-sheet-meta"><div><dt>Folio</dt><dd>'+escapeHtml(report.id||'—')+'</dd></div><div><dt>Fecha de envío</dt><dd>'+escapeHtml(dateLabel(report.created_at)||'—')+'</dd></div><div><dt>ID del repositorio</dt><dd>'+escapeHtml(report.repo_id||'—')+'</dd></div><div><dt>Motivo</dt><dd>'+escapeHtml(reportReasonText(report.reason))+'</dd></div></dl><section class="bb-report-sheet-description"><h4>Descripción del reporte</h4><p>'+escapeHtml(report.details||'No se proporcionaron detalles adicionales.')+'</p></section><footer class="bb-report-sheet-footer">Este documento muestra la información registrada en tu reporte.</footer></article>';
    } catch(error) {
      content.innerHTML='<section class="bb-report-preview-block"><h3>No se pudo cargar el reporte</h3><p>'+escapeHtml(error.message==='AUTH_REQUIRED'?'Tu sesión de Discord ya no está activa.':error.message)+'</p><p class="bb-report-preview-details">'+escapeHtml(item.message||'')+'</p></section>';
    }
    refreshIcons();
  }
  function reportStatusLabel(item) {
    if (item.type !== 'report_status') return '';
    const text = String((item.title || '') + ' ' + (item.message || '')).toLocaleLowerCase('es-MX');
    if (/\b(en revisión|revisión|reviewing)\b/.test(text)) return 'En revisión';
    if (/\b(descartado|dismissed)\b/.test(text)) return 'Descartado';
    if (/\b(resuelto|resolved)\b/.test(text)) return 'Resuelto';
    return 'Actualización del reporte';
  }
  async function loadInbox() {
    try {
      const data = await request('/notifications');
      $('notificationsGuest').hidden = true;
      $('notificationsApp').hidden = false;
      renderNotifications(data.notifications || []);
      renderTickets(data.tickets || []);
      await refreshBell();
      const ticketFromUrl = new URLSearchParams(location.search).get('ticket');
      if (ticketFromUrl) await openTicket(ticketFromUrl);
    } catch (error) {
      if (error.message === 'AUTH_REQUIRED') {
        $('notificationsGuest').hidden = false;
        $('notificationsApp').hidden = true;
      } else {
        $('notificationsApp').hidden = false;
        showEmpty($('notificationsList'), error.message);
      }
    }
  }
  function renderNotifications(items) {
    $('notificationsCount').textContent = items.length + (items.length === 1 ? ' aviso' : ' avisos');
    if (!items.length) return showEmpty($('notificationsList'),'No tienes notificaciones por ahora.');
    $('notificationsList').innerHTML = items.map(item => `
      <article class="bb-notification-card ${item.read_at ? '' : 'is-unread'}" data-notification-id="${escapeHtml(item.id)}">
        <div class="bb-notification-icon"><i data-lucide="${item.type === 'admin_notice' ? 'megaphone' : item.type === 'report_status' ? 'flag' : 'messages-square'}"></i></div>
        <div class="bb-notification-copy"><strong>${escapeHtml(item.title)}</strong>${reportStatusLabel(item) ? '<span class="bb-report-status-badge '+(reportStatusLabel(item)==='En revisión'?'is-reviewing':reportStatusLabel(item)==='Resuelto'?'is-resolved':reportStatusLabel(item)==='Descartado'?'is-dismissed':'')+'">'+escapeHtml(reportStatusLabel(item))+'</span>' : ''}<p>${escapeHtml(item.message)}</p><time>${escapeHtml(dateLabel(item.created_at))}</time></div>
        <div class="bb-notification-actions">
          <button type="button" data-notification-view="${escapeHtml(item.id)}">Ver</button>
          <button type="button" class="is-secondary" data-notification-ack="${escapeHtml(item.id)}">Enterado</button>
        </div>
      </article>`).join('');
    $('notificationsList').querySelectorAll('[data-notification-view]').forEach(button => button.addEventListener('click', async () => {
      const item = items.find(entry => entry.id === button.dataset.notificationView);
      if (!item) return;
      button.disabled = true;
      try {
        await request('/notifications/'+encodeURIComponent(item.id)+'/read',{method:'POST'});
        const isTicketReplyNotice = Boolean(item.ticket_id) && (
          item.type === 'ticket_reply' ||
          String(item.title || '').trim().toLocaleLowerCase('es-MX') === 'nueva respuesta de blogbaza'
        );
        if (item.type === 'admin_notice') {
          openNoticePreview(item);
        } else if (isTicketReplyNotice) {
          // Una respuesta del equipo siempre abre el chat; nunca la ficha de detalles del reporte.
          const reportDialog = $('bbReportPreview');
          if (reportDialog?.open) reportDialog.close();
          await openTicket(item.ticket_id);
          // Al abrir correctamente la conversación, el aviso se da por enterado
          // usando la misma acción del botón "Enterado" (se elimina de pendientes).
          await request('/notifications/'+encodeURIComponent(item.id)+'/ack',{method:'POST'});
          await loadInbox();
        } else if (item.type === 'report_status' || item.report_id) {
          await openReportPreview(item);
        } else if (item.ticket_id) {
          // Los avisos de apertura de ticket desde un reporte conservan la vista del reporte.
          const ticketData = await request('/tickets/'+encodeURIComponent(item.ticket_id));
          if (ticketData.ticket?.report_id) {
            await openReportPreview(Object.assign({},item,{report_id:ticketData.ticket.report_id}));
          } else {
            await openTicket(item.ticket_id);
          }
        } else if (item.url && item.url !== '/notifications.html') {
          location.href = item.url;
        } else {
          button.closest('.bb-notification-card')?.classList.remove('is-unread');
        }
        await refreshBell();
      } catch (error) {
        if (error.message === 'AUTH_REQUIRED') {
          $('notificationsGuest').hidden = false;
          $('notificationsApp').hidden = true;
        } else {
          const content=$('bbReportPreviewContent');
          const dialog=$('bbReportPreview');
          const isTicketReplyNotice = Boolean(item.ticket_id) && (
            item.type === 'ticket_reply' ||
            String(item.title || '').trim().toLocaleLowerCase('es-MX') === 'nueva respuesta de blogbaza'
          );
          if (dialog && content && item.type !== 'admin_notice' && !isTicketReplyNotice) {
            $('bbReportPreviewTitle').textContent='Reporte de repositorio';
            content.innerHTML='<section class="bb-report-preview-block"><h3>No se pudo abrir el reporte</h3><p>'+escapeHtml(error.message)+'</p></section>';
            if(!dialog.open) dialog.showModal();
          } else {
            alert(error.message);
          }
        }
      } finally {
        button.disabled = false;
      }
    }));
    $('notificationsList').querySelectorAll('[data-notification-ack]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await request('/notifications/'+encodeURIComponent(button.dataset.notificationAck)+'/ack',{method:'POST'}); await loadInbox(); }
      catch (error) { button.disabled = false; alert(error.message); }
    }));
    refreshIcons();
  }
  function renderTickets(items) {
    $('ticketsCount').textContent = items.length + (items.length === 1 ? ' ticket' : ' tickets');
    if (!items.length) return showEmpty($('ticketsList'),'Todavía no tienes tickets de soporte.');
    $('ticketsList').innerHTML = items.map(item => `
      <button type="button" class="bb-ticket-card" data-ticket-open="${escapeHtml(item.id)}">
        <span class="bb-ticket-card-avatar"><i data-lucide="headset"></i><i data-lucide="message-circle"></i></span>
        <span class="bb-ticket-card-main"><strong>${escapeHtml(item.subject)}</strong><span>${escapeHtml(item.last_message || 'Conversación sin mensajes')}</span><time>${escapeHtml(dateLabel(item.updated_at))}</time></span>
        <span class="bb-ticket-state ${item.status === 'open' ? 'is-open' : 'is-closed'}">${item.status === 'open' ? 'Abierto' : 'Cerrado'}</span>
        <i data-lucide="chevron-right"></i>
      </button>`).join('');
    $('ticketsList').querySelectorAll('[data-ticket-open]').forEach(button => button.addEventListener('click', () => openTicket(button.dataset.ticketOpen)));
    refreshIcons();
  }
  let ticketPollTimer=null, ticketPollBusy=false;
  function appendTicketMessages(messages, forceBottom=false) {
    const list=$('ticketMessages');
    if(!list) return;
    const nearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90;
    const known=new Set(Array.from(list.querySelectorAll('[data-ticket-message-id]')).map(node=>node.dataset.ticketMessageId));
    let added=0;
    if(!messages.length && !list.children.length) {
      showEmpty(list,'El historial de conversación ya no está disponible.');
      return;
    }
    list.querySelector('.bb-notifications-empty-text')?.remove();
    for(const message of messages) {
      if(!message.id || known.has(String(message.id))) continue;
      const article=document.createElement('article');
      article.className='bb-ticket-message '+(message.sender_type==='user'?'is-user':'is-admin');
      article.dataset.ticketMessageId=String(message.id);
      article.innerHTML='<span>'+(message.sender_type==='user'?'Tú':'Equipo Blogbaza')+'</span><p>'+escapeHtml(message.body)+'</p><time>'+escapeHtml(dateLabel(message.created_at))+'</time>';
      list.appendChild(article);
      known.add(String(message.id));
      added++;
    }
    if(added && (forceBottom || nearBottom)) list.scrollTop=list.scrollHeight;
    return added;
  }
  async function pollTicketMessages() {
    if(!currentTicketId || ticketPollBusy || document.visibilityState==='hidden' || !$('ticketPanel')?.open) return;
    const id=currentTicketId;
    ticketPollBusy=true;
    try {
      const data=await request('/tickets/'+encodeURIComponent(id));
      if(currentTicketId!==id || !$('ticketPanel')?.open) return;
      ticketCache=data;
      appendTicketMessages(data.messages||[]);
      $('ticketTypingIndicator').hidden=!data.typing;
      $('ticketStatus').textContent=data.ticket.status==='open'?'Abierto':'Cerrado';
      $('ticketStatus').classList.toggle('is-closed',data.ticket.status!=='open');
      $('ticketReplyForm').hidden=data.ticket.status!=='open';
      $('ticketClosedNotice').hidden=data.ticket.status==='open';
    } catch(error) {
      if(error.message==='AUTH_REQUIRED') {
        $('notificationsGuest').hidden=false;
        $('notificationsApp').hidden=true;
      }
    } finally { ticketPollBusy=false; }
  }
  function startTicketPolling() {
    if(ticketPollTimer) clearInterval(ticketPollTimer);
    ticketPollTimer=setInterval(pollTicketMessages,3000);
  }
  async function openTicket(id) {
    currentTicketId = id;
    const data = await request('/tickets/'+encodeURIComponent(id));
    if(currentTicketId!==id) return;
    ticketCache = data;
    const ticketDialog=$('ticketPanel');
    if(ticketDialog && !ticketDialog.open) ticketDialog.showModal();
    $('ticketTitle').textContent = data.ticket.subject || 'Ticket de soporte';
    $('ticketStatus').textContent = data.ticket.status === 'open' ? 'Abierto' : 'Cerrado';
    $('ticketStatus').classList.toggle('is-closed',data.ticket.status !== 'open');
    $('ticketMessages').innerHTML='';
    appendTicketMessages(data.messages || [],true);
    $('ticketReplyForm').hidden = data.ticket.status !== 'open';
    $('ticketClosedNotice').hidden = data.ticket.status === 'open';
    $('ticketFeedback').textContent = '';
    $('ticketReply').value = '';
    $('ticketTypingIndicator').hidden=true;
    refreshIcons();
    startTicketPolling();
    await refreshBell();
  }
  $('ticketPanel')?.addEventListener('close',()=>{stopUserTyping();$('ticketTypingIndicator').hidden=true;if(ticketPollTimer){clearInterval(ticketPollTimer);ticketPollTimer=null;}currentTicketId='';});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pollTicketMessages();});
  let userTypingHeartbeat=null,userTypingStopTimer=null,userTypingActive=false;
  async function setUserTyping(typing) {
    if(!currentTicketId)return;
    try{await request('/tickets/'+encodeURIComponent(currentTicketId)+'/typing',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({typing})});}catch{}
  }
  function stopUserTyping() {
    if(userTypingHeartbeat){clearInterval(userTypingHeartbeat);userTypingHeartbeat=null;}
    if(userTypingStopTimer){clearTimeout(userTypingStopTimer);userTypingStopTimer=null;}
    if(userTypingActive){userTypingActive=false;setUserTyping(false);}
  }
  function updateUserTyping() {
    const field=$('ticketReply');
    if(!currentTicketId||!$('ticketPanel')?.open||!field)return;
    if(field.value.trim()) {
      if(!userTypingActive){userTypingActive=true;setUserTyping(true);}
      if(userTypingHeartbeat)clearInterval(userTypingHeartbeat);
      userTypingHeartbeat=setInterval(()=>{if(userTypingActive)setUserTyping(true);},3000);
      if(userTypingStopTimer)clearTimeout(userTypingStopTimer);
      userTypingStopTimer=setTimeout(stopUserTyping,3800);
    } else stopUserTyping();
  }
  $('ticketReply')?.addEventListener('input',updateUserTyping);
  $('ticketReplyForm').addEventListener('submit', async event => {
    event.preventDefault();
    const field=$('ticketReply'),button=$('ticketSend'),message=field.value.trim();
    if(!currentTicketId || !message) return;
    stopUserTyping();
    button.disabled=true;
    $('ticketFeedback').textContent='Enviando mensaje…';
    try {
      await request('/tickets/'+encodeURIComponent(currentTicketId)+'/messages',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({message})});
      field.value='';
      $('ticketFeedback').textContent='Mensaje enviado.';
      await openTicket(currentTicketId);
      await loadInbox();
    } catch(error) { $('ticketFeedback').textContent=error.message; }
    finally { button.disabled=false; }
  });
  $('ticketResolvedText').addEventListener('click', () => {
    $('ticketReply').value='El problema ya quedó solucionado. Gracias por la ayuda.';
    $('ticketReply').focus();
  });
  $('ticketBack').addEventListener('click', () => {
    stopUserTyping();
    currentTicketId='';
    if($('ticketPanel')?.open) $('ticketPanel').close();
    const url=new URL(location.href); url.searchParams.delete('ticket'); history.replaceState({},'',url);
  });
  async function refreshBell() {
    const bell=document.getElementById('discordNotificationsBtn'),count=document.getElementById('discordNotificationsCount');
    if(!bell || !count) return;
    bell.classList.remove('hidden');
    count.hidden=true;
    count.textContent='';
    bell.setAttribute('aria-label','Abrir notificaciones');
    bell.title='Notificaciones';
    // Mantener la campana disponible, pero sin contador mientras se consulta esta sección.
    if(document.body.classList.contains('bb-notifications-page-shell')) return;
    try {
      const data=await request('/notifications');
      const unread=(data.notifications||[]).filter(item=>!item.read_at).length;
      count.textContent=unread>99?'99+':String(unread);
      count.hidden=unread<1;
      bell.setAttribute('aria-label',unread?unread+' notificaciones sin leer':'Abrir notificaciones');
      bell.title=unread?unread+' notificaciones sin leer':'Notificaciones';
    } catch { count.hidden=true; count.textContent=''; }
  }
  $('notificationsBack')?.addEventListener('click',()=>{if(history.length>1)history.back();else location.assign('/');});
  let reportPreviewScrollLock=null;
  function lockReportPreviewBackground(){
    if(reportPreviewScrollLock) return;
    const body=document.body;
    reportPreviewScrollLock={scrollY:window.scrollY,style:body.getAttribute('style')};
    body.style.position='fixed';
    body.style.top=(-reportPreviewScrollLock.scrollY)+'px';
    body.style.left='0';
    body.style.right='0';
    body.style.width='100%';
    body.style.overflow='hidden';
  }
  function unlockReportPreviewBackground(){
    if(!reportPreviewScrollLock) return;
    const saved=reportPreviewScrollLock;
    reportPreviewScrollLock=null;
    if(saved.style===null) document.body.removeAttribute('style');
    else document.body.setAttribute('style',saved.style);
    window.scrollTo(0,saved.scrollY);
  }
  function closeNoticePreview(){const dialog=$('bbNoticePreview');if(dialog?.open&&typeof dialog.close==='function')dialog.close();else dialog?.removeAttribute('open');}
  function closeReportPreview(){const dialog=$('bbReportPreview');if(dialog?.open&&typeof dialog.close==='function')dialog.close();else{dialog?.removeAttribute('open');unlockReportPreviewBackground();}}
  $('bbReportPreview')?.addEventListener('close',unlockReportPreviewBackground);
  $('bbReportPreviewClose')?.addEventListener('click',closeReportPreview);
  $('bbReportPreview')?.addEventListener('click',event=>{if(event.target===$('bbReportPreview'))closeReportPreview();});
  $('bbNoticePreviewClose')?.addEventListener('click',closeNoticePreview);
  $('bbNoticePreviewDone')?.addEventListener('click',closeNoticePreview);
  $('bbNoticePreview')?.addEventListener('click',event=>{if(event.target===$('bbNoticePreview'))closeNoticePreview();});
  document.addEventListener('DOMContentLoaded',loadInbox,{once:true});
})();