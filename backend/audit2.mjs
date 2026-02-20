import mongoose from "mongoose";
const URI = "mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp?retryWrites=true&w=majority";
await mongoose.connect(URI);
const db = mongoose.connection.db;
const fromBP = (v, ps) => { const b = Math.floor(parseFloat(v)||0); const p = Math.round(((parseFloat(v)||0)-b)*100); return b*ps+p; };
const toBP   = (t, ps)  => { const b = Math.floor(t/ps); const p = t%ps; return parseFloat(b+"."+String(p).padStart(2,"0")); };
const parsePS  = (s) => { const m = String(s||"").match(/\d+/); return m ? parseInt(m[0]) : 1; };
const parseMRP = (v) => typeof v==="number"?v:parseFloat(String(v||"0").replace(/[^\d.]/g,""))||0;
const BASELINE = 1000;
const load = await db.collection("driverloads").find({status:"Assigned"}).sort({updatedAt:-1}).limit(1).next();
if(!load){console.log("No Assigned load found");process.exit(1);}
console.log("Load:",load.loadNumber," Picklist:",load.pickListNumber," Status:",load.status);
const allP = await db.collection("products").find({}).toArray();
const byCode = {};
allP.forEach(p => { (byCode[p.code]=byCode[p.code]||[]).push(p); });
const findP = (code, mrp) => { const c=byCode[code]||[]; if(!c.length) return null; if(c.length===1) return c[0]; return (mrp!=null?c.find(p=>Math.abs(parseMRP(p.mrp)-parseMRP(mrp))<0.01):null)||c[0]; };
const picklistItems = load.pickListItems||[];
const counterOrders = load.counterSaleOrders||[];
// build total picklist deduction per product _id
const plDeduct = {};
const notFound = [];
for(const item of picklistItems){
  if(!item.itemCode) continue;
  const p = findP(item.itemCode, item.mrp);
  if(!p){ if(!notFound.includes(item.itemCode)) notFound.push(item.itemCode); continue; }
  const ps = parsePS(p.packSize);
  plDeduct[String(p._id)] = (plDeduct[String(p._id)]||0) + fromBP(item.sellQty||0, ps);
}
console.log("\n=== PICKLIST ITEMS ===");
console.log("Code            SellQty    SellPcs   Baseline  -Deduct   =AfterPcs Expected      Actual        Status");
console.log("-".repeat(110));
const seen = new Set();
let ok=0, bad=0, issues=[];
for(const item of picklistItems){
  const code = item.itemCode;
  if(!code) continue;
  const p = findP(code, item.mrp);
  if(!p) continue;
  const pid = String(p._id);
  if(seen.has(pid)){
    console.log("   "+code+" sellQty="+item.sellQty+" (same product, included in deduction above)");
    continue;
  }
  seen.add(pid);
  const ps = parsePS(p.packSize);
  const deductPcs = plDeduct[pid]||0;
  const baselinePcs = fromBP(BASELINE, ps);
  const afterPcs = baselinePcs - deductPcs;
  const expected = toBP(Math.max(0,afterPcs), ps);
  const actual = p.availableQuantity||p.quantity||0;
  const actualPcs = fromBP(actual, ps);
  const diff = Math.abs(actualPcs - Math.max(0,afterPcs));
  const status = diff<=1 ? "OK" : "MISMATCH diff="+Math.round(diff)+"pcs";
  if(diff>1){ bad++; issues.push({code,name:(p.name||"").slice(0,25),expected,actual,diff,deductPcs}); } else ok++;
  console.log(code.padEnd(16)+String(item.sellQty||0).padEnd(11)+String(deductPcs+"pcs").padEnd(10)+String(baselinePcs).padEnd(10)+String("-"+deductPcs).padEnd(10)+String(afterPcs).padEnd(10)+String(expected).padEnd(14)+String(actual).padEnd(14)+status);
}
console.log("\nNot found in DB:", notFound.join(", ")||"none");
// Counter sale
console.log("\n=== COUNTER SALE ORDERS ===");
let csOrders = [];
const nums = counterOrders.map(o=>o.orderNumber).filter(Boolean);
if(nums.length) csOrders = await db.collection("countersaleorders").find({orderNumber:{$in:nums}}).toArray();
if(!csOrders.length) csOrders = await db.collection("countersaleorders").find({driverLoadId:load._id}).toArray();
console.log("Found",csOrders.length,"CS order(s)\n");
for(const order of csOrders){
  console.log("  Order:",order.orderNumber,"|",order.customerName,"| Status:",order.status);
  for(const item of (order.items||[])){
    const code = item.productCode||item.code||"";
    const csQtyBP = item.quantity||0;
    let p = null;
    for(const cp of code.split("/")){p=findP(cp.trim(), item.pricePerUnit); if(p) break;}
    if(!p){ console.log("    NOT FOUND IN DB:",code,"->",item.productName); issues.push({code,name:item.productName,issue:"not found"}); continue; }
    const ps = parsePS(p.packSize);
    const pid = String(p._id);
    const plPcs  = plDeduct[pid]||0;
    const csPcs  = fromBP(csQtyBP, ps);
    const afterPcs = fromBP(BASELINE, ps) - plPcs - csPcs;
    const expected = toBP(Math.max(0,afterPcs), ps);
    const actual   = p.availableQuantity||p.quantity||0;
    const actualPcs = fromBP(actual, ps);
    const diff = Math.abs(actualPcs - Math.max(0,afterPcs));
    const status = diff<=1 ? "OK" : "MISMATCH diff="+Math.round(diff)+"pcs";
    if(diff>1){ bad++; issues.push({code,name:(p.name||"").slice(0,30),expected,actual,diff,csPcs,plPcs}); } else ok++;
    console.log("    ProductInDB:",p.code," Name:",(p.name||"").slice(0,30)," PackSize:"+ps," CS qty(bp):"+csQtyBP+" ->"+csPcs+"pcs  PL:"+plPcs+"pcs  PL+CS="+(plPcs+csPcs)+"pcs  Expected:"+expected+"  Actual:"+actual,"  ->",status);
  }
}
// KNW115 check
console.log("\n=== KNW115 SPECIFIC CHECK ===");
(byCode["KNW115"]||[]).forEach(p=>console.log("  code:"+p.code+" mrp:"+p.mrp+" packSize:"+p.packSize+" qty:"+(p.availableQuantity||p.quantity)));
const knwItem = picklistItems.filter(i=>i.itemCode==="KNW115");
if(knwItem.length) knwItem.forEach(i=>console.log("  PL entry: sellQty="+i.sellQty+" mrp="+i.mrp));
console.log("\n=== SUMMARY ===");
console.log("Matching: "+ok+" | Mismatches: "+bad+" | Missing product codes: "+notFound.length);
if(issues.filter(i=>!i.issue).length){
  console.log("\nMismatch Details:");
  issues.filter(i=>!i.issue).forEach(i=>console.log("  "+i.code+": expected "+i.expected+" actual "+i.actual+" diff="+Math.round(i.diff)+"pcs"));
}
if(notFound.length) console.log("Missing codes:", notFound.join(", "));
await mongoose.disconnect();
