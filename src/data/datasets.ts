import type { PracticeDataset } from './types';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n') + '\n';
}

function formatDate(year: number, monthIndex0: number, day: number): string {
  const d = new Date(Date.UTC(year, monthIndex0, day));
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function generateRetailSalesCsv(): string {
  const rand = mulberry32(202501);
  const cities = ['Hyderabad', 'Warangal', 'Vijayawada', 'Visakhapatnam', 'Karimnagar', 'Tirupati'];
  const categories = [
    { name: 'Electronics', basePrice: 3800, margin: 0.22 },
    { name: 'Apparel', basePrice: 1250, margin: 0.34 },
    { name: 'Home Appliances', basePrice: 4600, margin: 0.24 },
    { name: 'Groceries', basePrice: 680, margin: 0.16 },
  ];
  const channels = ['Store', 'Online', 'Distributor'];
  const headers = [
    'order_id',
    'order_date',
    'city',
    'category',
    'channel',
    'units',
    'unit_price',
    'discount_pct',
    'net_revenue',
    'profit',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 60; i++) {
    const orderId = `TS-${String(1000 + i)}`;
    const month = Math.floor(rand() * 6); // Jan–Jun 2025
    const day = 1 + Math.floor(rand() * 28);
    const city = cities[Math.floor(rand() * cities.length)];
    const cat = categories[Math.floor(rand() * categories.length)];
    const channel = channels[Math.floor(rand() * channels.length)];
    const units = 1 + Math.floor(rand() * 14);
    const unitPrice = Math.round(cat.basePrice * (0.85 + rand() * 0.35));
    const discountChoices = [0, 0.05, 0.08, 0.1, 0.15, 0.2];
    const discountPct = discountChoices[Math.floor(rand() * discountChoices.length)];
    const gross = units * unitPrice;
    const netRevenue = Math.round(gross * (1 - discountPct));
    const effectiveMargin = Math.max(0.04, cat.margin - discountPct * 0.45);
    const profit = Math.round(netRevenue * effectiveMargin);

    rows.push([
      orderId,
      formatDate(2025, month, day),
      city,
      cat.name,
      channel,
      units,
      unitPrice,
      discountPct.toFixed(2),
      netRevenue,
      profit,
    ]);
  }
  return buildCsv(headers, rows);
}

function generateEcommerceCustomersCsv(): string {
  const rand = mulberry32(202502);
  const firstNames = [
    'Srinivas', 'Lakshmi', 'Kiran', 'Padma', 'Ramesh', 'Swathi', 'Prasad', 'Divya',
    'Venkat', 'Anitha', 'Naresh', 'Bhavani', 'Suresh', 'Kavitha', 'Mahesh', 'Harika',
  ];
  const lastNames = ['Reddy', 'Rao', 'Naidu', 'Sharma', 'Goud', 'Varma', 'Chowdary', 'Kumar'];
  const cities = ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Warangal', 'Guntur', 'Nizamabad'];
  const segments = ['Consumer', 'Small Business', 'Prime Member'];
  const headers = ['customer_id', 'full_name', 'city', 'segment', 'signup_date'];

  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 30; i++) {
    const cid = `CUST-${String(100 + i)}`;
    const fn = firstNames[Math.floor(rand() * firstNames.length)];
    const ln = lastNames[Math.floor(rand() * lastNames.length)];
    const city = cities[Math.floor(rand() * cities.length)];
    const seg = segments[Math.floor(rand() * segments.length)];
    const month = Math.floor(rand() * 12);
    const day = 1 + Math.floor(rand() * 28);
    rows.push([cid, `${fn} ${ln}`, city, seg, formatDate(2024, month, day)]);
  }
  return buildCsv(headers, rows);
}

function generateEcommerceOrdersCsv(): string {
  const rand = mulberry32(202503);
  const categories = ['Electronics', 'Fashion', 'Home', 'Books'];
  const paymentModes = ['UPI', 'Credit Card', 'Debit Card', 'COD'];
  const promoCodes = ['WELCOME10', 'FESTIVE15', 'SAVE5', ''];
  const headers = [
    'order_id',
    'customer_id',
    'order_date',
    'category',
    'payment_mode',
    'status',
    'promo_code',
    'gross_amount',
    'discount_amount',
    'amount',
  ];

  const rows: (string | number)[][] = [];
  // Keep 4 customers (CUST-127..130) intentionally inactive so LEFT JOIN anti-join finds them!
  for (let i = 1; i <= 60; i++) {
    const orderId = `ORD-${String(5000 + i)}`;
    const custNum = 101 + Math.floor(rand() * 26);
    const month = Math.floor(rand() * 6);
    const day = 1 + Math.floor(rand() * 28);
    const cat = categories[Math.floor(rand() * categories.length)];
    const pay = paymentModes[Math.floor(rand() * paymentModes.length)];
    const r = rand();
    const status = r < 0.78 ? 'Completed' : r < 0.91 ? 'Returned' : 'Cancelled';
    const promo = promoCodes[Math.floor(rand() * promoCodes.length)];
    const gross = 900 + Math.floor(rand() * 14000);
    const discRate = promo === 'FESTIVE15' ? 0.15 : promo === 'WELCOME10' ? 0.1 : promo === 'SAVE5' ? 0.05 : 0;
    const discountAmount = Math.round(gross * discRate);
    const amount = status === 'Cancelled' ? 0 : gross - discountAmount;

    rows.push([
      orderId,
      `CUST-${custNum}`,
      formatDate(2025, month, day),
      cat,
      pay,
      status,
      promo,
      gross,
      discountAmount,
      amount,
    ]);
  }
  return buildCsv(headers, rows);
}

function generateSaasMetricsCsv(): string {
  const rand = mulberry32(202504);
  const plans = [
    { name: 'Starter', baseMrr: 180000, baseCust: 95, churnRate: 0.065, expRate: 0.03 },
    { name: 'Growth', baseMrr: 420000, baseCust: 60, churnRate: 0.035, expRate: 0.065 },
    { name: 'Enterprise', baseMrr: 780000, baseCust: 22, churnRate: 0.015, expRate: 0.095 },
  ];
  const headers = [
    'month_start',
    'plan_tier',
    'region',
    'starting_customers',
    'new_customers',
    'churned_customers',
    'starting_mrr',
    'new_mrr',
    'expansion_mrr',
    'churned_mrr',
    'ending_mrr',
  ];

  const rows: (string | number)[][] = [];
  const regions = ['India South', 'India West'];

  for (const plan of plans) {
    for (const region of regions) {
      let cust = Math.round(plan.baseCust * (region === 'India South' ? 0.58 : 0.42));
      let mrr = Math.round(plan.baseMrr * (region === 'India South' ? 0.58 : 0.42));
      for (let m = 0; m < 10; m++) {
        const year = m < 4 ? 2024 : 2025;
        const monthIdx = (8 + m) % 12; // Sep 2024 – Jun 2025
        const startCust = cust;
        const startMrr = mrr;
        const newCust = Math.max(1, Math.round(startCust * (0.06 + rand() * 0.05)));
        const churnedCust = Math.max(0, Math.round(startCust * (plan.churnRate * (0.7 + rand() * 0.6))));
        const arpu = startMrr / Math.max(1, startCust);
        const newMrr = Math.round(newCust * arpu);
        const expansionMrr = Math.round(startMrr * plan.expRate * (0.75 + rand() * 0.5));
        const churnedMrr = Math.round(churnedCust * arpu);
        const endMrr = Math.max(0, startMrr + newMrr + expansionMrr - churnedMrr);

        rows.push([
          formatDate(year, monthIdx, 1),
          plan.name,
          region,
          startCust,
          newCust,
          churnedCust,
          startMrr,
          newMrr,
          expansionMrr,
          churnedMrr,
          endMrr,
        ]);

        cust = Math.max(5, startCust + newCust - churnedCust);
        mrr = endMrr;
      }
    }
  }
  return buildCsv(headers, rows);
}

function generateAbTestCsv(): string {
  const rand = mulberry32(202505);
  const devices = ['Mobile', 'Desktop'];
  const headers = [
    'session_id',
    'session_date',
    'variant',
    'device',
    'checkout_seconds',
    'converted',
    'order_value',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 80; i++) {
    const sid = `SES-${String(2000 + i)}`;
    const day = 1 + (i % 20);
    const variant = i % 2 === 0 ? 'Treatment' : 'Control';
    const device = devices[rand() < 0.65 ? 0 : 1];
    const baseConv = variant === 'Treatment' ? (device === 'Mobile' ? 0.34 : 0.24) : (device === 'Mobile' ? 0.21 : 0.25);
    const converted = rand() < baseConv ? 1 : 0;
    const checkoutSec = Math.round((variant === 'Treatment' ? 42 : 58) + rand() * 35);
    const orderVal = converted === 1 ? Math.round(1400 + rand() * 3600) : 0;

    rows.push([
      sid,
      formatDate(2025, 3, day), // April 2025
      variant,
      device,
      checkoutSec,
      converted,
      orderVal,
    ]);
  }
  return buildCsv(headers, rows);
}

function generateTelecomChurnCleanmeCsv(): string {
  const rand = mulberry32(202506);
  const messyCities = ['Hyderabad', '  hyderabad ', 'HYD', 'Vijayawada', 'Vizag', 'Warangal', ''];
  const contracts = ['Month-to-Month', 'One Year', 'Two Year'];
  const tiers = ['Basic', 'Standard', 'Fiber Pro'];
  const headers = [
    'customer_id',
    'city',
    'plan_tier',
    'contract_type',
    'tenure_months',
    'support_tickets',
    'monthly_charges',
    'churned',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 54; i++) {
    const cid = `TEL-${String(300 + i)}`;
    const city = messyCities[Math.floor(rand() * messyCities.length)];
    const tier = tiers[Math.floor(rand() * tiers.length)];
    const contract = contracts[Math.floor(rand() * contracts.length)];
    const tenure = contract === 'Month-to-Month' ? 1 + Math.floor(rand() * 14) : 10 + Math.floor(rand() * 38);
    const tickets = Math.floor(rand() * 6);
    const baseCharge = tier === 'Fiber Pro' ? 1199 : tier === 'Standard' ? 799 : 499;
    const chargeRaw =
      i % 9 === 0
        ? ''
        : i % 7 === 0
          ? `₹${baseCharge}`
          : String(baseCharge + Math.floor(rand() * 150));
    const churnProb = (contract === 'Month-to-Month' ? 0.36 : 0.08) + tickets * 0.06;
    const churned = rand() < churnProb ? 'Yes' : 'No';

    rows.push([cid, city, tier, contract, tenure, tickets, chargeRaw, churned]);
    // Insert 2 intentional duplicate customer rows to practice deduplication!
    if (i === 12 || i === 33) {
      rows.push([cid, city, tier, contract, tenure, tickets, chargeRaw, churned]);
    }
  }
  return buildCsv(headers, rows);
}

function generateSupplyChainCapstoneCsv(): string {
  const rand = mulberry32(202507);
  const warehouses = ['HYD-Central', 'VJA-Hub', 'BLR-South'];
  const carriers = ['DeccanExpress', 'RapidFreight', 'BlueLineCargo'];
  const priorities = ['Standard', 'Express'];
  const headers = [
    'shipment_id',
    'order_date',
    'ship_date',
    'warehouse',
    'carrier',
    'priority',
    'weight_kg',
    'promised_days',
    'delivery_days',
    'shipping_cost',
    'damaged',
  ];

  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 60; i++) {
    const sid = `SHP-${String(8000 + i)}`;
    const month = Math.floor(rand() * 6);
    const day = 1 + Math.floor(rand() * 22);
    const warehouse = warehouses[Math.floor(rand() * warehouses.length)];
    const carrier = carriers[Math.floor(rand() * carriers.length)];
    const priority = priorities[rand() < 0.35 ? 1 : 0];
    const promised = priority === 'Express' ? 3 : 6;
    const dispatchLag = warehouse === 'VJA-Hub' ? 2 : 1;
    const carrierDelay = carrier === 'BlueLineCargo' ? 3 : carrier === 'DeccanExpress' ? 1 : 0;
    const deliveryDays = Math.max(1, promised - 1 + dispatchLag + carrierDelay + Math.floor(rand() * 3) - 1);
    const weight = (1.5 + rand() * 18).toFixed(1);
    const cost = Math.round(140 + Number(weight) * (priority === 'Express' ? 42 : 26) + (carrier === 'BlueLineCargo' ? 90 : 0));
    const damaged = rand() < (carrier === 'BlueLineCargo' ? 0.14 : 0.03) ? 'Yes' : 'No';

    rows.push([
      sid,
      formatDate(2025, month, day),
      formatDate(2025, month, day + dispatchLag),
      warehouse,
      carrier,
      priority,
      weight,
      promised,
      deliveryDays,
      cost,
      damaged,
    ]);
  }
  return buildCsv(headers, rows);
}

export const PRACTICE_DATASETS: PracticeDataset[] = [
  {
    id: 'retail-telangana',
    title: 'Telangana & AP Retail Sales (2025)',
    courseIds: ['excel', 'powerbi', 'python', 'projects'],
    csvFilename: 'retail_sales_telangana_2025.csv',
    readmeFilename: 'retail_sales_telangana_2025_README.md',
    rowCount: 60,
    summary:
      'Original synthetic retail transactions across 6 Telugu states cities, 4 product categories, discounts, net revenue, and profit.',
    teluguSummary:
      '6 నగరాలు, 4 ప్రొడక్ట్ కేటగిరీలు, డిస్కౌంట్ మరియు లాభంతో కూడిన 60 రోస్ సింథటిక్ రిటైల్ సేల్స్ డేటా.',
    columns: [
      { name: 'order_id', type: 'string', description: 'Unique order identifier (TS-1001..TS-1060)' },
      { name: 'order_date', type: 'date (YYYY-MM-DD)', description: 'Transaction date (Jan–Jun 2025)' },
      { name: 'city', type: 'string', description: 'Store or delivery city across Telangana & AP' },
      { name: 'category', type: 'string', description: 'Electronics, Apparel, Home Appliances, Groceries' },
      { name: 'channel', type: 'string', description: 'Sales channel (Store, Online, Distributor)' },
      { name: 'units', type: 'integer', description: 'Quantity sold' },
      { name: 'unit_price', type: 'integer (₹)', description: 'Price per unit in INR' },
      { name: 'discount_pct', type: 'decimal (0..0.20)', description: 'Fractional discount applied' },
      { name: 'net_revenue', type: 'integer (₹)', description: 'Net revenue after discount' },
      { name: 'profit', type: 'integer (₹)', description: 'Estimated net profit' },
    ],
    generateCsv: generateRetailSalesCsv,
    readmeContent: `# Telangana & AP Retail Sales (Synthetic Practice Dataset)

## Provenance & License
Original synthetic dataset created specifically for **Analyst Path** learners. No real personal or corporate records are included. Free to use in personal portfolios and GitHub repositories.

## Grain & Dimensions
- **Row Grain:** 1 row = 1 retail order line (60 rows, Jan–Jun 2025)
- **Currency:** Indian Rupees (INR / ₹)

## Suggested Practice Tasks
1. **Excel (Days 1–45):** Convert to an Excel Table, verify \`net_revenue = ROUND(units*unit_price*(1-discount_pct),0)\`, build SUMIFS City×Category matrix, and assemble a Slicer-driven executive dashboard.
2. **Power BI (Days 76–105):** Split into \`fact_Sales\`, \`dim_City\`, \`dim_Category\`, and a marked \`dim_Date\` table; compute Profit Margin %, MoM %, and City Rank.
3. **Python (Days 121–150):** Run full EDA, check correlation between \`discount_pct\` and \`profit / net_revenue\`, and export high-DPI executive charts.
`,
  },
  {
    id: 'ecommerce-orders',
    title: 'E-Commerce Orders (Relational SQL Fact Table)',
    courseIds: ['sql', 'excel', 'python', 'projects'],
    csvFilename: 'ecommerce_orders_sql.csv',
    readmeFilename: 'ecommerce_orders_sql_README.md',
    rowCount: 60,
    summary:
      'Synthetic transactional orders with Completed, Returned, and Cancelled statuses, payment modes, and nullable promo codes—designed to pair with Customers.',
    teluguSummary:
      'SQL Joins, CTEs, CASE WHEN మరియు Window Functions ప్రాక్టీస్ చేయడానికి 60 ఆర్డర్స్ ఫ్యాక్ట్ టేబుల్ (Completed/Returned/Cancelled స్టేటస్‌లతో).',
    columns: [
      { name: 'order_id', type: 'string (PK)', description: 'Unique order ID (ORD-5001..ORD-5060)' },
      { name: 'customer_id', type: 'string (FK)', description: 'Links to ecommerce_customers_sql.csv' },
      { name: 'order_date', type: 'date (YYYY-MM-DD)', description: 'Order timestamp (Jan–Jun 2025)' },
      { name: 'category', type: 'string', description: 'Electronics, Fashion, Home, Books' },
      { name: 'payment_mode', type: 'string', description: 'UPI, Credit Card, Debit Card, COD' },
      { name: 'status', type: 'string', description: 'Completed, Returned, or Cancelled' },
      { name: 'promo_code', type: 'string (nullable)', description: 'Coupon code or blank (NULL)' },
      { name: 'gross_amount', type: 'integer (₹)', description: 'Pre-discount basket value' },
      { name: 'discount_amount', type: 'integer (₹)', description: 'Promo discount value' },
      { name: 'amount', type: 'integer (₹)', description: 'Net order amount (0 if Cancelled)' },
    ],
    generateCsv: generateEcommerceOrdersCsv,
    readmeContent: `# E-Commerce Orders (Synthetic SQL Fact Dataset)

## Provenance
Original synthetic relational dataset generated for **Analyst Path**. Pair with \`ecommerce_customers_sql.csv\` on \`customer_id\`.

## Intentional Practice Features
- Includes \`Completed\`, \`Returned\`, and \`Cancelled\` statuses (practice filtering Net Revenue accurately).
- Includes blank \`promo_code\` cells (practice \`IS NULL\` and \`COALESCE\`).
- 4 customers in the Customers table intentionally have 0 orders (practice \`LEFT JOIN\` anti-joins and \`NOT EXISTS\`).

## Suggested SQL Exercises
1. Compute Completed Revenue, AOV, and Return Rate % by \`payment_mode\`.
2. Rank Top-3 customers per city using \`DENSE_RANK() OVER (PARTITION BY city ORDER BY spend DESC)\`.
3. Calculate Month-over-Month revenue growth using \`LAG()\`.
`,
  },
  {
    id: 'ecommerce-customers',
    title: 'E-Commerce Customers (Relational SQL Dimension Table)',
    courseIds: ['sql', 'excel', 'powerbi', 'projects'],
    csvFilename: 'ecommerce_customers_sql.csv',
    readmeFilename: 'ecommerce_customers_sql_README.md',
    rowCount: 30,
    summary:
      'Synthetic 30-customer dimension table with cities, segments, and signup dates—includes 4 non-buying accounts to test LEFT JOIN and NOT EXISTS.',
    teluguSummary:
      'ecommerce_orders_sql.csv తో జాయిన్ చేయడానికి 30 మంది కస్టమర్ల డైమెన్షన్ టేబుల్ (ఇందులో 4 మంది ఆర్డర్ చేయని కస్టమర్లు ఉన్నారు).',
    columns: [
      { name: 'customer_id', type: 'string (PK)', description: 'Unique customer ID (CUST-101..CUST-130)' },
      { name: 'full_name', type: 'string', description: 'Synthetic learner-friendly customer name' },
      { name: 'city', type: 'string', description: 'Customer home city' },
      { name: 'segment', type: 'string', description: 'Consumer, Small Business, Prime Member' },
      { name: 'signup_date', type: 'date (YYYY-MM-DD)', description: 'Account registration date (2024)' },
    ],
    generateCsv: generateEcommerceCustomersCsv,
    readmeContent: `# E-Commerce Customers (Synthetic SQL Dimension Dataset)

## Provenance
Original synthetic dimension table built for **Analyst Path**.

## Key Relationship
- **Primary Key:** \`customer_id\` (1) -> \`ecommerce_orders_sql.customer_id\` (Many)
- **Audit Note:** \`CUST-127\` through \`CUST-130\` have zero orders in \`ecommerce_orders_sql.csv\` so you can verify \`LEFT JOIN ... WHERE o.order_id IS NULL\` and \`NOT EXISTS\`.
`,
  },
  {
    id: 'saas-metrics',
    title: 'B2B SaaS Subscription & MRR Metrics',
    courseIds: ['powerbi', 'excel', 'python', 'projects'],
    csvFilename: 'saas_subscription_metrics.csv',
    readmeFilename: 'saas_subscription_metrics_README.md',
    rowCount: 60,
    summary:
      '10 months × 3 pricing tiers × 2 regions tracking Starting/New/Expansion/Churned MRR and customer logos for Power BI DAX & NRR analysis.',
    teluguSummary:
      'Power BI DAX, Time Intelligence, MRR, Churn % మరియు NRR % ప్రాక్టీస్ కోసం 60 రోస్ B2B SaaS సబ్‌స్క్రిప్షన్ డేటా.',
    columns: [
      { name: 'month_start', type: 'date (YYYY-MM-01)', description: 'First day of reporting month (Sep 2024 – Jun 2025)' },
      { name: 'plan_tier', type: 'string', description: 'Starter, Growth, Enterprise' },
      { name: 'region', type: 'string', description: 'India South, India West' },
      { name: 'starting_customers', type: 'integer', description: 'Active customer count at month start' },
      { name: 'new_customers', type: 'integer', description: 'Newly acquired logos' },
      { name: 'churned_customers', type: 'integer', description: 'Cancelled logos in month' },
      { name: 'starting_mrr', type: 'integer (₹)', description: 'Monthly Recurring Revenue at start' },
      { name: 'new_mrr', type: 'integer (₹)', description: 'MRR from newly acquired accounts' },
      { name: 'expansion_mrr', type: 'integer (₹)', description: 'Upsell/upgrade MRR from existing base' },
      { name: 'churned_mrr', type: 'integer (₹)', description: 'Lost MRR from cancellations' },
      { name: 'ending_mrr', type: 'integer (₹)', description: 'Closing MRR = start + new + expansion - churned' },
    ],
    generateCsv: generateSaasMetricsCsv,
    readmeContent: `# B2B SaaS Subscription & MRR Metrics (Synthetic Practice Dataset)

## Provenance
Original synthetic dataset built for **Analyst Path** Power BI & Portfolio modules.

## Key SaaS Formulas to Implement
- **Logo Churn %:** \`SUM(churned_customers) / SUM(starting_customers)\`
- **Net Revenue Retention (NRR %):** \`(SUM(starting_mrr) + SUM(expansion_mrr) - SUM(churned_mrr)) / SUM(starting_mrr)\`
- **ARR:** \`Ending MRR * 12\`

## Modeling Tip
Always slice by a single month when summing \`ending_mrr\` (it is a semi-additive balance metric—do not sum Ending MRR across all 10 months!).
`,
  },
  {
    id: 'ab-test-checkout',
    title: 'Checkout Redesign A/B Experiment Log',
    courseIds: ['statistics', 'python', 'excel', 'projects'],
    csvFilename: 'ab_test_checkout_experiment.csv',
    readmeFilename: 'ab_test_checkout_experiment_README.md',
    rowCount: 80,
    summary:
      '80 balanced synthetic sessions (40 Control, 40 Treatment) across Mobile and Desktop with checkout time, conversion binary flag, and order value.',
    teluguSummary:
      'Chi-Square, Welch t-Test, 95% CI మరియు Mobile vs Desktop సెగ్మెంట్ విశ్లేషణ కోసం 80 సెషన్ల A/B టెస్ట్ డేటా.',
    columns: [
      { name: 'session_id', type: 'string', description: 'Unique checkout session ID' },
      { name: 'session_date', type: 'date', description: 'Experiment date (April 2025)' },
      { name: 'variant', type: 'string', description: 'Control vs Treatment' },
      { name: 'device', type: 'string', description: 'Mobile vs Desktop' },
      { name: 'checkout_seconds', type: 'integer', description: 'Duration spent on checkout page' },
      { name: 'converted', type: 'integer (0/1)', description: '1 = completed order, 0 = abandoned' },
      { name: 'order_value', type: 'integer (₹)', description: 'Order total if converted, else 0' },
    ],
    generateCsv: generateAbTestCsv,
    readmeContent: `# Checkout Redesign A/B Experiment Log (Synthetic Practice Dataset)

## Provenance
Original synthetic experiment log built for **Analyst Path** Statistics (Days 106–120) & Python modules.

## Statistical Practice Goals
1. **SRM Check:** Verify Control vs Treatment split (40 vs 40 -> p = 1.00).
2. **Conversion Rate Test:** Run a 2×2 Chi-Square test on \`variant\` × \`converted\`, plus 95% confidence intervals.
3. **Guardrail Check:** Compare \`checkout_seconds\` and \`order_value\` (among converted users) via Welch two-sample t-test.
4. **Segment Check:** Compare Mobile vs Desktop conversion lift separately!
`,
  },
  {
    id: 'telecom-churn-cleanme',
    title: 'Telecom Customer Churn (Intentional Messy Cleaning Dataset)',
    courseIds: ['python', 'excel', 'statistics', 'projects'],
    csvFilename: 'customer_churn_telecom_cleanme.csv',
    readmeFilename: 'customer_churn_telecom_cleanme_README.md',
    rowCount: 56,
    summary:
      'Intentionally messy 56-row telecom dataset featuring duplicate customer IDs, inconsistent city spellings ("  hyderabad ", "HYD", "Vizag"), "₹" currency strings, and blanks.',
    teluguSummary:
      'రియల్-వరల్డ్ డేటా క్లీనింగ్ (స్పేసులు, ₹ సింబల్స్, డూప్లికేట్లు, ఖాళీ సెల్స్) ప్రాక్టీస్ చేయడానికి రూపొందించిన 56 రోస్ టెలికాం చర్న్ డేటా.',
    columns: [
      { name: 'customer_id', type: 'string', description: 'Subscriber ID (contains 2 intentional duplicate rows)' },
      { name: 'city', type: 'string (messy)', description: 'Mixed casing, abbreviations ("HYD", "Vizag"), spaces, blanks' },
      { name: 'plan_tier', type: 'string', description: 'Basic, Standard, Fiber Pro' },
      { name: 'contract_type', type: 'string', description: 'Month-to-Month, One Year, Two Year' },
      { name: 'tenure_months', type: 'integer', description: 'Active months subscribed' },
      { name: 'support_tickets', type: 'integer', description: 'Tickets raised in last 90 days' },
      { name: 'monthly_charges', type: 'string (messy)', description: 'Contains "₹" prefixes and intentional blank strings' },
      { name: 'churned', type: 'string', description: 'Yes or No' },
    ],
    generateCsv: generateTelecomChurnCleanmeCsv,
    readmeContent: `# Telecom Customer Churn — Messy Cleaning Practice Dataset

## Provenance
Original synthetic dataset with **intentional data quality defects** crafted for **Analyst Path** Excel Power Query & Python Pandas cleaning labs.

## Known Defects to Audit & Fix
1. **2 Duplicate Rows:** Check \`customer_id\` uniqueness before summarizing.
2. **Messy City Text:** Strip whitespace, standardize \`HYD -> Hyderabad\` and \`Vizag -> Visakhapatnam\`, and label blank cities \`Unknown\`.
3. **Dirty Currency Strings:** Remove \`₹\` prefix from \`monthly_charges\`, convert to numeric float, and impute missing values using \`plan_tier\` median.
4. **EDA Goal:** Compare churn rate across \`contract_type\` and \`support_tickets\`.
`,
  },
  {
    id: 'supply-chain-capstone',
    title: 'Supply Chain & Delivery SLA Capstone Dataset',
    courseIds: ['projects', 'sql', 'python', 'excel', 'powerbi'],
    csvFilename: 'supply_chain_capstone_orders.csv',
    readmeFilename: 'supply_chain_capstone_orders_README.md',
    rowCount: 60,
    summary:
      'Cross-tool capstone logistics dataset with order/ship dates, warehouses, carriers, promised vs actual delivery days, shipping costs, and damage flags.',
    teluguSummary:
      'SQL + Python + Power BI క్యాప్‌స్టోన్ ప్రాజెక్ట్ కోసం వేర్‌హౌస్, క్యారియర్, డెలివరీ సమయం మరియు షిప్పింగ్ ఖర్చు వివరాలతో 60 షిప్‌మెంట్ల డేటా.',
    columns: [
      { name: 'shipment_id', type: 'string (PK)', description: 'Unique shipment ID (SHP-8001..SHP-8060)' },
      { name: 'order_date', type: 'date', description: 'Customer order placement date' },
      { name: 'ship_date', type: 'date', description: 'Warehouse dispatch date' },
      { name: 'warehouse', type: 'string', description: 'HYD-Central, VJA-Hub, BLR-South' },
      { name: 'carrier', type: 'string', description: 'DeccanExpress, RapidFreight, BlueLineCargo' },
      { name: 'priority', type: 'string', description: 'Standard (6d SLA) or Express (3d SLA)' },
      { name: 'weight_kg', type: 'decimal', description: 'Parcel weight in kilograms' },
      { name: 'promised_days', type: 'integer', description: 'SLA delivery promise in days' },
      { name: 'delivery_days', type: 'integer', description: 'Actual total delivery duration' },
      { name: 'shipping_cost', type: 'integer (₹)', description: 'Total shipping charge in INR' },
      { name: 'damaged', type: 'string', description: 'Yes or No damage-in-transit flag' },
    ],
    generateCsv: generateSupplyChainCapstoneCsv,
    readmeContent: `# Supply Chain & Delivery SLA Capstone Dataset

## Provenance
Original synthetic logistics dataset created for the **Analyst Path** cross-tool capstone (Days 164–167).

## Business Questions to Investigate
1. What is overall On-Time Delivery % (\`delivery_days <= promised_days\`)?
2. Which carrier exhibits the worst SLA compliance and highest damage rate despite higher cost?
3. How much delay originates at warehouse dispatch (\`ship_date - order_date\`) vs carrier transit?
4. Estimate potential monthly savings and SLA uplift from reallocating shipments away from the worst-performing carrier.
`,
  },
];

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
