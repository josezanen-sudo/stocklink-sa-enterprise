# StockLink SA

StockLink SA is a South African B2B wholesale marketplace, launching in Durban and KwaZulu-Natal.

## Live deployment
- Vercel: https://stocklink-sa.vercel.app
- GitHub: https://github.com/josezanen-sudo/stocklink-sa-enterprise

## Current MVP
- Supabase email/password sign-up and sign-in
- Buyer and supplier account profiles
- Supplier applications default to pending and require admin approval
- Product catalogue with supplier-owned drafts and published products
- Buyer quotation requests and supplier quote responses
- Buyer orders and supplier order-status updates
- Admin supplier approval and account overview
- Postgres Row Level Security on profiles, products, quote requests and orders
- 5% commission estimate recorded on orders (not yet collected as a payment)

## Stack
- React 18 + Vite 6
- Supabase Auth + Postgres
- Vercel hosting

## Local development
1. Install Node.js 20 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set the Supabase project URL and publishable key.
5. Run `npm run dev`.

## Environment variables
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the value is the Supabase publishable key). These are public browser credentials and rely on strict RLS. Never put a Supabase service-role or secret key in the browser or GitHub.

## Important setup still required
- In Supabase Authentication URL Configuration, set the Site URL to `https://stocklink-sa.vercel.app` and add that URL to the allowed redirect URLs. Add the Vercel preview URL only if it will be used for sign-up testing.
- Register the owner account using `josezanen@gmail.com`; that verified account is bootstrapped as the StockLink SA administrator.
- Connect the GitHub repository to Vercel for automatic deployments. A direct production deployment is currently used because the Vercel GitHub login connection is not yet linked.
- Configure and test a South African payment provider and merchant settlement account before accepting real payments. The 5% order commission is an estimate only until payment processing and reconciliation are implemented.
- Confirm legal terms, privacy/POPIA notices, supplier verification and customer support procedures before public commercial launch.
- The preferred `stocklinksa.com` domain was checked and is currently unavailable. The Vercel-hosted address remains active.

## Security notes
- Supplier approval is enforced in database policies.
- Admin role assignment is not user-editable; the owner email is bootstrapped by the database signup trigger.
- All exposed marketplace tables have RLS enabled.
- No payment secrets or service-role keys are stored in the frontend.


## Storage, payments and audit records

Supabase Storage buckets are provisioned by the database migrations:

- `product-images`: public product images, max 5 MB, JPEG/PNG/WebP. Upload path: `<auth-user-id>/<uuid>.<extension>`.
- `supplier-documents`: private supplier verification documents, max 10 MB, PDF/JPEG/PNG. Upload path: `<auth-user-id>/<timestamp>_<filename>`.

Storage object policies restrict supplier uploads and private document access to the owner and administrators. Do not put identity or company verification documents in the public product image bucket.

The database also includes:
- `products.image_url` for public product image URLs.
- `payment_transactions` for gateway references, ZAR amounts and payment statuses. Only a trusted server/webhook should create or update payment records; the browser client has read access for authorised order parties and administrators.
- `admin_audit_logs` for marketplace row changes, with administrator-only read access.

## Backups

Supabase Free projects do not include automatic daily database backups. Create regular off-site logical database exports with the Supabase CLI, and separately back up Storage objects: database backups contain Storage metadata, not the actual uploaded files. See the [Supabase backup guide](https://supabase.com/docs/guides/platform/backups) and [Free-plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups).

Before commercial launch, configure a scheduled export to a separate private backup location, test restoring it, and keep a separate copy of product images and supplier documents. Never commit database passwords, service-role keys, or gateway secrets to this repository.
