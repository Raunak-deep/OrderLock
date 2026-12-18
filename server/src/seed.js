import bcrypt from 'bcryptjs';
import {db,now,audit} from './db.js';
const email='raunak@gmail.com';
let user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
if(!user){
 const hash=await bcrypt.hash('12',12);
 const info=db.prepare('INSERT INTO users(email,password_hash,business_name,created_at) VALUES(?,?,?,?)')
 .run(email,hash,'Northstar Wholesale',now());
 user=db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
 audit(user.id,'system','seed','MERCHANT_ACCOUNT_READY',{email});
}
console.log('Merchant account ready:',email);
