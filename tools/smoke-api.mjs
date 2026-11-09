// Smoke test do fluxo HTTP completo contra a stack rodando (API + banco com seed).
// Uso: pnpm smoke:api   (lê SEED_ADMIN_PASSWORD e SEED_ADMIN_EMAIL do ambiente)
const BASE = process.env.SMOKE_API_URL ?? 'http://localhost:3000/api/v1';
const ORIGIN = 'http://localhost:4200';
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;

class Client {
  constructor(name) { this.name = name; this.jar = new Map(); }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }
  store(res) {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      const k = pair.slice(0, idx); const v = pair.slice(idx + 1);
      if (v === '' ) this.jar.delete(k); else this.jar.set(k, v);
    }
  }
  async req(method, path, body, extra = {}) {
    const headers = { Origin: ORIGIN, Cookie: this.cookieHeader(), ...extra };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const xsrf = this.jar.get('XSRF-TOKEN');
    if (xsrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrf);
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    this.store(res);
    const text = await res.text();
    let json; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, json };
  }
  async login(email) {
    const r = await this.req('POST', '/auth/login', { email, password: PASSWORD });
    if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  }
}

function check(label, cond, extra) {
  console.log(`${cond ? 'OK ' : 'FAIL'} ${label}${extra ? ' ' + JSON.stringify(extra) : ''}`);
  if (!cond) process.exitCode = 1;
}

const requester = new Client('requester');
const me = await requester.login('solicitante@example.com');
check('login solicitante', me.email === 'solicitante@example.com');

const options = (await requester.req('GET', '/form-options')).json;
const producao = options.areas.find((a) => a.name === 'Produção');
const cc = options.costCenters.find((c) => c.areaId === producao.id);
const payload = {
  directorateId: producao.directorateId,
  areaId: producao.id,
  costCenterId: cc.id,
  isInBudget2026: false,
  investmentCharacteristic: options.lookups.INVESTMENT_CHARACTERISTIC[0],
  returnIndicators: [options.lookups.RETURN_INDICATOR[0]],
  validations: { regulatorios: false, diretoriaOperacoes: false, areaProjetos: false, seguranca: true, qualidade: false, ti: true },
  isNewProject: true,
  projectName: 'Modernização Linha 1',
  accountingItem: '1.2.03.001',
  assetDescription: options.lookups.ASSET_DESCRIPTION[0],
  items: [{ quantity: 2, description: 'Esteira transportadora' }],
  projectEndEstimate: '2026-12-15',
  spendEstimate: '150000.00',
  justification: 'Substituir equipamentos obsoletos que causam paradas frequentes na linha.',
};

const noKey = await requester.req('POST', '/investment-requests', payload);
check('POST sem Idempotency-Key -> 400', noKey.status === 400, noKey.json?.detail);

const noCsrf = await fetch(BASE + '/investment-requests', { method: 'POST', headers: { Origin: ORIGIN, Cookie: requester.cookieHeader(), 'Content-Type': 'application/json', 'Idempotency-Key': 'k-nocsrf-123' }, body: JSON.stringify(payload) });
check('POST sem CSRF -> 403', noCsrf.status === 403);

const key = `key-${Date.now()}`;
const created = await requester.req('POST', '/investment-requests', payload, { 'Idempotency-Key': key });
check('criar solicitação', created.status === 201, created.json);
const replay = await requester.req('POST', '/investment-requests', payload, { 'Idempotency-Key': key });
check('replay idempotente devolve mesmo id', replay.json?.id === created.json?.id);
const id = created.json.id;

const invalid = await requester.req('POST', '/investment-requests', { ...payload, spendEstimate: '0', extra: 1 }, { 'Idempotency-Key': `inv-${Date.now()}` });
check('payload inválido -> 400 com errors[]', invalid.status === 400 && Array.isArray(invalid.json.errors), invalid.json.errors);

const outsider = new Client('outsider');
await outsider.login('seguranca@example.com');
const hidden = await outsider.req('GET', `/investment-requests/${id}`);
check('área ainda não envolvida não vê (404)', hidden.status === 404);

const ctrl = new Client('controladoria');
await ctrl.login('controladoria@example.com');
const inbox = await ctrl.req('GET', '/approvals?tab=pending');
check('inbox da Controladoria contém a solicitação', inbox.json.data.some((i) => i.id === id));
const detail = (await ctrl.req('GET', `/investment-requests/${id}`)).json;
check('Controladoria pode editar', detail.permissions.canEdit === true);

const edited = await ctrl.req('PUT', `/investment-requests/${id}`, { ...payload, spendEstimate: '175000.50' });
check('Controladoria altera valor', edited.status === 204, edited.json);

const approveCtrl = await ctrl.req('POST', `/investment-requests/${id}/decisions`, { areaId: detail.steps[0].area.id, decision: 'APPROVE', comment: 'Ok, ajustado valor' });
check('Controladoria aprova', approveCtrl.status === 204, approveCtrl.json);

const ti = new Client('ti');
await ti.login('ti@example.com');
const tiDetail = (await ti.req('GET', `/investment-requests/${id}`)).json;
check('TI pode decidir', tiDetail.permissions.decidableAreaIds.length === 1, tiDetail.permissions);
const rejectNoComment = await ti.req('POST', `/investment-requests/${id}/decisions`, { areaId: tiDetail.permissions.decidableAreaIds[0], decision: 'REJECT', comment: null });
check('rejeitar sem comentário -> 400', rejectNoComment.status === 400);
const tiApprove = await ti.req('POST', `/investment-requests/${id}/decisions`, { areaId: tiDetail.permissions.decidableAreaIds[0], decision: 'APPROVE', comment: null });
check('TI aprova', tiApprove.status === 204, tiApprove.json);

const segDetail = (await outsider.req('GET', `/investment-requests/${id}`)).json;
const segApprove = await outsider.req('POST', `/investment-requests/${id}/decisions`, { areaId: segDetail.permissions.decidableAreaIds[0], decision: 'APPROVE', comment: 'Aprovado' });
check('Segurança aprova', segApprove.status === 204, segApprove.json);

const final = (await requester.req('GET', `/bff/investment-request-detail/${id}`)).json;
check('status final APPROVED', final.request.status === 'APPROVED', final.request.status);
check('histórico registra alteração com antes/depois', final.history.some((h) => h.action === 'investment-request.updated' && h.changes[0]?.after === 'R$ 175.000,50'), final.history.map((h) => h.action));

const refresh = await requester.req('POST', '/auth/refresh', undefined);
check('refresh rotaciona sessão', refresh.status === 204);
const meAfter = await requester.req('GET', '/auth/me');
check('me após refresh', meAfter.status === 200);

const admin = new Client('admin');
await admin.login(process.env.SEED_ADMIN_EMAIL);
const audit = await admin.req('GET', '/audit-logs?entityType=INVESTMENT_REQUEST&limit=5');
check('admin lista auditoria', audit.status === 200 && audit.json.data.length > 0);
const viewerOnly = new Client('viewer');
await viewerOnly.login('auditoria@example.com');
const viewerWrite = await viewerOnly.req('POST', '/directorates', { name: 'Teste', isActive: true });
check('admin visualização não edita (403)', viewerWrite.status === 403);
const viewerRead = await viewerOnly.req('GET', '/users');
check('admin visualização lê usuários', viewerRead.status === 200);
const nonAdmin = await requester.req('GET', '/users');
check('não admin não lista usuários (403)', nonAdmin.status === 403);
const logout = await requester.req('POST', '/auth/logout', { allDevices: false });
check('logout', logout.status === 204);
const afterLogout = await requester.req('GET', '/auth/me');
check('me após logout -> 401', afterLogout.status === 401);
