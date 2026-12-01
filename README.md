# Kova Marketplace — Frontend

Single-page web application for the **Kova** multi-vendor marketplace, built with **React 19**, **TypeScript**, **Vite 8**, **React Router 7**, and **Tailwind CSS v4**.

---

## Tech Stack

- **Framework:** React `^19.3.1` + TypeScript `~6.0.3`
- **Bundler:** Vite `^8.3.6` (`@vitejs/plugin-react`)
- **Styling:** Tailwind CSS `^4.3.5` (`@tailwindcss/vite`) + custom light/dark dashboard design tokens (`src/index.css`)
- **Routing:** `react-router-dom` `^7.18.6`
- **Icons & Utilities:**
  - `lucide-react` (`^1.77.0`)
  - `@sothikhorn/cambodia-gazetteer` (`^2.2.0`) — Cambodia province/district/commune selectors
  - `qrcode` (`^1.5.4`) — Bakong KHQR code rendering
  - `jspdf` (`^4.2.1`) — printable order/POS receipt PDF export

---

## Workspaces & Features

The app serves three role-isolated workspaces enforced by `RoleNavigationGate` in `src/App.tsx`:

1. **Client Storefront & Customer Account (`/`, `/products`, `/store/:slug`, `/account/*`):**
   - Home, product catalog filters (category, price, featured, free delivery, promotions), verified stores directory, store profiles, wishlist, cart drawer & page.
   - Multi-store checkout with Cambodia gazetteer addresses, shipping method selection, coupon validation, and live Bakong KHQR payment polling modal (`KhqrModal`).
   - Order history & package tracking, printable receipts (`PosOrderReceiptModal`), reviews, followed stores, notifications, and security/contact verification settings.
2. **Seller Center (`/seller/*`):**
   - Sales analytics dashboard, product catalog CRUD (variants, attributes, gallery uploads), inventory stock adjustments & movement logs.
   - Order fulfillment management, store vouchers/promotions, Bakong merchant setup & transaction history, payout requests, reviews, followers, and storefront branding/policies + live preview.
3. **Root Admin Console (`/admin/*`):**
   - Platform overview metrics, store application review/approval, store & user management, global categories, platform shipping methods & shipment overrides, Bakong monitoring, disputes, platform settings, and audit logs.
4. **Real-Time Messaging Portal (`MessengerWorkspace`, `TicketInboxPanel`, `/help/*`):**
   - Supports text, image attachments, browser `MediaRecorder` voice messages with waveform playback, and tagged order/product context cards.
5. **Optimistic UI & Offline Mutation Queue (`src/utils/optimisticSync.ts`):**
   - Immediate optimistic UI updates for routine actions, background server synchronization with automatic rollback + friendly error toasts on failure, and `localStorage` offline queuing with auto-replay on reconnect.

---

## Project Structure

```text
frontend/
├── public/                     # Static assets & Kova brand imagery
├── src/
│   ├── components/             # Shared UI (Header, Footer, Drawers, KhqrModal, MessengerWorkspace, Skeleton, etc.)
│   ├── context/                # StoreContext, ConfirmDeleteContext, ClientDrawerContext
│   ├── pages/
│   │   ├── client/             # Storefront, Catalog, Cart, Checkout, Orders, Account, Support, Auth
│   │   ├── seller/             # Seller overview, products, inventory, orders, Bakong, payouts, storefront
│   │   └── admin/              # Admin overview, stores, users, catalog, Bakong, shipping, disputes, audit logs
│   ├── services/               # Typed API client & response normalizers (api.ts, dashboardApi.ts)
│   ├── utils/                  # optimisticSync, currency, chatContextCard, checkoutSelection, authRedirect, theme
│   ├── App.tsx                 # Route tree & role-based navigation guard
│   └── index.css               # Tailwind v4 entry, brand variables & dashboard light/dark themes
├── eslint.config.js
├── tsconfig.json
└── vite.config.ts              # Dev server on port 5173 with /api proxy -> http://127.0.0.1:8000
```

---

## Prerequisites

- Node.js (tested on Node `v26.13.0`, LTS `>= 20` recommended) and `npm`
- Running Kova Backend API server (`http://127.0.0.1:8000`)

---

## Getting Started

1. **Install dependencies:**

   ```bash
   cd frontend
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env
   ```

   Optional overrides in `.env` (`.env.example` leaves both empty for local Vite proxy usage):
   - `VITE_API_BASE_URL` — Custom API base URL (when omitted, `/api` is proxied by Vite to `http://127.0.0.1:8000`)
   - `VITE_BACKEND_URL` — Backend origin URL for OAuth redirects when frontend and backend are hosted on separate origins

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`. API requests to `/api/*` are automatically proxied to `http://127.0.0.1:8000` via `vite.config.ts`.

---

## Available Scripts

| Command           | Description                                                    |
| :---------------- | :------------------------------------------------------------- |
| `npm run dev`     | Start Vite development server with HMR on port `5173`          |
| `npm run lint`    | Run ESLint across the codebase                                 |
| `npm run build`   | Type-check (`tsc -b`) and build production bundle into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally                   |
