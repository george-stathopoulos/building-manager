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

describe('each apartment pays for its own fuel',()=>{
 const history:[string,number,number[]][]=[
  ['2025-12-08',90,[1946.48,639.42,2070.91,1543.63,2999.05,3648.77]],['2026-01-13',52,[1982.98,641.06,2105.45,1576.84,2999.05,3707.19]],
  ['2026-01-20',42,[1998.14,641.06,2120.54,1589.56,2999.05,3724.73]],['2026-03-26',35,[2087.98,642.27,2188.87,1636.1,2999.05,3846.24]],
  ['2026-04-22',30,april],['2026-12-03',81,april],['2026-12-20',50,december]];
 const paid:[string,string,number][]=[['A3','2026-11-30',25000],['B1','2026-12-01',25000],['A1','2026-12-02',25000],['B3','2026-12-03',50000]];
 const run=(days=history,payments=paid,extra:any[]=[])=>calculateFuelAccounts({
  apartments:codes.map((code,i)=>({id:code,code,heating_share_bp:shares[i]})),
  readings:days.flatMap(([d,,v])=>codes.map((c,i)=>({apartment_id:c,measured_on:d,reading:v[i]}))),
  tank:days.map(([measured_on,centimeters])=>({measured_on,centimeters})),
  deliveries:[{delivered_on:'2026-01-20',liters:1000,cost_cents:105000},{delivered_on:'2026-12-03',liters:1000,cost_cents:125000,before_cm:31},...extra],
  payments:payments.map(([apartment_id,paid_on,amount_cents])=>({apartment_id,paid_on,amount_cents})),
  openings:codes.map(c=>({apartment_id:c,as_of:'2026-04-22',deposited_cents:({A3:5967,B1:7568,B3:48095} as Record<string,number>)[c]??0,estimated_consumed_cents:0,note:''})),
  settings:{liters_per_cm:20,price_cents_per_liter:100},settledThrough:'2026-04-22',sharedFuel:{A2:'B3'}});
 const balances=(r:ReturnType<typeof run>)=>r.accounts.map(a=>a.estimated_balance_cents);
 const total=(r:ReturnType<typeof run>)=>balances(r).reduce<number>((n,x)=>n+x!,0);
 it('matches the approved December 2026 balances',()=>expect(balances(run())).toEqual([2860,-229,16441,12018,0,84068]));
 it('marks old credit as used and shows what is left of each deposit',()=>{
  const [a1,,a3,,,b3]=run().accounts;
  expect(a3.credit_lots.map(l=>[l.kind,l.amount_cents,l.remaining_cents])).toEqual([['opening',5967,0],['deposit',25000,16441]]);
  expect(a1.credit_lots.map(l=>[l.kind,l.remaining_cents])).toEqual([['deposit',2860]]);
  expect(b3.credit_lots[1].remaining_cents).toBe(50000);
  expect(b3.shared_with).toEqual(['A2']);
 });
 it('gives every remaining litre exactly one owner',()=>{
  const r=run();
  expect(Math.abs(total(r)-980*r.inventory_price_cents_per_liter!)).toBeLessThan(3);
  expect(r.accounts.reduce((n,a)=>n+a.credit_liters!,0)).toBeCloseTo(980,0);
 });
 it('keeps old credit at its own price after a dearer refill, and still balances',()=>{
  const later=december.map((v,i)=>v+[20,1,20,20,0,20][i]);
  const days:typeof history=[...history,['2027-01-20',30,later],['2027-02-10',60,later.map((v,i)=>v+[10,0,10,10,0,10][i])]];
  const r=run(days,[...paid,['A1','2027-01-18',50000],['B1','2027-01-19',50000],['A3','2027-01-22',50000]],[{delivered_on:'2027-01-20',liters:1000,cost_cents:150000,before_cm:30}]);
  expect(Math.abs(total(r)-1180*r.inventory_price_cents_per_liter!)).toBeLessThan(6);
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
