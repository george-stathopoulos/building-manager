import {beforeEach,describe,it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../api/src/index';
import {calculateFuelAccounts} from '../api/src/fuel-model';

const codes=['A1','A2','A3','B1','B2','B3'],shares=[1925,1400,1675,1925,1400,1675];
const april=[2092.97,642.27,2188.87,1638.21,2999.05,3850.89],december=[2139.84,643.08,2227.36,1685.19,2999.05,3892.42];
const account=(level:number,before_cm:number|null)=>calculateFuelAccounts({
 apartments:codes.map((code,i)=>({id:code,code,heating_share_bp:shares[i]})),
 readings:[['2026-04-22',april],['2026-12-03',april],['2026-12-20',december]].flatMap(([d,v])=>codes.map((c,i)=>({apartment_id:c,measured_on:d as string,reading:(v as number[])[i]}))),
 tank:[{measured_on:'2026-04-22',centimeters:30},{measured_on:'2026-12-03',centimeters:level},{measured_on:'2026-12-20',centimeters:50}],
 deliveries:[{delivered_on:'2026-12-03',liters:1000,cost_cents:125000,before_cm}],
 payments:[{apartment_id:'A3',paid_on:'2026-11-30',amount_cents:25000}],
 openings:[{apartment_id:'A3',as_of:'2026-04-22',deposited_cents:5967,estimated_consumed_cents:0,note:''},{apartment_id:'B3',as_of:'2026-04-22',deposited_cents:0,estimated_consumed_cents:0,note:''}],
 settings:{liters_per_cm:20,price_cents_per_liter:100},settledThrough:'2026-04-22'
}).accounts;
const liters=(a:ReturnType<typeof account>)=>a.reduce((n,x)=>n+x.estimated_liters,0);

describe('refill counted once',()=>{
 it('gives the same result for an after-refill reading as for a before-refill reading',()=>{
  expect(liters(account(81,31))).toBeCloseTo(620,1);
  expect(account(81,31)).toEqual(account(31,null));
 });
 it('shows overspending as a negative balance',()=>{
  expect(account(81,31)[5].estimated_balance_cents).toBeLessThan(0);
  expect(account(81,31)[5].remaining_hours).toBe(0);
 });
});

describe('delivery levels API',()=>{
 let sql:DatabaseSync;const token='1'.repeat(64);
 const prepare=(q:string)=>{let v:any[]=[];const r={bind(...a:any[]){v=a;return r;},async first(){return sql.prepare(q).get(...v)??null;},async all(){return {results:sql.prepare(q).all(...v)};},async run(){return {meta:{changes:Number(sql.prepare(q).run(...v).changes)}};}};return r;};
 const env={DB:{prepare,async batch(w:any[]){return Promise.all(w.map(x=>x.run()));}},WEB_ORIGIN:'https://george-stathopoulos.github.io'};
 const post=async(path:string,body:unknown)=>{const r=await worker.fetch(new Request('https://test/api'+path,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)}),env as any,{waitUntil(){}} as any);return {status:r.status,body:await r.json() as any};};
 const base={delivered_on:'2026-12-03',liters:1000,cost_cents:125000,note:'x'};
 beforeEach(async()=>{
  sql=new DatabaseSync(':memory:');
  for(const n of ['0001_initial','0007_apartment_pin_auth','0022_admin_pin_credentials','0025_common_expense_settings','0026_fuel_delivery_levels'])sql.exec(readFileSync(new URL('../api/migrations/'+n+'.sql',import.meta.url),'utf8'));
  sql.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('admin','a@test.invalid','s','h','admin','2026-01-01');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  sql.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash,'admin','2099-01-01','2026-01-01');
 });
 it('stores both levels, and an older app version does not erase them',async()=>{
  const {status,body}=await post('/fuel-deliveries',{...base,before_cm:31,after_cm:81});expect(status).toBe(201);
  expect((await post('/fuel-deliveries/update',{...base,id:body.id,note:'y'})).status).toBe(200);
  expect({...sql.prepare('SELECT note,before_cm,after_cm FROM fuel_deliveries').get()}).toEqual({note:'y',before_cm:31,after_cm:81});
 });
 it('rejects an after level that is not higher than the before level',async()=>{
  expect((await post('/fuel-deliveries',{...base,before_cm:81,after_cm:31})).status).toBe(400);
  expect((await post('/fuel-deliveries',{...base,before_cm:'31'})).status).toBe(400);
 });
});
