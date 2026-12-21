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
const mobileNavTemplate = fs.readFileSync(path.join(componentsDir, 'mobile-bottom-nav.html'), 'utf8').trim();

function replaceMount(html, component, replacement) {
  const expression = new RegExp('<div\\b(?=[^>]*data-blogbaza-component="' + component + '")[^>]*>\\s*<\\/div>');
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
  const actions = pageConfig.admin
    ? '<div style="display:flex;align-items:center;gap:10px;"><a href="index.html" class="icon-btn desktop-only" title="Volver al inicio"><i class="fa-solid fa-arrow-left"></i></a></div>'
    : (pageConfig.menu ? actionsTemplate : '');
  const brand = '<img src="/img/logo.jpg" alt="Logo de El Tio Baza Blog" class="nav-brand-image" style="width:28px;height:28px;object-fit:contain;border-radius:4px;display:block;">';
  const header = headerTemplate.replace('{{BRAND_IMAGE}}', brand).replace('{{BRAND_NAME}}', pageConfig.admin ? 'Admin' : 'Blood').replace('{{NAV_LINKS}}', links).replace('{{ACTIONS}}', actions);
  if (header.includes('{{')) throw new Error('Quedaron marcadores sin resolver en el encabezado de ' + page);
  return header + (pageConfig.admin ? '' : '\n' + sidebarTemplate);
}
function renderMobileNav(page) {
  let nav = mobileNavTemplate.replace(
    '<nav class="mobile-bottom-nav mobile-only"',
    '<nav class="mobile-bottom-nav mobile-only is-ready" data-page="' + page + '"'
  );
  nav = nav.replace(/<a\\b([^>]*data-nav-key="([^"]+)"[^>]*)>/g, (match, attributes, key) => {
    let next = attributes;
    if (key === page) {
      next = next.replace(/\\sclass="([^"]*)"/, (classMatch, classes) => ' class="' + classes + ' active"');
      next += ' aria-current="page"';
    }
    if (page === 'admin' && /data-nav-hide-on-admin/.test(next)) next += ' hidden';
    return '<a' + next + '>';
  });
  return nav;
}
function processHtmlFile(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  let processed = false;
  const headerMount = html.match(/<div\\b[^>]*data-blogbaza-component="header"[^>]*>/);
  if (headerMount) {
    const page = (headerMount[0].match(/data-page="([^"]+)"/) || [])[1];
    if (!page) throw new Error('El punto de montaje del encabezado no tiene data-page: ' + filePath);
    html = replaceMount(html, 'header', renderHeader(page));
    processed = true;
  }
  const mobileNavMount = html.match(/<div\\b[^>]*data-blogbaza-component="mobile-bottom-nav"[^>]*>/);
  if (mobileNavMount) {
    const page = (mobileNavMount[0].match(/data-page="([^"]+)"/) || [])[1] || '';
    html = replaceMount(html, 'mobile-bottom-nav', renderMobileNav(page));
    processed = true;
  }
  if (processed) fs.writeFileSync(filePath, html, 'utf8');
  return processed;
}
fs.rmSync(outputDir, { recursive: true, force: true });
fs.cpSync(publicDir, outputDir, { recursive: true });
let processed = 0;
for (const name of fs.readdirSync(outputDir).filter(name => name.endsWith('.html'))) {
  if (processHtmlFile(path.join(outputDir, name))) processed++;
}
if (!processed) throw new Error('No se encontró ninguna página con componentes compartidos para generar.');
console.log('Blogbaza: ' + processed + ' páginas generadas con encabezado, menú lateral y navegación móvil estáticos.');
console.log('Salida de Cloudflare Pages: dist/');
