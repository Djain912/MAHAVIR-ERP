# 🎨 Transaction System - Visual Guide

## 🖼️ UI Components Overview

### 1. Draft Mode Badge
```
┌────────────────────────────────────────┐
│ Load: DL-2025-001                      │
│ ┌────────────────────────┐            │
│ │ [●] DRAFT MODE         │ ← Pulsing  │
│ └────────────────────────┘    orange  │
│      Amber background         dot     │
└────────────────────────────────────────┘
```

**Location:** Header of load builder, next to load number
**Color:** Amber (#FFF8E1 background, #F59E0B text)
**Animation:** Pulsing orange dot
**Condition:** Shows when `currentDriverLoad.isDraft === true`

---

### 2. Warning Banner
```
┌────────────────────────────────────────────────────────┐
│  ⚠️  No database changes yet. Finalize to commit or   │
│      Cancel to rollback.                               │
└────────────────────────────────────────────────────────┘
```

**Location:** Below draft badge, above action buttons
**Color:** Amber (#FEF3C7 background, #D97706 text)
**Icon:** Warning triangle
**Purpose:** Remind user that changes are not saved yet

---

### 3. Cancel Draft Button
```
┌────────────────────┐
│  ✕ Cancel Draft    │  ← Red border, white background
└────────────────────┘
     Hover: Red bg
```

**Styling:**
- Border: 2px solid #FCA5A5
- Background: White → Red on hover
- Text: Red (#DC2626)
- Position: Left side of button group
- Visibility: Only when `isDraft === true`

---

### 4. Finalize Load Button
```
┌────────────────────┐
│  ✓ Finalize Load   │  ← Green with shadow
└────────────────────┘
     Enhanced styling
```

**Styling:**
- Background: Green (#059669)
- Shadow: `shadow-lg shadow-emerald-200`
- Text: White
- Icon: Checkmark
- Position: Right side of button group

---

### 5. Confirmation Modal

```
╔════════════════════════════════════════════════╗
║  ⚠️ Cancel Draft Load?                         ║
╠════════════════════════════════════════════════╣
║                                                ║
║  ┌─────────────────────────────────────────┐  ║
║  │ This will ROLLBACK all changes:         │  ║
║  │ • Picklist assignment will be removed   │  ║
║  │ • Manual products will be deleted       │  ║
║  │ • Counter sale assignments cleared      │  ║
║  │ • No stock will be deducted             │  ║
║  │ • Driver load completely deleted        │  ║
║  └─────────────────────────────────────────┘  ║
║          Red background, darker text          ║
║                                                ║
║  ┌─────────────────────────────────────────┐  ║
║  │ ⚡ ACID Transaction Guarantee:          │  ║
║  │ All database changes will be rolled     │  ║
║  │ back atomically. This load is still in  │  ║
║  │ DRAFT mode, so no data committed yet.   │  ║
║  └─────────────────────────────────────────┘  ║
║          Amber background                     ║
║                                                ║
║  ┌──────────────┐       ┌──────────────────┐ ║
║  │ Keep Building│       │ Yes, Cancel &    │ ║
║  │              │       │ Rollback         │ ║
║  └──────────────┘       └──────────────────┘ ║
║    Gray button            Red button         ║
╚════════════════════════════════════════════════╝
```

**Features:**
- **Red section**: Lists all changes that will be undone
- **Amber section**: ACID guarantee explanation
- **Two buttons**: 
  - "Keep Building" (gray) - dismisses modal
  - "Yes, Cancel & Rollback" (red) - executes rollback

**Loading State:**
When cancelling:
```
┌──────────────────────────┐
│ [spinner] Rolling Back...│
└──────────────────────────┘
```

---

## 🎬 User Journey Flows

### Flow 1: Create and Finalize
```
┌────────────────────────────────────────────────────────┐
│ STEP 1: Extract Picklist                               │
├────────────────────────────────────────────────────────┤
│ [Select picklist] → [Select driver] → [Assign]        │
│                                                        │
│ Result: Draft load created                            │
│         ┌────────────────────┐                        │
│         │ [●] DRAFT MODE     │                        │
│         └────────────────────┘                        │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ STEP 2: Add Products (Optional)                       │
├────────────────────────────────────────────────────────┤
│ [Search party] → [Search product] → [Add]             │
│                                                        │
│ Products appear in table                              │
│ Warning banner still visible                          │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ STEP 3: Assign Counter Sales (Optional)               │
├────────────────────────────────────────────────────────┤
│ [Select orders] → [Assign Selected]                   │
│                                                        │
│ Orders appear in load                                 │
│ Badge still shows DRAFT MODE                          │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ STEP 4: Finalize                                       │
├────────────────────────────────────────────────────────┤
│ [✓ Finalize Load] clicked                             │
│                                                        │
│ → Stock deducted                                      │
│ → Picklist assigned                                   │
│ → Counter sales assigned                              │
│ → Status: Draft → Assigned                            │
│                                                        │
│ ✅ Success message shown                              │
│ Page redirects/resets                                 │
└────────────────────────────────────────────────────────┘
```

### Flow 2: Create and Cancel
```
┌────────────────────────────────────────────────────────┐
│ STEP 1-3: Same as above                               │
│ Build the load...                                     │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ STEP 4: Cancel Draft                                   │
├────────────────────────────────────────────────────────┤
│ [✕ Cancel Draft] clicked                              │
│                                                        │
│ ╔════════════════════════════════════╗               │
│ ║ ⚠️ Cancel Draft Load?              ║               │
│ ║                                    ║               │
│ ║ This will ROLLBACK all changes:    ║               │
│ ║ • Picklist assignment removed      ║               │
│ ║ • Manual products deleted          ║               │
│ ║ • Counter sales cleared            ║               │
│ ║                                    ║               │
│ ║ [Keep Building] [Yes, Cancel]      ║               │
│ ╚════════════════════════════════════╝               │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ STEP 5: Confirm Rollback                              │
├────────────────────────────────────────────────────────┤
│ [Yes, Cancel & Rollback] clicked                      │
│                                                        │
│ → Load document deleted                               │
│ → Counter sales released                              │
│ → Picklist unassigned                                 │
│ → Stock unchanged (never deducted)                    │
│                                                        │
│ ✅ Success: "Draft Load Cancelled!"                   │
│ Page resets to picklist selection                     │
└────────────────────────────────────────────────────────┘
```

### Flow 3: Accidental Navigation
```
┌────────────────────────────────────────────────────────┐
│ USER: Building draft load...                          │
│                                                        │
│ [●] DRAFT MODE active                                 │
│                                                        │
│ USER: Accidentally tries to close tab                 │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ BROWSER: Shows warning dialog                         │
├────────────────────────────────────────────────────────┤
│                                                        │
│   You have an unsaved DRAFT load.                     │
│   Changes will be lost unless finalized!              │
│                                                        │
│   [Leave]  [Stay]                                     │
│                                                        │
└────────────────────────────────────────────────────────┘

If [Stay]: Continue building
If [Leave]: Draft preserved in localStorage, can restore
```

---

## 🎨 Color Palette

### Draft Indicators
- **Amber Light**: `#FFF8E1` (badge background)
- **Amber**: `#F59E0B` (badge text)
- **Amber Dark**: `#D97706` (warning text)
- **Orange**: `#F97316` (pulsing dot)

### Action Buttons
- **Red**: `#DC2626` (cancel button)
- **Red Light**: `#FCA5A5` (cancel border)
- **Red Hover**: `#B91C1C`
- **Green**: `#059669` (finalize button)
- **Green Hover**: `#047857`

### Modal
- **Red BG**: `#FEE2E2` (rollback warning section)
- **Red Text**: `#991B1B`
- **Amber BG**: `#FEF3C7` (ACID guarantee section)
- **Amber Text**: `#78350F`

---

## 📱 Responsive Behavior

### Desktop (>1024px)
```
┌──────────────────────────────────────────────────────┐
│ Load: DL-2025-001  [●] DRAFT MODE                   │
│ Driver: Sanjay                                       │
│                                                      │
│ ⚠️ No database changes yet...                       │
│                                                      │
│               [✕ Cancel Draft] [✓ Finalize Load]    │
└──────────────────────────────────────────────────────┘
```

### Tablet (768px-1024px)
```
┌──────────────────────────────────────┐
│ Load: DL-2025-001                    │
│ [●] DRAFT MODE                       │
│                                      │
│ ⚠️ No database changes yet...       │
│                                      │
│ [✕ Cancel Draft]                    │
│ [✓ Finalize Load]                   │
└──────────────────────────────────────┘
```

### Mobile (<768px)
```
┌─────────────────────────┐
│ DL-2025-001             │
│ [●] DRAFT               │
│                         │
│ ⚠️ Not saved yet        │
│                         │
│ [Cancel] [Finalize]     │
└─────────────────────────┘
```

---

## ⚡ Animations

### 1. Pulsing Dot
```css
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
```

**Applied to:** Orange dot in DRAFT MODE badge
**Duration:** 2 seconds
**Effect:** Fades between full and half opacity

### 2. Button Hover
```css
transition: all 0.3s ease-in-out;
```

**Applied to:** All buttons
**Effect:** Smooth color and shadow transitions

### 3. Modal Fade In
```css
/* Modal backdrop */
opacity: 0 → 1
transition: opacity 0.2s

/* Modal content */
scale: 0.95 → 1
transition: transform 0.2s
```

---

## 🎯 Visual States Summary

| State | Badge | Warning | Cancel Btn | Finalize Btn |
|-------|-------|---------|------------|--------------|
| **Draft** | Amber pulsing | Visible | Visible (Red) | Visible (Green) |
| **Finalized** | Green/Hidden | Hidden | Hidden | Hidden/Disabled |
| **Cancelling** | Amber | Visible | Loading... | Disabled |
| **Finalizing** | Amber | Visible | Disabled | Loading... |

---

## 📸 Screenshot Checklist

When testing, verify these UI elements:

- [ ] Amber badge with "DRAFT MODE" text
- [ ] Pulsing orange dot animation
- [ ] Warning banner below badge
- [ ] Red "Cancel Draft" button with border
- [ ] Green "Finalize Load" button with shadow
- [ ] Modal appears when clicking Cancel
- [ ] Red rollback section in modal
- [ ] Amber ACID guarantee section in modal
- [ ] Loading spinner during cancel operation
- [ ] Success message after cancel
- [ ] Page resets to picklist selection
- [ ] Counter sales become available again

---

*This visual guide complements the technical documentation in TRANSACTION_ROLLBACK_SYSTEM.md*
