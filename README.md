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
3. Sign in with one of these accounts:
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

Sign in, then use the sidebar:

| Page | What it does |
|---|---|
| **Dashboard** | Recommended order and cost, key indicators (expected profit, demand met, food waste, budget and storage used), sales and forecast chart, forecast accuracy and the data pipeline summary |
| **Order plan** | Recommended quantity for each product with its likely demand and reason; constraints (budget, storage, stock-out cost, waste aversion, minimum coverage) re-optimize the order instantly |
| **Options** | Four strategies (Recommended, Less waste, Never run out, Copy last week) simulated over 2,000 weeks; purchase order (copy as CSV); change log |
| **Reports** | Weekly restock report: print, save as PDF, or download as CSV |
| **Sales records** | Add daily sales, import or export CSV, and view, filter, edit or delete records |
| **Products** | Edit price, cost, storage slots and perishability |
| **Users** | Add or remove Manager and Staff accounts (Manager only) |

Staff accounts can view every page, add daily sales and fix sales numbers. Settings, products, imports, deletions and users are limited to Managers.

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
