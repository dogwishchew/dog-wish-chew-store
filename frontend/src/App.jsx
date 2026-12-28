import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Menu, X, Plus, Minus, ArrowRight, ShieldCheck, Truck, Heart, Search, PawPrint } from 'lucide-react';

const API = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787';
const RAZORPAY_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID || '';
const demoProducts = [
  {id:'buffalo-horn-2',name:'Water Buffalo Horns',category:'Natural Chews',description:'Long-lasting natural chew for supervised chewing.',price:399,compare_at:499,image:'https://images.unsplash.com/photo-1589924691995-400dc9d3c9f7?w=900',stock:25,tag:'Bestseller'},
  {id:'chew-stick-1',name:'Natural Dog Chew',category:'Dog Chews',description:'A satisfying chew for your furry companion.',price:249,compare_at:299,image:'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?w=900',stock:30,tag:'Popular'},
  {id:'horn-combo',name:'Chew Combo Pack',category:'Combo Packs',description:'A value pack for treat time.',price:599,compare_at:699,image:'https://images.unsplash.com/photo-1582798358481-d199fb7347bb?w=900',stock:12,tag:'Value Pack'}
];
const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n || 0);

function loadRazorpay(){return new Promise(resolve=>{if(window.Razorpay)return resolve(true);const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>resolve(true);s.onerror=()=>resolve(false);document.body.appendChild(s);});}

export default function App(){
  const [products,setProducts]=useState(demoProducts),[cart,setCart]=useState({}),[drawer,setDrawer]=useState(false);
  const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[checkout,setCheckout]=useState(false);
  const [form,setForm]=useState({name:'',phone:'',email:'',address:'',city:'',state:'',pincode:'',payment:'COD'});
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[orderResult,setOrderResult]=useState(null);
  useEffect(()=>{fetch(`${API}/api/products`).then(r=>r.ok?r.json():null).then(d=>{if(d?.products?.length)setProducts(d.products);}).catch(()=>{});},[]);
  const categories=['All',...new Set(products.map(p=>p.category).filter(Boolean))];
  const filtered=products.filter(p=>(category==='All'||p.category===category)&&(`${p.name} ${p.description}`.toLowerCase().includes(query.toLowerCase())));
  const items=useMemo(()=>Object.entries(cart).map(([id,qty])=>({product:products.find(p=>p.id===id)||demoProducts.find(p=>p.id===id),qty})).filter(x=>x.product),[cart,products]);
  const count=items.reduce((s,x)=>s+x.qty,0),subtotal=items.reduce((s,x)=>s+x.product.price*x.qty,0),shipping=subtotal>=999||subtotal===0?0:60,total=subtotal+shipping;
  const update=(id,delta)=>setCart(old=>{const n={...old},v=(n[id]||0)+delta;if(v<=0)delete n[id];else n[id]=v;return n;});
  const setField=(k,v)=>setForm(f=>({...f,[k]:v}));
  async function placeOrder(e){
    e.preventDefault();setNotice('');setBusy(true);
    try{
      const payload={customer:{name:form.name,phone:form.phone,email:form.email},address:{line1:form.address,city:form.city,state:form.state,pincode:form.pincode},items:items.map(x=>({product_id:x.product.id,quantity:x.qty})),payment_method:form.payment};
      const res=await fetch(`${API}/api/orders`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await res.json();if(!res.ok)throw new Error(data.error||'Could not create order.');
      if(form.payment==='COD'){setOrderResult(data);setCart({});setCheckout(false);setDrawer(false);return;}
      if(!RAZORPAY_KEY)throw new Error('Online payment is not configured yet. Please choose COD or contact the store.');
      const loaded=await loadRazorpay();if(!loaded)throw new Error('Payment window could not load. Please try again.');
      const options={key:RAZORPAY_KEY,amount:data.razorpay_order.amount,currency:'INR',name:'Dog Wish Chew',description:`Order ${data.order.order_number}`,order_id:data.razorpay_order.id,
        prefill:{name:form.name,email:form.email,contact:form.phone},theme:{color:'#c69b58'},
        handler:async response=>{const vr=await fetch(`${API}/api/payments/verify`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...response,order_id:data.order.id})});const vd=await vr.json();if(!vr.ok)throw new Error(vd.error||'Payment verification failed');setOrderResult(vd);setCart({});setCheckout(false);setDrawer(false);},
        modal:{ondismiss:()=>setNotice('Payment was not completed. Your order remains unpaid; please retry or choose COD.')}
      };
      new window.Razorpay(options).open();
    }catch(err){setNotice(err.message||'Something went wrong.');}finally{setBusy(false);}
  }
  return <div>
    <div className="announcement">NATURAL CHEWS • HAPPY DOGS • FREE SHIPPING ON ORDERS ABOVE ₹999</div>
    <header className="header"><button className="icon-btn mobile" onClick={()=>setDrawer(v=>!v)} aria-label="Menu"><Menu/></button>
      <a className="brand" href="#"><span className="brand-mark"><PawPrint size={21}/></span><span>DOG WISH <b>CHEW</b><small>NATURAL DOG TREATS</small></span></a>
      <nav><a href="#shop">Shop</a><a href="#story">Our Story</a><a href="#why">Why Natural</a><a href="#contact">Contact</a></nav>
      <button className="cart-btn" onClick={()=>setDrawer(true)}><ShoppingBag size={18}/> <span>Bag</span><i>{count}</i></button>
    </header>
    <main>
      <section className="hero"><div className="hero-copy"><span className="eyebrow">GOOD CHEWS. GOOD DOGS.</span><h1>Make every<br/><em>chew</em> a happy one.</h1><p>Thoughtfully chosen natural chews and treats for the four-legged members of your family.</p><a className="primary" href="#shop">Shop the collection <ArrowRight size={17}/></a><div className="hero-points"><span><ShieldCheck/> Carefully selected</span><span><Heart/> Tail-wag approved</span></div></div>
        <div className="hero-image"><img src="https://images.unsplash.com/photo-1589924691995-400dc9d3c9f7?w=1200" alt="Happy dog enjoying a chew"/><div className="round-note">NATURAL<br/>HAPPINESS</div></div></section>
      <section className="trust" id="why"><div><Truck/><b>Pan-India delivery</b><small>Shipping across India</small></div><div><ShieldCheck/><b>Quality focused</b><small>Carefully selected products</small></div><div><Heart/><b>Made for happy pets</b><small>Love in every order</small></div></section>
      <section className="shop section" id="shop"><div className="section-head"><div><span className="eyebrow">THE GOOD STUFF</span><h2>Shop our favourites</h2></div><label className="search"><Search size={17}/><input placeholder="Search products..." value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
        <div className="filters">{categories.map(c=><button className={category===c?'active':''} onClick={()=>setCategory(c)} key={c}>{c}</button>)}</div>
        <div className="product-grid">{filtered.map(p=><article className="product" key={p.id}><div className="product-image"><img src={p.image||'https://placehold.co/600x600?text=Dog+Wish+Chew'} alt={p.name}/>{p.tag&&<span>{p.tag}</span>}<button aria-label="Add to cart" onClick={()=>update(p.id,1)}><Plus/></button></div><div className="product-info"><small>{p.category}</small><h3>{p.name}</h3><p>{p.description}</p><div className="price">{money(p.price)} {p.compare_at>p.price&&<del>{money(p.compare_at)}</del>}</div></div></article>)}</div>
        {filtered.length===0&&<p className="empty">No products found. Try another search.</p>}
      </section>
      <section className="story section" id="story"><div><span className="eyebrow">A LITTLE MORE LOVE</span><h2>Because they're<br/><em>family.</em></h2></div><p>At Dog Wish Chew, we believe treat time should be joyful. We're building a collection of dog chews with care, so every tail wag feels a little more special.</p></section>
    </main>
    <footer id="contact"><div className="footer-brand">DOG WISH <b>CHEW</b><p>Good chews. Happy dogs.</p></div><div><b>Customer care</b><a href="mailto:hello@dogwishchew.com">hello@dogwishchew.com</a><span>Shipping • Returns • Privacy</span></div><div><b>Follow along</b><span>Instagram • Facebook</span><span>© {new Date().getFullYear()} Dog Wish Chew</span></div></footer>
    {drawer&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDrawer(false)}}><aside className="drawer"><div className="drawer-head"><h2>Your bag ({count})</h2><button className="icon-btn" onClick={()=>setDrawer(false)}><X/></button></div>
      {items.length===0?<p className="empty">Your bag is waiting for something good.</p>:<>{items.map(({product,qty})=><div className="cart-line" key={product.id}><img src={product.image} alt=""/><div className="line-info"><b>{product.name}</b><span>{money(product.price)}</span><div className="qty"><button onClick={()=>update(product.id,-1)}><Minus size={14}/></button>{qty}<button onClick={()=>update(product.id,1)}><Plus size={14}/></button></div></div><b>{money(product.price*qty)}</b></div>)}<div className="totals"><span>Subtotal</span><b>{money(subtotal)}</b><span>Shipping</span><b>{shipping?money(shipping):'FREE'}</b><strong>Total</strong><strong>{money(total)}</strong></div><button className="primary full" onClick={()=>{setDrawer(false);setCheckout(true)}}>Proceed to checkout <ArrowRight size={17}/></button></>}
    </aside></div>}
    {checkout&&<div className="overlay"><div className="checkout"><div className="drawer-head"><h2>Checkout</h2><button className="icon-btn" onClick={()=>setCheckout(false)}><X/></button></div><form onSubmit={placeOrder}><div className="form-grid"><label>Full name<input required value={form.name} onChange={e=>setField('name',e.target.value)}/></label><label>Mobile number<input required pattern="[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number" value={form.phone} onChange={e=>setField('phone',e.target.value)}/></label><label>Email (optional)<input type="email" value={form.email} onChange={e=>setField('email',e.target.value)}/></label><label className="wide">Full address<input required value={form.address} onChange={e=>setField('address',e.target.value)}/></label><label>City<input required value={form.city} onChange={e=>setField('city',e.target.value)}/></label><label>State<input required value={form.state} onChange={e=>setField('state',e.target.value)}/></label><label>PIN code<input required pattern="[0-9]{6}" value={form.pincode} onChange={e=>setField('pincode',e.target.value)}/></label></div><h3>Payment method</h3><label className="payment-choice"><input type="radio" checked={form.payment==='COD'} onChange={()=>setField('payment','COD')}/> Cash on Delivery</label><label className="payment-choice"><input type="radio" checked={form.payment==='ONLINE'} onChange={()=>setField('payment','ONLINE')}/> Pay online (UPI / Cards via Razorpay)</label><div className="checkout-total"><span>Order total</span><b>{money(total)}</b></div>{notice&&<p className="notice">{notice}</p>}<button className="primary full" disabled={busy}>{busy?'Please wait...':form.payment==='COD'?'Place COD order':'Continue to secure payment'}</button><small className="fine">By placing your order, you agree to our store policies.</small></form></div></div>}
    {orderResult&&<div className="success"><div className="success-card"><div className="success-icon">✓</div><h2>Thank you for your order!</h2><p>Your order number is <b>{orderResult.order?.order_number||orderResult.order_number}</b>.</p><p>We will contact you with delivery updates.</p><button className="primary" onClick={()=>setOrderResult(null)}>Continue shopping</button></div></div>}
  </div>;
}
