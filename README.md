# Discount PRO — Full Project (Frontend + Backend + MySQL)

Two folders:
- `discount-pro-client/` — your existing React app (Vite, React Router v7, Tailwind + DaisyUI, Firebase Auth). Firebase keys have been moved into `.env.local` — already filled in, so it runs as-is.
- `discount-pro-server/` — new Express API that reads/writes MySQL instead of the static `brand.json`.

## Setup order

### 1. Start MySQL in XAMPP
Open the XAMPP Control Panel → **Start** next to MySQL. (Apache isn't needed — the backend runs through Node, not PHP.)

### 2. Create the database
Go to `http://localhost/phpmyadmin` → **New** → name it `discount_pro`.

### 3. Create the tables
In phpMyAdmin, open `discount_pro` → **SQL** tab → paste the contents of `discount-pro-server/schema.sql` → **Go**.

### 4. Install and configure the backend
```bash
cd discount-pro-server
npm install
```
`.env` is already set up for XAMPP's defaults (`root` user, empty password, port `3306`). If your XAMPP MySQL uses a different port or password, edit `discount-pro-server/.env`.

### 5. Import the existing coupon data
```bash
npm run migrate
```
This reads `discount-pro-server/data/brand.json` (your original data) and inserts it into the `brands` and `coupons` tables — one time only.

### 6. Run the backend
```bash
npm run dev
```
API will be live at `http://localhost:5000`. Test it by visiting `http://localhost:5000/brands` in your browser — you should see your brand/coupon data as JSON.

### 7. Run the frontend
In a separate terminal:
```bash
cd discount-pro-client
npm install
npm run dev
```
Vite will start at `http://localhost:5173`. The app now pulls brand/coupon data from your MySQL database through the Express API instead of the static `brand.json` — everything else (Firebase login/register, private routes, profile pages) works exactly as before.

## Daily workflow from now on
Three things need to be running side by side:
1. XAMPP → MySQL (Control Panel)
2. `discount-pro-server` → `npm run dev`
3. `discount-pro-client` → `npm run dev`

## Adding more data later
- Through phpMyAdmin directly (Insert tab on `brands` / `coupons`), or
- Through the API: `POST http://localhost:5000/brands` and `POST http://localhost:5000/brands/:id/coupons` (see `server.js` for the expected body fields)

## What's left to you
This gives you the read side fully wired (browsing brands/coupons from MySQL) plus basic create/delete endpoints. If you want an admin UI in React to add/edit brands and coupons through forms instead of phpMyAdmin, or want the API routes protected so only logged-in Firebase users can hit the write endpoints, that's a good next step to build on top of this.

---

## v2 additions: users, coupon clicks, favorites, reviews

If you already have this project running with data migrated, you don't need to redo any setup — just apply these on top:

### 1. Run the new SQL (adds tables, doesn't touch existing data)
phpMyAdmin → `discount_pro` → **SQL** tab → paste the contents of `discount-pro-server/update_v2.sql` → **Go**.

This adds:
- `users` — profile saved when someone registers (linked to Firebase by `firebase_uid`, not a password store)
- `favorites` — brands a user has bookmarked
- `reviews` — star ratings + comments left on a brand
- a `click_count` column on `coupons` — increments every time someone copies a code

### 2. Restart the backend
```bash
cd discount-pro-server
npm run dev
```

### 3. Restart the frontend
```bash
cd discount-pro-client
npm run dev
```

### What changed in the code
- **Register.jsx / Login.jsx** — after Firebase sign-up/Google sign-in, the user's profile is saved to the `users` table
- **CouponCard.jsx** — copying a coupon code now increments that coupon's `click_count` in MySQL
- **BrandDetail.jsx** — added a heart button to favorite/unfavorite a brand, and a review form + list at the bottom of each brand's page
- **src/utils/api.js** — small shared helper for the API base URL

### Where to see it working
- Register a new account → check the `users` table in phpMyAdmin
- Copy a coupon code on any brand page → check `click_count` go up in the `coupons` table
- Click the heart icon on a brand page → check the `favorites` table
- Post a review → check the `reviews` table, and see it appear instantly on the page

---

## v3 addition: Admin Dashboard

### 1. Run the new SQL
phpMyAdmin → `discount_pro` → **SQL** tab → paste the contents of `discount-pro-server/update_v3.sql` → **Go**. This adds an `is_admin` column to `users`.

### 2. Make yourself an admin
phpMyAdmin → `users` table → find your row → **Edit** → set `is_admin` to `1` → **Go**.

### 3. Restart both servers
Same as before — `npm run dev` in both `discount-pro-server` and `discount-pro-client`.

### 4. Visit the dashboard
Log in with the account you just made admin → an **Admin** link appears in the navbar → click it, or go directly to `http://localhost:5173/admin`.

You'll see: total users, brands, coupons, total coupon copies, favorites, and reviews; which coupons are copied most; recently registered users; and a full user list.

### How access is restricted
- **Frontend**: `AdminRoute` only renders the page if the logged-in user's `is_admin` flag (fetched from `/users/:uid`) is true; otherwise it redirects home.
- **Backend**: every `/admin/*` route checks an `x-firebase-uid` header against the `users` table and rejects with 403 if that user isn't an admin.

Note: this is a reasonable level of protection for a learning project, but it's not bulletproof — the header is just a UID, not a cryptographically verified token. A production app would verify a real Firebase ID token server-side (via `firebase-admin`) instead of trusting a plain header. Worth knowing as you go further, not something you need to fix right now.

---

## v5: a real Admin Panel (separate from the public site)

Previously `/admin` just showed stats inside the normal site layout (navbar/footer and all). Now it's a proper, separate panel:

- **`AdminLayout`** — dark sidebar (Dashboard / Brands / Coupons / Users / Reviews), completely separate from the public `MainLayout`. No navbar, no footer.
- **Dashboard** — the stat cards from before.
- **Brands** — table of all brands, with **Add / Edit / Delete** (modal form).
- **Coupons** — table of every coupon across every brand, with **Add / Edit / Delete**, and shows each coupon's copy count.
- **Users** — table of every user, with buttons to **Make Admin / Remove Admin**, **Block / Unblock**, and **Delete**.
- **Reviews** — every review across every brand, with **Delete** for moderation.

### 1. Run the new SQL (if you haven't already)
phpMyAdmin → `discount_pro` → **SQL** tab → run these if not already applied:
- `update_v3.sql` (adds `is_admin`)
- `update_v4.sql` (adds `is_blocked`)

### 2. Restart the backend
```bash
cd discount-pro-server
npm run dev
```
`server.js` now has admin-only endpoints for editing/deleting brands and coupons, promoting/demoting/blocking/deleting users, and deleting reviews. All of them check `is_admin` server-side, not just in the UI.

### 3. Copy over the changed/new frontend files
- `discount-pro-client/src/LayOut/AdminLayout.jsx` — **new**
- `discount-pro-client/src/pages/Admin/AdminDashboard.jsx`
- `discount-pro-client/src/pages/Admin/AdminBrands.jsx` — **new**
- `discount-pro-client/src/pages/Admin/AdminCoupons.jsx` — **new**
- `discount-pro-client/src/pages/Admin/AdminUsers.jsx` — **new**
- `discount-pro-client/src/pages/Admin/AdminReviews.jsx` — **new**
- `discount-pro-client/src/Routes/router.jsx` — `/admin` is now its own route tree
- `discount-pro-client/src/utils/api.js` — added an `adminFetch` helper
- `discount-pro-client/src/provider/AuthProvider.jsx` — blocked users now get auto-logged-out

### 4. Restart the frontend and visit `/admin`
You'll land on a completely different-looking panel — dark sidebar, tables, action buttons — not the public site's cards and banners.

### A note on blocking yourself
The backend won't let an admin block, demote, or delete their *own* account (to avoid accidentally locking yourself out). If you try, you'll see an error toast — that's expected.
