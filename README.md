# ASAP Business Manager

Inventory and dashboard for ASAP businesses. It uses the same Supabase database and login as ASAP Invoicing, so products, stock and sales are shared between the two apps.

## Put it online (Vercel)
1. Create a new GitHub repository (e.g. `asap-business-manager`) and upload everything in this folder (not `node_modules` or `dist`).
2. In Vercel, choose Add New → Project and import that repository. Vercel detects Vite by itself. Click Deploy.
3. In Supabase (project asap-invoicing), go to Authentication → URL Configuration → Redirect URLs and add your new address, for example `https://asap-business-manager.vercel.app/**`. This makes the "Forgot password" emails work.
4. Sign in with the same email and password as ASAP Invoicing.

The Supabase address and public key are already built in. To use a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel → Settings → Environment Variables.

## Run on a computer
    npm install
    npm run dev                  # live, connected to Supabase
    VITE_DEMO=1 npm run dev      # demo with sample data, no login

## What is saved where
- Products: the `products` table (shared with ASAP Invoicing).
- Restocks and starting stock: the `adjust_stock` function, logged in `stock_movements`.
- Product photos: the `product-images` storage bucket.
- Sales on the dashboard: invoices and receipts made in ASAP Invoicing.
