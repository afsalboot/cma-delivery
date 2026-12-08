This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Android app

The Android project uses Capacitor and loads the production app from
`https://cma-delivery.vercel.app`. The package ID is `com.cma.delivery`.

Create and install a debug APK:

```powershell
npm run android:debug
```

The APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

For a signed release APK, copy
`android/keystore.properties.example` to `android/keystore.properties` and
replace the placeholder alias and passwords. The keystore properties file and
all `.jks` files are ignored by Git.

```powershell
npm run android:release
```

The signed APK is copied to:

```text
release-app.apk
```

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Hotels module (daily + credit accounts)

A separate module for hotels and restaurants we supply every day. It does not
touch customers, deliveries or the delivery boy's cash in hand.

**Setup (once):** run `supabase/migrations/0004_hotels.sql` in the Supabase
SQL editor. It creates `hotels`, `hotel_bills` and `hotel_ledger`.

### How the money works

- The **ledger** (`hotel_ledger`) is the only source of truth for a hotel's
  money. Every amount is positive; the type gives the sign:
  `balance = opening balance + supply − payment − food ± adjustment`.
  A negative balance is an **advance** (shown in green).
- **Bill-wise status** (Paid / Partly / Due, days outstanding) is computed,
  never stored: credits settle the oldest bills first (opening balance, then
  date, then bill number). A payment can be applied to a specific bill first.
  See `src/lib/ledger/allocate.js`.
- All totals are computed on the server from the ledger.

### Two kinds of hotel

- **Daily:** the payment taken on delivery is typed on the supply bill and
  saved with it. Any balance stays due, and the hotel shows in the Hotels
  list until it is paid.
- **Credit:** bills just go on the account ("Added to account — pending ₹X");
  lump-sum payments are added on the hotel page.
- Switching between them changes only the workflow; history stays as it is.

### Data safety

- Saving a bill uses the `save_hotel_bill()` database function, so the bill,
  its supply entry and (daily hotels) its payment are written in one
  transaction. Bills and manual entries carry an id chosen by the app, so a
  retried save never creates a duplicate.
- Deleting a bill deletes its supply entry and the payment typed on that bill.
  Payments added on the hotel page are kept and re-applied to other bills.
- Supply entries can only be changed through their bill.

### Screens

- **Hotels** (bottom bar): total pending, filters, search.
- **Hotel page:** pending, quick actions (payment, supply bill, food,
  adjustment), Ledger (running passbook) and Bills tabs, date ranges,
  bill PDF and **Share statement** (PDF sent to the hotel's WhatsApp).
- **Home:** "Hotels pending" card.

### Tests

```bash
npm test
```

Runs the allocation and balance tests (FIFO, partial, manual allocation,
overpayment/advance, opening balance, backdating, date ranges, and the Hotel
Saravana example) with Node's built-in test runner.
