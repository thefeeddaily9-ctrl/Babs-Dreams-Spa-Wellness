# AURA Spa & Wellness — Backup & Recovery Plan

**Current Status:** **NOT CONFIGURED** (automated exports and PITR require Firebase Blaze billing and Google Cloud IAM configuration outside this sandbox).

---

## 1. Recovery Objectives (Recommended Targets)

- **Firestore RPO (Recovery Point Objective):** 1 hour (with PITR) / 24 hours (with scheduled daily export).
- **Firestore RTO (Recovery Time Objective):** < 2 hours for collection-level restore into a staging database before cutover.
- **Storage RPO/RTO:** Enable Cloud Storage **Object Versioning** and **Soft Delete** (7–30 day retention) for `services/`, `wellness-gallery/`, `website-content/`, and `documents/`.

---

## 2. Recommended Setup Commands (Run by Owner on Blaze)

Set variables first:
```bash
PROJECT_ID="starlit-seeker-bhl8x"
DB_ID="ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99"
BACKUP_BUCKET="gs://starlit-seeker-bhl8x-backups"
```

### Enable Point-in-Time Recovery (PITR) on the named Firestore DB
```bash
gcloud firestore databases update \
  --database="$DB_ID" \
  --project="$PROJECT_ID" \
  --enable-pitr
```

### Create a dedicated private backup bucket with retention
```bash
gcloud storage buckets create "$BACKUP_BUCKET" \
  --project="$PROJECT_ID" \
  --location="europe-west3" \
  --uniform-bucket-level-access
```

### Run an on-demand Firestore export
```bash
gcloud firestore export "$BACKUP_BUCKET/$(date -u +%Y-%m-%dT%H%M)" \
  --database="$DB_ID" \
  --project="$PROJECT_ID"
```

### Enable Object Versioning & Soft Delete on media bucket
```bash
gcloud storage buckets update gs://starlit-seeker-bhl8x.firebasestorage.app \
  --versioning \
  --soft-delete-duration=14d
```

---

## 3. Restore Drill Checklist (Quarterly)

1. Export a snapshot from the backup bucket into a **separate staging database** — never overwrite production directly.
2. Verify document counts for critical collections: `users`, `staff`, `services`, `resources`, `bookings`, `payments`, `auditLogs`, `businessSettings`, `websiteContent`.
3. Verify `businessSettings/main` retains `currency: "ETB"` and `timezone: "Africa/Addis_Ababa"`.
4. Confirm security rules match the restored schema before switching traffic.
5. Record the drill timestamp and result in an internal ops log.

## 4. Sensitive Data Handling During Backups

- Restrict backup bucket IAM to project Owner / Backup Admin only (never public).
- Never download production customer PII (`users/`, `documents/`) to developer laptops.
- Align deletion retention with Ethiopian business record-keeping requirements for financial records (`payments`, `refunds`, `auditLogs`).
