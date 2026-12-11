import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/[[path]].ts';
import { workshopApi, setMemoryToken } from '../src/utils/api.ts';
const sqlite = new DatabaseSync(':memory:');
const DB = { prepare(sql) { return wrap(sqlite.prepare(sql), []); } };
function wrap(stmt, args) { return {
  bind(...values) { return wrap(stmt, values); },
  async all() { return {results: stmt.all(...args)}; },
  async first() { return stmt.get(...args) ?? null; },
  async run() { return stmt.run(...args); }
}; }
const env = { DB, SESSION_SECRET: 's'.repeat(64), ADMIN_SETUP_TOKEN: 'a'.repeat(64), REGISTRATION_INVITE_CODE: 'i'.repeat(32) };
const base = 'https://test.example';
const call = (path, {method='GET', body, code, bearer, csrf=true, runtime=env}={}) => onRequest({request:new Request(base+path, {method, headers:{...(csrf?{'X-Requested-With':'zhijian-client'}:{}),...(code?{'X-Registration-Invite-Code':code}:{}),...(bearer?{Authorization:`Bearer ${bearer}`} :{}),...(body?{'Content-Type':'application/json'}:{})}, ...(body?{body:JSON.stringify(body)}:{})}), env:runtime});
const user = (name) => ({email:`${name}@example.com`,password:'test-password-123',penName:name,primaryGenres:['短篇小说'],role:'发起人'});
const reg = (name,code,runtime=env)=>call('/api/auth/register',{method:'POST',body:user(name),code,runtime});
async function expect(res,status,label) { assert.equal(res.status,status,`${label}: ${await res.clone().text()}`); console.log('PASS',label); return res.json(); }
await expect(await reg('blocked',env.REGISTRATION_INVITE_CODE),403,'ordinary invite cannot initialize admin');
await expect(await reg('blocked','wrong'),403,'wrong setup code rejected');
await expect(await reg('same-initial',env.ADMIN_SETUP_TOKEN,{...env,REGISTRATION_INVITE_CODE:env.ADMIN_SETUP_TOKEN}),403,'identical secrets rejected before initialization');
const initial = await Promise.all([reg('admin1',env.ADMIN_SETUP_TOKEN),reg('admin2',env.ADMIN_SETUP_TOKEN)]);
assert.deepEqual(initial.map(r=>r.status).sort(),[201,409]); console.log('PASS concurrent admin initialization creates exactly one administrator');
const adminResult = await initial.find(r=>r.status===201).json(); assert.equal(adminResult.data.currentMember.role,'发起人');
await expect(await reg('missing',undefined),403,'missing invite rejected');
await expect(await reg('bad','wrong'),403,'incorrect invite rejected');
await expect(await reg('old',env.ADMIN_SETUP_TOKEN),403,'old admin setup token rejected after initialization');
await expect(await reg('closed',env.REGISTRATION_INVITE_CODE,{...env,REGISTRATION_INVITE_CODE:undefined}),403,'missing configured invite closes registration');
await expect(await reg('same',env.ADMIN_SETUP_TOKEN,{...env,REGISTRATION_INVITE_CODE:env.ADMIN_SETUP_TOKEN}),403,'shared admin/member secret rejected');
const member = await expect(await reg('author',env.REGISTRATION_INVITE_CODE),201,'correct invite registers author'); assert.equal(member.data.currentMember.role,'小组成员'); console.log('PASS injected admin role ignored');
await expect(await reg('author',env.REGISTRATION_INVITE_CODE),409,'duplicate email rejected');
const second = await expect(await reg('author2',env.REGISTRATION_INVITE_CODE,{...env,ADMIN_SETUP_TOKEN:undefined}),201,'second ordinary author works after setup token removed'); assert.equal(second.data.currentMember.role,'小组成员');
await expect(await call('/api/auth/register',{method:'POST',body:user('csrf'),code:env.REGISTRATION_INVITE_CODE,csrf:false}),403,'CSRF header required');
const login = await expect(await call('/api/auth/login',{method:'POST',body:{email:'author@example.com',password:'test-password-123'},runtime:{...env,REGISTRATION_INVITE_CODE:undefined}}),200,'existing login unaffected by closing registration'); assert.equal(login.data.currentMember.role,'小组成员');
const anon=await expect(await call('/api/bootstrap'),200,'anonymous bootstrap'); assert.equal(anon.members.length,0);
const counts=sqlite.prepare('SELECT role,COUNT(*) AS c FROM members GROUP BY role').all(); assert.equal(counts.find(r=>r.role==='发起人').c,1); assert.equal(counts.find(r=>r.role==='小组成员').c,2);
const nativeFetch=globalThis.fetch;
globalThis.fetch=async (path,options)=>{ assert.equal(path,'/api/auth/register'); assert.equal(options.headers['X-Registration-Invite-Code'],env.REGISTRATION_INVITE_CODE); assert.equal(options.headers['X-Requested-With'],'zhijian-client'); assert.equal(JSON.parse(options.body).inviteCode,undefined); return call(path,{method:options.method,body:JSON.parse(options.body),code:options.headers['X-Registration-Invite-Code']}); };
const data=await workshopApi.register({...user('client'),inviteCode:env.REGISTRATION_INVITE_CODE}); assert.equal(data.currentMember.role,'小组成员'); setMemoryToken(null); globalThis.fetch=nativeFetch; console.log('PASS frontend API client sends correct header and completes registration');
sqlite.close();
