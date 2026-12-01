# Health + Home Assistant — Product Requirements Memory

**Created:** 2026-12-01  
**Status:** USER_GOAL / PRODUCT HYPOTHESES. Not a medical device specification and not an implemented product.

## 1. Product vision

Build a convenient assistant that helps a user organise personal health routines and household supplies, detect when consumables need replacement, compare trustworthy local/EU options, prepare restock lists and—with explicit approval—place lawful orders.

The assistant should reduce forgotten refills, repeated research, waste and overpaying. It must not diagnose, prescribe, independently change treatment or buy restricted products from unlicensed sources.

## 2. Health and routine features

- Personal health dashboard from explicitly connected/imported sources: activity, sleep, nutrition, hydration, body measurements and user-entered notes.
- Routine tracker for meals, fasting windows, workouts, rest, sleep and hydration. Show measured data separately from user estimates.
- Medication and supplement inventory: product, strength, quantity, expiry date, prescribed schedule (when user-entered/imported), refill lead time and reminders.
- User-controlled medication reminders; never invent dose or alter schedule.
- Refill forecasting based on actual consumption and pack size, with uncertainty shown.
- Appointment preparation: question list, medication list and user-selected records.
- Laboratory result storage and longitudinal charts with source/date/units/reference-range provenance. Explain results cautiously; do not diagnose.
- Mood, energy, focus and symptom journaling as subjective observations; never infer or present them as objective EEG/AI measurements.
- Health-data permissions, export, delete, retention and audit controls. Treat health data as highly sensitive.

## 3. Water, filters and testing

- Record water source, address/neighbourhood only at the granularity the user approves, supplier, filter model, installation date and cartridge replacement interval.
- Compare filters against the exact contaminants found in a local accredited laboratory report. Do not claim one filter removes “all chemicals” or microplastics.
- Check independent test standards, certification scope, reduction claims, flow rate, capacity, cartridge replacement cost, availability and total cost per litre.
- Store water-lab report, collection date, test methods, detection limits, units and accreditation scope.
- Recommend retesting where appropriate; differentiate municipal water reports, point-of-use sample tests and household plumbing issues.
- Restock compatible cartridges only after matching the precise filter model and user confirmation.
- Compare glass, stainless steel, PET and multilayer carton packaging factually; do not claim “plastic-free” or safer without evidence.

## 4. Household cleaning and supplies

- Inventory household cleaning products, consumables, quantities, expiry dates and storage location.
- Forecast depletion from user-configured use rates.
- Build shopping lists for detergents, soaps, paper goods, gloves, sponges, waste bags and other supplies.
- Track ingredient and hazard labels; warn against dangerous mixing (e.g. bleach with acids or ammonia).
- Prefer products with clear ingredient disclosure and appropriate EU/Latvian safety labelling.
- Separate food-grade sodium bicarbonate from technical/cleaning grades; never mix the supply records or suggest ingesting a cleaning-grade chemical.
- Provide refill or bulk-purchase comparison without automatically choosing the cheapest item where safety, certification, concentration or compatibility differs.

## 5. Food-grade bicarbonate and related product research

The user has explored developing sodium bicarbonate for food/drink and household cleaning. Treat these as separate use cases and potentially separate SKUs.

- Food-grade materials require supplier specifications, CoA, purity and contaminant testing, appropriate food-contact/food-additive regulatory assessment, clear dosing/usage limits and labels.
- Cleaning-grade materials must be clearly labelled for non-food use.
- Ingestion can increase sodium load and affect acid-base balance; do not market bicarbonate as a universal fasting aid, detoxifier or disease treatment.
- Never recommend large or improvised doses. Qualified regulatory and formulation review is required before sale.

## 6. Pharmacy, e-commerce and dropshipping

- Discover licensed pharmacies and authorised medical-product retailers in the relevant country.
- Prescription medicines must remain within lawful prescription and pharmacy workflows. Do not bypass prescription controls or source prescription medicines from unverified dropshippers.
- Restrict catalogue and purchasing flows for controlled, prescription-only, age-restricted or otherwise regulated goods.
- Supplements and foods require their own product classification, labelling, safety, traceability and notification checks.
- Compare total landed price: item price, delivery, parcel locker, VAT, minimum basket, subscription and return terms.
- Check live stock and seller identity before showing availability.
- Add items to a draft cart or purchase request. Require explicit human approval before payment, prescription handling, subscription or recurring order.
- Never store payment credentials, passwords or pharmacy account tokens in project memory or logs.

## 7. Replenishment and automation capabilities

- Low-stock alerts and predicted depletion dates.
- User-adjustable thresholds and minimum stock levels.
- Shared household shopping lists and product substitutions.
- Barcode/QR scanning and receipt import, with confidence labels.
- Product matching by ingredients/specification, exact size, compatibility and brand.
- Local supplier and EU retailer comparison.
- Omniva/DPD/other parcel-locker location and delivery tracking where supported.
- Draft orders, approval queue, order receipt capture and delivery reconciliation.
- Subscription review/cancellation reminders; no automatic recurring commitment without explicit approval.
- Price history and alerts for genuine discounts; distinguish sale price from normal price.
- Evidence links for product claims, lab testing and certifications.

## 8. Video and marketing content

Possible content workflows:
- User supplies a product, target audience and approved claims.
- Generate short-form video concepts and scripts (6–15 sec, 15–30 sec, 30–60 sec), storyboard, shot list, captions, voice-over and translations.
- Create separate factual and lifestyle variants.
- Keep prohibited medical, disease, autophagy, anti-ageing, cognitive and unapproved probiotic claims out of scripts.
- Human approval required before publishing or launching paid campaigns.
- Track each creative's claim source, version, audience, platform, date and measured performance.

## 9. Safety and operating boundaries

- No diagnosis, prescription, dosage changes or treatment substitutions.
- No autonomous purchase of prescription/controlled medicines or unsafe chemicals.
- No unlicensed dropshipping or attempts to bypass pharmacy regulation.
- Human approval before orders, payment, subscriptions, health-record sharing or external publication.
- Use only user-authorised connected data. Prefer local processing and minimal retention.
- Clearly label inferred, user-entered, lab-measured and third-party data.
- Support export, correction and deletion of personal data.
- If the user reports acute or dangerous symptoms, direct them to appropriate urgent medical services rather than trying to solve the issue with supplements or hydration powder.

## 10. Initial build sequence

1. Read-only inventory and user-entered routine tracker.
2. Product catalogue and trusted supplier/source records.
3. Low-stock forecasts and draft restock lists.
4. Water-filter compatibility and local lab-report evidence.
5. Medication/supplement reminders with user-approved schedules.
6. Retailer/parcel-locker discovery and draft checkout.
7. Human-approved order execution and receipt reconciliation.
8. Video creative generation based only on reviewed product facts and permitted claims.

Use this file as product context only. Implementation must reuse the existing AgentOS Library, job/state and action-authority owners rather than creating duplicate databases or executors.
