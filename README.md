# LoanClarity

**See what your education loan will really cost — before you sign.**

🔗 Live: https://loanclarity-orcin.vercel.app

Problem: *Why do STEM students face education loan anxiety from unclear costs?*
Students in India sign education loans without seeing how much interest piles up during the course, what fees and GST add up to,
which government subsidies they qualify for, or what the EMI means against a first salary. LoanClarity shows every rupee.

![LoanClarity](public/og.png)

## What it does
- **One sentence in, one answer out.** Amount, rate, course length and repayment period give the total, the EMI and a month-by-month picture of the debt.
- **Ways to pay less.** Realistic changes ranked by rupees saved. Try one, undo it.
- **Matches real loans.** Release schedule, simple or compounded study-time interest, part payments, concessions, fees with GST, insurance, rate changes, prepayment.
- **Bank check.** Enter the EMI on the sanction letter. If it differs, the app suggests which loan terms could explain the gap, and warns when the letter seems to leave out study-time interest.
- **Subsidy check.** PM-USP CSIS and PM-Vidyalaxmi rules, including the ₹10 lakh cap and the one-year-after-course limit.
- **Affordability.** Salary needed, largest loan that fits a salary, cost of a late job.
- **Honest tax answer.** Compares both regimes and counts only what the interest deduction saves over the best alternative. For most graduates that is zero.
- **Repaying already?** Work out extra payments, a lump sum, or whether moving to a cheaper lender is worth its cost.
- Works offline after one visit, prints with its assumptions, exports CSV. Shared plans open without touching the reader's own numbers, and leave out salary, tax and family income.

## Privacy
There is no backend, analytics or third-party request. The Content Security Policy in `vercel.json` makes the browser block any other origin.

## How it is built
React 19, TypeScript, Vite and plain CSS. React is the only runtime dependency.

```
src/engine/   pure calculation code: loan, tax, subsidy, existing loans, advice
src/ui/       form controls and the SVG debt chart
src/state.ts  saved state, share links, validation of anything loaded
tests/        engine tests
```

The tests include a worked example published for PM-Vidyalaxmi, textbook EMI values, two loan examples published by other sites (one using SBI's rate) reproduced to within a rupee, and 800 random loans checked so that every rupee paid is accounted for.

## Run it
```bash
npm install
npm run dev     # http://localhost:5173
npm test        # Node 22.6 or newer
npm run build
```

## Limits
Interest is worked out monthly, while banks do it daily, so expect small differences. Future rates and subsidy approvals can't be known. Tax uses 2026-27 slabs. This is an estimate, not financial or tax advice.

Typeface: Anek Latin by Ek Type, SIL Open Font License 1.1.
