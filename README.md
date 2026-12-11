# Canteen Restock Advisor

A working **prescriptive analytics** system that tells a small campus canteen **how much of each product to order next week**, so it earns the most while running out less and wasting less food.

Built with plain **HTML, CSS and JavaScript** for the laboratory activity on *Analytics: A Comprehensive Study* (Prescriptive Analytics).

## The problem

Small canteens usually restock by guesswork or by copying last week's order. That leads to:

- **Sold-out items:** students can't buy what they want, so the canteen loses the sale.
- **Wasted food:** pandesal, ensaymada and bananas spoil if they don't sell.
- **Hard choices:** the money and shelf space are limited, so more of one product means less of another.

This system answers the prescriptive question **"What should we order next week?"** It doesn't stop at "what happened" (descriptive) or "what will sell" (predictive).

## How to run

No installation is needed.

1. Download or clone this repository.
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox), on a computer or a phone.
3. Sign in with a demo account:
   - **manager** / **manager123**: full access (settings, products, users, import, delete)
   - **staff** / **staff123**: view everything, add a day's sales, fix sales numbers
4. The app opens with 12 weeks of sample sales for 8 products.

The internet is used only to load the font; the app still works offline.

**Live version:** if GitHub Pages is turned on (Settings → Pages → branch `main`), the app runs at
`https://johnnymaredem.github.io/canteen-restock-advisor/`.

## Target users

- **Canteen managers** set the budget and rules, review the recommendation, approve the purchase order, and manage products and users.
- **Canteen staff** record each day's sales and correct wrong entries.

## How to use

The app explains itself in plain words; the **"New here? Start with these 3 steps"** box at the top is the quickest guide.

- **Top summary:** what to order, what it costs, the likely profit and how much food would be thrown away.
- **Order this for next week:** each product shows how many to buy and why, in plain words.
- **Your settings:** money available, storage space, how bad a sold-out item is, how much you hate waste, and a minimum stock rule. Move any of them and the order updates instantly.
- **Four ways you could order:** Recommended, Less waste, Never run out and Copy last week, each tested on 2,000 pretend weeks.
- **Purchase order:** the chosen option, ready to copy as CSV.
- **What changed when new data came in:** when you add sales, the system updates its forecast and order by itself and lists the changes.
- **Past sales and forecast:** a chart, the forecast's accuracy, and which days are busiest.
- **Reports:** a weekly restock report with key findings, the recommended order and the options compared. Print it, save it as PDF, or download it as CSV.
- **Your data:** add a day's sales, load a CSV file, view, filter, edit and delete sales records, and edit product prices, costs and sizes.
- **Users (Manager only):** add or remove Manager and Staff accounts.
- **How it works:** the method in plain words, a glossary, and technical details.

### CSV format

```
date,item,units
2026-12-09,WTR,72
2026-12-09,PAN,41
```

- `date` is YYYY-MM-DD.
- `item` is a product code (WTR, SOD, TEA, PAN, ENS, BAN, NDL, CRK) or its name.
- `units` is how many sold; leave it blank if unknown.
- Every product needs at least two weeks of sales.

`data/sample_sales.csv` is a ready-made example you can load.

## What the system does

| Step | What happens |
|---|---|
| 1. Collect | Reads daily sales from a CSV file or a form. |
| 2. Clean | Fills missing days and fixes obvious typos. |
| 3. Describe | Shows past sales, weekly trends and busy days. |
| 4. Predict | Forecasts next week's sales per product, with a likely range, and checks its own accuracy. |
| 5. Prescribe | Finds the order with the most likely profit within the money, space and waste settings. |
| 6. Act | Tests four options on 2,000 pretend weeks, writes the purchase order, and redoes everything when new data arrives. |

## Data storage

The system uses file-based storage in the browser (`localStorage`) for sales records, products, users and the change log, and `sessionStorage` for the signed-in session. No database server or setup is needed: storage is created automatically the first time the app opens. All data can be exported as CSV, and `data/sample_sales.csv` is the sample dataset.

## Project structure

```
canteen-restock-advisor/
├── index.html              Page layout and text
├── css/
│   └── style.css           Colours, fonts and layout
├── js/
│   └── app.js              Analytics (cleaning, forecasting, optimization, simulation), data management, login, reports and screen logic
├── data/
│   └── sample_sales.csv    12 weeks of sample sales (84 days × 8 products)
├── docs/
│   ├── Canteen_Restock_Advisor_Documentation.pdf   Full project documentation with screenshots
│   └── METHODOLOGY.md      How the analytics work, with formulas
└── README.md
```

## Limitations

- The sample data is **made up** for demonstration; real canteen sales would give real recommendations.
- Sales are treated as roughly normal and independent between products.
- One delivery per week and one supplier are assumed.
- Data and accounts are saved only in the user's own browser (suitable for a single-device demonstration); a shared deployment would need a server database and stronger password hashing.
