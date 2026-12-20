# SpendWise AI — Natural-Language Daily Expense & Split Assistant

**SpendWise AI** solves an everyday friction point: logging micro-expenses, messy bills, and shared splits takes too many clicks in traditional apps. With SpendWise AI, you type or speak naturally (*"Paid 180 for auto, 450 groceries via UPI, 1200 dinner split with Rahul and Priya"*) and an in-browser AI parses, categorizes, splits, and visualizes everything in seconds.

## Key Features
- **Natural-Language & Voice Logging:** Parse multiple expenses from a single sentence or voice note (Web Speech API).
- **100% Client-Side Neural AI:** Uses `@huggingface/transformers` (`Xenova/all-MiniLM-L6-v2`, quantized `q8`) running in-browser via WebAssembly—no backend or API key needed.
- **Semantic Search:** Search by meaning rather than exact words (e.g., searching *"morning caffeine"* finds *"85 for latte"*).
- **Automatic Bill Splitting:** Detects phrases like `split with Rahul and Priya` and tracks your net share vs. what friends owe you.
- **Optional Gemini BYOK Mode:** Bring your own Google Gemini API key (stored strictly in your browser `localStorage`) for generative extraction and AI Coach Q&A.
- **Zero-Build Deployment:** Pure HTML, CSS, and ES Modules—deploys directly on GitHub Pages.

## Project Documentation
- [Product Requirements Document (PRD)](./docs/PRD.md)
- [Technical Architecture & Privacy Model](./docs/ARCHITECTURE.md)
- [User Guide](./docs/USER_GUIDE.md)

## Run Locally
Because the project uses ES Modules (`type="module"`), serve it over a local HTTP server:
```bash
# Using Python
python3 -m http.server 8080

# Or using Node.js
npx serve .
```
Then open `http://localhost:8080`.

## Deploy to GitHub Pages
1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.