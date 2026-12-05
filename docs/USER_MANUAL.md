# SPENT User Manual & Receipt Scanning Guide

> **Back to [README](../README.md)** • Applies to **SPENT `v1.0.6`+** (Android, iOS, and Web)

---

## Table of Contents

1. [Getting Started & App Setup](#1-getting-started--app-setup)
2. [How to Use the Receipt & Utility Bill Scanner](#2-how-to-use-the-receipt--utility-bill-scanner)
   - [How the Free Online + Offline OCR Works](#21-how-the-free-online--offline-ocr-works)
   - [Opening the Scanner](#22-opening-the-scanner)
   - [Optional Setup: Free Online OCR.space Key](#23-optional-setup-free-online-ocrspace-key-25000-free-scansmo)
   - [Scanning a Receipt or Utility Bill Step-by-Step](#24-scanning-a-receipt-or-utility-bill-step-by-step)
   - [Framing Modes: Long / Supermarket vs. Standard](#25-framing-modes-long--supermarket-vs-standard)
   - [Reviewing Totals, Items & Raw OCR Text](#26-reviewing-totals-items--raw-ocr-text)
   - [Photo Tips for Maximum Scan Accuracy](#27-photo-tips-for-maximum-scan-accuracy)
   - [Supported Receipts & Utility Bills](#28-supported-receipts--utility-bills)
   - [Scanner Troubleshooting FAQ](#29-scanner-troubleshooting-faq)
3. [Managing Daily Finances](#3-managing-daily-finances)
   - [Dashboard](#31-dashboard)
   - [Transactions](#32-transactions)
   - [Budgets & Savings Goals](#33-budgets--savings-goals)
   - [Visual Analytics & Privacy](#34-visual-analytics--privacy)
   - [Data Export, Backup & Restore](#35-data-export-backup--restore)

---

## 1. Getting Started & App Setup

1. **Install the App:** Download `SPENT-v1.0.6.apk` from [GitHub Releases](https://github.com/Lance0519/spent_app/releases/latest) and install it on your Android phone (or open the Web build).
2. **Check Your Accounts:** Go to the **Account** tab → **Wallets & Core Assets** to review default accounts (`Cash`, `Main Bank`, `GCash`, `SPayLater`) or add your own bank, e-wallet, or credit accounts.
3. **Personalize Settings:** In **Account → Appearance & Accent**, choose your **Currency** (`PHP ₱`, `USD $`, `EUR €`, `GBP £`, `JPY ¥`, `CAD`, `AUD`, `SGD`), toggle Dark/Light theme, or pick an accent color (`Emerald`, `Electric Indigo`, `Amber`, `Cyan`, `Rose`).
4. **Optional Biometric Lock:** Enable **Biometrics** in **Account → Security & Notifications** so SPENT locks automatically behind Fingerprint/Face ID or device passcode.

---

## 2. How to Use the Receipt & Utility Bill Scanner

SPENT converts paper receipts and utility bills directly into categorized transactions with itemized line breakdowns stored inside your local database.

### 2.1 How the Free Online + Offline OCR Works

SPENT is **100% free** — it never uses paid AI APIs and keeps working even with airplane mode turned on:

```mermaid
flowchart TD
    Start["Capture Photo or Pick from Gallery"] --> Check{"Online Mode On<br/>& Free OCR.space Key Saved?"}
    Check -- "Yes (Internet Available)" --> T1["Tier 1: Free OCR.space Engine 2<br/>Table-aware cloud OCR"]
    T1 -- "Network Error / Timeout" --> T2
    Check -- "No / Offline Only" --> T2{"Platform"}
    T2 -- "Android / iOS" --> ML["Tier 2: On-Device Google ML Kit<br/>Instant offline recognition"]
    T2 -- "Web Browser" --> Web["Tier 3: Bradley-Roth Adaptive Thresholding<br/>+ Tall Strip Tiling + Tesseract PSM 4"]
    T1 --> Parse["CORD v2 + SROIE ML Classifier & Parser"]
    ML --> Parse
    Web --> Parse
    Parse --> Filter["Strip TIN / Cashier / Payment / Footer Noise<br/>& Preserve Receipt Grand Total"]
    Filter --> Sheet["Review Itemized Breakdown Sheet"]
```

| Engine Mode | Speed & Accuracy | Internet Required? | Cost |
| :--- | :--- | :--- | :--- |
| **`Free Online OCR.space + Offline`** | Highest table accuracy on skewed, dense, or multi-column supermarket receipts | Optional (falls back to offline if disconnected) | **$0** (25,000 free scans/mo with free API key) |
| **`100% Free Offline OCR` (Mobile ML Kit)** | Fast on-device scanning with zero network uploads | No (100% offline) | **$0** (unlimited) |
| **`Local Web OCR` (Adaptive Web OCR)** | Adaptive contrast preprocessing + vertical strip tiling for Web browsers | No (runs locally in browser) | **$0** (unlimited) |

---

### 2.2 Opening the Scanner

You can launch the receipt scanner from **three places**:
- **Dashboard:** Tap the **`Scan`** pill button in the top-right corner of the balance header.
- **Transactions Tab:** Tap the **`Scan`** button next to the page title.
- **Add Transaction Sheet:** Tap the floating **`+`** button, then tap **`Scan`** at the top-right of the transaction form.

---

### 2.3 Optional Setup: Free Online OCR.space Key (25,000 Free Scans/mo)

> [!TIP]
> SPENT works offline out of the box without any key. Adding a free OCR.space key is optional and improves table alignment on crowded grocery receipts and utility bills when you are online.

1. Request a free API key at [`ocr.space/ocrapi`](https://ocr.space/ocrapi) *(25,000 requests/month free, no credit card required)*.
2. Enter the key in either of these screens inside SPENT:
   - **Inside the Scanner:** Tap the **gear icon (`Scanner Settings`)** → select **`Online + Offline Fallback`** → paste your key into **`Paste free OCR.space API key (optional)`** → tap **`Save Key`**.
   - **From Settings:** Open **Account → Free Online Receipt OCR Key** → paste your key → tap **`Save Key`**.
3. The status badge at the top of the scanner switches from **`100% Free Offline OCR`** to **`Free Online OCR.space + Offline`**.
4. You can switch between **`Online + Offline Fallback`** and **`Offline Only`** at any time inside **Scanner Settings** (`Safe` privacy note: your key is stored locally on your device and is automatically **stripped** from JSON backups).

---

### 2.4 Scanning a Receipt or Utility Bill Step-by-Step

1. **Choose Input Source:**
   - **Gallery / Screenshot (`Upload Receipt / Bill Image`):** Best for e-receipts, PDF-to-image bills, GCash/banking confirmations, or photos already taken with your main camera app.
   - **Live Camera (`Capture receipt photo`):** On mobile, grant Camera permission when asked, toggle the **Flashlight** icon if indoors, frame the receipt, and tap the **shutter circle**. *(On Web, the upload-first screen is shown by default; click **Open Live Camera** if needed.)*
   - **Built-In Samples (`Sample Receipts`):** Tap **`Sample`** to test **`Long Grocery`**, **`Meralco Bill`**, or **`Cafe`** immediately without needing a paper receipt.
2. **Automatic Noise Filtering & Total Detection:**
   - During **`Scanning Receipt`**, SPENT extracts lines, repairs common thermal printer digit typos (such as `,` instead of `.` or `O`/`S` misread for `0`/`5`), ignores non-payable numbers (`Total Items`, `VAT-REG TIN`, `MIN#`, `SN#`, `Cashier`, `Cash Tendered`, `Change Due`, store addresses, and thank-you footers), and prioritizes the real **`Grand Total` / `Total Amount Due` / `Please Pay`**.
3. **Merchant & Category Auto-Fill:**
   - SPENT fills the **merchant title**, **date**, and **category** (`Groceries`, `Food`, `Bills & Utilities`, `Transport`, etc.) using learned history from your previous saved transactions or merchant keyword matching.

---

### 2.5 Framing Modes: Long / Supermarket vs. Standard

Inside the live camera view, toggle the pill at the top center:

- **`Long / Supermarket` (Default):** Expands the viewfinder frame vertically (`Frame full receipt (header to total)`) for tall grocery slips and utility statements. On tall images, the Web preprocessor slices the image into overlapping strips so small item text stays readable.
- **`Standard`:** Uses a compact viewfinder frame (`Position receipt inside frame`) ideal for café, convenience store, or restaurant slips.

---

### 2.6 Reviewing Totals, Items & Raw OCR Text

After scanning finishes, the **Transaction Bottom Sheet** opens with both the transaction total and the **`Itemized Breakdown`**:

| Control / Badge | What It Does |
| :--- | :--- |
| **`Total synced with itemized receipt`** | Shown when the sum of parsed line items matches the receipt Grand Total. |
| **`Receipt Grand Total preserved`** | Shown when parsed items differ from the Grand Total (for example, missed VAT/bag fee or an unreadable line). SPENT keeps the receipt's real Grand Total as the transaction amount so your wallet balance stays accurate! |
| **`Edit Total` / `Hide Keypad`** | Opens the built-in calculator keypad (`1`–`9`, `+`, `-`, `=`, `C`, `del`) right under the breakdown so you can adjust the total directly. |
| **`Add Item` / Edit / Trash** | Add any missing line item manually or fix an item's description/price. |
| **`Add Adjustment` + `Diff` Badge** | One-tap button that creates a balancing adjustment line matching the remaining difference between your items sum and the receipt Grand Total. |
| **`Use Items Sum`** | Replaces the transaction total with the exact sum of your edited breakdown items. |
| **`View Raw OCR Text` / `Hide Raw OCR Text`** | Expands a monospace viewer showing the raw text returned by OCR so you can double-check any misread line. |
| **Source Engine Badge** | Displays which engine processed the scan (`OCR.space (Free)`, `On-Device OCR`, `Local Web OCR`, or `Sample`) alongside how many noise lines were filtered out. |

When everything looks right, select the **Account** (`Cash`, `Main Bank`, `GCash`, etc.), confirm the **Category**, and tap **`Save Transaction`**. Every itemized line is saved in SQLite `split_transactions`, and a formatted summary is stored in the transaction's receipt notes.

---

### 2.7 Photo Tips for Maximum Scan Accuracy

| Do This | Avoid This |
| :--- | :--- |
| Flatten curled thermal paper on a **dark table** (high contrast helps edge/text separation) | Crumpled receipts held in hand with bright clutter behind them |
| Shoot **straight down (90°)** in bright, even indoor lighting (or use the scanner flash) | Harsh diagonal shadows across the middle of prices or skewed 45° angles |
| Keep **both the store header and `Grand Total` / `Amount Due` crisp** inside the frame | Cutting off the right-most decimal digits (`0.00`) or shooting from too far away |
| For **very long receipts (> 40 cm)**, use **`Online + Offline Fallback`** or shoot a crisp photo in your native Camera app and tap **`Upload Receipt / Bill Image`** | Motion blur from tapping the shutter while moving the phone |

---

### 2.8 Supported Receipts & Utility Bills

- **Supermarkets & Retail:** Single-line items (`Fresh Milk 1L 99.50 V`), trailing tax flags (`V`, `NV`, `VAT`, `*`), negative promo/Senior Citizen/PWD discounts, quantity prefixes (`2x Water`), and **2-line multiplier blocks** (`Organic Eggs 12s` + `3 X 15.50 46.50 V`).
- **Meralco Electricity Bills:** Automatically extracts `Generation`, `Transmission`, `System Loss`, `Distribution`, `Government Taxes`, `Universal Charges`, `FIT-All`, `GEA-All`, `Lifeline`, `Other Charges`, `Due Date`, and reconciles them against **`PLEASE PAY`**.
- **Water & Telecom Bills:** Supports `Maynilad`, `Manila Water`, `PLDT`, `Globe`, `Smart`, and `Converge` statements (`Basic Charge`, `Environmental Charge`, `Sewerage Charge`, `Plan Charge`, `VAT`, `Due Date`, and `Total Amount Due`), while stripping meter readings and account numbers.

---

### 2.9 Scanner Troubleshooting FAQ

<details>
<summary><strong>The itemized sum is slightly lower/higher than the receipt Grand Total</strong></summary>

1. SPENT intentionally preserves the **Grand Total** shown on the bottom of your receipt so your account balance stays right.
2. Tap **`View Raw OCR Text`** to check whether one line had a blurry price or discount.
3. Either tap **`Add Item`** / edit the mismatched row, tap **`Add Adjustment`** to balance the `Diff`, or tap **`Use Items Sum`** if the items sum is the number you want to record.

</details>

<details>
<summary><strong>Scan returned "No items or total could be extracted"</strong></summary>

- Check that the photo is in focus, upright, and not heavily shadowed.
- If you were offline with a faded thermal receipt, connect to Wi-Fi and ensure your free **OCR.space** key is saved in **Scanner Settings** for Engine 2 table recovery.

</details>

<details>
<summary><strong>Are my receipt photos or API keys uploaded to external analytics?</strong></summary>

- **In `Offline Only` / Mobile ML Kit / Local Web OCR mode:** Images stay 100% on your device.
- **In `Online + Offline Fallback` mode (with your key):** Images are sent only over HTTPS directly to `api.ocr.space/parse/image` for OCR extraction; images are deleted from temporary capture cache immediately after scanning finishes.
- **Backups:** Exporting JSON automatically removes `ocr_space_api_key` so your backup file never leaks your API key.

</details>

---

## 3. Managing Daily Finances

### 3.1 Dashboard
- **Total Balance Header:** Displays total balance across all accounts, a privacy eye toggle, the current month pill, a **`+saved / net`** cash flow badge, and a 1-tap **`Scan`** button.
- **This Month & Spending Ratio:** Tracks current-month `Income` vs. `Expense` and displays what percentage of monthly income has been spent.
- **Quick Actions:** One-tap shortcuts to **Budget**, **Analytics**, **Reminders**, and **Export**.

### 3.2 Transactions
- Filter instantly by **`All`**, **`Expense`**, **`Income`**, **`Loan`**, or **`Transfer`**, and search by title or category.
- Tap any row to edit its amount, date, category, account, loan due date, or itemized **Receipt Breakdown**.

### 3.3 Budgets & Savings Goals
- **Budgets Tab:** Set monthly category spending limits; the **Monthly Budget Overview** card tracks total spending against combined limits and highlights categories nearing (> 85%) or exceeding (100%+) their cap.
- **Savings Goals Tab:** Track target amounts and tap **`Deposit Funds`** to transfer money cleanly from a source account into your goal (with quick `+100`, `+500`, `+1000`, `+5000` chips).

### 3.4 Visual Analytics & Privacy
- Open **Analytics** from the Dashboard or Account screen to inspect any month's **Donut Expense Breakdown**, **6-Month Cash Flow** bar chart, and **Top 3 Spends**, with an eye toggle to mask amounts in public.

### 3.5 Data Export, Backup & Restore
- Open **Account → Data Vault & Export**:
  - **Export to CSV (Excel):** Spreadsheet-safe export with formula-injection neutralization.
  - **Backup Data (JSON) / Restore Data (JSON):** Full portable backup of accounts, categories, transactions, itemized split receipts, budgets, goals, and reminders. *(API keys are omitted from backups for safety.)*
