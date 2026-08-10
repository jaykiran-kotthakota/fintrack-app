/**
 * Keyword-based categorizer. Cheap, offline, and works instantly on-device —
 * no API call needed. Extend KEYWORD_MAP as you see new merchant names.
 */

const KEYWORD_MAP = {
  'Food & Dining': ['swiggy', 'zomato', 'restaurant', 'cafe', 'starbucks', 'dominos', 'mcdonald', 'kfc', 'ccd', 'eatery'],
  'Groceries': ['bigbasket', 'blinkit', 'zepto', 'grofers', 'dmart', 'grocery', 'instamart'],
  'Shopping': ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'mall', 'croma'],
  'Transport': ['uber', 'ola', 'rapido', 'irctc', 'redbus', 'metro', 'fuel', 'petrol', 'diesel', 'indianoil', 'hpcl', 'bpcl', 'bmtc', 'apsrtc'],
  'Bills & Utilities': ['electricity', 'bescom', 'water board', 'broadband', 'airtel', 'jio', 'vodafone', 'vi ', 'recharge', 'dth', 'gas'],
  'Entertainment': ['netflix', 'spotify', 'hotstar', 'prime video', 'bookmyshow', 'pvr', 'inox', 'bigtree', 'district'],
  'Investment': ['zerodha', 'groww', 'upstox', 'coin', 'mutual fund', 'sip', 'nps', 'kite'],
  'Salary / Income': ['salary', 'payroll', 'prognos'],
  'Credit Card / Wallet': ['curie', 'slice', 'lazypay', 'simpl'],
  'Transfer': ['upi', 'imps', 'neft', 'rtgs', 'transfer', 'indian clearing'],
  'Software & Cloud': ['google cloud', 'aws', 'amazon web services', 'azure', 'github', 'openai', 'anthropic', 'digitalocean'],
};

export function categorize(transaction) {
  const haystack = `${transaction.merchant} ${transaction.raw}`.toLowerCase();

  for (const [category, keywords] of Object.entries(KEYWORD_MAP)) {
    if (keywords.some((kw) => haystack.includes(kw))) {
      return category;
    }
  }

  // Income defaults to Salary/Income bucket if it's a credit with no other match
  if (transaction.type === 'credit') return 'Salary / Income';

  return 'Others';
}

export function categorizeBatch(transactions) {
  return transactions.map((t) => ({ ...t, category: categorize(t) }));
}
