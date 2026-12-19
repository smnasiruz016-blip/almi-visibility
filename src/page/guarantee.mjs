/**
 * 🔴 RR-474 item 5 · THE ONE "NO GUARANTEE" RULE (owner, 19 Dec 2026: "The only hard line: no false facts, no invented numbers, fees, dates
 * or rules, and no guaranteed rank, score or pass. That is the whole list. Nothing else is banned.").
 * It replaces the four broad PROMISE filters, which also refused honest warnings ("the mistake that will cost you a pass"). It matches only a
 * sentence that GUARANTEES an outcome: a rank, a citation, a score, a grade, a pass, a visa or a job. A sentence that says nobody can
 * guarantee one is honest, and passes. One pattern, used by every filter (src/page, desktop, site).
 */
const WORDS = "rank(?:s|ed|ing|ings)?|first page|page one|top of (?:google|search|a google)|top spot|number one|cited|citations?|indexed|traffic|scores?|grades?|band|pass(?:es|ed|ing)?|visas?|jobs?|registration|results?|success";
const OUTCOME = `(?:\\b(?:${WORDS})\\b|#1\\b)`;
const HONEST = "(?<!\\b(?:no|not|never|nobody|cannot|can't|don't|doesn't|won't|without|neither|nor|isn't|aren't)\\b[^.!?\\n]{0,40})";
export const GUARANTEE = new RegExp([
  `${HONEST}\\bguarantee(?:s|d|ing)?\\b[^.!?\\n]{0,60}${OUTCOME}`,
  `${HONEST}${OUTCOME}[^.!?\\n]{0,40}\\bguaranteed\\b`,
  `${HONEST}\\bguaranteed (?:an? )?[b-e]\\+?(?![\\w'])`, // a guaranteed grade by its letter
  `${HONEST}(?<!\\b(?:be|make) )\\b(?:sure|certain|bound) to (?:rank|pass|score|succeed|be cited|be indexed)\\b`,
  `${HONEST}\\b(?:rank|pass|score) (?:\\S+ ){0,4}for (?:sure|certain)\\b`,
  "\\b100% (?:pass|success|guarantee)",
  `${HONEST}\\bwill (?:rank|be indexed|be cited|get you (?:a|the|your) (?:pass|visa|job|grade|score))\\b`,
  `${HONEST}\\byou(?:'ll| will)(?: definitely| surely| certainly)? (?:pass(?= (?:the |your |this )?(?:\\w+ )?(?:test|exam|first time)\\b|[.!,]|$)|score (?:a |an |at least |above )?\\d|rank\\b|get an? [a-e]\\b|get the job\\b|get your visa\\b)`,
].join("|"), "i");
/** the words that break the rule, or null */
export const guaranteeIn = (text) => GUARANTEE.exec(String(text ?? "").replace(/’/g, "'"))?.[0] ?? null;
