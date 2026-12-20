// SpendWise AI Engine
// Tier 1: Fast NLP & Split Parser (zero latency)
// Tier 2: In-Browser Neural Embeddings via @huggingface/transformers (Xenova/all-MiniLM-L6-v2)
// Tier 3: Optional BYOK Google Gemini API for advanced extraction & conversational coaching

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';

export const CATEGORIES = [
  {
    name: 'Food & Dining',
    icon: '🍽️',
    profile: 'restaurant dinner lunch breakfast cafe coffee tea snacks biryani pizza swiggy zomato food delivery eating out dessert',
    keywords: ['food', 'dinner', 'lunch', 'breakfast', 'coffee', 'tea', 'chai', 'cafe', 'pizza', 'biryani', 'swiggy', 'zomato', 'snack', 'meal', 'restaurant']
  },
  {
    name: 'Transport & Fuel',
    icon: '🚕',
    profile: 'auto rickshaw cab uber ola metro bus train flight petrol diesel fuel parking toll commute travel ride',
    keywords: ['auto', 'uber', 'ola', 'cab', 'taxi', 'metro', 'bus', 'train', 'petrol', 'diesel', 'fuel', 'parking', 'toll', 'flight', 'rapido']
  },
  {
    name: 'Groceries & Essentials',
    icon: '🛒',
    profile: 'groceries supermarket vegetables fruits milk bread atta rice household essentials blinkit zepto bigbasket instamart kirana',
    keywords: ['grocery', 'groceries', 'milk', 'bread', 'veggies', 'vegetables', 'fruit', 'fruits', 'rice', 'atta', 'blinkit', 'zepto', 'bigbasket', 'supermarket']
  },
  {
    name: 'Bills & Utilities',
    icon: '⚡',
    profile: 'electricity bill water gas internet wifi mobile recharge rent maintenance broadband utility insurance tax',
    keywords: ['bill', 'electricity', 'water', 'gas', 'wifi', 'internet', 'recharge', 'mobile', 'rent', 'broadband', 'maintenance']
  },
  {
    name: 'Shopping & Lifestyle',
    icon: '🛍️',
    profile: 'clothes shoes electronics amazon flipkart myntra online shopping mall gift accessories apparel watch phone',
    keywords: ['clothes', 'shirt', 'shoes', 'amazon', 'flipkart', 'myntra', 'shopping', 'gift', 'jeans', 'electronics', 'headphones']
  },
  {
    name: 'Health & Medical',
    icon: '🩺',
    profile: 'pharmacy medicine doctor clinic hospital dental lab test health wellness gym fitness medical tablets',
    keywords: ['medicine', 'pharmacy', 'doctor', 'hospital', 'clinic', 'gym', 'fitness', 'health', 'dental', 'tablet', 'apollo']
  },
  {
    name: 'Entertainment & Subs',
    icon: '🎬',
    profile: 'movie netflix spotify prime youtube cinema concert game streaming subscription book event ticket',
    keywords: ['movie', 'netflix', 'spotify', 'prime', 'youtube', 'cinema', 'ticket', 'game', 'subscription', 'concert']
  },
  {
    name: 'Other & Misc',
    icon: '📦',
    profile: 'miscellaneous general transfer repair service donation stationery courier laundry',
    keywords: ['misc', 'other', 'repair', 'laundry', 'courier', 'stationery', 'donation']
  }
];

function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class SpendWiseAI {
  constructor() {
    this.embedder = null;
    this.categoryVectors = null;
    this.isReady = false;
    this.isLoading = false;
  }

  async initLocalModel(onStatus) {
    if (this.isReady || this.isLoading) return;
    this.isLoading = true;
    try {
      onStatus?.('loading', 'Loading Neural Model (MiniLM)...');
      const { pipeline } = await import(TRANSFORMERS_CDN);
      this.embedder = await pipeline('feature-extraction', MODEL_ID, {
        dtype: 'q8',
        progress_callback: (progress) => {
          if (progress.status === 'progress' && typeof progress.progress === 'number') {
            onStatus?.('loading', `Downloading Local AI: ${Math.round(progress.progress)}%`);
          }
        }
      });

      this.categoryVectors = [];
      for (const cat of CATEGORIES) {
        const vec = await this.embed(cat.profile);
        this.categoryVectors.push({ name: cat.name, icon: cat.icon, vec });
      }
      this.isReady = true;
      onStatus?.('ready', 'Local Neural AI Ready');
    } catch (err) {
      console.warn('Local Neural AI failed to load, continuing with Instant Heuristic NLP:', err);
      onStatus?.('fallback', 'Instant NLP Mode (Offline)');
    } finally {
      this.isLoading = false;
    }
  }

  async embed(text) {
    if (!this.embedder) return null;
    const output = await this.embedder(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  }

  classifyHeuristic(description) {
    const lower = description.toLowerCase();
    for (const cat of CATEGORIES) {
      if (cat.keywords.some((kw) => lower.includes(kw))) {
        return { category: cat.name, icon: cat.icon, confidence: 0.78, method: 'Rule NLP' };
      }
    }
    return { category: 'Other & Misc', icon: '📦', confidence: 0.4, method: 'Fallback' };
  }

  async classifySemantic(description) {
    if (!this.isReady || !this.categoryVectors) {
      return this.classifyHeuristic(description);
    }

    const queryVec = await this.embed(description);
    let best = { category: 'Other & Misc', icon: '📦', confidence: 0, method: 'Neural AI' };

    for (const item of this.categoryVectors) {
      const score = cosineSimilarity(queryVec, item.vec);
      if (score > best.confidence) {
        best = {
          category: item.name,
          icon: item.icon,
          confidence: Number(score.toFixed(2)),
          method: 'Neural AI'
        };
      }
    }

    // Blend with keyword boost if neural confidence is borderline
    const heuristic = this.classifyHeuristic(description);
    if (best.confidence < 0.25 && heuristic.method === 'Rule NLP') {
      return heuristic;
    }
    return best;
  }

  splitClauses(rawText) {
    // Split on commas, semicolons, newlines, or "and" followed by spend cues/numbers
    return rawText
      .split(/(?:[;\n,]+|\s+and\s+(?=(?:spent|paid|bought|rs\.?|inr|₹|\$|\d)))/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  parseClauseDetails(clause) {
    // Extract amount (handles ₹1,200.50, Rs 450, $20, or plain numbers)
    const amtMatch = clause.match(/(?:₹|rs\.?|inr|\$)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);
    if (!amtMatch) return null;

    const amount = parseFloat(amtMatch[1].replace(/,/g, ''));
    if (isNaN(amount) || amount <= 0) return null;

    // Extract payment method
    let paymentMethod = 'Cash/Other';
    if (/\b(upi|gpay|phonepe|paytm|bhim)\b/i.test(clause)) paymentMethod = 'UPI';
    else if (/\b(card|credit|debit|visa|mastercard)\b/i.test(clause)) paymentMethod = 'Card';
    else if (/\b(netbanking|bank|neft|imps)\b/i.test(clause)) paymentMethod = 'Bank';
    else if (/\b(cash)\b/i.test(clause)) paymentMethod = 'Cash';

    // Extract split friends: "split with Rahul and Priya"
    let splitWith = [];
    const splitMatch = clause.match(/split\s+(?:with|among|between)\s+([a-zA-Z0-9,\s&]+)/i);
    if (splitMatch) {
      splitWith = splitMatch[1]
        .replace(/\b(via|by|on|for)\b.*$/i, '')
        .split(/(?:,|&|\band\b)/i)
        .map((n) => n.trim())
        .filter((n) => n.length > 0);
    }

    // Clean description
    let description = clause
      .replace(amtMatch[0], '')
      .replace(/\b(spent|paid|bought|for|on|via|by|rs\.?|inr|split\s+(?:with|among|between).*$)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!description) description = clause.trim();
    description = description.charAt(0).toUpperCase() + description.slice(1);

    const totalPeople = 1 + splitWith.length;
    const myShare = Number((amount / totalPeople).toFixed(2));
    const owedToMe = Number((amount - myShare).toFixed(2));

    return {
      description,
      amount,
      paymentMethod,
      splitWith,
      myShare,
      owedToMe
    };
  }

  async parseExpenses(rawText, geminiConfig = null) {
    // Use Gemini BYOK if configured
    if (geminiConfig?.apiKey) {
      try {
        return await this.parseWithGemini(rawText, geminiConfig);
      } catch (err) {
        console.warn('Gemini BYOK failed, falling back to Local AI:', err);
      }
    }

    const clauses = this.splitClauses(rawText);
    const results = [];

    for (const clause of clauses) {
      const details = this.parseClauseDetails(clause);
      if (!details) continue;

      const classification = await this.classifySemantic(details.description);
      const vector = this.isReady ? await this.embed(details.description) : null;

      results.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        date: new Date().toISOString().slice(0, 10),
        ...details,
        category: classification.category,
        icon: classification.icon,
        confidence: classification.confidence,
        aiMethod: classification.method,
        vector
      });
    }

    return results;
  }

  async parseWithGemini(rawText, { apiKey, model }) {
    const categoryNames = CATEGORIES.map((c) => c.name).join(', ');
    const prompt = `Extract all expenses from this text into a JSON array.
Each object must have:
- "description": short clean item title
- "amount": number
- "category": strictly one of [${categoryNames}]
- "paymentMethod": one of ["UPI", "Card", "Cash", "Bank", "Cash/Other"]
- "splitWith": array of friend names if split/shared, else []

Return ONLY raw valid JSON array without markdown fences.
Text: """${rawText}"""`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 }
      })
    });

    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleaned = text.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleaned);

    const items = [];
    for (const row of parsed) {
      const catMeta = CATEGORIES.find((c) => c.name === row.category) || CATEGORIES[CATEGORIES.length - 1];
      const splitWith = Array.isArray(row.splitWith) ? row.splitWith : [];
      const amount = Number(row.amount) || 0;
      if (amount <= 0) continue;

      const totalPeople = 1 + splitWith.length;
      const myShare = Number((amount / totalPeople).toFixed(2));
      const owedToMe = Number((amount - myShare).toFixed(2));
      const vector = this.isReady ? await this.embed(row.description) : null;

      items.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        date: new Date().toISOString().slice(0, 10),
        description: row.description || 'Expense',
        amount,
        paymentMethod: row.paymentMethod || 'Cash/Other',
        splitWith,
        myShare,
        owedToMe,
        category: catMeta.name,
        icon: catMeta.icon,
        confidence: 0.98,
        aiMethod: 'Gemini LLM',
        vector
      });
    }
    return items;
  }

  async semanticSearch(query, expenses) {
    const q = query.trim().toLowerCase();
    if (!q) return expenses;

    if (!this.isReady) {
      return expenses.filter(
        (e) =>
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.paymentMethod.toLowerCase().includes(q)
      );
    }

    const qVec = await this.embed(query);
    const scored = [];
    for (const exp of expenses) {
      const expVec = exp.vector || (await this.embed(`${exp.description} ${exp.category}`));
      const sim = cosineSimilarity(qVec, expVec);
      const exactBoost = exp.description.toLowerCase().includes(q) ? 0.35 : 0;
      scored.push({ exp, score: sim + exactBoost });
    }

    return scored
      .filter((item) => item.score >= 0.22)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.exp);
  }

  async askCoach(question, expenses, currency, { apiKey, model }) {
    if (!apiKey) {
      throw new Error('Add a free Google Gemini API key in Settings to chat with the AI Coach.');
    }

    const summary = expenses.map((e) => ({
      date: e.date,
      item: e.description,
      category: e.category,
      total: e.amount,
      myShare: e.myShare,
      splitWith: e.splitWith,
      method: e.paymentMethod
    }));

    const prompt = `You are SpendWise AI, a concise and practical personal finance assistant.
Currency: ${currency}
User expenses JSON: ${JSON.stringify(summary)}
User question: "${question}"
Answer clearly in 2-4 bullet points or short sentences based strictly on the data above.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3 }
      })
    });

    if (!res.ok) throw new Error(`Gemini API Error (${res.status}). Check your API key.`);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
  }
}