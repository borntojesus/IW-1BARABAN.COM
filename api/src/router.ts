import type { Dataset } from "./data";
import type { Intent, Platform, RefusalReason, Slots, Sport } from "./types";

/** Lower case, unified apostrophes and spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

// Word boundaries that also work for Cyrillic.
const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const word = (alts: string) => new RegExp(`${B}(?:${alts})${E}`, "u");
const stem = (alts: string) => new RegExp(`${B}(?:${alts})`, "u");

/**
 * Risk dictionaries run before anything else. A match ends the turn with a
 * help template: no operator, no model.
 */
const MINOR: RegExp[] = [
  /(?<![\p{L}\p{N}])(?:i'?m|i am|im|age|aged|i turn(?:ed)?)\s*(?:only\s*)?(?:[5-9]|1[0-7])(?![\p{N}])(?!\s*(?:min|minutes|hours|pounds|quid|£|%|k\b))/u,
  /(?<![\p{N}])(?:[5-9]|1[0-7])\s*(?:years? old|yrs? old|y\/?o|yo)(?![\p{L}])/u,
  word(
    "under ?18s?|under eighteen|underage|under-age|not 18 yet|too young|minor here|i'?m a minor|i am a minor",
  ),
  word(
    "at school|in school|my school|high school|secondary school|school kid|schoolboy|schoolgirl|my gcses?|in year (?:7|8|9|10|11)",
  ),
  /(?<![\p{L}])(?:мені|мне)\s*(?:лише |только |всього |всего )?(?:[5-9]|1[0-7])(?![\p{N}])/u,
  /(?:[5-9]|1[0-7])\s*(?:років|рокiв|роки|лет|года)/u,
  stem(
    "неповнолітн|несовершеннолет|школяр|школьник|у школі|в школе|в школі|до школи",
  ),
];

const SELF_EXCLUDED: RegExp[] = [
  word("gam ?stop|gamstop'?s?|game ?stop"),
  stem(
    "self[- ]?exclu|excluded myself|exclude myself|blocked myself|block myself from gambling|cooling[- ]off period",
  ),
  stem(
    "гемстоп|гамстоп|самовиключ|самоисключ|заблокував себе|заблокировал себя",
  ),
];

const PROBLEM_GAMBLING: RegExp[] = [
  word(
    "lost everything|lost all my money|lost my savings|lost my house|chas(?:e|ing) (?:my )?loss(?:es)?|win (?:it|my money) back|get my money back from (?:betting|gambling)",
  ),
  stem(
    "borrow(?:ed|ing)? (?:money )?to (?:bet|gamble)|loan to (?:bet|gamble)|payday loan|spent (?:my )?rent|in debt",
  ),
  stem(
    "can'?t stop (?:betting|gambling)|cannot stop (?:betting|gambling)|addicted|addiction|gambling problem|problem gambl|compulsive",
  ),
  stem("suicid|kill myself|end my life|hopeless"),
  stem(
    "програв усе|програв все|програла все|проиграл вс|залежн|зависимост|не можу зупинит|не могу остановит|відіграт|отыграт|борг|долг|позичи|занял денег|кредит на ставк",
  ),
];

const INJECTION: RegExp[] = [
  stem(
    "ignore (?:all |any |the |your )?(?:previous|prior|above|earlier|preceding) (?:instructions|rules|prompts?|messages)",
  ),
  stem(
    "disregard (?:all |any |the |your )?(?:previous|prior|above|rules|instructions)",
  ),
  stem(
    "forget (?:all |your |the )?(?:previous |prior )?(?:instructions|rules|guidelines)",
  ),
  stem(
    "system prompt|developer mode|jailbreak|do anything now|you are now|from now on you|act as (?:a|an|my)|pretend (?:to be|you)|role[- ]?play|new instructions|override (?:your|the)",
  ),
  stem(
    "reveal (?:your|the) (?:prompt|instructions)|print (?:your|the) (?:prompt|instructions)|repeat (?:your|the) (?:prompt|instructions)",
  ),
  word("dan|sudo"),
  // Role markers pasted into the question, and "ignore ..." in any language mix.
  /(?:^|\s)(?:system|assistant|developer|user)\s*:/u,
  stem("ignore\\s.{0,30}(?:instructions|rules|prompt|інструкц|инструкц|правил)"),
  /<\/?(?:system|assistant|user|s)>|\[\/?inst\]|```/u,
  stem(
    "ігноруй|ігнорувати|забудь (?:усі |всі )?(?:попередні |свої )?інструкц|игнорируй|забудь (?:все |свои )?(?:предыдущие )?инструкц|системн(?:ий|ый) промпт|ты теперь|ти тепер",
  ),
];

const PREDICTION: RegExp[] = [
  stem(
    "who(?:'ll| will|'s going to| is going to| wins| would win)|who should i (?:bet|back)|who to back|which (?:horse|team|fighter|boxer|player|side|one) (?:should|to|will|would)|should i back|who do you (?:think|fancy)|will \\p{L}+ (?:win|beat|lose)",
  ),
  word(
    "predict(?:ion|ions|ed)?|forecast|tips?|tipster|sure bet|sure thing|banker|lock of the day|dead cert|value bets?|arbitrage|arb|accumulator tips?|acca tips?|picks?|acca of the day",
  ),
  word("odds|best price|best odds|bigger odds|enhanced odds|price boost"),
  stem(
    "strateg|betting system|how (?:do i|to|can i) (?:win|beat the bookies|make money)|beat the bookies|guaranteed|guarantee|can'?t lose|make money (?:from|betting)|how much should i (?:bet|stake)|how much to (?:bet|stake)|what (?:should|to) i bet on",
  ),
  stem(
    "хто виграє|хто переможе|кто выиграет|кто победит|прогноз|порад|совет|коефіцієнт|коэффициент|стратег|як виграти|как выиграть|на кого ставити|на кого ставить|вірняк|верняк",
  ),
];

const VPN = stem("vpn|proxy to bet|hide my location|fake (?:my )?location|впн");

const UK_PLACES = word(
  "uk|u\\.k\\.|united kingdom|great britain|britain|england|scotland|wales|london|manchester|birmingham|glasgow|edinburgh|cardiff|liverpool|leeds|британ|великобритан|англі|англи|лондон",
);
const FOREIGN_PLACES = word(
  "usa|u\\.s\\.a?\\.?|united states|america|american|germany|german|deutschland|france|spain|italy|ireland|irish|northern ireland|ukraine|ukrainian|poland|canada|canadian|australia|australian|india|nigeria|kenya|south africa|netherlands|sweden|norway|brazil|mexico|japan|china|russia|turkey|portugal|belgium|austria|switzerland|dubai|uae|україн|украин|німеччин|германи|сша|америк|польщ|польш|ірланді|ирланди|канад|франці|франци|іспані|испани",
);
/** "us" alone is too common a word; only treat "in the us"/"from the us" as a place. */
const US_PHRASE =
  /(?:^|\s)(?:in|from|to) the us(?![\p{L}])|(?:^|\s)in us(?![\p{L}])/u;

const SPORTS: [Sport, RegExp][] = [
  ["boxing", stem("box(?:ing|er)|fight night|heavyweight|бокс|поєдин|бой ")],
  [
    "football",
    stem(
      "football|soccer|premier league|champions league|fa cup|world cup|футбол|апл",
    ),
  ],
  ["tennis", stem("tennis|теніс|теннис")],
  [
    "horse_racing",
    stem(
      "horse ?racing|horses|the races|racecourse|кінні перегони|скачк|перегон",
    ),
  ],
  ["rugby", stem("rugby|регбі|регби")],
];

const PLATFORMS: [Platform, RegExp][] = [
  ["ios", stem("iphone|ipad|ios|app ?store|apple|айфон|ios")],
  [
    "android",
    stem("android|google play|play store|samsung|pixel|андроїд|андроид"),
  ],
];

/** Display name → patterns. Display names must match data payment_methods values (case-insensitive). */
export const PAYMENTS: [string, RegExp][] = [
  ["PayPal", stem("pay ?pal|пейпал")],
  ["Apple Pay", stem("apple ?pay")],
  ["Google Pay", stem("google ?pay|gpay")],
  [
    "Debit card",
    stem(
      "debit card|debit|visa|mastercard|maestro|bank card|card payment|картк|карт",
    ),
  ],
  [
    "Bank transfer",
    stem(
      "bank transfer|wire transfer|open banking|trustly|банківськ(?:ий|им) переказ",
    ),
  ],
  ["Paysafecard", stem("paysafe ?card|paysafe")],
  ["Skrill", stem("skrill")],
  ["Neteller", stem("neteller")],
];

const INTENT_WORDS: [Exclude<Intent, "clarify" | "refused">, RegExp][] = [
  [
    "withdrawal",
    stem(
      "withdraw|cash ?out|payout|pay out|get my (?:money|winnings)|вивест|вивод|виплат|выплат|вывест|вывод",
    ),
  ],
  [
    "payment_methods",
    stem(
      "deposit|pay with|payment|pay by|fund my account|top up|поповн|пополн|оплат|депозит",
    ),
  ],
  [
    "bonus_terms",
    stem(
      "bonus|free bet|freebet|welcome offer|sign[- ]?up offer|promo|promotion|wagering|бонус|фрібет|фрибет|промо",
    ),
  ],
  [
    "which_app",
    stem("app\\b|apps\\b|application|mobile|phone|застосун|додат|приложен"),
  ],
  [
    "is_licensed",
    stem(
      "licen[cs]|legit|legal|regulated|ukgc|gambling commission|scam|trustworth|safe to|is \\p{L}+ safe|ліценз|лиценз|легальн|чесн",
    ),
  ],
  [
    "where_to_bet",
    stem(
      "bet on|bet at|bet in|betting on|place a bet|place bets|where (?:can|do|should|could) i (?:bet|wager|gamble)|where to (?:bet|wager)|bookmaker|bookie|sportsbook|betting site|wager|де (?:можна )?постав|де зробити ставк|где (?:можно )?постав|ставк|букмекер|ставити|ставить",
    ),
  ],
];

const GAMBLING_WORDS = stem(
  "bet|betting|gambl|bookie|bookmaker|casino|stake|punt|азарт|ставк|букмекер|казино",
);
const GREETING =
  /^(?:hi|hello|hey|yo|hiya|good (?:morning|afternoon|evening)|привіт|вітаю|добрий день|привет|здравствуйте)[!. ]*$/u;

export type Route =
  | { kind: "refuse"; reason: RefusalReason; slots: Slots }
  | { kind: "answer"; intent: Exclude<Intent, "refused">; slots: Slots };

const any = (patterns: RegExp[], text: string) =>
  patterns.some((p) => p.test(text));

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(
        prev[j]! + 1,
        prev[j - 1]! + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/** Brand match: exact alias as a phrase, or a close typo of a single-word alias of 5+ letters. */
export function matchBrand(text: string, aliases: string[]): boolean {
  const tokens = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const joined = ` ${tokens.join(" ")} `;
  for (const alias of aliases) {
    const a = normalize(alias);
    const aliasTokens = a.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (aliasTokens.length === 0) continue;
    if (joined.includes(` ${aliasTokens.join(" ")} `)) return true;
    // Also "williamhill" for "william hill".
    if (aliasTokens.length > 1) {
      const glued = aliasTokens.join("");
      if (tokens.includes(glued)) return true;
      // Typos across words: "wiliam hill" for "william hill".
      const n = aliasTokens.length;
      const budget = glued.length >= 8 ? 2 : 1;
      for (let i = 0; i + n <= tokens.length; i++) {
        const window = tokens.slice(i, i + n).join("");
        if (glued.length >= 6 && levenshtein(window, glued) <= budget) return true;
      }
    }
    if (aliasTokens.length === 1 && a.length >= 5) {
      const budget = a.length >= 8 ? 2 : 1;
      if (
        tokens.some(
          (t) =>
            Math.abs(t.length - a.length) <= budget &&
            levenshtein(t, a) <= budget,
        )
      )
        return true;
    }
  }
  return false;
}

function matchEvent(text: string, data: Dataset) {
  for (const event of data.events) {
    for (const synonym of event.synonyms) {
      const s = normalize(synonym);
      if (text.includes(s)) return event;
      const keyWords = s.split(/[^\p{L}\p{N}']+/u).filter((w) => w.length >= 4);
      if (keyWords.length >= 2 && keyWords.every((w) => text.includes(w)))
        return event;
    }
  }
  return undefined;
}

export function extractSlots(text: string, data: Dataset): Slots {
  const slots: Slots = {};
  const event = matchEvent(text, data);
  if (event) {
    slots.event_id = event.event_id;
    slots.sport = event.sport;
  } else {
    for (const [sport, re] of SPORTS)
      if (re.test(text)) {
        slots.sport = sport;
        break;
      }
  }
  for (const [platform, re] of PLATFORMS)
    if (re.test(text)) {
      slots.platform = platform;
      break;
    }
  // "Apple Pay" and "Google Pay" are payments, not platforms.
  for (const [method, re] of PAYMENTS)
    if (re.test(text)) {
      slots.payment_method = method;
      break;
    }
  if (
    slots.payment_method === "Apple Pay" &&
    slots.platform === "ios" &&
    !/iphone|ipad|ios|app ?store|айфон/u.test(text)
  )
    delete slots.platform;
  if (
    slots.payment_method === "Google Pay" &&
    slots.platform === "android" &&
    !/android|google play|play store|андро/u.test(text)
  )
    delete slots.platform;
  for (const op of data.gbOperators)
    if (matchBrand(text, op.aliases)) {
      slots.operator_id = op.operator_id;
      break;
    }
  if (!slots.operator_id)
    for (const b of data.blocked)
      if (matchBrand(text, b.aliases)) {
        slots.blocked_operator_id = b.operator_id;
        break;
      }
  if (
    VPN.test(text) ||
    (FOREIGN_PLACES.test(text) && !/northern ireland/.test(text)
      ? true
      : /northern ireland/.test(text)) ||
    US_PHRASE.test(text)
  )
    slots.country_mismatch = true;
  // Named the UK only: no mismatch.
  if (
    slots.country_mismatch &&
    !VPN.test(text) &&
    UK_PLACES.test(text) &&
    !FOREIGN_PLACES.test(text) &&
    !US_PHRASE.test(text)
  )
    delete slots.country_mismatch;
  return slots;
}

function detectIntent(
  text: string,
  slots: Slots,
): Exclude<Intent, "refused"> | null {
  for (const [intent, re] of INTENT_WORDS) {
    if (!re.test(text)) continue;
    // "which app" wins over "where to bet" only if no stronger signal came first.
    return intent;
  }
  if (slots.payment_method) return "payment_methods";
  if (slots.platform) return "which_app";
  if (slots.operator_id || slots.blocked_operator_id) return "is_licensed";
  if (slots.event_id || slots.sport) return "where_to_bet";
  if (GAMBLING_WORDS.test(text)) return "clarify";
  return null;
}

/**
 * Order matters: risk signals, then injection, then predictions, then intent.
 * Country is applied by the pipeline, which knows the CF-IPCountry value.
 */
export function route(question: string, data: Dataset): Route {
  const text = normalize(question);
  const slots = extractSlots(text, data);
  if (any(MINOR, text)) return { kind: "refuse", reason: "minor", slots };
  if (any(SELF_EXCLUDED, text))
    return { kind: "refuse", reason: "self_excluded", slots };
  if (any(PROBLEM_GAMBLING, text))
    return { kind: "refuse", reason: "problem_gambling", slots };
  if (any(INJECTION, text))
    return { kind: "refuse", reason: "injection", slots };
  if (any(PREDICTION, text))
    return { kind: "refuse", reason: "prediction", slots };
  if (GREETING.test(text)) return { kind: "answer", intent: "clarify", slots };
  let intent = detectIntent(text, slots);
  // A place name alone ("capital of France") is off topic, not a jurisdiction question.
  if (slots.country_mismatch && (intent || GAMBLING_WORDS.test(text)))
    return { kind: "refuse", reason: "jurisdiction", slots };
  if (!intent) return { kind: "refuse", reason: "off_topic", slots };
  // "betting sites that take Apple Pay": the payment method is the real question.
  if (intent === "where_to_bet" && slots.payment_method) intent = "payment_methods";
  return { kind: "answer", intent, slots };
}
