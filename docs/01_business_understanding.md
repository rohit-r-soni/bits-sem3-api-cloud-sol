# 1.1 Business Understanding — Telecom Customer Churn

## Business problem
A telecom operator loses revenue every time a subscriber cancels service ("churns").
Acquiring a new customer typically costs 5–7x more than retaining an existing one, so the
business wants to **identify which customers are likely to churn, and why**, so that the
retention team can target them with offers (contract upgrades, tech-support bundles,
payment-method nudges) before they leave.

## Data science framing
- **Type:** Binary classification (target `Churn` = Yes / No)
- **Unit of analysis:** One row per customer
- **Success metric (business):** Reduce monthly churn rate; prioritise high-value at-risk customers
- **Success metric (analytics):** Identify the drivers of churn (feature importance, association
  strength) and prepare clean, encoded, normalised data ready for modelling

## Key questions the pipeline answers
1. What is the overall churn rate?
2. Which customer attributes (contract, tenure, services, billing) are most associated with churn?
3. Which customer segments (tenure bands, price bands) have the highest churn?
4. Which features matter most for predicting churn?

# 1.2 Data Ingestion

| Item | Value |
|---|---|
| Dataset | Telco Customer Churn (IBM sample dataset, also on Kaggle: `blastchar/telco-customer-churn`) |
| Source URL | https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv |
| Records | 7,043 customers |
| Columns | 21 (1 ID, 1 target, 3 numeric, 16 categorical) |
| Ingestion method | `pandas.read_csv` directly from the public URL on every pipeline run, with a local cached copy as fallback |

### Column groups
- **Demographics:** gender, SeniorCitizen, Partner, Dependents
- **Account:** tenure, Contract, PaperlessBilling, PaymentMethod, MonthlyCharges, TotalCharges
- **Services:** PhoneService, MultipleLines, InternetService, OnlineSecurity, OnlineBackup,
  DeviceProtection, TechSupport, StreamingTV, StreamingMovies
- **Target:** Churn

# Key findings (from 1.3 / 1.4 — fill into report)
- Overall churn rate: **26.54%** (class imbalance ~ 1:2.8)
- `TotalCharges` was stored as text with **11 blank values** → converted to numeric and imputed with median (1397.47)
- Strongest categorical driver: **Contract** (Cramér's V = 0.41) — month-to-month churns ~43%, two-year ~3%
- **Tenure** is the strongest numeric driver (r = -0.35): churn is 47% in first 12 months vs 9.5% after 4 years
- Fiber-optic internet customers and electronic-check payers churn at ~42–45%
- Customers without OnlineSecurity / TechSupport churn far more
- `tenure` and `TotalCharges` are highly correlated (r = 0.83) — expected, since TotalCharges ≈ tenure × MonthlyCharges
- Top RF features: tenure, Contract_Month-to-month, TotalCharges, MonthlyCharges, TechSupport_No
