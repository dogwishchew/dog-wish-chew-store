const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization"
};
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const fail = (message,status=400)=>json({error:message},status);
const money = n=>Math.round(Number(n)||0);
const hex = buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function hmac(secret,message){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(message)));}
async function sha256(text){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));}
function safeEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let out=0;for(let i=0;i<a.length;i++)out|=a.charCodeAt(i)^b.charCodeAt(i);return out===0;}
function orderNumber(){return 'DWC'+Date.now().toString().slice(-9);}
async function admin(req,env){const token=req.headers.get('Authorization')||'';return !!env.ADMIN_TOKEN&&safeEqual(token,`Bearer ${env.ADMIN_TOKEN}`);}
async function razorpayRequest(env,path,body){const auth=btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);const r=await fetch(`https://api.razorpay.com/v1/${path}`,{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error?.description||'Razorpay request failed');return d;}
export default {
 async fetch(req,env){
  if(req.method==='OPTIONS')return new Response(null,{headers:cors});
  const url=new URL(req.url),path=url.pathname;
  try{
   if(req.method==='GET'&&path==='/api/health')return json({ok:true,service:'Dog Wish Chew API'});
   if(req.method==='GET'&&path==='/api/products'){
    const {results}=await env.DB.prepare('SELECT id,name,category,description,price,compare_at,image,stock,tag FROM products WHERE active=1 ORDER BY created_at DESC').all();
    return json({products:results||[]});
   }
   if(req.method==='POST'&&path==='/api/orders'){
    const body=await req.json(),c=body.customer||{},a=body.address||{},items=body.items||[];
    if(!c.name||!/^([6-9][0-9]{9})$/.test(c.phone||'')||!a.line1||!a.city||!a.state||!/^\\d{6}$/.test(a.pincode||''))return fail('Please provide valid customer and delivery details.');
    if(!Array.isArray(items)||items.length<1||items.length>30)return fail('Your cart is empty or invalid.');
    if(!['COD','ONLINE'].includes(body.payment_method))return fail('Invalid payment method.');
    let subtotal=0,normalized=[];
    for(const item of items){
      const qty=Number(item.quantity);
      if(!Number.isInteger(qty)||qty<1||qty>20)return fail('Invalid product quantity.');
      const p=await env.DB.prepare('SELECT id,name,price,stock FROM products WHERE id=? AND active=1').bind(String(item.product_id)).first();
      if(!p||p.stock<qty)return fail(`Insufficient stock for ${p?.name||'a product'}.`);
      subtotal+=p.price*qty;normalized.push({...p,quantity:qty});
    }
    const shipping=subtotal>=999?0:60,total=subtotal+shipping,id=crypto.randomUUID(),number=orderNumber();
    await env.DB.prepare(`INSERT INTO orders (id,order_number,customer_name,phone,email,address_line1,city,state,pincode,subtotal,shipping,total,payment_method,payment_status,order_status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,number,c.name,c.phone,c.email||null,a.line1,a.city,a.state,a.pincode,subtotal,shipping,total,body.payment_method,'PENDING','PLACED').run();
    for(const p of normalized){
      await env.DB.prepare('INSERT INTO order_items (order_id,product_id,product_name,unit_price,quantity) VALUES (?,?,?,?,?)').bind(id,p.id,p.name,p.price,p.quantity).run();
      await env.DB.prepare('UPDATE products SET stock=stock-? WHERE id=?').bind(p.quantity,p.id).run();
    }
    if(body.payment_method==='COD')return json({order:{id,order_number:number,total,payment_status:'PENDING',payment_method:'COD'}},201);
    if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET)return fail('Online payment is not configured. Please choose COD.',503);
    try{
      const rz=await razorpayRequest(env,'orders',{amount:total*100,currency:'INR',receipt:number,notes:{store_order_id:id}});
      await env.DB.prepare('UPDATE orders SET razorpay_order_id=? WHERE id=?').bind(rz.id,id).run();
      return json({order:{id,order_number:number,total},razorpay_order:{id:rz.id,amount:rz.amount,currency:rz.currency}},201);
    }catch(e){await env.DB.prepare("UPDATE orders SET payment_status='FAILED',order_status='PAYMENT_FAILED' WHERE id=?").bind(id).run();return fail(e.message,502);}
   }
   if(req.method==='POST'&&path==='/api/payments/verify'){
    const b=await req.json();if(!b.razorpay_order_id||!b.razorpay_payment_id||!b.razorpay_signature||!b.order_id)return fail('Missing payment verification fields.');
    const order=await env.DB.prepare('SELECT id,order_number,razorpay_order_id FROM orders WHERE id=?').bind(b.order_id).first();
    if(!order||order.razorpay_order_id!==b.razorpay_order_id)return fail('Order not found.',404);
    const expected=await hmac(env.RAZORPAY_KEY_SECRET,`${b.razorpay_order_id}|${b.razorpay_payment_id}`);
    if(!safeEqual(expected,b.razorpay_signature))return fail('Payment signature verification failed.',400);
    await env.DB.prepare("UPDATE orders SET payment_status='PAID',order_status='CONFIRMED',razorpay_payment_id=? WHERE id=?").bind(b.razorpay_payment_id,b.order_id).run();
    return json({order:{order_number:order.order_number,payment_status:'PAID'}});
   }
   if(req.method==='POST'&&path==='/api/payments/webhook'){
    const raw=await req.text(),signature=req.headers.get('X-Razorpay-Signature')||'';
    if(!env.RAZORPAY_WEBHOOK_SECRET)return fail('Webhook secret not configured.',503);
    const expected=await hmac(env.RAZORPAY_WEBHOOK_SECRET,raw);if(!safeEqual(expected,signature))return fail('Invalid webhook signature.',401);
    const event=JSON.parse(raw),payment=event.payload?.payment?.entity,rzOrder=payment?.order_id;
    if(rzOrder&&event.event==='payment.captured')await env.DB.prepare("UPDATE orders SET payment_status='PAID',order_status='CONFIRMED',razorpay_payment_id=? WHERE razorpay_order_id=?").bind(payment.id,rzOrder).run();
    if(rzOrder&&event.event==='payment.failed')await env.DB.prepare("UPDATE orders SET payment_status='FAILED' WHERE razorpay_order_id=? AND payment_status!='PAID'").bind(rzOrder).run();
    return json({received:true});
   }
   if(path.startsWith('/api/admin/')){
    if(!await admin(req,env))return fail('Unauthorized.',401);
    if(req.method==='GET'&&path==='/api/admin/orders'){
      const {results}=await env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all();return json({orders:results||[]});
    }
    if(req.method==='POST'&&path==='/api/admin/products'){
      const p=await req.json();if(!p.name||!Number.isInteger(Number(p.price))||Number(p.price)<0)return fail('Product name and valid price are required.');
      const id=p.id||crypto.randomUUID();
      await env.DB.prepare(`INSERT INTO products (id,name,category,description,price,compare_at,image,stock,tag,active) VALUES (?,?,?,?,?,?,?,?,?,1)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,description=excluded.description,price=excluded.price,compare_at=excluded.compare_at,image=excluded.image,stock=excluded.stock,tag=excluded.tag,active=1`)
        .bind(id,p.name,p.category||'Dog Chews',p.description||'',money(p.price),p.compare_at?money(p.compare_at):null,p.image||'',money(p.stock),p.tag||null).run();
      return json({id});
    }
    if(req.method==='DELETE'&&path.startsWith('/api/admin/products/')){
      const id=decodeURIComponent(path.split('/').pop());await env.DB.prepare('UPDATE products SET active=0 WHERE id=?').bind(id).run();return json({ok:true});
    }
   }
   return fail('Not found.',404);
  }catch(e){return fail(e.message||'Internal server error.',500);}
 }
};
