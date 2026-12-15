# TECHNICAL AUDIT BRIEF: TAMALE DELIVERY SERVICE

**Document Date:** October 31, 2026  
**Audit Target:** Repository Root (`c:\Users\User\Desktop\DeliveryService`)  
**Commit Inspected:** `5793232` (*feat: complete Tamale Delivery monorepo with backend, admin hub, rider app, and customer app*)  
**Auditor Classification:** Strict Read-Only Evidence-Based Architecture & Source Audit  

---

## 1. IDENTITY

- **Project Name:** Tamale Delivery Service (Pilot Platform) [`package.json:2-4`, `README.md:1-4`].
- **Description:** A localized on-demand courier and delivery platform designed for Tamale, Ghana. It supports cash-on-delivery (COD) dispatch for motorbikes and Moto King cargo tricycles, featuring a ledger-backed credit wallet for courier commission deductions and four-digit security handover code verification [`docs/master_build_document.md:5-10`, `supabase/migrations/20261019000001_initial_schema.sql:1-4`].
- **Users:**
  1. **Customers:** Consumers and merchants booking on-demand parcel dispatch via mobile or telephone [`docs/master_build_document.md:6`, `apps/customer/lib/main.dart:25-37`].
  2. **Couriers (Riders):** Motorbike and Moto King riders accepting job offers, navigating to pickups/dropoffs, verifying delivery codes, and managing commission wallets [`docs/master_build_document.md:6`, `apps/rider/lib/main.dart:23-36`].
  3. **Dispatchers & Administrators:** Office staff taking phone/WhatsApp orders, monitoring active deliveries, manually assigning unassigned trips, verifying courier KYC documents, and reconciling MoMo top-ups [`apps/admin/README.md:5-12`, `apps/admin/src/app/page.tsx:84-85`].
- **Current Stage:** `Partial / Prototype` [VERIFIED]. While the authoritative PostgreSQL schema, RLS policies, and admin web console are extensively implemented, the mobile applications rely on local timer simulations, hardcoded mocks, and stubbed services. `packages/core` and `packages/ui` are empty placeholders [`packages/core/README.md:1-4`, `packages/ui/README.md:1-7`].

---

## 2. STACK AND VERSIONS

### Languages
- **SQL (PL/pgSQL):** PostgreSQL 15+ dialect with PostGIS and pgcrypto extensions [`supabase/migrations/20261019000001_initial_schema.sql:8-9`]. [VERIFIED]
- **Dart:** SDK `>=3.0.0 <4.0.0` [`apps/customer/pubspec.yaml:7`, `apps/rider/pubspec.yaml:7`]. [VERIFIED]
- **TypeScript:** `^5.4.5` [`apps/admin/package.json:22`]. [VERIFIED]
- **JavaScript / Node.js:** Node.js runtime for monorepo tooling and test scripts [`package.json:7`]. [VERIFIED]

### Frameworks & Libraries
- **Customer Frontend (Mobile):** Flutter (Material 3), `supabase_flutter: ^2.6.0`, `flutter_riverpod: ^2.5.1`, `google_fonts: ^6.2.1` (Manrope), `intl: ^0.19.0` [`apps/customer/pubspec.yaml:9-16`]. [VERIFIED]
- **Rider Frontend (Mobile):** Flutter (Material 3), `supabase_flutter: ^2.6.0`, `flutter_riverpod: ^2.5.1`, `google_fonts: ^6.2.1` (Manrope), `intl: ^0.19.0` [`apps/rider/pubspec.yaml:9-16`]. [VERIFIED]
- **Admin Hub (Web):** Next.js `^14.2.15` (App Router), React `^18.3.1`, React DOM `^18.3.1`, `@supabase/supabase-js: ^2.45.0`, `lucide-react: ^0.453.0` [`apps/admin/package.json:11-17`]. [VERIFIED]
- **Styling:** Vanilla CSS with design token variables (`globals.css`) in Admin [`apps/admin/src/app/globals.css:3-45`]; custom `ThemeData` token classes in Flutter [`apps/customer/lib/src/theme/app_theme.dart:4-99`]. [VERIFIED]

### Database & Backend Engine
- **Database Engine:** Supabase PostgreSQL with PostGIS 3.x and pgcrypto [`supabase/migrations/20261019000001_initial_schema.sql:8-9`]. [VERIFIED]
- **Authentication:** Supabase GoTrue Auth (email/password for staff, phone/session tokens intended for mobile) [`supabase/migrations/20261019000001_initial_schema.sql:70-79, 550-569`]. [VERIFIED]
- **Storage:** Supabase Storage (referenced in schema columns for KYC and parcel images) [`supabase/migrations/20261019000001_initial_schema.sql:86-90, 166`]. [VERIFIED]

### Hosting & Deployment Target
- **Admin Hub:** Next.js server / static export (Targeted for desktop browsers) [`apps/admin/README.md:3`]. Actual hosting provider config is absent from repo [UNKNOWN].
- **Backend:** Supabase Cloud project (`https://uzxljljjsxchbwqtqryf.supabase.co`) [`apps/admin/.env.local:1`, `apps/customer/lib/main.dart:18`]. [VERIFIED]
- **Mobile Builds:** Android (`com.example.customer`, `com.example.rider`), iOS (`Runner`), Windows desktop runner configured for rider [`apps/customer/android/app/build.gradle.kts:19`, `apps/rider/windows/CMakeLists.txt:1-10`]. [VERIFIED]

---

## 3. REPO STRUCTURE

```text
DeliveryService/
├── apps/
│   ├── admin/                         # Next.js 14 staff & dispatcher dashboard [VERIFIED]
│   │   ├── .env.local                 # Local environment config (Supabase URL, anon key, service key)
│   │   ├── next.config.js             # Next.js configuration (reactStrictMode: true)
│   │   ├── package.json               # Node dependencies for admin dashboard
│   │   ├── tsconfig.json              # TypeScript compilation settings
│   │   └── src/
│   │       ├── app/
│   │       │   ├── globals.css        # Design tokens, variables, typography, keyframes
│   │       │   ├── layout.tsx         # Root HTML layout with metadata
│   │       │   └── page.tsx           # Single-page client dashboard (Auth, Overview, Order Booking, Fleet, Wallet, Settings)
│   │       └── lib/
│   │           └── supabaseClient.ts  # Supabase JS browser client instance
│   ├── customer/                      # Flutter mobile app for booking deliveries [VERIFIED]
│   │   ├── pubspec.yaml               # Flutter package manifest & dependencies
│   │   ├── analysis_options.yaml      # Dart static analysis configuration
│   │   ├── lib/
│   │   │   ├── main.dart              # Customer app entrypoint, Supabase init, root state shell
│   │   │   └── src/
│   │   │       ├── screens/
│   │   │       │   ├── home_screen.dart                 # Landing view, send/receive shortcuts, active order banner
│   │   │       │   ├── activity_screen.dart             # Delivery history list and status cards
│   │   │       │   ├── account_screen.dart              # Static user profile view and hotline links
│   │   │       │   ├── booking/
│   │   │       │   │   ├── location_select_screen.dart  # Step 1: Address input and preset chips
│   │   │       │   │   ├── map_picker_screen.dart       # Interactive map canvas simulation with center pin
│   │   │       │   │   ├── vehicle_fare_screen.dart     # Step 2: Motorbike vs Moto King selection and fare display
│   │   │       │   │   └── receiver_review_screen.dart  # Step 3: Receiver contact details, COD payer toggle, submit
│   │   │       │   └── tracking/
│   │   │       │       └── order_tracking_screen.dart   # Step 4: Live order tracker (timer simulated)
│   │   │       ├── services/
│   │   │       │   └── customer_service.dart            # Pricing math, order creation RPC bridge, fallback mocks
│   │   │       └── theme/
│   │   │           └── app_theme.dart                   # Customer design system colors, typography, component themes
│   │   └── test/
│   │       └── widget_test.dart       # Default counter smoke test (broken reference to non-existent MyApp)
│   └── rider/                         # Flutter courier mobile application [VERIFIED]
│       ├── pubspec.yaml               # Rider package manifest & dependencies
│       ├── analysis_options.yaml      # Dart static analysis configuration
│       ├── lib/
│       │   ├── main.dart              # Courier entrypoint, Supabase init, root offer/delivery shell
│       │   └── src/
│       │       ├── screens/
│       │       │   ├── home_screen.dart                 # Online/offline switch, daily earnings summary, test offer trigger
│       │       │   ├── offer_screen.dart                # 30-second countdown job offer overlay
│       │       │   ├── active_delivery_screen.dart      # 4-stage turn-by-turn workflow & 4-digit code dialog
│       │       │   ├── earnings_screen.dart             # Daily summary, MoMo top-up modal, ledger trip list
│       │       │   └── account_screen.dart              # Rider verification badge, operations contacts, sign-out
│       │       ├── services/
│       │       │   └── rider_service.dart               # RPC bindings for accept_offer, complete_delivery, topups
│       │       └── theme/
│       │           └── app_theme.dart                   # Dark-mode optimized courier design tokens
│       └── test/
│           └── widget_test.dart       # Default counter smoke test (broken reference to non-existent MyApp)
├── packages/
│   ├── core/                          # Intended shared domain models package [STUBBED]
│   │   └── README.md                  # Documentation placeholder (contains no Dart code)
│   └── ui/                            # Intended shared design system package [STUBBED]
│       └── README.md                  # Documentation placeholder (contains no Dart code)
├── supabase/
│   ├── migrations/
│   │   ├── 20261019000001_initial_schema.sql        # Authoritative database migration (12 tables, RLS, functions)
│   │   └── 20261019000002_dispatcher_functions.sql   # Dispatcher phone orders, assignment, cancellations
│   └── tests/
│       └── schema_smoke_test.sql      # PL/pgSQL database verification script
├── docs/
│   └── master_build_document.md       # Product requirements & technical architecture spec v2.2
├── package.json                       # Monorepo root scripts (`test:db`, `lint`)
└── README.md                          # Monorepo quickstart and architecture overview
```

---

## 4. HOW TO RUN

### Install Dependencies
- **Admin Hub:**
  ```bash
  cd apps/admin
  npm install
  ```
  *(Confirmed dependencies exist in `apps/admin/package.json` [VERIFIED]).*
- **Customer App:**
  ```bash
  cd apps/customer
  flutter pub get
  ```
  *(Confirmed `pubspec.yaml` exists [VERIFIED]).*
- **Rider App:**
  ```bash
  cd apps/rider
  flutter pub get
  ```
  *(Confirmed `pubspec.yaml` exists [VERIFIED]).*

### Dev Execution
- **Admin Hub:**
  ```bash
  cd apps/admin
  npm run dev
  # Runs Next.js development server on http://localhost:3000
  ```
- **Customer App:**
  ```bash
  cd apps/customer
  flutter run -d chrome     # or android / ios / web-server
  ```
- **Rider App:**
  ```bash
  cd apps/rider
  flutter run -d chrome     # or android / ios / windows
  ```

### Build
- **Admin Hub:** `npm run build` inside `apps/admin` (invokes `next build`) [`apps/admin/package.json:7`].
- **Customer App:** `flutter build apk` or `flutter build web` inside `apps/customer`.
- **Rider App:** `flutter build apk` or `flutter build windows` inside `apps/rider`.

### Tests
- **Database Schema Validation:**
  - Execute `supabase/tests/schema_smoke_test.sql` directly inside Supabase SQL Editor.
  - *Note on root script:* `npm run test:db` executes `node supabase/tests/runner.js` [`package.json:7`]. **This command is broken [VERIFIED]** because `supabase/tests/runner.js` does not exist in the repository.
- **Frontend Widget Tests:**
  - `flutter test` inside `apps/customer` or `apps/rider`. **Both tests fail compilation immediately [VERIFIED]** because `test/widget_test.dart` imports non-existent `const MyApp()`.

### Required Environment Variable Names

#### Admin Hub (`apps/admin/.env.local`)
- `NEXT_PUBLIC_SUPABASE_URL`: Base HTTPS endpoint of the Supabase project [`apps/admin/.env.local:1`, `apps/admin/src/lib/supabaseClient.ts:3`].
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Public client-safe anon JWT key [`apps/admin/.env.local:2`, `apps/admin/src/lib/supabaseClient.ts:4`].
- `SUPABASE_SERVICE_ROLE_KEY`: Privileged admin key with RLS bypass privileges [`apps/admin/.env.local:3`]. *(Present in `.env.local`, but never referenced in Next.js code [VERIFIED]).*

#### Mobile Apps (`apps/customer/lib/main.dart`, `apps/rider/lib/main.dart`)
- **None:** The mobile apps do not read from `.env` files or `--dart-define`. Hardcoded Supabase URL and Anon Key strings are embedded directly in source code [`apps/customer/lib/main.dart:18-19`, `apps/rider/lib/main.dart:16-17`]. [VERIFIED]

---

## 5. FRONTEND (EXTREMELY DETAILED)

### 5.1 Admin Web Console (`apps/admin`)

- **Framework & Bundler:** Next.js 14.2.15 (React 18.3.1, TypeScript 5.4.5, SWC compiler) [`apps/admin/package.json:14-16`].
- **Entry Point & Layout:** `apps/admin/src/app/layout.tsx:1-20` wraps all views inside `<html><body>` and imports `globals.css`.
- **Root Component:** `apps/admin/src/app/page.tsx:80` (`AdminApp`). The entire application is architected as a stateful client-side monolith (`'use client'`).

#### Routing & Views Table
Since the app uses a tab-driven state machine within `page.tsx`, browser URL paths do not change:

| Virtual View / Tab | Component / Section | Auth Required | File & Lines | Purpose |
|---|---|---|---|---|
| `/` (Unauthenticated) | Login Card | No | `apps/admin/src/app/page.tsx:397-519` | Staff email/password authentication gate |
| `/` (`overview`) | Overview Tab | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:727-1002` | High-level metrics, quick action cards, active alert banners |
| `/` (`create_order`) | Phone Order Booking | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1003-1305` | Manual order intake form for telephone/WhatsApp callers |
| `/` (`deliveries`) | Deliveries Record | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1306-1400` | Searchable data table of all deliveries with cancel actions |
| `/` (`riders`) | Fleet & KYC Review | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1401-1505` | Courier roster, online status, wallet balances, review modal trigger |
| `/` (`wallet`) | MoMo Top-ups | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1509-1596` | Queue of pending courier deposits with confirmation button |
| `/` (`settings`) | Platform Settings | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1601-1671` | Read-only inspection of commission rate, credit limit, search radius |
| Modal | Rider KYC Review Modal | Yes (`dispatcher`/`admin`) | `apps/admin/src/app/page.tsx:1674-1783` | Approve/reject/suspend courier application with review notes |

#### Local State & Data Management
- `session` / `profile`: Current Supabase Auth session and verified staff profile record [`page.tsx:81-82`].
- `activeTab`: `'overview' | 'create_order' | 'deliveries' | 'riders' | 'wallet' | 'settings'` [`page.tsx:84`].
- `deliveries`, `riders`, `topups`, `settings`: Arrays and objects loaded via `loadDashboardData()` [`page.tsx:93-96`].
- `searchQuery`: Filter string applied dynamically to deliveries by ID, customer name, phone, or location text [`page.tsx:98, 371-381`].
- Form states: `callerName`, `callerPhone`, `pickupText`, `dropoffText`, `receiverName`, `receiverPhone`, `vehicle`, `payer`, `estimatedKm`, `quotedFare` [`page.tsx:101-110`].

#### Data Fetching & Mutations
- **Client:** `@supabase/supabase-js` browser client initialized in `apps/admin/src/lib/supabaseClient.ts:10-15` with `persistSession: true`.
- **Fetch Logic:** Direct Supabase queries in `loadDashboardData()`:
  - `supabase.from('deliveries').select('*').order('created_at', { ascending: false }).limit(50)` [`page.tsx:167-170`].
  - `supabase.from('riders').select('*, profiles(id, full_name, phone, role)')` [`page.tsx:174-176`].
  - `supabase.from('topup_requests').select('*').order('submitted_at', { ascending: false }).limit(20)` [`page.tsx:179-182`].
  - `supabase.from('settings').select('*').single()` [`page.tsx:186-189`].
- **Mutations:**
  - `supabase.rpc('dispatcher_create_order', ...)` [`page.tsx:245-256`].
  - `supabase.rpc('admin_cancel_delivery', ...)` [`page.tsx:283-286`].
  - `supabase.from('riders').update(...).eq('profile_id', ...)` [`page.tsx:299-305`].
  - `supabase.from('audit_log').insert(...)` [`page.tsx:309-314`].
  - `supabase.from('wallet_transactions').insert(...)` [`page.tsx:338-347`].
  - `supabase.from('topup_requests').update(...).eq('id', ...)` [`page.tsx:357-363`].

#### Authentication & Route Guards
- `supabase.auth.getSession()` and `supabase.auth.onAuthStateChange()` verify session validity on mount [`page.tsx:120-140`].
- `fetchUserProfile()` queries `profiles` table to check if `role === 'admin' || role === 'dispatcher'` [`page.tsx:153`].
- If an unauthenticated user or a user without staff role signs in, `supabase.auth.signOut()` is executed and access is denied [`page.tsx:217-220`].

---

### 5.2 Customer Mobile Application (`apps/customer`)

- **Framework:** Flutter 3.x (Dart 3.x), Material 3 [`apps/customer/pubspec.yaml:6-11`].
- **Entry Point:** `apps/customer/lib/main.dart:13-23` (`main()`).
- **Root Component:** `TamaleCustomerApp` (`main.dart:25-37`) loading `CustomerRootShell` (`main.dart:39-210`).
- **Navigation Architecture:** 3-tab `BottomNavigationBar` (`Home`, `Activity`, `Account`) managed by an `IndexedStack` [`main.dart:150-207`]. When a delivery is active, the bottom bar is suppressed, and `OrderTrackingScreen` takes over the entire viewport [`main.dart:114-124`].

#### Screens and Component Details

| Screen | File & Lines | Purpose | Key Props & Local State | API & Service Calls |
|---|---|---|---|---|
| `CustomerHomeScreen` | `lib/src/screens/home_screen.dart:4-521` | Main dashboard, Send / Receive shortcuts, search bar, active order banner | Props: `onStartBooking`, `onSend`, `onReceive`, `activeOrder`. State: `_sendPressed`, `_receivePressed` | None directly; receives order state from parent shell |
| `LocationSelectScreen` | `lib/src/screens/booking/location_select_screen.dart:5-336` | Step 1 of Booking: Input pickup and drop-off addresses | Props: `initialPickup`, `initialDropoff`, `focusPickup`, `onLocationsConfirmed`. State: Text controllers, focus nodes | Hardcoded distance fallback `4.2 km` [`line 116`] |
| `MapPickerScreen` | `lib/src/screens/booking/map_picker_screen.dart:4-221` | Fullscreen pin-on-map picker | Props: `isPickup`, `initialAddress`. State: Simulated coordinate offsets, selected preset chips | None (Simulated Canvas Painter) [`lines 63-66`] |
| `VehicleFareScreen` | `lib/src/screens/booking/vehicle_fare_screen.dart:5-302` | Step 2 of Booking: Select Motorbike vs Moto King cargo tricycle | Props: `pickupAddress`, `dropoffAddress`, `distanceKm`, `customerService`. State: `_selectedVehicle` | `customerService.calculateFare()` [`lines 30-38`] |
| `ReceiverReviewScreen` | `lib/src/screens/booking/receiver_review_screen.dart:5-353` | Step 3 of Booking: Enter receiver name, phone, payer choice (sender/receiver) | Props: route details, fare, `customerService`. State: `_nameController`, `_phoneController`, `_payer`, `_submitting` | `customerService.createOrder()` [`lines 66-78`] |
| `OrderTrackingScreen` | `lib/src/screens/tracking/order_tracking_screen.dart:6-357` | Step 4: Fullscreen order status tracking & 4-digit code reveal | Props: `order`, `customerService`, `onDismiss`. State: `_status`, `_code`, `_simulationTimer`, `_secondsPassed` | Simulated local timer advancing state every 4s [`lines 35-51`] |
| `CustomerActivityScreen` | `lib/src/screens/activity_screen.dart:5-199` | List past deliveries & receipts | Props: `customerService`. State: `_deliveries`, `_loading` | `customerService.getDeliveryHistory()` [`lines 29-37`] |
| `CustomerAccountScreen` | `lib/src/screens/account_screen.dart:5-162` | Profile view, support hotline, sign-out button | Stateless. Static customer profile info | `Supabase.instance.client.auth.signOut()` [`lines 103-105`] |

#### Pricing Logic (`apps/customer/lib/src/services/customer_service.dart:7-16`)
- **Motorbike:** Base fare GH₵ 10.00 + (Distance × GH₵ 2.50/km). Floor minimum: GH₵ 15.00. Rounded to nearest 0.50.
- **Moto King:** Base fare GH₵ 25.00 + (Distance × GH₵ 4.50/km). Floor minimum: GH₵ 35.00. Rounded to nearest 0.50.

---

### 5.3 Rider / Courier Mobile Application (`apps/rider`)

- **Framework:** Flutter 3.x (Dart 3.x), Material 3 [`apps/rider/pubspec.yaml:6-11`].
- **Entry Point:** `apps/rider/lib/main.dart:11-21` (`main()`).
- **Root Component:** `TamaleRiderApp` (`main.dart:23-36`) loading `RiderRootShell` (`main.dart:38-189`).
- **Navigation Architecture:** 3-tab `BottomNavigationBar` (`Home`, `Earnings`, `Account`). When a job offer is received, `JobOfferScreen` overlays with a 30s countdown [`main.dart:102-116`]. When an order is accepted, `ActiveDeliveryScreen` replaces the main navigation [`main.dart:93-99`].

#### Screens and Component Details

| Screen | File & Lines | Purpose | Key Props & Local State | API & Service Calls |
|---|---|---|---|---|
| `RiderHomeScreen` | `lib/src/screens/home_screen.dart:5-469` | Master Online/Offline toggle, day earnings, test offer simulator | Props: `riderService`, `onOfferTest`. State: `_isOnline`, `_loading`, `_walletBalance`, `_todayEarnings`, `_completedToday` | `riderService.getRiderProfile()` [`line 35`], `riderService.setOnlineStatus()` [`line 50`] |
| `JobOfferScreen` | `lib/src/screens/offer_screen.dart:5-437` | 30-second countdown job dispatch sheet | Props: pickup/dropoff, distance, net earnings, `onAccept`, `onDecline`. State: `_secondsLeft`, `_timer` | Local 1-second countdown timer. Auto-declines at 0s [`lines 44-51`] |
| `ActiveDeliveryScreen` | `lib/src/screens/active_delivery_screen.dart:5-668` | 4-stage delivery navigation and 4-digit handover verification | Props: `delivery`, `riderService`, `onComplete`. State: `_currentStageIndex`, `_codeController`, `_submitting` | `riderService.completeDelivery()` [`lines 200-203`] |
| `RiderEarningsScreen` | `lib/src/screens/earnings_screen.dart:5-466` | Wallet ledger, trip history, manual MoMo top-up submission modal | Props: `riderService`. State: `_walletBalance`, `_trips`, `_loading` | `riderService.getRiderProfile()` [`line 28`], `riderService.getTripHistory()` [`line 29`], `riderService.submitTopupRequest()` |
| `RiderAccountScreen` | `lib/src/screens/account_screen.dart:6-190` | Courier verification status badge, hotline contacts, sign-out | Props: `riderService`. Stateless | `Supabase.instance.client.auth.signOut()` [`lines 127-129`] |

---

## 6. BACKEND (EXTREMELY DETAILED)

### 6.1 Database Engine & Setup
- **Engine:** PostgreSQL 15+ hosted on Supabase Cloud [`supabase/migrations/20261019000001_initial_schema.sql:1-5`].
- **Extensions:** `postgis` (v3+ geometry and geography types), `pgcrypto` (cryptographic hashes and UUID generators) [`20261019000001_initial_schema.sql:8-9`].
- **Connection Method:** Client-side HTTPS REST (PostgREST), WebSocket Realtime, and direct PostgreSQL wire connection (port 5432) for migrations [`apps/admin/src/lib/supabaseClient.ts:10-15`].

### 6.2 Enumerated Types (`20261019000001_initial_schema.sql:11-50`)
- `user_role`: `'customer'`, `'rider'`, `'dispatcher'`, `'admin'`.
- `vehicle_type`: `'motorbike'`, `'moto_king'`.
- `verification_status`: `'incomplete'`, `'pending'`, `'approved'`, `'rejected'`, `'suspended'`.
- `delivery_status`: `'searching'`, `'unassigned'`, `'accepted'`, `'arrived_pickup'`, `'picked_up'`, `'arrived_dropoff'`, `'delivered'`, `'cancelled'`.
- `offer_status`: `'offered'`, `'accepted'`, `'declined'`, `'expired'`, `'withdrawn'`.
- `wallet_tx_type`: `'topup'`, `'commission'`, `'adjustment'`, `'refund'`.

---

### 6.3 Full Database Schema

#### Table: `public.settings` (`20261019000001_initial_schema.sql:52-68`)
Singleton global configuration row (`id = true`).
- `id` (boolean, PK, default `true`, check `id`).
- `commission_rate` (numeric(5,4), not null, default `0.15`, check between 0 and 0.5).
- `credit_limit` (numeric(10,2), not null, default `20.00`, check `>= 0`).
- `offer_timeout_seconds` (int, not null, default `30`).
- `search_radius_m` (int, not null, default `5000`).
- `location_max_age_seconds` (int, not null, default `120`).
- `max_active_deliveries_per_customer` (int, not null, default `3`).
- `max_price_override` (numeric(10,2), not null, default `100.00`).
- `max_dispatcher_credit` (numeric(10,2), not null, default `100.00`).
- `min_app_version` (text, not null, default `'1.0.0'`).
- `maintenance` (boolean, not null, default `false`).
- `updated_at` (timestamptz, not null, default `now()`).

#### Table: `public.profiles` (`20261019000001_initial_schema.sql:70-80`)
User profiles synced with `auth.users`.
- `id` (uuid, PK, references `auth.users(id)` on delete cascade).
- `role` (user_role, not null, default `'customer'`).
- `full_name` (text, nullable).
- `phone` (text, unique, nullable).
- `push_token` (text, nullable).
- `is_active` (boolean, not null, default `true`).
- `created_at` (timestamptz, not null, default `now()`).
- `updated_at` (timestamptz, not null, default `now()`).

#### Table: `public.riders` (`20261019000001_initial_schema.sql:82-104`)
Courier documents, status, and financial balance.
- `profile_id` (uuid, PK, references `public.profiles(id)` on delete cascade).
- `vehicle` (vehicle_type, nullable).
- `plate_number` (text, nullable).
- `vehicle_photo_path` (text, nullable).
- `ghana_card_front_path` (text, nullable).
- `ghana_card_back_path` (text, nullable).
- `selfie_path` (text, nullable).
- `licence_path` (text, nullable).
- `momo_number` (text, nullable).
- `momo_network` (text, nullable).
- `verification` (verification_status, not null, default `'incomplete'`).
- `rejection_reason` (text, nullable).
- `is_online` (boolean, not null, default `false`).
- `wallet_balance` (numeric(12,2), not null, default `0.00`).
- `rating_avg` (numeric(3,2), not null, default `0.00`).
- `rating_count` (int, not null, default `0`).
- `completed_trips` (int, not null, default `0`).
- `cancelled_trips` (int, not null, default `0`).
- `created_at` (timestamptz, not null, default `now()`).
- `updated_at` (timestamptz, not null, default `now()`).

#### Table: `public.guest_contacts` (`20261019000001_initial_schema.sql:107-116`)
Contacts created for callers who do not have an app account.
- `id` (uuid, PK, default `gen_random_uuid()`).
- `full_name` (text, nullable).
- `phone` (text, not null). Index: `idx_guest_contacts_phone`.
- `created_by` (uuid, not null, references `public.profiles(id)`).
- `created_at` (timestamptz, not null, default `now()`).

#### Table: `public.rider_live_location` (`20261019000001_initial_schema.sql:118-127`)
Spatial tracking table.
- `rider_id` (uuid, PK, references `public.riders(profile_id)` on delete cascade).
- `location` (geography(point, 4326), not null). Spatial Index: `using gist (location)`.
- `accuracy_m` (real, nullable).
- `heading` (real, nullable).
- `updated_at` (timestamptz, not null, default `now()`).

#### Table: `public.delivery_quotes` (`20261019000001_initial_schema.sql:129-146`)
Immutable upfront quotes.
- `id` (uuid, PK, default `gen_random_uuid()`).
- `requested_by` (uuid, not null, references `public.profiles(id)`).
- `vehicle` (vehicle_type, not null).
- `pickup` (geography(point, 4326), not null).
- `dropoff` (geography(point, 4326), not null).
- `distance_km` (numeric(6,2), not null).
- `fare` (numeric(10,2), not null, check `fare >= 0`).
- `commission_rate` (numeric(5,4), not null).
- `route_source` (text, not null).
- `override_by` (uuid, nullable, references `public.profiles(id)`).
- `override_reason` (text, nullable). Constraint: check `(override_by is null or override_reason is not null)`.
- `expires_at` (timestamptz, not null).
- `created_at` (timestamptz, not null, default `now()`).

#### Table: `public.deliveries` (`20261019000001_initial_schema.sql:148-192`)
Core delivery transaction record.
- `id` (uuid, PK). Client-generated UUID or server UUID.
- `quote_id` (uuid, not null, references `public.delivery_quotes(id)`).
- `customer_id` (uuid, nullable, references `public.profiles(id)`).
- `guest_contact_id` (uuid, nullable, references `public.guest_contacts(id)`).
- `created_by` (uuid, not null, references `public.profiles(id)`).
- `rider_id` (uuid, nullable, references `public.riders(profile_id)`).
- `status` (delivery_status, not null, default `'searching'`).
- `vehicle` (vehicle_type, not null).
- `pickup` (geography(point, 4326), not null).
- `pickup_text` (text, nullable).
- `pickup_note` (text, nullable).
- `dropoff` (geography(point, 4326), not null).
- `dropoff_text` (text, nullable).
- `dropoff_note` (text, nullable).
- `receiver_name` (text, not null).
- `receiver_phone` (text, not null).
- `package_size` (text, not null, default `'small'`, check in `('small', 'medium', 'large')`).
- `package_description` (text, nullable).
- `package_photo_path` (text, nullable).
- `distance_km` (numeric(6,2), not null).
- `fare` (numeric(10,2), not null, check `fare >= 0`).
- `commission_rate` (numeric(5,4), not null).
- `commission_amount` (numeric(10,2), nullable).
- `rider_earning` (numeric(10,2), nullable).
- `payer` (text, not null, default `'sender'`, check in `('sender', 'receiver')`).
- `created_at` (timestamptz, not null, default `now()`).
- `accepted_at`, `picked_up_at`, `delivered_at`, `cancelled_at` (timestamptz, nullable).
- `cancelled_by` (uuid, nullable, references `public.profiles(id)`).
- `cancel_reason` (text, nullable).
- **Constraints & Indexes:**
  - Check constraint: `((customer_id is not null)::int + (guest_contact_id is not null)::int = 1)` (exactly one customer owner).
  - Index: `idx_deliveries_status on (status, created_at desc)`.
  - Index: `idx_deliveries_customer on (customer_id, created_at desc)`.
  - Index: `idx_deliveries_rider on (rider_id, created_at desc)`.
  - Partial Unique Index: `one_active_job_per_rider on (rider_id) where status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff')`.

#### Table: `public.delivery_codes` (`20261019000001_initial_schema.sql:194-201`)
Strictly protected 4-digit handover codes.
- `delivery_id` (uuid, PK, references `public.deliveries(id)` on delete cascade).
- `code` (char(4), not null).
- `failed_attempts` (int, not null, default `0`).
- `locked_until` (timestamptz, nullable).

#### Table: `public.delivery_offers` (`20261019000001_initial_schema.sql:203-220`)
- `id` (bigint, generated always as identity, PK).
- `delivery_id` (uuid, not null, references `public.deliveries(id)` on delete cascade).
- `rider_id` (uuid, not null, references `public.riders(profile_id)`).
- `status` (offer_status, not null, default `'offered'`).
- `attempt` (int, not null).
- `offered_at` (timestamptz, not null, default `now()`).
- `expires_at` (timestamptz, not null).
- `responded_at` (timestamptz, nullable).
- Constraints: `unique (delivery_id, rider_id)`, `unique (delivery_id, attempt)`.
- Partial Unique Index: `one_live_offer_per_delivery on (delivery_id) where status = 'offered'`.

#### Table: `public.wallet_transactions` (`20261019000001_initial_schema.sql:222-237`)
Immutable financial ledger.
- `id` (bigint, generated always as identity, PK).
- `rider_id` (uuid, not null, references `public.riders(profile_id)`).
- `type` (wallet_tx_type, not null).
- `amount` (numeric(12,2), not null, check `amount <> 0`). Commission is signed negative.
- `balance_after` (numeric(12,2), not null).
- `delivery_id` (uuid, nullable, references `public.deliveries(id)`).
- `idempotency_key` (text, not null, unique).
- `reference` (text, unique, nullable). MoMo external transaction reference.
- `created_by` (uuid, nullable, references `public.profiles(id)`).
- `reason` (text, nullable).
- `created_at` (timestamptz, not null, default `now()`).
- Index: `idx_wallet_transactions_rider on (rider_id, created_at desc)`.

#### Table: `public.topup_requests` (`20261019000001_initial_schema.sql:238-250`)
- `id` (uuid, PK, default `gen_random_uuid()`).
- `rider_id` (uuid, not null, references `public.riders(profile_id)`).
- `amount` (numeric(10,2), not null, check `amount > 0`).
- `momo_reference` (text, not null, unique).
- `status` (text, not null, default `'pending'`, check in `('pending', 'confirmed', 'rejected')`).
- `submitted_at` (timestamptz, not null, default `now()`).
- `reviewed_by` (uuid, nullable, references `public.profiles(id)`).
- `reviewed_at` (timestamptz, nullable).
- `review_reason` (text, nullable).

#### Table: `public.delivery_events` (`20261019000001_initial_schema.sql:251-260`)
- `id` (bigint, generated always as identity, PK).
- `delivery_id` (uuid, not null, references `public.deliveries(id)` on delete cascade).
- `event_type` (text, not null).
- `actor_id` (uuid, nullable).
- `metadata` (jsonb, not null, default `'{}'`).
- `created_at` (timestamptz, not null, default `now()`).

#### Table: `public.audit_log` (`20261019000001_initial_schema.sql:261-271`)
- `id` (bigint, generated always as identity, PK).
- `actor_id` (uuid, not null).
- `action` (text, not null).
- `target` (text, nullable).
- `reason` (text, nullable).
- `metadata` (jsonb, not null, default `'{}'`).
- `created_at` (timestamptz, not null, default `now()`).

#### View: `public.rider_offers` (`20261019000001_initial_schema.sql:368-386`)
Filtered view for couriers.
```sql
select o.id as offer_id, o.delivery_id, o.expires_at, d.vehicle, d.package_size, d.distance_km,
       round(d.fare - (d.fare * d.commission_rate), 2) as rider_earning,
       st_distance(l.location, d.pickup) as pickup_distance_m
from public.delivery_offers o
join public.deliveries d on d.id = o.delivery_id
left join public.rider_live_location l on l.rider_id = o.rider_id
where o.rider_id = auth.uid() and o.status = 'offered' and o.expires_at > now();
```

---

### 6.4 Stored Procedures / RPC Functions Table

| Function Name | Security / Language | Parameters | Returns | Handler / Lines | Description |
|---|---|---|---|---|---|
| `is_staff()` | `security definer`, SQL | None | `boolean` | `20261019000001:273-280` | Returns true if `auth.uid()` has active role `'dispatcher'` or `'admin'` |
| `is_admin()` | `security definer`, SQL | None | `boolean` | `20261019000001:282-289` | Returns true if `auth.uid()` has active role `'admin'` |
| `accept_offer` | `security definer`, PL/pgSQL | `p_offer bigint` | `void` | `20261019000001:390-423` | Locks offer, delivery, and rider. Validates credit limit and online state, updates delivery to `'accepted'` |
| `complete_delivery` | `security definer`, PL/pgSQL | `p_delivery uuid, p_code text` | `jsonb` | `20261019000001:426-486` | Validates 4-digit code. Checks 15-min lockout (5 failed attempts). Deducts commission, inserts signed ledger row, sets status `'delivered'` |
| `override_quote` | `security definer`, PL/pgSQL | `p_quote uuid, p_fare numeric, p_reason text` | `void` | `20261019000001:489-524` | Staff-only fare override with audit trail |
| `get_delivery_code` | `security definer`, PL/pgSQL | `p_delivery uuid` | `text` | `20261019000001:527-547` | Retrieves 4-digit code strictly for the customer owner or staff |
| `handle_new_user` | `security definer`, PL/pgSQL | Trigger on `auth.users` | `trigger` | `20261019000001:550-569` | Automatically inserts row into `public.profiles` upon Supabase auth sign-up |
| `dispatcher_create_order` | `security definer`, PL/pgSQL | `p_caller_name text, p_caller_phone text, p_pickup_text text, p_dropoff_text text, p_vehicle vehicle_type, p_distance_km numeric, p_fare numeric, p_receiver_name text, p_receiver_phone text, p_payer text` | `jsonb` | `20261019000002:9-160` | Staff-only order creation: creates guest contact, quote, delivery, random 4-digit code, and event in one transaction |
| `admin_assign_rider` | `security definer`, PL/pgSQL | `p_delivery_id uuid, p_rider_id uuid, p_reason text` | `void` | `20261019000002:163-203` | Staff-only manual assignment of unassigned trip to an online verified rider |
| `admin_cancel_delivery` | `security definer`, PL/pgSQL | `p_delivery_id uuid, p_reason text` | `void` | `20261019000002:206-239` | Staff cancellation: sets status `'cancelled'`, withdraws active offers, logs audit entry |

---

### 6.5 Row Level Security (RLS) & Column Grants

| Table | Operations Granted | Permitted Roles | Policy Logic (`20261019000001:292-366`) |
|---|---|---|---|
| `settings` | `SELECT` | `authenticated` | Public read for authenticated users |
| `profiles` | `SELECT`, `UPDATE(full_name, push_token)` | `authenticated` | Select own profile or if `is_staff()`; update own profile |
| `riders` | `SELECT`, `UPDATE(vehicle, plate_number, vehicle_photo_path, ghana_card_front_path, ghana_card_back_path, selfie_path, licence_path, momo_number, momo_network)` | `authenticated` | Select own record or if `is_staff()`; update own document paths |
| `guest_contacts` | `ALL` | `authenticated` | Restricted strictly to `is_staff()` |
| `rider_live_location` | `SELECT`, `ALL (upsert)` | `authenticated` | Select open to authenticated; upsert restricted to `rider_id = auth.uid()` |
| `deliveries` | `SELECT` | `authenticated` | `customer_id = auth.uid() OR rider_id = auth.uid() OR is_staff()` |
| `delivery_codes` | **REVOKED FROM ALL** | None (RPC only) | Direct client reads forbidden. Read via `get_delivery_code()` RPC |
| `delivery_offers` | **REVOKED FROM ALL** | None (View only) | Direct table access revoked. Couriers view via `rider_offers` view |
| `wallet_transactions` | `SELECT` | `authenticated` | `rider_id = auth.uid() OR is_staff()`. Inserts revoked (RPC only) |
| `topup_requests` | `SELECT`, `INSERT` | `authenticated` | Select own or staff; Insert own (`rider_id = auth.uid()`) |
| `delivery_events` | `SELECT` | `authenticated` | Staff or participant customer/rider on delivery |
| `audit_log` | **REVOKED FROM ALL** | None (RPC only) | Direct client select/insert/update/delete completely revoked |

---

## 7. END-TO-END FLOWS

### Flow 1: Dispatcher Phone Order Intake & Assignment
1. **UI Action:** Dispatcher opens `apps/admin/src/app/page.tsx:1003-1305` (`create_order` tab), inputs caller phone, pickup/drop-off text, vehicle type (`motorbike`), estimated km, fare (`GH₵ 20.00`), and receiver details. Clicks **Confirm & Dispatch Order**.
2. **API Call:** Admin web calls `supabase.rpc('dispatcher_create_order', { ... })` [`apps/admin/src/app/page.tsx:245-256`].
3. **Database Execution:** `dispatcher_create_order` (`supabase/migrations/20261019000002_dispatcher_functions.sql:9-160`):
   - Verifies caller has staff role via `is_staff()`.
   - Inserts row into `guest_contacts`.
   - Inserts immutable row into `delivery_quotes` with `override_by = auth.uid()`.
   - Generates client UUID, inserts row into `deliveries` with `status = 'searching'`.
   - Generates random 4-digit code (`lpad(...)`) and stores in `delivery_codes`.
   - Inserts entries into `delivery_events` and `audit_log`.
4. **Response:** Returns `{ ok: true, delivery_id, code, fare }`. Admin UI updates banner with generated reference and code [`page.tsx:261`].
5. **Manual Assignment Hop:** In `overview` tab, if the order remains unassigned, dispatcher can call `admin_assign_rider(p_delivery_id, p_rider_id, p_reason)` [`20261019000002:163-203`]. This sets `deliveries.rider_id`, status `'accepted'`, and withdraws any active offers.

### Flow 2: Customer App Booking Flow (Intended vs Realized)
1. **Intended Hop:** Customer selects pickup and drop-off in `LocationSelectScreen`, selects vehicle in `VehicleFareScreen`, enters receiver info in `ReceiverReviewScreen`, and taps **Book Delivery Now** [`apps/customer/lib/src/screens/booking/receiver_review_screen.dart:45-78`].
2. **Code Execution:** `CustomerService.createOrder()` (`apps/customer/lib/src/services/customer_service.dart:19-75`) executes `_client.rpc('dispatcher_create_order', params: { ... 'p_vehicle_type': vehicleType ... })`.
3. **Breakdown / Fallback Hop:**
   - Parameter name mismatch: SQL parameter is `p_vehicle`, Dart sends `p_vehicle_type`.
   - Authorization failure: `dispatcher_create_order` explicitly enforces `if not public.is_staff() then raise exception 'Unauthorized...'`. A customer user is rejected by PostgreSQL.
   - Fallback catch block (`customer_service.dart:60-75`): Catches error silently, creates an in-memory simulated order dictionary with dummy ID (`del-XXXXX`) and static code `4821`.
4. **Tracking Hop:** App transitions to `OrderTrackingScreen` (`apps/customer/lib/src/screens/tracking/order_tracking_screen.dart:22-53`). Instead of listening to Supabase Realtime, a local `Timer.periodic` fires every 4 seconds:
   - 4s: `'accepted'`
   - 8s: `'arrived_pickup'`
   - 12s: `'picked_up'`
   - 16s: `'arrived_dropoff'`
   - 20s: `'delivered'`
   At 20 seconds, the delivery is marked completed in local widget state.

### Flow 3: Courier Delivery Completion & Wallet Deduction
1. **UI Action:** Rider arrives at delivery location on `ActiveDeliveryScreen` (`apps/rider/lib/src/screens/active_delivery_screen.dart:75-81`), taps **Enter Receiver 4-Digit Code**, types the 4-digit code, and taps **Confirm Handover & Collect Cash** [`active_delivery_screen.dart:184-245`].
2. **API Call:** Invokes `RiderService.completeDelivery(deliveryId, code)` (`apps/rider/lib/src/services/rider_service.dart:64-70`), which calls `_client.rpc('complete_delivery', params: {'p_delivery': deliveryId, 'p_code': code})`.
3. **Database Execution (`20261019000001_initial_schema.sql:426-486`):**
   - Locks `deliveries` row: Checks `d.rider_id = auth.uid()` and `d.status = 'arrived_dropoff'`.
   - Locks `delivery_codes` row: Checks `c.locked_until`.
   - Validates `c.code == p_code`. (If mismatch, increments `failed_attempts` and sets 15-minute lock at attempt 5).
   - Calculates commission: `comm := round(d.fare * d.commission_rate, 2)`.
   - Decrements courier balance in `riders`: `wallet_balance = wallet_balance - comm`.
   - Inserts signed transaction into `wallet_transactions` with unique idempotency key `'commission:' || delivery_id`.
   - Updates `deliveries` to `status = 'delivered'`, `delivered_at = now()`.
   - Inserts event in `delivery_events`.
   - Returns `{ ok: true, commission, balance }`.
4. **UI Response:** Dialog closes, `onComplete()` callback notifies `RiderRootShell`, and a success SnackBar confirms cash collection [`apps/rider/lib/main.dart:77-88`].

---

## 8. DATA CONTRACT BETWEEN FRONTEND AND BACKEND

The technical audit identified major contract mismatches between client applications and the Supabase backend:

| Client File & Line | Backend Target | Contract Mismatch Description | Impact |
|---|---|---|---|
| `apps/customer/lib/src/services/customer_service.dart:38` | `public.dispatcher_create_order` (`20261019000002:14`) | Dart sends `p_vehicle_type: vehicleType`. PostgreSQL function expects `p_vehicle vehicle_type`. | RPC call fails with parameter name error. |
| `apps/customer/lib/src/services/customer_service.dart:33` | `public.dispatcher_create_order` (`20261019000002:36`) | Customer app calls staff-only RPC. Backend requires `is_staff()`. | Fails with `Unauthorized: Only dispatchers and staff can create manual orders`. |
| `apps/customer/lib/src/services/customer_service.dart:49` | `public.dispatcher_create_order` (`20261019000002:156`) | Dart expects `res['handover_code']`. Backend RPC returns `'code'`. | Code falls back to default string `'4821'`. |
| `apps/customer/lib/src/services/customer_service.dart:81-83` | `public.get_delivery_code` (`20261019000001:527`) | Dart sends `p_delivery_id: deliveryId`. SQL function expects `p_delivery uuid`. | Calling RPC raises parameter error; caught silently by fallback. |
| `apps/customer/lib/src/services/customer_service.dart:94-98` | `public.deliveries` (`20261019000001:179, 323`) | Customer app attempts direct SQL update with field `cancellation_reason`. DB column is `cancel_reason`. Furthermore, RLS revokes `UPDATE` from `authenticated`. | Update throws Postgres permission/column error; swallowed in `catch (_)`. |
| `apps/customer/lib/src/services/customer_service.dart:107` | `public.deliveries` (`20261019000001:155`) | Dart queries `.select('..., vehicle_type')`. Database column name is `vehicle`. | PostgREST returns HTTP 400 (`column deliveries.vehicle_type does not exist`); returns empty history. |
| `apps/rider/lib/src/services/rider_service.dart:40-42` | `public.riders` (`20261019000001:305-308`) | Courier calls `.update({'is_online': online})`. Postgres RLS grants update only on document and vehicle columns. `is_online` is omitted from the update grant. | Online toggle fails with Postgres permission error unless executed by service role. |
| `apps/rider/lib/src/services/rider_service.dart:53-55` | `public.rider_offers` (`20261019000001:368`) | Courier attempts `.stream(primaryKey: ['offer_id'])` on `rider_offers`. Realtime streaming requires a physical table with replica identity; `rider_offers` is a SQL VIEW. | Realtime subscription fails on view stream. |
| `apps/rider/lib/src/screens/active_delivery_screen.dart:75-81` | `public.complete_delivery` (`20261019000001:437`) | Courier transitions delivery stages 0 to 3 in local Flutter state without sending DB updates (`arrived_pickup`, `picked_up`, `arrived_dropoff`). `complete_delivery` requires `d.status = 'arrived_dropoff'`. | When courier submits handover code, DB throws `cannot complete this delivery`. |
| `apps/admin/src/app/page.tsx:299-305` | `public.riders` (`20261019000001:305-308`) | Staff console updates `verification` directly using client anon key. RLS policy does not grant update on `verification` to `authenticated`. | KYC status approval throws permission denied. |
| `apps/admin/src/app/page.tsx:338-354` | `public.wallet_transactions`, `public.riders` (`20261019000001:305, 329`) | Staff console inserts directly into `wallet_transactions` and updates `riders.wallet_balance`. Table grants explicitly revoke `insert` on transactions and `update` on balances. | Top-up confirmation throws permission denied. |

---

## 9. TESTING AND QUALITY

### Existing Tests
1. **Database Smoke Test:** `supabase/tests/schema_smoke_test.sql:1-73` [VERIFIED].
   - Validates existence of singleton settings row, 12 core tables, `rider_offers` view, partial unique indexes (`one_active_job_per_rider`, `one_live_offer_per_delivery`), and 6 stored functions.
2. **Customer Widget Test:** `apps/customer/test/widget_test.dart:1-31` [VERIFIED].
   - **Status:** Broken. Contains default template counter test pumping `const MyApp()`. Fails compilation.
3. **Rider Widget Test:** `apps/rider/test/widget_test.dart:1-31` [VERIFIED].
   - **Status:** Broken. Contains default template counter test pumping `const MyApp()`. Fails compilation.
4. **iOS Test Target:** `apps/customer/ios/RunnerTests/RunnerTests.swift:1-12` [VERIFIED].
   - Default boilerplate Xcode test harness.

### Linting & Static Analysis
- **Root:** `"lint": "echo \"Ready for linting\""` in `package.json:8`. [VERIFIED]
- **Admin Hub:** `"lint": "next lint"` in `apps/admin/package.json:9`. [VERIFIED]
- **Flutter Apps:** `analysis_options.yaml` configured with `include: package:flutter_lints/flutter.yaml` in both customer and rider projects. [VERIFIED]

### Continuous Integration (CI)
- **CI Pipelines:** None configured at repo root [VERIFIED]. (No `.github/workflows` directory exists at root).

---

## 10. DEPLOYMENT

- **Docker:** None. No `Dockerfile` or `docker-compose.yml` in repository [VERIFIED].
- **CI/CD:** None configured [VERIFIED].
- **Hosting Configuration:**
  - `apps/admin/next.config.js` contains standard standalone settings (`reactStrictMode: true`) [VERIFIED].
  - No Vercel (`vercel.json`), Netlify, Cloudflare, or AWS deployment manifests exist [VERIFIED].
- **Environment Separation:**
  - One live Supabase project URL (`https://uzxljljjsxchbwqtqryf.supabase.co`) is shared across all applications [VERIFIED]. No staging or production separation exists.

---

## 11. STATE OF COMPLETION

### 11.1 Feature Completion Matrix

| Feature | Status | Evidence / Notes |
|---|---|---|
| PostgreSQL Core Schema & Extensions | **Working** | PostGIS, enums, tables, partial indexes defined in `20261019000001_initial_schema.sql:1-250`. |
| Row Level Security (RLS) Policies | **Working** | Policies defined for all tables in `20261019000001_initial_schema.sql:292-366`. |
| 4-Digit Handover Code Security | **Working (DB) / Partial (Apps)** | DB prevents guessing with 15-min lockout (`20261019000001:446-458`). Customer app uses hardcoded `'4821'` fallback (`customer_service.dart:49, 88`). |
| Ledger-Backed Credit Wallet | **Working (DB)** | Signed debit/credit transactions with idempotency keys (`20261019000001:460-474`). |
| Staff Dispatcher Order Booking | **Working** | `dispatcher_create_order` PL/pgSQL function handles atomic quote, guest contact, and delivery booking (`20261019000002:9-160`). |
| Staff Admin Web Dashboard | **Partial** | Full UI built with Next.js/React (`apps/admin/src/app/page.tsx`). Top-up confirmation and KYC mutations fail due to strict DB column privileges. Settings tab is read-only. |
| Customer 4-Step Booking Journey | **Partial / Stubbed** | Multi-screen flow exists (`apps/customer/lib/src/screens/booking/`). LocationSelect uses hardcoded 4.2 km distance; map picker uses custom canvas mock; backend RPC fails and falls back to dummy local order. |
| Customer Live Order Tracking | **Stubbed** | `OrderTrackingScreen` advances stages using local 4-second `Timer.periodic` simulation (`apps/customer/lib/src/screens/tracking/order_tracking_screen.dart:35-51`). No Realtime subscription. |
| Customer Order History | **Broken** | Queries non-existent `vehicle_type` column on `deliveries` (`customer_service.dart:107`), returning empty list. |
| Courier Job Offer Dispatch | **Stubbed** | Offers triggered via "Simulate Incoming Job Offer" button (`apps/rider/lib/src/screens/home_screen.dart:440`); hardcoded test offer data (`apps/rider/lib/main.dart:60-70`). |
| Courier Turn-by-Turn Delivery | **Partial** | 4-stage UI implemented (`active_delivery_screen.dart`), but status is never synced to database. Completion RPC fails. |
| Courier MoMo Top-Up Requests | **Working (DB/Rider) / Partial (Admin)** | Rider can insert pending topup into `topup_requests` (`rider_service.dart:73-83`). Staff cannot confirm topup without service-role RPC. |
| Courier Realtime GPS Location Tracking | **Missing** | Spatial tables and GiST indexes exist in database (`20261019000001:118-127`), but neither Flutter app integrates a GPS geolocator library. |
| Shared Core & UI Packages | **Missing / Stubbed** | `packages/core` and `packages/ui` contain only empty `README.md` files (`packages/core/README.md:1-4`, `packages/ui/README.md:1-7`). |

---

### 11.2 Top 10 Technical Risks & Debts (Ranked by Severity)

1. **Hardcoded Secrets & Live Credentials in Source Code [CRITICAL]**  
   *Evidence:* Live Supabase URL and JWT Anon Key are hardcoded directly into Dart entrypoints (`apps/customer/lib/main.dart:18-19`, `apps/rider/lib/main.dart:16-17`), and `.env.local` containing `SUPABASE_SERVICE_ROLE_KEY` is tracked in the repository (`apps/admin/.env.local:3`).
2. **Missing Customer Booking RPC / Authorization Mismatch [CRITICAL]**  
   *Evidence:* `CustomerService.createOrder()` calls `dispatcher_create_order` with invalid parameter name `p_vehicle_type` and is rejected by the `is_staff()` security definer check (`apps/customer/lib/src/services/customer_service.dart:33-44`, `20261019000002_dispatcher_functions.sql:36-38`). Customers cannot create real orders in the database.
3. **Courier Status Updates Not Synced to Database [CRITICAL]**  
   *Evidence:* `ActiveDeliveryScreen` cycles through navigation stages 0–3 in local memory (`apps/rider/lib/src/screens/active_delivery_screen.dart:75-81`). The database `complete_delivery()` function strictly requires `d.status = 'arrived_dropoff'` (`supabase/migrations/20261019000001_initial_schema.sql:437`), so courier handover confirmation will always fail.
4. **Admin Console Permission Denied on KYC and Top-Ups [HIGH]**  
   *Evidence:* Admin app uses public `anon` key (`apps/admin/src/lib/supabaseClient.ts:4-10`) to update `riders.verification` (`page.tsx:299-305`) and `wallet_transactions` (`page.tsx:338-347`). The database schema revokes write access on these tables from `authenticated` and restricts column updates (`20261019000001_initial_schema.sql:305-308, 329`).
5. **Rider Online Switch Blocked by RLS Column Restriction [HIGH]**  
   *Evidence:* `RiderService.setOnlineStatus()` attempts to update `is_online` on `public.riders` (`apps/rider/lib/src/services/rider_service.dart:40-42`). The RLS grant on `public.riders` permits updates only for KYC document paths and vehicle details; `is_online` is omitted (`20261019000001_initial_schema.sql:305-308`).
6. **Simulated Mocks Instead of Production Realtime Services [HIGH]**  
   *Evidence:* Customer live tracking relies on an in-widget 4-second interval timer (`apps/customer/lib/src/screens/tracking/order_tracking_screen.dart:35-51`), rider incoming jobs rely on a manual test button (`apps/rider/lib/src/screens/home_screen.dart:440`), and map pickers use custom canvas lines instead of maps (`apps/customer/lib/src/screens/booking/map_picker_screen.dart:63-66`).
7. **Broken Unit and Smoke Tests in All Projects [MEDIUM]**  
   *Evidence:* `npm run test:db` executes non-existent `supabase/tests/runner.js` (`package.json:7`). `flutter test` fails immediately in customer and rider apps due to non-existent `const MyApp()` reference (`apps/customer/test/widget_test.dart:16`, `apps/rider/test/widget_test.dart:16`).
8. **Broken Database Query in Customer Activity History [MEDIUM]**  
   *Evidence:* `CustomerService.getDeliveryHistory()` queries `vehicle_type` instead of `vehicle` (`apps/customer/lib/src/services/customer_service.dart:107`), causing PostgREST to return HTTP 400 and rendering the screen perpetually empty.
9. **Automated Dispatch Engine Absent [MEDIUM]**  
   *Evidence:* The schema defines `delivery_offers` and partial unique constraints (`20261019000001_initial_schema.sql:203-220`), but there is no background dispatch worker (cron job, Edge Function, or daemon) that detects `'searching'` deliveries and generates candidate offers for nearby riders.
10. **Dead Monorepo Packages [LOW]**  
    *Evidence:* `packages/core` and `packages/ui` are completely empty placeholders (`packages/core/README.md:1-4`, `packages/ui/README.md:1-7`). Code and theme tokens are duplicated across `apps/customer` and `apps/rider`.

---

### 11.3 Recent Git History
- **Total Commits in Repo:** 1 commit [VERIFIED].
- **Commit Hash:** `5793232`
- **Author:** `michaelachel43-alt`
- **Commit Message:** `feat: complete Tamale Delivery monorepo with backend, admin hub, rider app, and customer app`
- **Direction:** Monorepo bootstrap bundling the initial database migration, Next.js admin portal, and Flutter prototype applications into a single git repository.

---

## 12. OPEN QUESTIONS

1. **Customer Self-Service Order Creation API:** Was a dedicated `customer_create_order` stored procedure or quote-accept RPC intended for app users to create deliveries without triggering the `is_staff()` check in `dispatcher_create_order`? [UNKNOWN]
2. **Automated Dispatch Matching Engine:** Was rider job matching intended to run as a Supabase Edge Function triggered by database webhooks, a `pg_cron` schedule, or a standalone Node.js daemon? [UNKNOWN]
3. **Mobile Authentication & Onboarding Architecture:** How are mobile customers and couriers intended to authenticate? (Supabase OTP SMS, WhatsApp OTP, or email/password)? Currently, no sign-in or registration screens exist in either Flutter app. [UNKNOWN]
4. **Mapping & Routing Services:** Which mapping SDK (Google Maps Flutter, Mapbox, or OpenStreetMap Flutter Map) will replace the simulated `MapCanvasPainter` and calculate actual road distances between Tamale neighborhoods? [UNKNOWN]
5. **Mobile Money Payment Integration:** Which third-party payment gateway (e.g., Paystack, Hubtel, MTN MoMo Developer API) will automate the verification of courier wallet top-ups currently recorded manually in `topup_requests`? [UNKNOWN]
6. **Push Notifications:** How will couriers be alerted to 30-second job offers when their phones are locked or in their pockets? (Firebase Cloud Messaging / Supabase Push notifications are currently unconfigured in both Flutter apps). [UNKNOWN]
7. **Production Deployment & CI/CD Strategy:** What is the intended production host for the Next.js admin dashboard (Vercel, AWS Amplify, Docker VPS) and how will environment secrets (`SUPABASE_SERVICE_ROLE_KEY`) be managed securely? [UNKNOWN]
