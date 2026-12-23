'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const outputDir = path.join(root, 'dist');
const componentsDir = path.join(publicDir, 'components');
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'component-config.json'), 'utf8'));
const headerTemplate = fs.readFileSync(path.join(componentsDir, 'header.html'), 'utf8').trim();
const sidebarTemplate = fs.readFileSync(path.join(componentsDir, 'sidebar.html'), 'utf8').trim();
const actionsTemplate = fs.readFileSync(path.join(componentsDir, 'header-actions.html'), 'utf8').trim();

function replaceMount(html, component, replacement) {
  const expression = new RegExp('<div\\b(?=[^>]*data-blogbaza-component="' + component + '")[^>]*>\\s*</div>');
  if (!expression.test(html)) return html;
  return html.replace(expression, replacement);
}
function renderHeader(page) {
  const pageConfig = config[page];
  if (!pageConfig) throw new Error('No existe configuración de encabezado para: ' + page);
  const links = pageConfig.nav.map(([key, label, icon]) => {
    const active = key === pageConfig.active;
    const iconMarkup = icon ? '<i class="fa-solid fa-' + icon + '"></i> ' : '';
    const href = key === 'index' ? 'index.html' : key + '.html';
    return '<a href="' + href + '" class="nav-link' + (active ? ' active' : '') + '">' + iconMarkup + label + '</a>';
  }).join('');
  const adminAccountMenu = '<div class="admin-account-menu" id="adminAccountMenu"><button type="button" id="adminAvatarBtn" class="admin-avatar-btn" aria-label="Abrir menú de administración" aria-controls="adminAvatarMenu" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3 20 6v5.5c0 4.8-3.2 8-8 9.5-4.8-1.5-8-4.7-8-9.5V6l8-3Z"/><path d="M12 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/><path d="M7.8 17c.8-1.7 2.2-2.5 4.2-2.5s3.4.8 4.2 2.5"/></svg></button><div class="admin-avatar-menu" id="adminAvatarMenu" aria-hidden="true"><div class="admin-avatar-menu-summary"><span class="admin-avatar-menu-icon"><i data-lucide="shield-check"></i></span><span><strong>Administración</strong><small>Sesión segura activa</small></span></div><div class="admin-avatar-menu-divider"></div><button type="button" id="logoutBtn" class="admin-avatar-logout"><i data-lucide="log-out"></i><span>Cerrar sesión</span></button></div></div>';
  const actions = pageConfig.admin
    ? '<div class="admin-header-actions"><a href="index.html" class="icon-btn desktop-only" title="Volver al inicio"><i class="fa-solid fa-arrow-left"></i></a>' + adminAccountMenu + '</div>'
    : (pageConfig.menu ? actionsTemplate : '');
  const brand = '<img src="/img/logo.jpg" alt="Logo de El Tio Baza Blog" class="nav-brand-image" style="width:28px;height:28px;object-fit:contain;border-radius:4px;display:block;">';
  const header = headerTemplate.replace('{{BRAND_IMAGE}}', brand).replace('{{BRAND_NAME}}', pageConfig.admin ? 'Admin' : 'Blood').replace('{{NAV_LINKS}}', links).replace('{{ACTIONS}}', actions);
  if (header.includes('{{')) throw new Error('Quedaron marcadores sin resolver en el encabezado de ' + page);
  return header + (pageConfig.admin ? '' : '\n' + sidebarTemplate);
}
function processHtmlFile(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  const headerMount = html.match(/<div\b[^>]*data-blogbaza-component="header"[^>]*>/);
  if (!headerMount) return false;
  const page = (headerMount[0].match(/data-page="([^"]+)"/) || [])[1];
  if (!page) throw new Error('El punto de montaje del encabezado no tiene data-page: ' + filePath);
  html = replaceMount(html, 'header', renderHeader(page));
  fs.writeFileSync(filePath, html, 'utf8');
  return true;
}
fs.rmSync(outputDir, { recursive: true, force: true });
fs.cpSync(publicDir, outputDir, { recursive: true });
let processed = 0;
for (const name of fs.readdirSync(outputDir).filter(name => name.endsWith('.html'))) {
  if (processHtmlFile(path.join(outputDir, name))) processed++;
}
if (!processed) throw new Error('No se encontró ninguna página con componentes compartidos para generar.');
console.log('Blogbaza: ' + processed + ' páginas generadas con encabezado y menú lateral estáticos; navegación móvil cargada dinámicamente.');
console.log('Salida de Cloudflare Pages: dist/');
