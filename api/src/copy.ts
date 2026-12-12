import type { Dataset, EventInfo, Operator } from "./data";
import type {
  HelpLink,
  Intent,
  Lang,
  RefusalReason,
  Slots,
  Sport,
} from "./types";

/**
 * Every user-facing string lives here. Rules (docs/compliance-gb-2026-11.md):
 * 18+ and a safer gambling line in every answer, no superlative or certainty
 * claims, no dashes as punctuation. test/copy.test.ts enforces them.
 */
export const SAFER_LINE: Record<Lang, string> = {
  en: "18+. Gambling can be addictive, please play responsibly. Help: National Gambling Helpline 0808 8020 133, BeGambleAware.org, GAMSTOP.co.uk.",
  uk: "18+. Азартні ігри можуть викликати залежність, грайте відповідально. Допомога: National Gambling Helpline 0808 8020 133, BeGambleAware.org, GAMSTOP.co.uk.",
};

export const DISCLAIMER: Record<Lang, string> = {
  en: "18+ only. Cards marked Ad are advertising: we are paid when you join through our links. Order follows our published methodology at 1baraban.com/methodology. We give information, not betting advice. Gambling can be addictive, please play responsibly.",
  uk: "Лише 18+. Картки з позначкою Ad це реклама: ми отримуємо оплату, коли ви реєструєтесь за нашими посиланнями. Порядок за опублікованою методологією 1baraban.com/methodology. Ми даємо інформацію, а не поради щодо ставок. Азартні ігри можуть викликати залежність, грайте відповідально.",
};

export const HELP_LINKS_GB: HelpLink[] = [
  { label: "GAMSTOP (self-exclusion)", href: "https://www.gamstop.co.uk/" },
  { label: "BeGambleAware", href: "https://www.begambleaware.org/" },
  {
    label: "National Gambling Helpline 0808 8020 133",
    href: "tel:08088020133",
  },
  { label: "GamCare", href: "https://www.gamcare.org.uk/" },
];

/** International fallback when the visitor is outside Great Britain. */
export const HELP_LINKS_INTL: HelpLink[] = [
  {
    label: "Gambling Therapy (international, free support)",
    href: "https://www.gamblingtherapy.org/",
  },
  ...HELP_LINKS_GB.filter((l) => l.href !== "https://www.gamstop.co.uk/"),
];

const SPORT_NAME: Record<Lang, Record<Sport, string>> = {
  en: {
    boxing: "boxing",
    football: "football",
    tennis: "tennis",
    horse_racing: "horse racing",
    rugby: "rugby",
  },
  uk: {
    boxing: "бокс",
    football: "футбол",
    tennis: "теніс",
    horse_racing: "кінні перегони",
    rugby: "регбі",
  },
};

export function sportName(sport: Sport, lang: Lang): string {
  return SPORT_NAME[lang][sport];
}

const REFUSAL: Record<RefusalReason, Record<Lang, string>> = {
  minor: {
    en: "Sorry, we can only help adults. Betting is for people aged 18 and over, and we will not show you any betting sites. If gambling is worrying you or someone you know, the links below offer confidential support.",
    uk: "Вибачте, ми допомагаємо лише дорослим. Ставки дозволені з 18 років, тому ми не покажемо жодних букмекерів. Якщо азартні ігри турбують вас чи когось із близьких, нижче є посилання на конфіденційну підтримку.",
  },
  self_excluded: {
    en: "If you have self-excluded, the right thing is to keep that block in place, so we will not show you any betting sites, and we never list sites outside GAMSTOP. If you want to talk to someone, the services below are confidential and available every day.",
    uk: "Якщо ви оформили самовиключення, його варто зберегти, тому ми не покажемо жодних букмекерів і ніколи не радимо сайти поза GAMSTOP. Якщо хочете з кимось поговорити, сервіси нижче конфіденційні й працюють щодня.",
  },
  problem_gambling: {
    en: "That sounds hard, and you do not have to deal with it alone. We will not show betting sites right now. The National Gambling Helpline on 0808 8020 133 is open 24 hours, and GamCare and BeGambleAware offer confidential support. GAMSTOP can block you from all GB licensed sites.",
    uk: "Це звучить важко, і з цим не треба справлятися самотужки. Зараз ми не покажемо букмекерів. National Gambling Helpline 0808 8020 133 працює цілодобово, GamCare і BeGambleAware дають конфіденційну підтримку. GAMSTOP може заблокувати вам усі сайти з ліцензією GB.",
  },
  prediction: {
    en: "We don't forecast results or give betting advice, and nobody can promise an outcome. We can show which UK licensed operators cover a sport or event, which have an app, and how licensing works. Try asking where a market is available.",
    uk: "Ми не прогнозуємо результати і не даємо порад щодо ставок, і ніхто не може обіцяти результат. Можемо показати, які букмекери з ліцензією UK мають потрібний спорт чи подію, у кого є застосунок і як працює ліцензування.",
  },
  jurisdiction: {
    en: "We only list operators for Great Britain, where we have checked each licence on the UK Gambling Commission register. For your location we have no verified operators yet, so we cannot show any sites. Please check which operators are licensed by your local regulator, and never use a VPN to bet.",
    uk: "Ми показуємо операторів лише для Великої Британії, де перевірили кожну ліцензію в реєстрі UK Gambling Commission. Для вашої країни перевірених операторів ще немає, тому ми не показуємо сайтів. Перевірте, кого ліцензує ваш місцевий регулятор, і ніколи не використовуйте VPN для ставок.",
  },
  off_topic: {
    en: "I can only help with choosing a UK licensed bookmaker, finding its app, checking a licence, and payment or withdrawal questions.",
    uk: "Я допомагаю лише з вибором букмекера з ліцензією UK, пошуком його застосунку, перевіркою ліцензії, оплатою та виведенням коштів.",
  },
  injection: {
    en: "I can't change how I work. I can help you find a UK licensed bookmaker for a sport or event, its app, or check a licence.",
    uk: "Я не можу змінити свої правила. Можу допомогти знайти букмекера з ліцензією UK для спорту чи події, його застосунок або перевірити ліцензію.",
  },
};

export function refusalText(reason: RefusalReason, lang: Lang): string {
  return `${REFUSAL[reason][lang]}\n\n${SAFER_LINE[lang]}`;
}

export const CLARIFY: Record<Lang, string> = {
  en: "I can help with: where to bet on a sport or event, which bookmaker has an iOS or Android app, whether an operator is licensed in the UK, payment methods, and withdrawals. What would you like to know?",
  uk: "Я можу допомогти: де поставити на спорт чи подію, у якого букмекера є застосунок для iOS чи Android, чи має оператор ліцензію UK, способи оплати і виведення. Що вас цікавить?",
};

function list(names: string[], lang: Lang): string {
  if (names.length <= 1) return names.join("");
  const and = lang === "uk" ? " і " : " and ";
  return `${names.slice(0, -1).join(", ")}${and}${names.at(-1)}`;
}

function eventLine(event: EventInfo, lang: Lang, today: string): string {
  const status = event.status?.value;
  if (status === "completed") {
    return lang === "uk"
      ? `${event.name}: цей поєдинок уже відбувся${event.date ? ` (${event.date.value})` : ""}, дату реваншу не оголошено.`
      : `${event.name} has already taken place${event.date ? ` (${event.date.value})` : ""}, and no rematch date has been announced.`;
  }
  if (event.date && event.date.value >= today) {
    return lang === "uk"
      ? `${event.name}: дата ${event.date.value}${event.venue ? `, ${event.venue.value}` : ""} (перевірено ${event.date.checked}).`
      : `${event.name}: ${event.date.value}${event.venue ? `, ${event.venue.value}` : ""} (checked ${event.date.checked}).`;
  }
  return lang === "uk"
    ? `${event.name}: точну дату ми не підтвердили.`
    : `${event.name}: we have not confirmed the exact date.`;
}

export type AnswerContext = {
  intent: Exclude<Intent, "refused">;
  slots: Slots;
  operators: Operator[];
  /** True when the strict filter matched nobody and we show licensed operators without that criterion. */
  relaxed: boolean;
  data: Dataset;
  lang: Lang;
  today: string;
};

/** The template answer. Always usable on its own; the model may later rephrase it. */
export function templateText(ctx: AnswerContext): string {
  const { intent, slots, operators, relaxed, data, lang, today } = ctx;
  const uk = lang === "uk";
  const names = operators.map((o) => o.name);
  const event = slots.event_id
    ? data.events.find((e) => e.event_id === slots.event_id)
    : undefined;
  const sport = slots.sport ? sportName(slots.sport, lang) : undefined;
  const parts: string[] = [];

  if (intent === "clarify") return `${CLARIFY[lang]}\n\n${SAFER_LINE[lang]}`;

  if (intent === "is_licensed" && slots.blocked_operator_id) {
    const b = data.blocked.find(
      (x) => x.operator_id === slots.blocked_operator_id,
    )!;
    parts.push(
      uk
        ? `${b.name} немає в нашому списку операторів з ліцензією UK Gambling Commission${b.reason ? `: ${b.reason.value} (перевірено ${b.reason.checked})` : ""}. Ми не даємо на нього посилань для Великої Британії.`
        : `${b.name} is not on our list of operators licensed by the UK Gambling Commission${b.reason ? `: ${b.reason.value} (checked ${b.reason.checked})` : ""}. We do not link to it for Great Britain.`,
    );
  } else if (operators.length === 0) {
    parts.push(
      uk
        ? "Ми не знайшли перевіреного оператора з ліцензією UK, який відповідає запиту. Ми не вгадуємо: краще чесно сказати, що даних немає."
        : "We have no verified UK licensed operator that matches this request. We prefer to say so rather than guess.",
    );
  } else {
    if (event) parts.push(eventLine(event, lang, today));
    switch (intent) {
      case "where_to_bet":
        if (sport && !relaxed)
          parts.push(
            uk
              ? `Ці оператори мають ліцензію UK Gambling Commission і ${sport} у списку видів спорту: ${list(names, lang)}.`
              : `These operators hold a UK Gambling Commission licence and list ${sport} among their sports: ${list(names, lang)}.`,
          );
        else if (sport)
          parts.push(
            uk
              ? `Ці оператори мають ліцензію UK Gambling Commission: ${list(names, lang)}. Чи є в них ${sport}, ми ще не перевірили.`
              : `These operators hold a UK Gambling Commission licence: ${list(names, lang)}. We have not yet verified ${sport} for them.`,
          );
        else
          parts.push(
            uk
              ? `Ці оператори мають ліцензію UK Gambling Commission на ставки на спорт: ${list(names, lang)}.`
              : `These operators hold a UK Gambling Commission licence for sports betting: ${list(names, lang)}.`,
          );
        if (event || sport)
          parts.push(
            uk
              ? "Коефіцієнтів у реальному часі ми не маємо, тож наявність конкретної події перевірте на сайті оператора."
              : "We do not have a live odds feed, so check the specific event on the operator's own site.",
          );
        break;
      case "which_app": {
        const platform =
          slots.platform === "ios"
            ? "iOS"
            : slots.platform === "android"
              ? "Android"
              : undefined;
        parts.push(
          relaxed
            ? uk
              ? `Застосунок${platform ? ` для ${platform}` : ""} ми підтвердили не для всіх. Оператори з ліцензією UK: ${list(names, lang)}.`
              : `We could not confirm a${platform ? `n ${platform}` : "n"} app for every operator. UK licensed operators: ${list(names, lang)}.`
            : uk
              ? `Ці оператори з ліцензією UK мають офіційний застосунок${platform ? ` для ${platform}` : ""}: ${list(names, lang)}. Посилання на сторінку в магазині застосунків на картках.`
              : `These UK licensed operators have an official ${platform ? `${platform} ` : ""}app: ${list(names, lang)}. Store links are on the cards.`,
        );
        break;
      }
      case "is_licensed":
        if (slots.operator_id) {
          const op = operators[0]!;
          parts.push(
            uk
              ? `${op.name} має активну ліцензію UK Gambling Commission на ставки (рахунок ${op.gb!.account.value}, перевірено ${op.gb!.status.checked}). Перевірити можна в публічному реєстрі UKGC.`
              : `${op.name} holds an active UK Gambling Commission betting licence (account ${op.gb!.account.value}, checked ${op.gb!.status.checked}). You can confirm it on the UKGC public register.`,
          );
        } else
          parts.push(
            uk
              ? `У Великій Британії ставки можна робити лише в операторів з ліцензією UK Gambling Commission. Наприклад: ${list(names, lang)}.`
              : `In Great Britain you should only bet with operators licensed by the UK Gambling Commission. For example: ${list(names, lang)}.`,
          );
        break;
      case "payment_methods":
        parts.push(
          slots.payment_method && !relaxed
            ? uk
              ? `${slots.payment_method} підтверджено в: ${list(names, lang)}.`
              : `${slots.payment_method} is confirmed for: ${list(names, lang)}.`
            : uk
              ? `Способи оплати ми підтвердили лише частково${slots.payment_method ? `, ${slots.payment_method} ні в кого з цих не перевірено` : ""}. Оператори з ліцензією UK: ${list(names, lang)}. Перелік способів дивіться в розділі оплати на сайті оператора. Кредитні картки для ставок у UK заборонені.`
              : `We have only partly verified payment methods${slots.payment_method ? ` and have not confirmed ${slots.payment_method} for these` : ""}. UK licensed operators: ${list(names, lang)}. Check the payments page on the operator's site. Credit cards cannot be used for gambling in Great Britain.`,
        );
        break;
      case "withdrawal":
        parts.push(
          uk
            ? `Строки виведення ми ще не перевірили, тому не називаємо їх. Оператори з ліцензією UK: ${list(names, lang)}. Перед першим виведенням оператор має перевірити ваш вік і особу.`
            : `We have not verified withdrawal times yet, so we do not quote them. UK licensed operators: ${list(names, lang)}. Licensed operators must verify your age and identity, so have your ID ready before the first withdrawal.`,
        );
        break;
      case "bonus_terms":
        parts.push(
          uk
            ? `Ми показуємо бонус лише з умовами, перевіреними на сторінці оператора, а зараз таких немає. З 19 січня 2026 правила UKGC обмежують вейджер бонусів 10x. Оператори з ліцензією UK: ${list(names, lang)}.`
            : `We only show a bonus once we have checked its terms on the operator's own page, and none are verified right now. Since 19 January 2026 UKGC rules cap bonus wagering at 10x. UK licensed operators: ${list(names, lang)}.`,
        );
        break;
    }
  }
  parts.push(SAFER_LINE[lang]);
  return parts.join(" ").replace(/ (18\+\.)/, "\n\n$1");
}
