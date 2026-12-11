# Methodology

How the Canteen Restock Advisor turns daily sales into a purchase order. The analytics are in `js/app.js`; the page is `index.html` and its styles are `css/style.css`.

## 1. Data collection (`sampleData`, CSV loader, log form)

- **Sample data:** 84 days of sales for 8 products, with weekday patterns (a campus is quiet on Sundays), gentle trends and an exam-week spike. A few missing values and data-entry errors are added on purpose, so the cleaning step has something to fix.
- **CSV upload:** rows of `date,item,units`; invalid rows are skipped and reported.
- **Manual entry:** a form that adds or replaces one day's sales.

## 2. Cleaning (`clean`)

For each product and weekday, the system computes the median and the median absolute deviation (MAD).

- **Missing values** are replaced with that weekday's median.
- **Outliers** above median + 5 × 1.4826 × MAD are treated as entry errors and replaced with the median.

The app reports how many values it filled and capped.

## 3. Descriptive analytics

- Weekday index: the average sales on each weekday divided by the overall average.
- 7-day moving average and a daily history chart for each product, or for all products together.

## 4. Predictive analytics (`fit`, `project`)

Holt's damped-trend exponential smoothing on weekday-adjusted sales (α = 0.3, β = 0.05, φ = 0.9). Each daily forecast is multiplied by its weekday index, and the seven days are summed into a weekly forecast μ.

The uncertainty σ comes from the root-mean-square of the last 28 one-step-ahead errors, scaled by √7 and inflated by 15% for day-to-day correlation. The 80% range is μ ± 1.2816σ.

**Backtest:** the model is refit without the latest week, and its forecast for that week is compared with the actual sales (weighted absolute percentage error).

## 5. Prescriptive analytics (`solve`)

**Decision:** an order quantity qᵢ for each product.

**Objective:** maximize expected profit, which is:

- expected sales revenue
- minus purchase cost
- plus the value of leftovers (97% of cost for non-perishables; 0 for perishables)
- minus the goodwill cost of lost sales
- minus a waste penalty (waste aversion × cost) for written-off perishables

**Constraints:**

- Σ costᵢ·qᵢ ≤ budget
- Σ slotsᵢ·qᵢ ≤ storage
- optionally, qᵢ ≥ μᵢ + z·σᵢ (minimum coverage)

**Solver:** the marginal value of one more unit of item i is

(price + goodwill) · P(D > q) − cost + (leftover value − waste penalty) · P(D ≤ q)

where D is the item's demand (normal, with mean μ and standard deviation σ). This value decreases as q grows, so a greedy allocation works well. At each step the system adds the unit with the highest marginal value per unit of resource used (cost/budget + slots/storage), and stops when no unit adds value or nothing more fits. This is the newsvendor model extended to several products and shared resource limits.

**Explanations:** an unconstrained solve (unlimited budget and space) gives each item's ideal quantity, so the app can say how much a limit cut each item. Coverage is P(D ≤ q).

## 6. Evaluating options (`sim`)

Four plans are generated:

| Plan | Rules |
|---|---|
| Recommended | the user's current rules |
| Less waste | high waste aversion, no goodwill cost |
| Never run out | at least 95% coverage, higher goodwill cost |
| Copy last week | last week's actual sales, scaled down to fit the budget and storage |

Each plan is simulated on the same 2,000 random demand weeks (common random numbers), and the system reports:

- average profit and its 10th–90th percentile range
- share of demand met
- lost sales
- value written off

## 7. Action and re-prescription

The selected plan becomes a purchase order that can be copied as CSV. Whenever new sales are logged, a file is loaded or product data changes, the whole pipeline re-runs, and the re-prescription log records which quantities changed.

## Mapping to the lesson

| Lesson concept | Where it appears in the system |
|---|---|
| Structured data | daily sales records |
| Business rules (objectives, constraints, preferences) | budget, storage, goodwill, waste aversion, coverage |
| Statistics, operations research | cleaning, forecasting, optimization, simulation |
| Recommended options | the order per item, with its reason |
| Predicted impacts | profit, demand met, waste |
| Trade-offs | the comparison of four plans |
| Automated actions | the purchase order and automatic re-prescription |
| Re-predict and re-prescribe with new data | the log form, CSV upload and re-prescription log |
