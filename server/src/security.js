import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
export function signToken(user, secret){
 return jwt.sign({sub:user.id,email:user.email,businessName:user.business_name},secret,{expiresIn:'8h',issuer:'orderlock'});
}
export function auth(req,res,next){
 const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
 if(!token) return res.status(401).json({error:'Authentication required'});
 try { req.user=jwt.verify(token,process.env.JWT_SECRET,{issuer:'orderlock'}); next(); }
 catch { return res.status(401).json({error:'Invalid or expired session'}); }
}
export function eventSignature(payload, secret){
 return crypto.createHmac('sha256',secret).update(JSON.stringify(payload)).digest('hex');
}
export function safeEqual(a,b){
 const x=Buffer.from(String(a)); const y=Buffer.from(String(b));
 return x.length===y.length && crypto.timingSafeEqual(x,y);
}
