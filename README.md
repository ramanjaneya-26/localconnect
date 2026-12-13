# LocalConnect (ಸ್ಥಳೀಯ ಸಂಪರ್ಕ)

> **Complete Location-Based Android Application**  
> Initial Target Market: **Bengaluru, Karnataka, India**

---

## 📱 What is LocalConnect? (ಸರಳ ಪರಿಚಯ)

**LocalConnect** is a hyperlocal Android platform that directly connects 4 key community groups:
1. **Workers (ದೈನಂದಿನ ಕಾರ್ಮಿಕರು)**: Looking for temporary and daily-wage work (construction, loading, catering, cleaning).
2. **Employers (ಉದ್ಯೋಗದಾತರು)**: Contractors, businesses, and individuals needing workers with automatic requirement counters.
3. **Customers (ಗ್ರಾಹಕರು)**: Households and residents looking for trusted local services (plumbing, electrical, painting, house cleaning).
4. **Service Providers (ಸೇವಾ ಒದಗಿಸುವವರು)**: Skilled technicians and professionals offering home and repair services.

---

## 🌟 Key Features Implemented

### 1. Kannada-First Multilingual Interface (ಬಹುಭಾಷಾ ಬೆಂಬಲ)
- **Kannada (ಕನ್ನಡ - Primary)**: Designed for digital literacy with large buttons, high contrast, and clear icons.
- **English**, **Telugu (తెలుగు)**, **Hindi (हिन्दी)**, **Tamil (தமிழ்)**.
- Welcome Screen with language selection (*"ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ"*) saved persistently across sessions.

### 2. Common Registration for Everyone (ಸಾಮಾನ್ಯ ನೋಂದಣಿ)
- All 4 roles complete the **same** basic onboarding first:
  - Full name
  - Mobile number with OTP verification
  - Profile photograph
  - Device GPS permission detection (Bengaluru neighborhoods)
- After common registration, users select their primary role without re-entering common details.

### 3. Multi-Role on One Account (ಒಂದೇ ಖಾತೆಯಲ್ಲಿ ಅನೇಕ ಪಾತ್ರಗಳು)
- Users can switch or unlock additional roles (e.g., be a **Worker** on weekdays and a **Customer** on weekends) on the **same account** without creating duplicate accounts.

### 4. 20 km GPS-Based Location Matching (ಸ್ಥಳೀಯ ಹೊಂದಾಣಿಕೆ)
- Built-in **Haversine formula** calculates real geographic distances from Bengaluru coordinates.
- Automatically identifies opportunities within a **strict 20 km radius**.
- Recommendation ranking prioritises:
  1. Distance from workplace / service site
  2. Number of successfully completed jobs
  3. Reliability rating (★ 1 to 5)
  4. Cancellation penalties (heavy penalty for last-minute cancellations)
  5. Live availability status (`AVAILABLE` vs `BUSY`)

### 5. OTP-Based Physical Meeting Verification (ಭೌತಿಕ ಭೇಟಿ ದೃಢೀಕರಣ)
> **CRITICAL RULE**: Verification happens **WHEN BOTH PEOPLE PHYSICALLY MEET AT THE SITE BEFORE WORK STARTS** (not for completion).
- **Worker & Employer**: Worker receives a secret single-use 4-digit OTP. At the workplace, worker tells the employer the OTP verbally. Employer enters the OTP in LocalConnect -> Backend verifies -> Status transitions to **`VERIFIED - WORK STARTED`**.
- **Customer & Service Provider**: Provider receives a 4-digit OTP. At the service location, provider shares the OTP with the customer. Customer enters it -> Backend verifies -> Status transitions to **`VERIFIED - SERVICE STARTED`**.
- **Security**: Single-use, 30-minute expiry, max 3 incorrect attempts lockout, prevents duplicate verification.
- **Separate Completion Process**: Work completion is confirmed independently after work finishes.

### 6. Automatic Worker Requirement Management (ಕಾರ್ಮಿಕರ ಎಣಿಕೆ ನಿಯಂತ್ರಣ)
- In employer postings:
  $$\text{Remaining Workers} = \text{Required Workers} - \text{Confirmed Workers}$$
- Example: Required 10 $\rightarrow$ Confirmed 2 $\rightarrow$ Remaining 8.
- Strictly blocks employers from confirming more workers than required.

### 7. Indian Payment Gateway Infrastructure (Razorpay Integration)
- End-to-end backend payment processing with Razorpay SDK and secure sandbox fallback.
- Server-side HMAC-SHA256 signature verification.
- **Configurable platform fees**: Configurable via Admin (default 5% platform commission, ₹49 posting fee, ₹199 monthly worker premium).
- Instant receipts, transaction history, and wallet credit.

### 8. In-App Chat, Trust & Administration
- In-app messaging for confirmed participants with protected phone numbers.
- Genuine transaction-verified reviews and ratings.
- Full Admin Control Panel to monitor users, view disputes, toggle account suspension, and configure fees.

---

## 📂 Project Architecture

```
localconnect/
├── backend/                  # Node.js + Express REST API & Database
│   ├── data/                 # Persistent JSON database (localconnect_db.json)
│   ├── services/
│   │   ├── geoService.js     # Haversine formula & 20 km ranking algorithm
│   │   ├── otpService.js     # Physical meeting OTP engine (single-use, 30-min expiry)
│   │   ├── paymentService.js # Razorpay payment gateway integration & fee engine
│   │   └── workerCountService.js # Worker requirement arithmetic & quota protection
│   ├── db.js                 # Database manager with Bengaluru seed data
│   ├── server.js             # Express REST API on port 5000
│   └── package.json
│
├── frontend/                 # Android Mobile Web Application (Vite + React + Tailwind)
│   ├── src/
│   │   ├── components/       # AndroidDeviceFrame, AppHeader, AndroidBottomNav, MeetingOtpModal, PaymentModal
│   │   ├── context/          # LanguageContext (5 languages), AuthContext (multi-role & GPS)
│   │   ├── i18n/             # Translations dictionary (kn, en, te, hi, ta)
│   │   ├── screens/          # Role screens (Worker, Employer, Customer, Provider, Admin, Chat, Activity)
│   │   ├── services/api.js   # Client API connected to backend
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
│
├── android/                  # Native Android Studio / Gradle Project
│   ├── app/src/main/
│   │   ├── AndroidManifest.xml # Full native Android manifest with GPS, Camera & Storage permissions
│   │   ├── java/com/localconnect/app/MainActivity.java # Native WebView & permission bridge
│   │   └── res/values/strings.xml (and values-kn, values-te, values-hi, values-ta)
│   └── build.gradle          # Gradle 8 with Razorpay Android SDK & Play Services Location
│
├── start.js                  # One-command dual-server launcher
├── test-system.js            # 18-point automated test verification suite
└── run_localconnect.bat      # Windows double-click runner
```

---

## 🚀 How to Run LocalConnect

### Step 1: Start Services
Double-click `run_localconnect.bat` or run:
```powershell
node start.js
```

This starts:
- **Backend API**: `http://localhost:5000/api`
- **Android Mobile App**: `http://localhost:3000/`

### Step 2: Open in Your Browser
Open [http://localhost:3000/](http://localhost:3000/) in any modern web browser.
- By default, it displays in an **Android Phone Frame** (with status bar, punch-hole camera, and Android navigation keys).
- Click **"Fullscreen Mode"** in the top bar to toggle standard responsive view.

### Step 3: Run the Automated Verification Suite
To verify that all 18 backend business logic points are working:
```powershell
node test-system.js
```
Result: **18 of 18 tests passed (100% success)**.

---

## 👥 Pre-Configured Demo Personas (One-Click Testing)
Click the **"ಪಾತ್ರ" (Switch Persona)** button in the top app bar to instantly test as:
1. **Manjunath Gowda (Worker)** – Koramangala 4th Block
2. **Rajesh Kumar (Employer)** – Indiranagar 100ft Road
3. **Priya Sharma (Customer)** – HSR Layout Sector 2
4. **Suresh Babu (Service Provider)** – Jayanagar 4th Block
5. **Administrator (Admin)** – MG Road, Bengaluru

