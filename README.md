# AutoApply — Job Application Autofiller

A Chrome extension that auto-fills job applications on Lever, Greenhouse, Workday, and 10+ ATS platforms from a single profile JSON. Stop re-typing your name and email on every application.

---

## What it does

You fill out `profile.json` once with your name, contact info, work history, and links. From then on, clicking the extension on any supported job application page fills every field automatically — first name, last name, email, phone, location, LinkedIn, GitHub, work authorization, and more.

**Supported platforms:**
- Lever
- Greenhouse
- Workday
- SmartRecruiters
- iCIMS
- Taleo
- BambooHR
- Jazz
- Ashby HQ
- SAP SuccessFactors
- Recruitee
- Jobvite
- Breezy HR

Plus a universal fallback that handles generic HTML input fields across any site.

---

## How it works

```
profile.json (your data)
    │
    ▼
content.js      ← runs on every page, detects which ATS is loaded
    │
    ├── lever.js        ← Lever-specific field selectors
    ├── greenhouse.js   ← Greenhouse-specific field selectors
    ├── workday.js      ← Workday-specific field selectors
    └── universal.js    ← catches everything else
```

Each ATS module knows exactly which CSS selectors to target for that platform's form fields. The universal module uses heuristics (field name, label text, placeholder) to handle unsupported sites.

---

## Setup

### 1. Clone the repo

```bash
git clone https://github.com/Prabhuteja799/autofill.git
```

### 2. Edit your profile

Open `profile.json` and fill in your details:

```json
{
  "firstName": "Your",
  "lastName": "Name",
  "email": "you@example.com",
  "phone": "5551234567",
  "city": "Miami",
  "state": "FL",
  "linkedin": "https://linkedin.com/in/yourprofile",
  "github": "https://github.com/yourusername"
}
```

### 3. Load the extension in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the cloned `autofill/` folder

### 4. Use it

Navigate to any job application page → click the extension icon → fields fill automatically.

---

## Tech stack

| Component | Tech |
|---|---|
| Extension | Chrome Manifest V3 |
| Runtime | Vanilla JavaScript (no dependencies) |
| Storage | `chrome.storage` for profile persistence |
| Compatibility | Chrome 88+, Edge (Chromium) |

---

## File structure

```
autofill/
├── manifest.json       ← Chrome extension config (Manifest V3)
├── profile.json        ← Your personal data (not committed)
├── background.js       ← Service worker
├── content.js          ← Page detection and ATS routing
├── universal.js        ← Fallback filler for generic forms
├── lever.js            ← Lever-specific filler
├── greenhouse.js       ← Greenhouse-specific filler
├── workday.js          ← Workday-specific filler
└── autofill.js         ← Shared utility functions
```

---

## Future improvements

- Popup UI for toggling fields before fill
- Multiple profile support (personal vs. professional)
- Detection and skipping of already-filled fields
- Support for Indeed, LinkedIn Easy Apply
