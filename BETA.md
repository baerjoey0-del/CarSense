# CarSense private beta

Use synthetic records and a test mailbox. Never enter customer data or reproduce a fault. Ask five to ten drivers to try these tasks while parked without coaching. Record the step, phone and OS, language, expected result, actual result and anything confusing. Remove VINs, faces, location, emails and receipt details from screenshots.

## Driver tasks

1. Add a vehicle manually. Reload, switch vehicles, and check that reports stay with the right vehicle.
2. Compare the sample phrases “Fuel leak”, “Gasoline is leaking under my truck”, “Hay fuego” and “My tire blew out”. Safety guidance should come first. A routine description should prompt the safety question.
3. Look up P0420 and P1234 together. Tell us which code needs more information and whether the app identified a failed part.
4. Locate a manufacturer reference. Explain the difference between a model recall and a VIN check.
5. Log a service dated January 31 with a one-month interval. Confirm February’s final day. Compare a past-due date with mileage remaining. Look for the reminder on Home.
6. Attach a sample receipt and find it by shop. Export a history file. Save an encrypted backup including images, confirm the passphrase works on a separate test profile, then test lock and unlock. Keep the original test profile until verified.
7. After an online load, reopen offline. Check local codes, safety help, reports and logs. Verify that online tools explain their limitations.
8. Repeat the workflow on an installed iPhone and Android and with enlarged text. Check Home, Saved, date alignment, the keyboard and the home indicator.

## Account and release checks

- In Supabase Auth, confirm the production site and redirect allowlist include https://carsense-flame.vercel.app/ and run the email confirmation and recovery flows. Use two disposable accounts, confirm enrollment and a new login with an authenticator, check that one account cannot read another account’s cloud records, and confirm deleting a test account removes its backup.
- Test on two devices with the same account. Start automatic uploads in one session, make a conflicting edit on another device and confirm uploads pause. Restore only after saving local records. Signing out leaves local records. Lock or erase before sharing a device.
- Confirm the UTC monthly reservation threshold, provider billing settings, alerts and real search access. An app allowance cannot guarantee a provider invoice. Check the privacy statement and terms with qualified counsel before public release.
- Run npm test and npm run build with Node 22 or 24. Deploy dist with the api directory. db.sql records the already applied migration. Do not rerun it on this database.

## Licensed information

No licensed content or credentials are included. Confirm permission for search, storage, display and caching before connecting a provider such as ALLDATA. Use an authorized server-side API with secrets in deployment settings. Accept only exact matches for market, year, make, model, engine, trim and required build details. Record edition, source, applicability and review date. The empty catalog in src/library.js intentionally falls back to general guidance. Do not expose subscription documents or API credentials in a public build. Have a qualified technician review information and escalation rules before a public release.
