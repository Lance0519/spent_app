<div align="center">

<img src="./assets/icon.png" alt="SPENT App Icon" width="88" />

# SPENT — Offline-First Personal Finance & Free Receipt Scanner

**Track expenses, budgets, savings goals, loans, and itemized receipts — completely free, fast on low-RAM Android devices, and private in local SQLite.**

[![Latest Release](https://img.shields.io/badge/release-v1.0.6-10B981?style=for-the-badge&logo=github)](https://github.com/Lance0519/spent_app/releases/latest)
[![Platform](https://img.shields.io/badge/Expo_%7C_React_Native-Android_%E2%80%A2_iOS_%E2%80%A2_Web-6366F1?style=for-the-badge&logo=react)](./app.json)
[![Hybrid OCR](https://img.shields.io/badge/Receipt_OCR-100%25_Free_Online_%2B_Offline-0891B2?style=for-the-badge)](#free-hybrid-receipt--bill-scanner)
[![Storage](https://img.shields.io/badge/Storage-Local_SQLite-F59E0B?style=for-the-badge&logo=sqlite)](./db/database.ts)

[**📖 User Manual & Scanning Guide**](./docs/USER_MANUAL.md) • [**📱 Download Latest APK (`v1.0.6`)**](https://github.com/Lance0519/spent_app/releases/latest) • [**🛠️ Developer Setup**](#developer-quickstart)

</div>

---

## ✨ Key Features

| Module | What You Get |
| :--- | :--- |
| **📊 Dashboard** | Live **Total Balance**, current-month pill, **Net Cash Flow** badge, **Income vs. Expense** cards, lightweight **Monthly Spending Ratio** bar, 1-tap **Scan** shortcut, and recent transactions. |
| **📷 Receipt & Utility Bill Scanner** | **100% free online + offline hybrid OCR** with ML-powered noise filtering (strips BIR TIN, cashier metadata, card slips, and footers), Grand Total preservation, and itemized split breakdowns. |
| **🧾 Transactions** | Fast virtualized `FlashList`, `All / Expense / Income / Loan / Transfer` filters, debounced search, filtered Net summary bar, receipt badges, and loan due-date indicators. |
| **🎯 Planning (Budgets & Goals)** | **Monthly Budget Overview** and **Savings Goals Overview** cards, category spending limits with over-limit/near-limit alerts, and direct goal funding transfers. |
| **📈 Visual Analytics** | Donut category breakdown, 6-month **Income vs. Expense** comparison bar chart, Net Savings card, Top Spends ranking, and privacy balance toggle. |
| **🔒 Privacy & Low-RAM Design** | Local-only SQLite WAL database (`cache_size = -2000`, indexed queries, paginated lists, lazy modals, reduced OCR image memory, and backup redaction of API keys). |

---

## Free Hybrid Receipt & Bill Scanner

SPENT supports both **long supermarket receipts** and **multi-charge utility/telecom bills** without any paid AI subscription:

```mermaid
flowchart LR
    A["Photo or Gallery Upload"] --> B{"Online + OCR.space<br/>Key Configured?"}
    B -- "Yes (Online)" --> C["Tier 1: OCR.space Engine 2<br/>25,000 Free Scans/mo"]
    B -- "No / Offline / Timeout" --> D{"Device Platform"}
    D -- "Android / iOS" --> E["Tier 2: On-Device ML Kit<br/>100% Offline"]
    D -- "Web Browser" --> F["Tier 3: Bradley-Roth +<br/>Tesseract PSM 4 (Offline)"]
    C --> G["ML Line Classifier (CORD v2 + SROIE)<br/>& Grand-Total Parser"]
    E --> G
    F --> G
    G --> H["Clean Itemized Breakdown<br/>Saved to Local SQLite"]
```

### 5-Step Scanning Quickstart

1. Tap **`Scan`** from the **Dashboard** (top-right pill), **Transactions** header, or **`+` Add Transaction** sheet.
2. *(Optional for higher accuracy on complex receipts)* Tap the **Settings** gear (`Scanner Settings`) and paste a free API key from [`ocr.space/ocrapi`](https://ocr.space/ocrapi) (25,000 free scans/month, no credit card). If left empty or offline, SPENT runs **100% Free Offline OCR** automatically.
3. Choose **`Upload Receipt / Bill Image`** from photos or use the camera in **`Long / Supermarket`** or **`Standard`** mode.
4. Wait briefly while SPENT extracts items, repairs thermal OCR number typos (`99.5O` → `99.50`), filters non-item receipt metadata, and preserves the receipt's true **Grand Total**.
5. Inspect items, use **`Edit Total`**, **`Add Adjustment`**, **`Use Items Sum`**, or **`View Raw OCR Text`** if needed, then tap **`Save Transaction`**.

> 👉 **Need detailed photo tips, troubleshooting, and bill examples?** Read the full [**User Manual & Scanning Guide**](./docs/USER_MANUAL.md).

---

## 📱 Download & Install (Android APK)

1. Open the [**GitHub Releases page**](https://github.com/Lance0519/spent_app/releases/latest).
2. Download the versioned Android APK (e.g., `SPENT-v1.0.6.apk`).
3. Open the downloaded `.apk` file on your Android device and allow **"Install unknown apps"** when prompted.

> [!NOTE]
> Every push to a `v*` tag automatically runs TypeScript checks, all unit tests, `expo prebuild --platform android --clean`, Gradle release build, and attaches the APK to a GitHub Release via [`.github/workflows/build-apk.yml`](./.github/workflows/build-apk.yml).

---

## Developer Quickstart

### Prerequisites

- **Node.js 20+** (Node 22+ recommended; CI runs Node 22)
- **npm**
- Android SDK / JDK 17 *(only required for local native Android builds)*

### Commands

```bash
# Install exact dependencies
npm ci

# Start Expo web development server
npm run web

# Start native Expo dev server
npm start

# Build & run locally on Android device/emulator
npm run android

# Run TypeScript type checks
npm run typecheck

# Run unit tests (SQLite mock + dates + receipt parser & ML classifier)
npm test

# Re-train the on-device receipt line classifier from CORD v2 + SROIE
npm run train:scanner
```

---

## 📁 Project Structure

```text
react-native-app/
├── app/                     # Expo Router screens (Dashboard, Transactions, Budgets, Account, Analytics, Reminders)
├── components/              # TransactionBottomSheet, ReceiptCameraScanner, ReceiptBreakdownList
├── context/                 # ThemeContext (dynamic accent palettes & currency) & AuthContext (biometric lock)
├── db/                      # Local SQLite schema, indexes, low-RAM PRAGMAs, and mock fallback
├── services/                # FinanceService, ReceiptScannerService (OCR.space/ML Kit/Web), Preprocessor & Notifications
├── utils/                   # ReceiptParser, ReceiptLineClassifier, ReceiptStitcher, trained model & date helpers
├── scripts/                 # Public dataset trainer (CORD v2 + ICDAR 2019 SROIE)
├── plugins/                 # Expo config plugin (Android backup hardening, keystore signing, low-RAM Gradle flags)
├── docs/                    # User Manual & Receipt Scanning Guide
└── tests/                   # Node built-in test runner suites (`node --import ./tests/loader.mjs --test`)
```
