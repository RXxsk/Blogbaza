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
    refreshIcons();
  }
  function showEmpty(container, text) { container.innerHTML = '<p class="bb-notifications-empty-text">'+escapeHtml(text)+'</p>'; }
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
      await request('/notifications/'+encodeURIComponent(item.id)+'/read',{method:'POST'});
      if (item.type === 'admin_notice') openNoticePreview(item);
      else if (item.ticket_id) await openTicket(item.ticket_id);
      else if (item.url && item.url !== '/notifications.html') location.href = item.url;
      else { button.closest('.bb-notification-card')?.classList.remove('is-unread'); }
      await refreshBell();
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
        <span class="bb-ticket-card-main"><strong>${escapeHtml(item.subject)}</strong><span>${escapeHtml(item.last_message || 'Conversación sin mensajes')}</span><time>${escapeHtml(dateLabel(item.updated_at))}</time></span>
        <span class="bb-ticket-state ${item.status === 'open' ? 'is-open' : 'is-closed'}">${item.status === 'open' ? 'Abierto' : 'Cerrado'}</span>
        <i data-lucide="chevron-right"></i>
      </button>`).join('');
    $('ticketsList').querySelectorAll('[data-ticket-open]').forEach(button => button.addEventListener('click', () => openTicket(button.dataset.ticketOpen)));
    refreshIcons();
  }
  async function openTicket(id) {
    currentTicketId = id;
    const data = await request('/tickets/'+encodeURIComponent(id));
    ticketCache = data;
    $('ticketPanel').hidden = false;
    $('ticketTitle').textContent = data.ticket.subject || 'Ticket de soporte';
    $('ticketStatus').textContent = data.ticket.status === 'open' ? 'Abierto' : 'Cerrado';
    $('ticketStatus').classList.toggle('is-closed',data.ticket.status !== 'open');
    $('ticketMessages').innerHTML = (data.messages || []).length ? data.messages.map(message => `
      <article class="bb-ticket-message ${message.sender_type === 'user' ? 'is-user' : 'is-admin'}">
        <span>${message.sender_type === 'user' ? 'Tú' : 'Equipo Blogbaza'}</span>
        <p>${escapeHtml(message.body)}</p><time>${escapeHtml(dateLabel(message.created_at))}</time>
      </article>`).join('') : '<p class="bb-notifications-empty-text">El historial de conversación ya no está disponible.</p>';
    $('ticketReplyForm').hidden = data.ticket.status !== 'open';
    $('ticketClosedNotice').hidden = data.ticket.status === 'open';
    $('ticketFeedback').textContent = '';
    $('ticketReply').value = '';
    $('ticketPanel').scrollIntoView({behavior:'smooth',block:'start'});
    refreshIcons();
    await refreshBell();
  }
  $('ticketReplyForm').addEventListener('submit', async event => {
    event.preventDefault();
    const field=$('ticketReply'),button=$('ticketSend'),message=field.value.trim();
    if(!currentTicketId || !message) return;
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
    currentTicketId='';
    $('ticketPanel').hidden=true;
    const url=new URL(location.href); url.searchParams.delete('ticket'); history.replaceState({},'',url);
  });
  async function refreshBell() {
    const bell=document.getElementById('discordNotificationsBtn'),count=document.getElementById('discordNotificationsCount');
    if(!bell || !count) return;
    try {
      const data=await request('/notifications');
      const unread=(data.notifications||[]).filter(item=>!item.read_at).length;
      bell.classList.toggle('hidden',unread<1);
      count.textContent=unread>99?'99+':String(unread);
    } catch { bell.classList.add('hidden'); }
  }
  $('notificationsBack')?.addEventListener('click',()=>{if(history.length>1)history.back();else location.assign('/');});
  function closeNoticePreview(){const dialog=$('bbNoticePreview');if(dialog?.open&&typeof dialog.close==='function')dialog.close();else dialog?.removeAttribute('open');}
  $('bbNoticePreviewClose')?.addEventListener('click',closeNoticePreview);
  $('bbNoticePreviewDone')?.addEventListener('click',closeNoticePreview);
  $('bbNoticePreview')?.addEventListener('click',event=>{if(event.target===$('bbNoticePreview'))closeNoticePreview();});
  document.addEventListener('DOMContentLoaded',loadInbox,{once:true});
})();