export type FuelApartment={id:string;code:string;heating_share_bp:number};
export type FuelReading={apartment_id:string;measured_on:string;reading:number};
export type FuelTank={measured_on:string;centimeters:number};
export type FuelDelivery={delivered_on:string;liters:number;cost_cents?:number;before_cm?:number|null};
export type FuelPayment={apartment_id:string;paid_on:string;amount_cents:number};
export type FuelOpening={apartment_id:string;as_of:string;deposited_cents:number;estimated_consumed_cents:number;note:string};
export type FuelSettings={liters_per_cm:number;price_cents_per_liter:number};
export type FuelPeriod={start:string;end:string;hours:number;liters:number;cost_cents:number};
// What was paid, at which price, and how much of it is still unused.
export type FuelCreditLot={kind:'opening'|'deposit';date:string;amount_cents:number;remaining_cents:number;price_cents_per_liter:number};
export type FuelAccount={
 apartment_code:string;opening:FuelOpening|null;deposits_cents:number|null;
 estimated_cost_cents:number;estimated_balance_cents:number|null;
 hours:number;estimated_liters:number;estimated_hourly_cost_cents:number|null;
 remaining_hours:number|null;credit_liters:number|null;credit_lots:FuelCreditLot[];shared_with:string[];periods:FuelPeriod[];historical_periods:FuelPeriod[];historical_hours:number;historical_liters:number;historical_cost_cents:number;historical_arrears_cents:number;warnings:string[];
};
type Input={apartments:FuelApartment[];readings:FuelReading[];tank:FuelTank[];deliveries:FuelDelivery[];payments:FuelPayment[];openings:FuelOpening[];settings:FuelSettings;settledThrough:string;sharedFuel?:Record<string,string>};
// Prepaid fuel keeps the price it was bought at. Each apartment burns its oldest lot first.
type Lot={cents:number;price:number;from:string;code:string;kind:'opening'|'deposit';date:string;amount:number};
type Pool={lots:Lot[];debt:number};
function distribute(total:number,weights:number[]):number[]{
 const totalWeight=weights.reduce((a,b)=>a+b,0);
 if(totalWeight<=0)return weights.map(()=>0);
 const exact=weights.map(w=>total*w/totalWeight);
 const allocated=exact.map(Math.floor);
 const extra=total-allocated.reduce((a,b)=>a+b,0);
 const order=exact.map((value,i)=>({i,remainder:value-Math.floor(value)})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
 for(let i=0;i<extra;i++)allocated[order[i].i]++;
 return allocated;
}
export function calculateFuelAccounts(input:Input):{accounts:FuelAccount[];excluded:string[];periodCount:number;inventory_price_cents_per_liter:number|null;inventory_price_estimated:boolean}{
 // A tank reading on a delivery day may have been taken after the refill. When the delivery
 // records the level before it, use that level: the delivered liters are added separately.
 const tank=input.tank.map(t=>{
  const levels=input.deliveries.filter(d=>d.delivered_on===t.measured_on&&typeof d.before_cm==='number').map(d=>d.before_cm as number);
  return levels.length?{...t,centimeters:Math.min(...levels)}:t;
 }).sort((a,b)=>a.measured_on.localeCompare(b.measured_on));
 const readingsByKey=new Map(input.readings.map(r=>[r.measured_on+'|'+r.apartment_id,r.reading]));
 const accounts=input.apartments.map(a=>({
  apartment_code:a.code,opening:input.openings.find(o=>o.apartment_id===a.id)||null,
  deposits_cents:null as number|null,estimated_cost_cents:0,estimated_balance_cents:null as number|null,
  hours:0,estimated_liters:0,estimated_hourly_cost_cents:null as number|null,
  remaining_hours:null as number|null,credit_liters:null as number|null,credit_lots:[] as FuelCreditLot[],shared_with:[] as string[],periods:[] as FuelPeriod[],historical_periods:[] as FuelPeriod[],historical_hours:0,historical_liters:0,historical_cost_cents:0,historical_arrears_cents:0,warnings:[] as string[]
 }));
 const excluded:string[]=[];
 // Moving weighted-average inventory: value stock at the first measured tank level
 // using the configured baseline price, then add each delivery at its actual invoice cost.
 // The baseline price is only a valuation assumption for stock without a purchase history.
 let inventoryLiters=Math.max(0,(tank[0]?.centimeters||0)*input.settings.liters_per_cm);
 let inventoryValueCents=inventoryLiters*input.settings.price_cents_per_liter;
 let allWeightedHours=0,allFuelLiters=0,periodCount=0;
 const deliveryPrice=(d:FuelDelivery)=>d.cost_cents!==undefined?d.cost_cents/d.liters:input.settings.price_cents_per_liter;
 const days=(a:string,b:string)=>Math.abs(Date.parse(a)-Date.parse(b));
 // A deposit pays for the delivery closest to it in time (the later one on a tie).
 const paidDelivery=(date:string)=>[...input.deliveries].sort((a,b)=>days(a.delivered_on,date)-days(b.delivered_on,date)||b.delivered_on.localeCompare(a.delivered_on))[0];
 // Without credit, fuel is charged at the latest price delivered before the period ended.
 const latestPrice=(before:string)=>{const d=input.deliveries.filter(x=>x.delivered_on<before).sort((a,b)=>b.delivered_on.localeCompare(a.delivered_on))[0];return d?deliveryPrice(d):input.settings.price_cents_per_liter;};
 // Average price of the stock at each measurement: the price carried by opening credit.
 const stockPrice=new Map<string,number>();
 const pools=new Map<string,Pool>();
 const poolCode=(code:string)=>input.sharedFuel?.[code]??code;
 const poolFor=(code:string):Pool=>{
  const key=poolCode(code),known=pools.get(key);if(known)return known;
  const pool:Pool={lots:[],debt:0};pools.set(key,pool);
  for(const apt of input.apartments.filter(a=>poolCode(a.code)===key)){
   const opening=input.openings.find(o=>o.apartment_id===apt.id);if(!opening||opening.as_of<input.settledThrough)continue;
   const credit=opening.deposited_cents-opening.estimated_consumed_cents;
   if(credit>0)pool.lots.push({cents:credit,price:stockPrice.get(opening.as_of)??input.settings.price_cents_per_liter,from:opening.as_of,code:apt.code,kind:'opening',date:opening.as_of,amount:credit});
   if(credit<0)pool.debt-=credit;
   for(const p of input.payments.filter(p=>p.apartment_id===apt.id&&p.paid_on>opening.as_of)){
    const d=paidDelivery(p.paid_on);
    pool.lots.push({cents:p.amount_cents,price:d?deliveryPrice(d):input.settings.price_cents_per_liter,from:d?d.delivered_on:p.paid_on,code:apt.code,kind:'deposit',date:p.paid_on,amount:p.amount_cents});
   }
  }
  pool.lots.sort((a,b)=>a.from.localeCompare(b.from));
  return pool;
 };
 const settleDebt=(pool:Pool,before:string)=>{for(const lot of pool.lots)if(lot.from<before&&pool.debt>0){const x=Math.min(lot.cents,pool.debt);lot.cents-=x;pool.debt-=x;}};
 const burn=(pool:Pool,liters:number,before:string)=>{
  settleDebt(pool,before);
  let left=liters,cost=0;
  for(const lot of pool.lots){
   if(lot.from>=before||lot.price<=0)continue;
   const used=Math.min(left,lot.cents/lot.price);
   left-=used;lot.cents-=used*lot.price;cost+=used*lot.price;
  }
  if(left>1e-9){const unpaid=left*latestPrice(before);cost+=unpaid;pool.debt+=unpaid;}
  return cost;
 };
 let inventoryPriceEstimated=inventoryLiters>0;
 if(tank[0])stockPrice.set(tank[0].measured_on,input.settings.price_cents_per_liter);
 for(let t=1;t<tank.length;t++){
  // Excluded periods leave the stock, and therefore its price, unchanged.
  stockPrice.set(tank[t].measured_on,inventoryLiters>0?inventoryValueCents/inventoryLiters:input.settings.price_cents_per_liter);
  const start=tank[t-1],end=tank[t];
  const changes=input.apartments.map(a=>{
   const prev=readingsByKey.get(start.measured_on+'|'+a.id),next=readingsByKey.get(end.measured_on+'|'+a.id);
   return prev===undefined||next===undefined?null:Math.round((next-prev)*100)/100;
  });
  if(changes.some(x=>x===null||x<0)){excluded.push(start.measured_on+' → '+end.measured_on+': missing or decreasing meter readings');continue;}
  const hours=changes as number[];
  const totalHours=hours.reduce((a,b)=>a+b,0);
  if(totalHours<=0){excluded.push(start.measured_on+' → '+end.measured_on+': no recorded heating hours');continue;}
  // Deliveries on the START day are assumed to follow that day's pre-refill tank reading.
  // A delivery on the END day belongs to the next interval. The assumption is disclosed in UI.
  const periodDeliveries=input.deliveries.filter(d=>d.delivered_on>=start.measured_on&&d.delivered_on<end.measured_on);
  const delivered=periodDeliveries.reduce((a,b)=>a+b.liters,0);
  const liters=(start.centimeters-end.centimeters)*input.settings.liters_per_cm+delivered;
  if(!Number.isFinite(liters)||liters<0){excluded.push(start.measured_on+' → '+end.measured_on+': tank movement/refills require review');continue;}
  // Delivery prices are actual invoice prices. Older deliveries without a recorded
  // cost fall back to the baseline price, and are explicitly reported as estimates.
  for(const delivery of periodDeliveries){
   inventoryLiters+=delivery.liters;
   inventoryValueCents+=delivery.cost_cents!==undefined?delivery.cost_cents:delivery.liters*input.settings.price_cents_per_liter;
   if(delivery.cost_cents===undefined){inventoryPriceEstimated=true;}
   if(delivery.cost_cents===undefined)excluded.push('Missing purchase price for delivery '+delivery.delivered_on+'; baseline price used');
  }
  const averageCost=inventoryLiters>0?inventoryValueCents/inventoryLiters:input.settings.price_cents_per_liter;
  const totalLitersCenti=Math.round(liters*100);
  const weighted=hours.map((v,i)=>v*input.apartments[i].heating_share_bp);
  // Litres follow the same split as the charge (hours x heating share), so the litres shown match the cost.
  const weightedForLiters=hours.map((v,i)=>v*input.apartments[i].heating_share_bp);
  const portions=distribute(totalLitersCenti,weightedForLiters);
  const totalWeighted=weighted.reduce((a,b)=>a+b,0);
  const isHistorical=end.measured_on<=input.settledThrough;
  // Settled history stays at the average price. New fuel is charged from each apartment's own lots.
  const costs=isHistorical||totalWeighted<=0||start.measured_on<input.settledThrough
   ?distribute(Math.round(liters*averageCost),weighted)
   :input.apartments.map((apt,i)=>{
    const opening=accounts[i].opening,share=liters*weighted[i]/totalWeighted;
    if(opening&&start.measured_on<opening.as_of)return Math.round(share*averageCost);
    return share>0?Math.round(burn(poolFor(apt.code),share,end.measured_on)):0;
   });
  inventoryLiters=Math.max(0,inventoryLiters-liters);
  inventoryValueCents=Math.max(0,inventoryValueCents-costs.reduce((a,b)=>a+b,0));
  stockPrice.set(end.measured_on,inventoryLiters>0?inventoryValueCents/inventoryLiters:averageCost);
  if(!isHistorical){allWeightedHours+=weighted.reduce((a,b)=>a+b,0);allFuelLiters+=liters;periodCount++;}
  accounts.forEach((account,i)=>{
   const part={start:start.measured_on,end:end.measured_on,hours:hours[i],liters:portions[i]/100,cost_cents:costs[i]};
   if(isHistorical){
    account.historical_periods.push(part);
    account.historical_hours+=part.hours;
    account.historical_liters+=part.liters;
    account.historical_cost_cents+=part.cost_cents;
   }else{
    account.periods.push(part);
    account.hours+=part.hours;
    account.estimated_liters+=part.liters;
    if(start.measured_on<input.settledThrough){
     account.warnings.push('Interval overlaps settlement baseline: '+start.measured_on+' → '+end.measured_on);
    }else if(!account.opening||start.measured_on>=account.opening.as_of){
     account.estimated_cost_cents+=part.cost_cents;
    }else if(end.measured_on>account.opening.as_of){
     account.warnings.push('Interval overlaps opening date: '+start.measured_on+' → '+end.measured_on);
    }
   }
  });
 }
 const lastDate=tank[tank.length-1]?.measured_on??input.settledThrough;
 accounts.forEach((account,i)=>{
  const apt=input.apartments[i];
  const pool=poolFor(apt.code);settleDebt(pool,'9999');
  account.hours=Math.round(account.hours*100)/100;
  account.estimated_liters=Math.round(account.estimated_liters*100)/100;
  account.historical_hours=Math.round(account.historical_hours*100)/100;
  account.historical_liters=Math.round(account.historical_liters*100)/100;
  if(account.opening&&account.opening.as_of>=input.settledThrough){
   const newDeposits=input.payments.filter(p=>p.apartment_id===apt.id&&p.paid_on>account.opening!.as_of).reduce((n,p)=>n+p.amount_cents,0);
   account.deposits_cents=account.opening.deposited_cents+newDeposits;
   account.estimated_cost_cents+=account.opening.estimated_consumed_cents;
   // Negative means estimated consumption exceeds deposits; never hide it.
   account.estimated_balance_cents=account.deposits_cents-account.estimated_cost_cents;
   account.credit_lots=pool.lots.filter(l=>l.code===apt.code).map(l=>({kind:l.kind,date:l.date,amount_cents:l.amount,remaining_cents:Math.round(l.cents),price_cents_per_liter:l.price}));
   account.shared_with=poolCode(apt.code)===apt.code?input.apartments.filter(a=>a.code!==apt.code&&poolCode(a.code)===apt.code).map(a=>a.code):[];
   // Shared fuel is reported once, on the apartment that holds the credit.
   account.credit_liters=poolCode(apt.code)===apt.code?Math.round(pool.lots.reduce((n,l)=>n+(l.price>0?l.cents/l.price:0),0)*100)/100:0;
  }
  // Prefer observed post-settlement consumption when available. Until new
  // readings exist, use this apartment's historical allocated cost per meter-hour.
  // Historic settlement remains closed: this benchmark is for forecasts only.
  if(allWeightedHours>0){
   const litersPerHour=allFuelLiters*apt.heating_share_bp/allWeightedHours;
   const next=pool.lots.find(l=>l.cents>0.5)?.price??latestPrice(lastDate);
   account.estimated_hourly_cost_cents=Math.round(litersPerHour*next*100)/100;
   if(account.credit_liters!==null&&litersPerHour>0)account.remaining_hours=Math.round(account.credit_liters/litersPerHour*100)/100;
  }else if(account.historical_hours>0&&account.historical_cost_cents>0){
   account.estimated_hourly_cost_cents=Math.round(account.historical_cost_cents/account.historical_hours*100)/100;
  }
  if(account.remaining_hours===null&&account.estimated_balance_cents!==null&&account.estimated_hourly_cost_cents!==null&&account.estimated_hourly_cost_cents>0){
   account.remaining_hours=Math.round(Math.max(0,account.estimated_balance_cents)/account.estimated_hourly_cost_cents*100)/100;
  }
  if(excluded.length)account.warnings.push(excluded.length+' heating periods excluded from estimates');
 });
 return {accounts,excluded,periodCount,inventory_price_cents_per_liter:inventoryLiters>0?inventoryValueCents/inventoryLiters:null,inventory_price_estimated:inventoryPriceEstimated};
}
