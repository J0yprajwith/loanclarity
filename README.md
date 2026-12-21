# LoanClarity

**See what your education loan will really cost — before you sign.**

🔗 Live: https://loanclarity-orcin.vercel.app

Problem (Razorpay *Fix My Itch*, Career): *Why do STEM students face education loan anxiety from unclear costs?*
Students in India sign education loans without seeing how much interest piles up during the course, what fees and GST add up to,
which government subsidies they qualify for, or what the EMI means against a first salary. LoanClarity shows every rupee.

## Features
- **Disbursal schedule** — all at once, yearly, per semester, or your own year-by-year amounts
- **Moratorium interest** — simple, quarterly or monthly compounding, or paying it while studying
- **Subsidy eligibility check** — PM-Vidyalaxmi (3%) and PM-USP CSIS (100%), with the ₹10 lakh cap
- **All charges** — processing fee + 18% GST, other one-time charges, insurance (paid upfront or financed)
- **Floating rates** — model a rate change (bank changes EMI or tenure) and a ±1/+2% stress test
- **Prepayment** — extra monthly payments; charges only on fixed-rate loans (RBI bars them on floating-rate loans to individuals from 1 Jan 2026)
- **True yearly cost** — effective annual rate (IRR) including every fee, so offers compare fairly
- **Tax** — year-by-year Section 129 (was 80E) saving under the old regime, student or parent as borrower, including years lost when interest is paid before there's income
- **Bank check** — enter the EMI on your sanction letter to confirm the inputs match your loan
- Year-by-year schedule, balance chart, lender comparison
- 100% client-side: no data leaves the browser

## Stack
React 19 · TypeScript · Vite · Tailwind CSS v4 · hand-drawn SVG chart · Vercel

## Run locally
```bash
npm install
npm run dev     # http://localhost:5173
npm test        # 26 calculation tests (Node 22+)
npm run build
```

## Project layout
```
src/calc.ts         pure calculation engine (no UI) — loan, IRR, tax
src/App.tsx         UI
tests/calc.test.ts  unit tests for every rule in calc.ts
```

## Limits
Banks compute interest daily, so expect rupee-level rounding differences. Future rate moves and subsidy approval can't be known
in advance; the app shows scenarios instead. Estimates only — not financial or tax advice.
