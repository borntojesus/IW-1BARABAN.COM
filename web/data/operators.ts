// Operator records for the static site.
// Rule: every fact shown on a page comes from a source we read, with the date we read it.
// Field-level sources live in docs/sources/ukgc.json. Anything not verified there is left out.
// Only operators with a UK Gambling Commission licence (active or historical) are listed;
// offshore-only operators are not reviewed on this GB-facing site.

export type Vertical = "casino" | "sportsbook" | "poker" | "slot";

// A bonus is shown only with the URL of the operator's own terms and the date we read them.
export type Bonus = {
  headline: string;
  source: string;
  checked: string;
};

export type SourcedFact = {
  label: string;
  value: string;
  source: string;
  checked: string;
};

export type Operator = {
  slug: string;
  name: string;
  legalName?: string;
  parent?: string;
  websiteUrl: string;
  // null = no outbound link: no /go rule is generated and no CTA is shown.
  affiliateUrl: string | null;
  logo?: string;
  screenshot?: string;
  tagline: string;
  tldr: string;
  verticals: Vertical[];
  licenses: {
    authority: string;
    number?: string;
    registerUrl: string;
    tier: "tier1" | "tier2" | "offshore";
    status?: "active" | "surrendered";
    checked: string;
  }[];
  bonuses: Bonus[];
  facts: SourcedFact[];
  pros: string[];
  cons: string[];
  tags: string[];
  // Date the facts on this record were last checked at their sources.
  lastVerified: string;
};

export const editorialByline = "1baraban editorial team";

export const bonusFallbackNotice =
  "See current offer terms on the operator's site. 18+, T&Cs apply.";

export const mockOperators: Operator[] = [
  {
    slug: "leovegas",
    name: "LeoVegas",
    legalName: "LeoVegas Gaming PLC",
    parent: "MGM Resorts International",
    websiteUrl: "https://www.leovegas.co.uk",
    affiliateUrl: "https://leovegas.com/?aff=1baraban",
    tagline: "UK licensed casino and sportsbook",
    tldr: "LeoVegas is run by LeoVegas Gaming PLC, which holds UK Gambling Commission licence 39198 for casino, bingo and general betting. The group is owned by MGM Resorts International. The Gambling Commission fined the operator £1.32m in 2022 for anti money laundering and social responsibility failings. We have not yet verified its payment methods, withdrawal times or current offers at the source.",
    verticals: ["casino", "sportsbook", "slot"],
    licenses: [
      {
        authority: "UK Gambling Commission",
        number: "39198",
        registerUrl:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/39198",
        tier: "tier1",
        status: "active",
        checked: "2026-11-07",
      },
    ],
    bonuses: [],
    facts: [
      {
        label: "Licence holder",
        value: "LeoVegas Gaming PLC, UKGC account 39198",
        source:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/39198",
        checked: "2026-11-07",
      },
      {
        label: "Licensed activities",
        value: "Casino, bingo, general betting (real event), virtual event",
        source:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/39198",
        checked: "2026-11-07",
      },
      {
        label: "GB domain",
        value: "leovegas.co.uk (leovegas.com is listed as inactive for GB)",
        source:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/domain-names/39198",
        checked: "2026-11-07",
      },
      {
        label: "Regulatory action",
        value: "£1.32m penalty and official warning, August 2022",
        source:
          "https://www.gamblingcommission.gov.uk/news/article/online-operator-leovegas-fined-gbp1-2-million",
        checked: "2026-11-07",
      },
    ],
    pros: [
      "Active UK Gambling Commission licence 39198 (register checked 7 Nov 2026)",
      "Licence covers casino and sports betting",
    ],
    cons: [
      "Fined £1.32m by the Gambling Commission in 2022 for anti money laundering and social responsibility failings",
      "Payment methods, withdrawal times and offer terms not yet verified at the source",
    ],
    tags: ["ukgc", "casino", "sportsbook"],
    lastVerified: "2026-11-07",
  },
  {
    slug: "mr-green",
    name: "Mr Green",
    legalName: "Mr Green Limited",
    parent: "Evoke plc (via William Hill)",
    websiteUrl: "https://mrgreen.com",
    logo: "/operators/mr-green/logo.svg",
    screenshot: "/operators/mr-green/screenshot.webp",
    // UKGC licence 39264 surrendered 28 Oct 2024 (docs/sources/ukgc.json): no GB
    // offering, so no outbound link from this GB-facing site.
    affiliateUrl: null,
    tagline: "No longer licensed in Great Britain",
    tldr: "Mr Green Limited surrendered its UK Gambling Commission licence (39264) on 28 October 2024 and no longer offers gambling in Great Britain. The brand belongs to Evoke plc through William Hill. We keep this page so readers can see the licence history. We do not link to the operator.",
    verticals: ["casino", "slot"],
    licenses: [
      {
        authority: "UK Gambling Commission",
        number: "39264",
        registerUrl:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/39264",
        tier: "tier1",
        status: "surrendered",
        checked: "2026-11-07",
      },
    ],
    bonuses: [],
    facts: [
      {
        label: "UK licence status",
        value:
          "Surrendered 28 Oct 2024 (casino from 1 Nov 2014, bingo from 7 Jul 2017)",
        source:
          "https://www.gamblingcommission.gov.uk/public-register/business/detail/39264",
        checked: "2026-11-07",
      },
    ],
    pros: [],
    cons: [
      "UK Gambling Commission licence surrendered on 28 Oct 2024, not available to players in Great Britain",
    ],
    tags: ["casino"],
    lastVerified: "2026-11-07",
  },
];

export const operatorsBySlug = (): Record<string, Operator> =>
  Object.fromEntries(mockOperators.map((op) => [op.slug, op]));

// Alphabetical by name. No numeric ranking and no paid placement.
export const sortOperators = (ops: Operator[]): Operator[] =>
  [...ops].sort((a, b) => a.name.localeCompare(b.name, "en"));

export const operatorsByVertical = (vertical: Vertical): Operator[] =>
  sortOperators(mockOperators.filter((op) => op.verticals.includes(vertical)));

// Licences that are still in force (a surrendered licence is never shown as active).
export const activeLicenses = (op: Operator): Operator["licenses"] =>
  op.licenses.filter((l) => l.status !== "surrendered");

// Plain notice shown instead of the outbound CTA when affiliateUrl is null.
export const noOutboundNotice = (op: Operator): string =>
  op.licenses.some(
    (l) => l.status === "surrendered" && l.authority.includes("UK"),
  )
    ? "No longer licensed in Great Britain. We do not link to it."
    : "We do not link to this operator.";
