# Dog Wish Chew Store

React + Vite storefront hosted on Cloudflare Pages, with a Cloudflare Worker API,
D1 database, optional R2 product image storage, COD checkout, and Razorpay server-side
payment flow.

## Project layout
- `frontend/` - React storefront
- `worker/` - Cloudflare Worker API
- `database/schema.sql` - D1 schema
- `wrangler.toml` - Worker configuration

## 1. Prerequisites
Install Node.js LTS and Git. Create accounts at Cloudflare, GitHub and (when ready)
Razorpay. Do not put secret keys in frontend files.

## 2. Run the frontend locally
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
The frontend expects the API at `http://127.0.0.1:8787` by default.

## 3. Set up D1
From the project root:
```bash
npx wrangler login
npx wrangler d1 create dog-wish-chew-db
```
Copy the returned database_id into `wrangler.toml`, then:
```bash
npx wrangler d1 execute dog-wish-chew-db --file=database/schema.sql
```

## 4. Configure Worker secrets
From the project root:
```bash
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
```
Use a long random ADMIN_TOKEN. Razorpay secrets are only needed for live online payments.
Set `RAZORPAY_KEY_ID` as a frontend build variable named `VITE_RAZORPAY_KEY_ID`
in the Pages project (the key ID is public; the key secret is not).

## 5. Deploy the Worker
```bash
npx wrangler deploy
```
Copy the deployed Worker URL into `frontend/.env` as `VITE_API_BASE_URL`,
and into the Cloudflare Pages environment variables for production.

## 6. Deploy the frontend to Cloudflare Pages
Connect the GitHub repository to Cloudflare Pages:
- Root directory: `frontend`
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable: `VITE_API_BASE_URL=https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev`
- Environment variable: `VITE_RAZORPAY_KEY_ID=rzp_test_...` (test key ID)

Add `dogwishchew.com` and `www.dogwishchew.com` under Pages > Custom domains.
Follow Cloudflare's DNS instructions. Keep existing email MX/TXT records intact.

## 7. Important before accepting real orders
- Replace demo products and prices with your actual catalogue.
- Upload your logo and product images; the header currently uses a text wordmark.
- Test COD, Razorpay success, failed payments, webhook delivery, stock handling and mobile layouts.
- Configure Razorpay webhook URL: `https://YOUR-WORKER-URL/api/payments/webhook`
  and subscribe to `payment.captured` and `payment.failed`.
- Publish accurate shipping, returns, privacy, terms and contact information.
- Configure delivery fees, GST/tax rules, customer support and order fulfilment.
- Never share account passwords, API secrets or OTPs in chat.

This is a starter implementation, not a substitute for end-to-end production testing,
legal review, Razorpay account activation/KYC or your own fulfilment checks.
