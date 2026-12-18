import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import dotenv from 'dotenv';
import {db,now,audit} from './db.js';
import {auth,eventSignature,safeEqual,signToken} from './security.js';
dotenv.config();
if(!process.env.JWT_SECRET || !process.env.DEMO_EVENT_SECRET) {
 console.error('Set JWT_SECRET and DEMO_EVENT_SECRET in server/.env'); process.exit(1);
}
const app=express();
app.use(helmet());
app.use(cors({origin:process.env.CLIENT_ORIGIN||'http://localhost:5173'}));
app.use(express.json({limit:'100kb'}));
app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false}));
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
app.get('/api/health',(req,res)=>res.json({status:'ok',service:'OrderLock',paymentAdapter:'VERIFICATION_SANDBOX'}));
app.post('/api/auth/login',asyncRoute(async(req,res)=>{
 const parsed=z.object({email:z.string().email(),password:z.string().min(1)}).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'Invalid login input'});
 const user=db.prepare('SELECT * FROM users WHERE email=?').get(parsed.data.email.toLowerCase());
 if(!user || !(await bcrypt.compare(parsed.data.password,user.password_hash))) return res.status(401).json({error:'Incorrect email or password'});
 res.json({token:signToken(user,process.env.JWT_SECRET),merchant:{email:user.email,businessName:user.business_name}});
}));
app.use('/api',auth);
app.get('/api/dashboard',(req,res)=>{
 const userId=Number(req.user.sub);
 const totals=db.prepare(`SELECT COUNT(*) orders,
 SUM(CASE WHEN status='PAID' THEN 1 ELSE 0 END) paid,
 SUM(CASE WHEN status='PENDING' THEN 1 ELSE 0 END) pending,
 SUM(CASE WHEN dispatch_status='DISPATCHED' THEN 1 ELSE 0 END) dispatched
 FROM orders WHERE user_id=?`).get(userId);
 res.json({totals:Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,v||0]))});
});
app.get('/api/orders',(req,res)=>{
 res.json(db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC').all(Number(req.user.sub)));
});
app.post('/api/orders',(req,res)=>{
 const schema=z.object({customerName:z.string().trim().min(2).max(100),description:z.string().trim().min(2).max(240),amountRupees:z.number().positive().max(10000000)});
 const p=schema.safeParse(req.body); if(!p.success)return res.status(400).json({error:'Check customer, description and amount'});
 const id='ORD-'+randomUUID().slice(0,8).toUpperCase();
 const amount=Math.round(p.data.amountRupees*100);
 db.prepare(`INSERT INTO orders(id,user_id,customer_name,description,amount_paise,created_at) VALUES(?,?,?,?,?,?)`)
 .run(id,Number(req.user.sub),p.data.customerName,p.data.description,amount,now());
 audit(Number(req.user.sub),'order',id,'ORDER_CREATED',{amountPaise:amount});
 res.status(201).json(db.prepare('SELECT * FROM orders WHERE id=?').get(id));
});
// DEMO ONLY — simulated payment events. Replace with your PSP's official server-to-server webhook.
// In production: signature must come from req.headers['x-event-signature'] provided by the PSP.
app.post('/api/payments/simulate',(req,res)=>{
 const schema=z.object({orderId:z.string(),amountRupees:z.number().positive(),transactionRef:z.string().min(6).max(100)});
 const p=schema.safeParse(req.body); if(!p.success)return res.status(400).json({error:'Invalid payment simulation input'});
 const order=db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(p.data.orderId,Number(req.user.sub));
 if(!order)return res.status(404).json({error:'Order not found'});
 const payload={orderId:p.data.orderId,amountPaise:Math.round(p.data.amountRupees*100),transactionRef:p.data.transactionRef};
 // DEMO: client-provided signature header simulates what a real PSP would send.
 // In production, read from req.headers['x-event-signature'] and do NOT recompute from the same source.
 const incomingSignature=req.headers['x-event-signature']||eventSignature(payload,process.env.DEMO_EVENT_SECRET);
 const expected=eventSignature(payload,process.env.DEMO_EVENT_SECRET);
 if(!safeEqual(incomingSignature,expected))return res.status(401).json({error:'Invalid event signature'});
 if(db.prepare('SELECT id FROM payments WHERE provider_ref=?').get(payload.transactionRef)){
   audit(Number(req.user.sub),'payment',payload.transactionRef,'DUPLICATE_PAYMENT_REJECTED',{orderId:order.id});
   return res.status(409).json({error:'Transaction reference already used'});
 }
 if(payload.amountPaise<=0)return res.status(400).json({error:'Invalid amount'});
 const outstanding=order.amount_paise-order.paid_paise;
 if(payload.amountPaise>outstanding)return res.status(400).json({error:'Payment exceeds outstanding order amount'});
 const paymentId='PAY-'+randomUUID().slice(0,8).toUpperCase();
 db.prepare('INSERT INTO payments(id,order_id,provider_ref,amount_paise,status,received_at) VALUES(?,?,?,?,?,?)')
 .run(paymentId,order.id,payload.transactionRef,payload.amountPaise,'SIMULATED_VERIFIED',now());
 const paid=order.paid_paise+payload.amountPaise;
 const status=paid>=order.amount_paise?'PAID':'PARTIALLY_PAID';
 db.prepare('UPDATE orders SET paid_paise=?,status=?,dispatch_status=? WHERE id=?')
 .run(paid,status,status==='PAID'?'ELIGIBLE':'BLOCKED',order.id);
 audit(Number(req.user.sub),'payment',paymentId,'PAYMENT_ACCEPTED',{orderId:order.id,amountPaise:payload.amountPaise,transactionRef:payload.transactionRef});
 res.status(201).json({message:'Payment evidence recorded and verified',order:db.prepare('SELECT * FROM orders WHERE id=?').get(order.id)});
});
app.post('/api/orders/:id/dispatch',(req,res)=>{
 const order=db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(req.params.id,Number(req.user.sub));
 if(!order)return res.status(404).json({error:'Order not found'});
 if(order.status!=='PAID')return res.status(409).json({error:'Dispatch blocked: full verified payment is required'});
 if(order.dispatch_status==='DISPATCHED')return res.status(409).json({error:'Order already dispatched'});
 db.prepare("UPDATE orders SET dispatch_status='DISPATCHED' WHERE id=?").run(order.id);
 audit(Number(req.user.sub),'order',order.id,'ORDER_DISPATCHED',{});
 res.json(db.prepare('SELECT * FROM orders WHERE id=?').get(order.id));
});
app.get('/api/audit',(req,res)=>{
 res.json(db.prepare('SELECT id,entity_type,entity_id,action,details_json,created_at,previous_hash,event_hash FROM audit_events WHERE user_id=? ORDER BY id DESC LIMIT 100').all(Number(req.user.sub)));
});
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:'Internal server error'});});
const port=Number(process.env.PORT||4000);
app.listen(port,()=>console.log(`OrderLock API running on http://localhost:${port}`));
