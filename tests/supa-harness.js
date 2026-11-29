const { JSDOM, VirtualConsole, requestInterceptor } = require('jsdom');
const { makeClient, wait } = require('./fake-supabase');
const results = { pass: 0, fail: 0 };
const ok = (c, n) => { c ? results.pass++ : results.fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
// The page asks for the real Supabase library; hand it an empty script so our stand-in (set in beforeParse) is used instead.
const resources = { interceptors: [requestInterceptor(request => /vendor\/supabase\.js$/.test(request.url) ? new Response('', { headers: { 'Content-Type': 'application/javascript' } }) : undefined)] };
const open = async (path, db) => {
  const errs = [], navs = []; const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (/navigation/i.test(e.message)) navs.push({ at: Date.now(), db: JSON.parse(JSON.stringify(db.tables)) }); else if (!/fonts\.googleapis/i.test(e.message)) errs.push(e.message.slice(0, 200)); });
  const dom = await JSDOM.fromURL('http://localhost:8765' + path, { runScripts: 'dangerously', resources: resources, virtualConsole: vc,
    beforeParse(w) { w.supabase = { createClient: () => makeClient(db) }; w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.open = u => { w.__opened = u; }; if (!w.crypto.randomUUID) w.crypto.randomUUID = require('crypto').randomUUID; w.__saveErrors = 0; w.addEventListener('meetflow:save-error', () => { w.__saveErrors++; }); } });
  await new Promise(r => dom.window.addEventListener('load', r));
  await dom.window.eval('MeetFlowUI.ready'); await wait(150);
  dom.errs = errs; dom.navs = navs; dom.w = dom.window; dom.$ = id => dom.window.document.getElementById(id);
  dom.settle = async () => { await dom.window.eval('MeetFlowStorage.flush()'); await wait(30); };
  return dom;
};
const submit = (w, id) => w.document.getElementById(id).dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
const fill = (w, formId, vals) => { const f = w.document.getElementById(formId); for (const k in vals) { f.elements[k].value = vals[k]; f.elements[k].dispatchEvent(new w.Event('input', { bubbles: true })); } };
module.exports = { open, ok, results, submit, fill, wait };
