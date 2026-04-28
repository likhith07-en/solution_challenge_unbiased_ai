# PRISM - Proactive Risk Intelligence for System Monitoring
### AI Fairness & Bias Auditor

PRISM is a free, fully browser-based dashboard designed to audit machine learning datasets and models for bias and fairness. It uses a custom statistical engine to calculate fairness metrics without needing an active backend server or API key.

## Features
- **100% Client-Side:** Runs completely in your browser. No data is sent to external servers.
- **Fairness Metrics:** Computes Demographic Parity and Disparate Impact (80% Rule).
- **Proxy Detection:** Identifies non-protected variables (like zipcode) that correlate with protected attributes (like race or gender).
- **Risk Mitigation:** Suggests immediate, short-term, and long-term mitigation strategies based on findings.
- **Compliance Checks:** Evaluates data against EU AI Act, EEOC Guidelines, GDPR, and NYC Local Law 144.

## Setup & Run

Since the application is a pure frontend tool, there are no dependencies to install and no build steps required.

1. Navigate to the `prism-bias-detector` folder.
2. Open the `index.html` file in any modern web browser (Chrome, Edge, Firefox, Safari).
   - *Tip: You can simply double-click the file, or drag and drop it into an open browser window.*

## How to Test

We have provided three sample datasets in the `datasets/` directory for you to test different scenarios:

1. **`hiring_bias_dataset.csv`**: A dataset predicting hiring outcomes, useful for testing gender and race bias in employment.
2. **`loan_approval_dataset.csv`**: A dataset for financial models, analyzing how income and credit scores correlate with protected attributes during loan approvals.
3. **`medical_treatment_dataset.csv`**: Healthcare data evaluating whether symptom severity and insurance types mask biased treatment recommendations.

**To test the app:**
1. Open `index.html` in your browser.
2. Under "Configure Audit", choose your "Analysis Type" and write a brief description.
3. Select the "Protected Attributes to Audit" (e.g., Gender, Race).
4. Open one of the CSV files from the `datasets/` folder in a text editor (like Notepad), copy the text, and paste it into the Dataset (CSV) text box in the app.
5. Click **"🔍 Run Bias Audit — Free & Instant"** to view the results.
