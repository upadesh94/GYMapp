# Gym Management Platform — Execution Plan

## 1. Executive Summary & Target Outcomes

This execution plan translates the system architecture and requirements into a phased engineering roadmap for a **multi-tenant, cross-platform gym management platform** supporting members, trainers, front-desk staff, and facility administrators across mobile (iOS/Android) and web portals.

### Key Non-Functional & Compliance Targets
- **Availability:** 99.95% uptime SLA with automated daily Point-in-Time Recovery (PITR) database backups.
- **Latency:** `<150ms` p99 for access control check-in verification (`POST /api/v1/access/verify`); `<300ms` p95 for standard API reads.
- **Tenant Isolation:** Strict row-level isolation via `tenant_id` enforced at both API middleware and PostgreSQL Row-Level Security (RLS).
- **Security & Compliance:** PCI-DSS SAQ-A (zero raw card data on servers), TLS 1.3 in transit, AES-256 at rest (KMS-managed keys) with field-level encryption for sensitive PII (emergency contacts, PAR-Q/health waivers), GDPR/CCPA export & erasure, and immutable audit logs.

---

## 2. Recommended Monorepo & Service Layout

Before starting Phase 1, establish a unified repository structure (e.g., Turborepo or Nx for TypeScript-centric stacks, or a structured polyglot monorepo if using Go + Flutter):

```text
GYMApp/
├── apps/
│   ├── api/                 # Modular monolith (NestJS or Go) - REST/OpenAPI 3.1 + GraphQL
│   ├── web-portal/          # Next.js (TypeScript + Tailwind CSS) Admin, Trainer & POS portal
│   └── mobile/              # React Native (TypeScript) or Flutter iOS/Android app
├── packages/
│   ├── contracts/           # OpenAPI 3.1 specs, GraphQL schemas, shared DTOs/types
│   ├── database/            # PostgreSQL 16+ migrations, RLS policies, seed scripts
│   └── observability/       # OpenTelemetry instrumentation, structured logging helpers
├── infra/
│   ├── terraform/           # VPC, EKS/GKE or ECS/Cloud Run, RDS/CloudSQL, ElastiCache, KMS, WAF
│   └── k8s/                 # Helm charts / manifests (if using Kubernetes)
└── .github/workflows/       # CI/CD pipelines (lint, test, security scan, build, deploy)
```

---

## 3. Phased Execution Roadmap

### Phase 0: Foundation, Infrastructure & DevOps
**Goal:** Provision cloud environments, CI/CD, observability, and local development parity.

- **Cloud & Networking (Terraform IaC):**
  - Provision VPC/subnets, CDN + WAF (TLS 1.3 termination, rate-limiting rules), and KMS keys.
  - Provision container runtime (EKS/GKE or managed serverless containers via ECS/Cloud Run).
  - Provision PostgreSQL 16+ (with `postgis` and `pgcrypto` extensions enabled) with automated daily PITR backups.
  - Provision Redis cluster (sessions, distributed locks, rate limiting, Pub/Sub) and job queue backend (BullMQ on Redis or Temporal).
- **CI/CD & Observability:**
  - Set up GitHub Actions for linting, typechecking, unit/integration tests, container builds, and staging deployments.
  - Integrate OpenTelemetry tracing, metrics, and centralized structured logging across services.
- **Exit Criteria:**
  - `staging` environment spins up cleanly from Terraform.
  - Local dev environment (`docker-compose`) runs Postgres 16 + PostGIS + Redis + API skeleton with health checks passing.

---

### Phase 1: Core Multi-Tenant Data Layer, Identity & Access Control
**Goal:** Establish strict multi-tenant isolation, authentication, RBAC, and auditability.

- **Database Schema & RLS (`packages/database`):**
  - Implement core tables: `tenants`, `locations` (with `GEOGRAPHY` `geo_point`), `users` (with `role` enum: `member`, `trainer`, `staff`, `admin`).
  - Enable PostgreSQL Row-Level Security (RLS) on all tenant-scoped tables using session variables (e.g., `app.current_tenant_id`), ensuring queries fail closed if tenant context is missing.
  - Create immutable `audit_logs` table (append-only) for admin overrides, refunds, and manual check-ins.
- **Identity & Access Service:**
  - Implement OAuth 2.0 / OIDC authentication with MFA enforcement for `staff` and `admin` roles.
  - Build `POST /api/v1/auth/login` issuing short-lived JWT access tokens (15m) + rotating refresh tokens (30d) backed by Redis.
  - Build `GET /api/v1/users/me` returning user profile, active membership status, and remaining class credits.
  - Implement API gateway / middleware for JWT validation, tenant resolution, per-tenant rate limiting, and RBAC permission guards.
- **Exit Criteria:**
  - Automated integration tests prove Tenant A cannot read or mutate Tenant B records even with forged parameters.
  - Staff/Admin login enforces MFA; refresh token rotation invalidates reused tokens.

---

### Phase 2: Membership Lifecycle & Recurring Billing
**Goal:** Support membership plans, subscriptions, freezes, and PCI-compliant payment processing.

- **Database Schema:**
  - Implement `membership_plans` (`billing_cycle`: `monthly`, `annual`, `drop_in`, `price_cents`, `class_credits`, `access_rules` JSONB).
  - Implement `subscriptions` (`status`: `active`, `past_due`, `frozen`, `canceled`, `current_period_start/end`, `provider_sub_id`).
  - Implement `transactions` (`amount_cents`, `status`: `succeeded`, `failed`, `refunded`, `gateway_tx_id`).
- **Billing & Payment Integration:**
  - Integrate Stripe Billing / Adyen / Razorpay using client-side tokenization (Stripe Elements / Adyen Drop-in) to maintain PCI-DSS SAQ-A compliance.
  - Build `GET /api/v1/plans` (tenant-scoped active tiers & drop-in packs).
  - Build `POST /api/v1/subscriptions` with mandatory `Idempotency-Key` header handling.
  - Build `POST /api/v1/subscriptions/{id}/freeze` to pause billing and facility access for a specified date range.
  - Implement idempotent webhook consumers for `invoice.paid` and `invoice.payment_failed`.
  - Configure BullMQ / Temporal workflows for automated dunning retries and grace-period transitions (`active` → `past_due` → `canceled`).
- **Exit Criteria:**
  - Duplicate `POST /api/v1/subscriptions` requests with the same `Idempotency-Key` return the original result without double-charging.
  - Simulated payment failure webhooks trigger dunning retries and update subscription status accurately.

---

### Phase 3: Class Scheduling, PT Bookings & Concurrency Control
**Goal:** Enable class schedules, 1:1 trainer bookings, waitlists, and real-time capacity updates without double-bookings.

- **Database Schema:**
  - Implement `class_schedules` (`location_id`, `trainer_id`, `start_time`, `end_time`, `max_capacity`, `waitlist_capacity`, `recurrence_rule`).
  - Implement `bookings` (`status`: `confirmed`, `waitlisted`, `canceled`, `attended`, `no_show`, `UNIQUE(schedule_id, user_id)`).
- **Scheduling & Booking Service:**
  - Build `GET /api/v1/locations/{id}/classes?from=&to=` with real-time available spot counts (plus PostGIS branch proximity queries for multi-branch gyms).
  - Build `POST /api/v1/classes/{id}/bookings`:
    - Acquire Redis distributed lock per `schedule_id` + execute atomic DB transaction to reserve a spot or assign to waitlist.
    - Deduct class credits if applicable to the member's plan.
  - Build `DELETE /api/v1/bookings/{id}`:
    - Enforce tenant cancellation window rules.
    - Automatically promote the top waitlisted member and trigger notification.
  - Publish capacity changes over Redis Pub/Sub for live schedule updates in web and mobile clients.
  - Add iCal feed/event export for booked classes and 1:1 PT sessions.
- **Exit Criteria:**
  - Concurrency stress test (e.g., 100 simultaneous requests for 1 remaining spot) results in exactly 1 `confirmed` booking and zero oversells.
  - Canceling a confirmed booking promotes the #1 waitlisted user atomically.

---

### Phase 4: Contactless Access Control & Offline-First Check-In
**Goal:** Deliver `<150ms` p99 turnstile/kiosk verification with offline resilience and hardware integration.

- **Database Schema:**
  - Implement `check_ins` (`location_id`, `user_id`, `method`: `qr`, `nfc`, `manual`, `status`: `granted`, `denied`, `denial_reason`, `checked_in_at`).
- **Access Control Service:**
  - Build `GET /api/v1/access/pass` generating a rotating 30-second HMAC-signed QR/NFC payload, plus short-lived cryptographic offline tokens cached on mobile devices.
  - Build `POST /api/v1/access/verify`:
    - Validate HMAC signature, token expiry, active subscription status (via Redis cache + DB fallback), and location `access_rules` / `capacity_limit`.
    - Log every attempt to `check_ins` asynchronously or in a fast path to meet `<150ms` p99.
- **Hardware & Wallet Adapters:**
  - Build Webhook/MQTT adapter layer for Kisi, Brivo, Openpath, and local RS-485/Wiegand turnstile controllers.
  - Implement Apple Wallet & Google Wallet pass generation for membership cards.
- **Exit Criteria:**
  - Load tests confirm `POST /api/v1/access/verify` sustains `<150ms` p99 latency under peak morning/evening rush simulation.
  - Mobile app successfully generates and validates offline check-in passes during simulated network loss.

---

### Phase 5: Client Applications (Web Portal & Mobile Apps)
**Goal:** Ship role-based web workflows and cross-platform mobile experiences.

- **Web Admin & Front-Desk Portal (`apps/web-portal` — Next.js + Tailwind CSS):**
  - **Admin Dashboard:** Tenant settings, membership plan builder, multi-branch location management, operational & revenue analytics.
  - **Front-Desk / POS Terminal:** Member lookup, manual check-in override (with audit reason), walk-in drop-in checkout via tokenized card UI.
  - **Schedule Grid:** Drag-and-drop / calendar view for classes, trainer assignments, and attendance marking (`attended` / `no_show`).
- **Mobile Client (`apps/mobile` — React Native or Flutter):**
  - **Member Flow:** Onboarding, plan signup/freeze, class & 1:1 PT discovery/booking, live waitlist status, rotating QR/NFC pass with offline cache, Apple/Google Wallet add-to-wallet.
  - **Trainer Flow:** Daily session roster, attendee check-in/no-show marking, schedule management.
  - **Health Sync:** Opt-in Apple HealthKit and Google Health Connect sync for workout attendance and activity summaries.
- **Exit Criteria:**
  - End-to-end user journeys pass on iOS, Android, and desktop web (signup → subscribe → book class → check in → cancel/refund).

---

### Phase 6: Notifications, Privacy Compliance & Production Hardening
**Goal:** Complete communications, regulatory compliance, and pre-launch verification.

- **Notification & Engagement Service:**
  - Wire FCM & APNs (push notifications for waitlist promotions, class reminders), Twilio (SMS reminders), and SendGrid/SES (invoices, receipts) driven by BullMQ/Temporal queues.
- **Security, Privacy & Compliance:**
  - Implement KMS-backed field-level AES-256 encryption for emergency contacts and health waivers/PAR-Q responses.
  - Build GDPR/CCPA self-service/admin data export (JSON/ZIP) and account erasure/anonymization workflows (preserving immutable financial/audit records as legally required).
  - Complete PCI-DSS SAQ-A checklist verification.
- **Performance, DR & Launch Readiness:**
  - Run k6/Locust load tests verifying `<150ms` p99 check-in and `<300ms` p95 API reads.
  - Execute a PostgreSQL PITR restore drill in staging and validate OpenTelemetry alerts/dashboards.
- **Exit Criteria:**
  - Zero critical/high vulnerabilities in dependency and SAST/DAST scans.
  - All NFRs and compliance workflows verified and signed off for production launch.

---

## 4. Key Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Cross-tenant data leak** | Critical security breach | Mandatory `tenant_id` on all tables, PostgreSQL RLS enabled by default, and automated negative integration tests in CI. |
| **Class overselling under load** | Poor member UX / capacity violations | Per-schedule Redis distributed lock + DB transaction + `UNIQUE(schedule_id, user_id)` constraint. |
| **Turnstile latency spikes (`>150ms`)** | Physical queues at gym entrance | Cache active subscription & access rules in Redis; keep `verify` hot path free of heavy joins; async audit/analytics fan-out. |
| **Duplicate billing / missed webhooks** | Financial discrepancies | Enforce `Idempotency-Key` on billing mutations; store processed `gateway_tx_id` / webhook event IDs; run daily reconciliation job. |
| **Hardware vendor fragmentation** | Delayed gym onboarding | Abstract turnstile vendors behind a clean internal `AccessHardwareAdapter` interface (Webhook/MQTT). |

---

## 5. Verification & Testing Strategy

- **Unit & Contract Tests:** Validate domain logic (freeze date math, cancellation windows, HMAC pass verification) and OpenAPI 3.1 schema compliance.
- **Database & RLS Tests:** Run against a real PostgreSQL 16 + PostGIS container in CI to verify RLS isolation, migrations, and constraint enforcement.
- **Concurrency & Load Tests:** Use `k6` to simulate simultaneous class bookings and bursty turnstile check-ins (`<150ms` p99 / `<300ms` p95).
- **End-to-End (E2E) Tests:** Playwright for Next.js web portal; Detox/Appium or Flutter integration tests for mobile offline pass & booking flows.
