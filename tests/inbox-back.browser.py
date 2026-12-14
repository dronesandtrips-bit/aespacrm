import asyncio, json, re
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright, expect

OUT=Path('/tmp/browser/inbox-back')
OUT.mkdir(parents=True,exist_ok=True)
expect.set_options(timeout=15000)
HTML='''<html><head><link rel="stylesheet" href="/src/styles.css"></head><body><div id="root"></div><script type="module">
import RefreshRuntime from '/@react-refresh';
RefreshRuntime.injectIntoGlobalHook(window);
window.$RefreshReg$ = () => {};
window.$RefreshSig$ = () => type => type;
window.__vite_plugin_react_preamble_installed__ = true;
const source = await (await fetch('/src/routes/_app.inbox.tsx?tsr-split=component')).text();
const reactUrl = source.match(/from "([^"]+\\/react(?:__oj_named)?\\.(?:mjs|js)[^"]*)"/)[1];
const React = await import(reactUrl);
const dom = await import(reactUrl.replace(/react(?:__oj_named)?\\./, 'react-dom_client.'));
const clientUrl = source.match(/from "([^"]+\\/integrations\\/supabase\\/client[^\"]*)"/)[1];
const { getSupabaseClient } = await import(clientUrl);
const c = await getSupabaseClient();
if(c) {
 const b64 = o => btoa(JSON.stringify(o)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
 const token = b64({alg:'HS256',typ:'JWT'}) + '.' + b64({sub:'fixture-owner',exp:Math.floor(Date.now()/1000)+3600}) + '.fixture';
 await c.auth.setSession({access_token:token,refresh_token:'fixture-only'});
}
const { component } = await import('/src/routes/_app.inbox.tsx?tsr-split=component');
const {createRoot}=dom.default ?? dom;
createRoot(document.getElementById('root')).render(React.createElement(component));
</script></body></html>'''
CONTACTS=[{'id':'fixture-1','name':'Cliente de teste','phone':'5554999990001','created_at':'2026-12-13T21:00:00Z','is_group':False},
 {'id':'fixture-2','name':'Contato de teste','phone':'5554999990002','created_at':'2026-12-13T20:00:00Z','is_group':False}]
MESSAGES=[{'id':'msg-1','message_id':'fixture-msg-1','contact_id':'fixture-1','body':'Boa noite! Gostaria de um orçamento para câmeras.','from_me':False,'at':'2026-12-13T23:00:00Z','type':'text','status':'READ'},
 {'id':'msg-2','message_id':'fixture-msg-2','contact_id':'fixture-1','body':'Boa noite! Me conte um pouco sobre o que você precisa.','from_me':True,'at':'2026-12-13T23:01:00Z','type':'text','status':'READ'},
 {'id':'msg-3','message_id':'fixture-msg-3','contact_id':'fixture-2','body':'Obrigado pelo atendimento!','from_me':False,'at':'2026-12-13T22:58:00Z','type':'text','status':'READ'}]

async def check(browser,width):
 ctx=await browser.new_context(has_touch=True,viewport={'width':width,'height':1800 if width==1280 else 844})
 page=await ctx.new_page(); errors=[]; blocked=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m: m.type=='error' and print('CONSOLE:',m.text))
 async def intercept(route):
  req=route.request; url=urlparse(req.url); path=url.path
  if path=='/inbox-dark-fixture':
   await route.fulfill(content_type='text/html',body=HTML);return
  if path.startswith('/rest/v1/'):
   table=path.split('/')[-1]; q=parse_qs(url.query)
   if req.method not in ('GET','HEAD'): blocked.append(path); result=[]
   elif table=='crm_contacts': result=CONTACTS
   elif table=='crm_messages':
    result=MESSAGES
    if 'contact_id' in q: result=[m for m in result if m['contact_id']==q['contact_id'][0].replace('eq.','')]
    result=sorted(result,key=lambda m:m['at'],reverse=q.get('order',[''])[0].endswith('desc'))
   elif table=='crm_unread_counts': result=[{'contact_id':'fixture-2','unread':4,'last_read_at':None}]
   else: result=[]
   await route.fulfill(content_type='application/json',body=json.dumps(result),headers={'access-control-allow-origin':'*'});return
  if '/auth/v1/' in path:
   await route.fulfill(content_type='application/json',body=json.dumps({'id':'fixture-owner','aud':'authenticated','role':'authenticated','email':'fixture@example.test'}));return
  if path.startswith('/api/') or url.hostname!='localhost':
   blocked.append(path)
   await route.fulfill(content_type='application/json',body='{"ok":true,"imported":0,"paused":false,"events":[]}');return
  await route.continue_()
 await page.route('**/*',intercept)
 await page.route_web_socket('**/*',lambda ws:ws.close())
 try:
  await page.goto('http://localhost:8080/inbox-dark-fixture',wait_until='domcontentloaded')
  search=page.get_by_role('textbox',name='Buscar conversa ou número...',exact=True)
  await expect(search).to_be_visible()
  contact=page.get_by_role('button',name=re.compile('Cliente de teste'))
  await expect(contact).to_be_visible()
  await expect(search).to_have_css('background-color','rgb(32, 44, 51)')
  await page.screenshot(path=str(OUT/f'{width}-list.png'))
  await search.fill('Cliente de teste')
  await expect(page.get_by_role('button',name=re.compile('Contato de teste'))).to_have_count(0)
  await search.fill('')
  await contact.click()
  incoming=page.get_by_text(MESSAGES[0]['body'],exact=True).filter(visible=True)
  outgoing=page.get_by_text(MESSAGES[1]['body'],exact=True).filter(visible=True)
  # In desktop the preview repeats the outgoing text; scope to the message row.
  bubble_in=page.locator('.group\\/msg').filter(has=incoming)
  bubble_out=page.locator('.group\\/msg').filter(has=outgoing)
  await expect(bubble_in).to_be_visible(); await expect(bubble_out).to_be_visible()
  await expect(bubble_in.locator('[style*="--ww-bubble-in"]')).to_have_css('background-color','rgb(32, 44, 51)')
  await expect(bubble_out.locator('[style*="--ww-bubble-out"]')).to_have_css('background-color','rgb(0, 92, 75)')
  await expect(bubble_out.locator('[style*="--ww-bubble-out"]')).to_have_css('color','rgb(233, 237, 239)')
  composer=page.get_by_role('textbox',name='Digite uma mensagem... (Shift+Enter para nova linha, Ctrl+V para colar imagem)',exact=True)
  await expect(composer).to_be_visible(); await composer.fill('Rascunho de teste — não enviar')
  await page.screenshot(path=str(OUT/f'{width}-chat.png'))
  assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal overflow'
  if width<768:
   back=page.get_by_role('button',name='Voltar para conversas',exact=True)
   await expect(back).to_be_visible()
   await back.tap(); await expect(search).to_be_visible()
   await contact.click(); await expect(composer).to_have_value('Rascunho de teste — não enviar')
  assert not errors,errors
  print(f'PASS {width}: cores escuras, busca, chat, rascunho e navegação preservados; chamadas externas isoladas.')
 except Exception:
  print('FAILED URL:',page.url); print(await page.locator('body').aria_snapshot()); print('ERRORS:',errors)
  await page.screenshot(path=str(OUT/f'{width}-failure.png'));raise
 finally: await ctx.close()

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  await check(browser,1280); await check(browser,390); await check(browser,360)
  await browser.close()
asyncio.run(main())
