<script setup lang="ts">
import { mockOperators, activeLicenses, noOutboundNotice, type Operator } from '~/data/operators'
import { Check, X, Gift, Landmark, BadgeCheck, ClipboardCheck, Layers, ThumbsUp, ThumbsDown, ExternalLink, Scale } from 'lucide-vue-next'

const route = useRoute()
const slug = computed(() => String(route.params.slug))
const operator = computed<Operator | undefined>(() =>
  mockOperators.find(o => o.slug === slug.value)
)

if (!operator.value) {
  throw createError({ statusCode: 404, statusMessage: 'Operator not found', fatal: true })
}

const op = operator.value!

const related = computed(() =>
  mockOperators
    .filter(o =>
      o.slug !== op.slug &&
      o.verticals.some(v => op.verticals.includes(v))
    )
    .slice(0, 3)
)

const primaryBonus = computed(() => op.bonuses[0])
const initials = op.name.slice(0, 2).toUpperCase()

function tierLabel(t: 'tier1' | 'tier2' | 'offshore'): string {
  if (t === 'tier1') return 'Tier-1 (EU/UK regulator)'
  if (t === 'tier2') return 'Tier-2'
  return 'Offshore'
}

function bonusValueAfterWagering(b: typeof primaryBonus.value): string {
  if (!b || !b.bonusEur || !b.wagering) return 'n/a'
  const ev = b.bonusEur * (1 - 0.04 * b.wagering * 0.97)
  if (ev > 0) return `~€${Math.max(0, ev).toFixed(0)} expected value (96% slot RTP, ${b.wagering}× WR)`
  return 'Negative EV at typical 96% RTP: bonus is unlikely to clear profitably'
}

useSeoMeta({
  title: `${op.name} review`,
  description: `${op.tldr.slice(0, 155)}…`,
  ogTitle: `${op.name} review`,
  ogDescription: op.tldr.slice(0, 200),
  ogType: 'article',
})

useSchemaOrg([
  defineWebPage({
    name: `${op.name} review`,
    description: op.tldr,
  }),
  defineOrganization({
    name: op.name,
    legalName: op.legalName,
    url: op.websiteUrl,
    foundingDate: String(op.founded),
    parentOrganization: op.parent ? { '@type': 'Organization', name: op.parent } : undefined,
  }),
  {
    '@type': 'Review',
    name: `${op.name}, independent review`,
    reviewBody: op.tldr,
    datePublished: op.lastVerified,
    author: {
      '@type': 'Person',
      name: op.reviewer.name,
      jobTitle: op.reviewer.credentials,
      url: `https://1baraban.com${op.reviewer.href}`,
    },
    publisher: { '@type': 'Organization', name: '1baraban', url: 'https://1baraban.com' },
    itemReviewed: {
      '@type': 'Organization',
      name: op.name,
      url: op.websiteUrl,
    },
  },
])
</script>

<template>
  <article v-if="operator" class="rev">
    <section class="rev-hero hero-gradient">
      <div class="container-page rev-hero-inner">
        <nav class="rev-crumbs mono" aria-label="Breadcrumb">
          <NuxtLink to="/">1baraban</NuxtLink>
          <span aria-hidden="true"> / </span>
          <NuxtLink to="/online-casinos">reviews</NuxtLink>
          <span aria-hidden="true"> / </span>
          <span>{{ op.name }}</span>
        </nav>

        <div class="rev-hero-grid">
          <div class="rev-hero-left">
            <div class="rev-logo" :class="{ 'has-img': op.logo }" aria-hidden="true"><img v-if="op.logo" :src="op.logo" alt="" /><span v-else>{{ initials }}</span></div>
            <h1 class="rev-title">
              {{ op.name }} <span class="rev-title-sub">review</span>
            </h1>
            <p class="rev-tagline">{{ op.tagline }}</p>
            <div class="rev-meta-row">
              <TrustLicenseBadge
                v-for="lic in activeLicenses(op)"
                :key="lic.authority"
                :authority="lic.authority"
                :number="lic.number"
                :register-url="lic.registerUrl"
                :tier="lic.tier"
              />
              <span
                v-for="lic in op.licenses.filter(l => l.status === 'surrendered')"
                :key="`${lic.authority}-surrendered`"
                class="rev-chip mono"
              >{{ lic.authority }}: licence surrendered</span>
              <span v-if="op.cryptoSupported" class="rev-chip mono">crypto</span>
            </div>

            <div class="rev-hero-actions">
              <AffiliateCTA
                v-if="op.affiliateUrl"
                :operator-name="op.name"
                :href="`/go/${op.slug}`"
                size="lg"
              />
              <span v-else class="rev-chip mono">{{ noOutboundNotice(op) }}</span>
              <a href="#methodology" class="rev-secondary mono">how we review {{ op.name }}</a>
            </div>
          </div>
        </div>
        <figure v-if="op.screenshot" class="rev-shot">
          <img :src="op.screenshot" :alt="`${op.name} homepage, captured ${op.lastVerified}`" width="1440" height="900" loading="lazy" decoding="async" />
          <figcaption class="mono">{{ op.name }} homepage · captured {{ op.lastVerified }}</figcaption>
        </figure>
      </div>
    </section>

    <section class="container-narrow rev-body">
      <div class="rev-tldr">
        <p class="rev-tldr-label mono">tl;dr</p>
        <p class="rev-tldr-text">{{ op.tldr }}</p>
      </div>

      <div class="rev-proscons" id="proscons">
        <div class="rev-pros">
          <h2 class="rev-h2"><ThumbsUp :size="22" aria-hidden="true" />What works</h2>
          <ul>
            <li v-for="p in op.pros" :key="p"><Check class="rev-tick" :size="16" aria-hidden="true" />{{ p }}</li>
          </ul>
        </div>
        <div class="rev-cons">
          <h2 class="rev-h2"><ThumbsDown :size="22" aria-hidden="true" />What doesn't</h2>
          <ul>
            <li v-for="c in op.cons" :key="c"><X class="rev-cross" :size="16" aria-hidden="true" />{{ c }}</li>
          </ul>
        </div>
      </div>

      <section class="rev-section" id="bonus" v-if="primaryBonus">
        <h2 class="rev-h2"><Gift :size="22" aria-hidden="true" />Bonus, decoded</h2>
        <div class="rev-bonus-card">
          <p class="rev-bonus-headline">{{ primaryBonus.headline }}</p>
          <dl class="rev-bonus-grid">
            <div v-if="primaryBonus.bonusEur">
              <dt>Headline</dt>
              <dd class="mono">€{{ primaryBonus.bonusEur }}</dd>
            </div>
            <div v-if="primaryBonus.freeSpins">
              <dt>Free spins</dt>
              <dd class="mono">{{ primaryBonus.freeSpins }}</dd>
            </div>
            <div v-if="primaryBonus.wagering">
              <dt>Wagering</dt>
              <dd class="mono">{{ primaryBonus.wagering }}×</dd>
            </div>
            <div v-if="primaryBonus.minDeposit">
              <dt>Min deposit</dt>
              <dd class="mono">€{{ primaryBonus.minDeposit }}</dd>
            </div>
            <div v-if="primaryBonus.expiryDays">
              <dt>Expiry</dt>
              <dd class="mono">{{ primaryBonus.expiryDays }}d</dd>
            </div>
          </dl>
          <p class="rev-bonus-math">
            <span class="rev-bonus-math-label mono">our math:</span>
            {{ bonusValueAfterWagering(primaryBonus) }}
          </p>
        </div>
      </section>

      <section class="rev-section" id="banking">
        <h2 class="rev-h2"><Landmark :size="22" aria-hidden="true" />Banking & payouts</h2>
        <table class="rev-table">
          <tbody>
            <tr>
              <th>Minimum deposit</th>
              <td class="mono">€{{ op.minDepositEur }}</td>
            </tr>
            <tr>
              <th>Crypto support</th>
              <td>{{ op.cryptoSupported ? 'Yes' : 'No' }}</td>
            </tr>
            <tr>
              <th>Methods</th>
              <td>{{ op.paymentMethods.join(', ') }}</td>
            </tr>
            <tr>
              <th>24/7 live chat</th>
              <td>{{ op.liveChat247 ? 'Yes' : 'No' }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="rev-section" id="licensing">
        <h2 class="rev-h2"><BadgeCheck :size="22" aria-hidden="true" />Licensing & corporate</h2>
        <ul class="rev-license-list">
          <li v-for="lic in op.licenses" :key="lic.authority">
            <p class="rev-license-auth">{{ lic.authority }}</p>
            <p class="rev-license-meta mono">
              <span>{{ tierLabel(lic.tier) }}</span>
              <template v-if="lic.status === 'surrendered'">
                <span aria-hidden="true"> · </span>
                <span>surrendered, not active</span>
              </template>
              <template v-if="lic.number">
                <span aria-hidden="true"> · </span>
                <span>#{{ lic.number }}</span>
              </template>
              <span aria-hidden="true"> · </span>
              <a :href="lic.registerUrl" rel="nofollow noopener" target="_blank">verify on register<ExternalLink :size="12" aria-hidden="true" /></a>
            </p>
          </li>
        </ul>
        <dl class="rev-corp">
          <div v-if="op.legalName"><dt>Legal entity</dt><dd>{{ op.legalName }}</dd></div>
          <div><dt>Founded</dt><dd class="mono">{{ op.founded }}</dd></div>
          <div v-if="op.parent"><dt>Parent group</dt><dd>{{ op.parent }}</dd></div>
          <div><dt>Website</dt><dd><a :href="op.websiteUrl" rel="nofollow noopener" target="_blank">{{ op.websiteUrl.replace(/https?:\/\//, '') }} ↗</a></dd></div>
        </dl>
      </section>

      <section class="rev-section" id="methodology">
        <h2 class="rev-h2"><ClipboardCheck :size="22" aria-hidden="true" />How we review {{ op.name }}</h2>
        <p class="rev-methodology-intro">
          What we check and where the facts come from is described in our
          <NuxtLink to="/methodology" class="rev-inline-link"><Scale :size="14" aria-hidden="true" />public methodology</NuxtLink>.
          We do not publish a numeric rating.
        </p>
        <p class="rev-methodology-foot mono">
          Verified {{ op.lastVerified }} by
          <NuxtLink :to="op.reviewer.href">{{ op.reviewer.name }}</NuxtLink>
          ({{ op.reviewer.credentials }}). Next review due {{ op.nextReviewDue }}.
        </p>
      </section>

      <ComplianceResponsibleGamblingBlock variant="full" />
    </section>

    <section v-if="related.length" class="rev-related">
      <div class="container-page">
        <h2 class="rev-h2"><Layers :size="22" aria-hidden="true" />Other operators in this vertical</h2>
        <div class="rev-related-grid">
          <OperatorCard v-for="r in related" :key="r.slug" :operator="r" variant="compact" />
        </div>
      </div>
    </section>
  </article>
</template>

<style scoped>
.rev-hero { padding: var(--space-12) 0 var(--space-16); position: relative; }
.rev-hero-inner { position: relative; z-index: 1; }
.rev-crumbs {
  font-size: 12px;
  color: var(--text-tertiary);
  margin-bottom: var(--space-8);
}
.rev-crumbs :deep(a):hover { color: var(--accent-primary); }
.rev-hero-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-10);
  align-items: start;
}
@media (min-width: 1024px) {
  .rev-hero-grid { grid-template-columns: 1fr 1fr; gap: var(--space-12); }
}
.rev-logo.has-img { background: var(--bg-tertiary); border: 1px solid var(--border); padding: 8px; }
.rev-logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
.rev-shot { margin: var(--space-10) 0 0; border: 1px solid var(--border); border-radius: var(--radius-lg); overflow: hidden; background: var(--bg-secondary); box-shadow: var(--shadow-lg); }
.rev-shot img { width: 100%; height: auto; display: block; }
.rev-shot figcaption { padding: var(--space-3) var(--space-4); font-size: 12px; color: var(--text-tertiary); border-top: 1px solid var(--border); }
.rev-logo {
  width: 64px;
  height: 64px;
  border-radius: var(--radius-md);
  background: linear-gradient(135deg, var(--accent-primary) 0%, #34D399 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-family: var(--font-mono);
  font-weight: 700;
  font-size: 22px;
  margin-bottom: var(--space-5);
}
.rev-title {
  font-size: clamp(2.25rem, 5vw, 3.5rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.05;
  margin-bottom: var(--space-3);
}
.rev-title-sub {
  color: var(--text-tertiary);
  font-weight: 400;
}
.rev-tagline {
  font-size: var(--text-lg);
  color: var(--text-secondary);
  margin-bottom: var(--space-6);
  max-width: 560px;
}
.rev-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: var(--space-8);
}
.rev-chip {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  font-size: 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  color: var(--text-tertiary);
}
.rev-hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
}
.rev-secondary {
  font-size: 12px;
  color: var(--text-tertiary);
  border-bottom: 1px dotted var(--border);
}
.rev-secondary:hover { color: var(--accent-primary); border-bottom-color: var(--accent-primary); }

.rev-body { padding: var(--space-12) var(--space-6) var(--space-16); }
.rev-tldr {
  padding: var(--space-6);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  margin-bottom: var(--space-12);
}
.rev-tldr-label {
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--accent-primary);
  margin: 0 0 var(--space-2);
}
.rev-tldr-text {
  font-size: var(--text-lg);
  line-height: 1.65;
  color: var(--text-primary);
}

.rev-proscons {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-6);
  margin-bottom: var(--space-12);
}
@media (min-width: 768px) { .rev-proscons { grid-template-columns: 1fr 1fr; } }
.rev-pros, .rev-cons {
  padding: var(--space-5);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
}
.rev-pros ul, .rev-cons ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.rev-pros li, .rev-cons li {
  display: flex;
  gap: 10px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-secondary);
}
.rev-tick {
  margin-top: 2px;
  color: var(--accent-success);
  font-family: var(--font-mono);
  font-weight: 600;
  flex-shrink: 0;
  font-size: 16px;
  line-height: 1.4;
}
.rev-cross {
  margin-top: 2px;
  color: var(--accent-danger);
  font-family: var(--font-mono);
  font-weight: 600;
  flex-shrink: 0;
  font-size: 16px;
  line-height: 1.4;
}

.rev-section {
  margin-bottom: var(--space-12);
  scroll-margin-top: calc(var(--header-height) + var(--space-4));
}
.rev-inline-link, .rev-license-meta a { display: inline-flex; align-items: center; gap: 4px; }
.rev-h2 > svg { color: var(--accent-primary); flex-shrink: 0; }
.rev-h2 {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: clamp(1.5rem, 2.5vw, 2rem);
  letter-spacing: -0.025em;
  margin-bottom: var(--space-5);
}

.rev-bonus-card {
  padding: var(--space-6);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
.rev-bonus-headline {
  font-size: var(--text-xl);
  font-weight: 500;
  margin: 0 0 var(--space-5);
}
.rev-bonus-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--space-4);
  margin: 0 0 var(--space-5);
  padding: var(--space-4) 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
@media (min-width: 640px) { .rev-bonus-grid { grid-template-columns: repeat(5, 1fr); } }
.rev-bonus-grid dt {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-tertiary);
  margin: 0 0 4px;
}
.rev-bonus-grid dd {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--text-primary);
}
.rev-bonus-math {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.55;
  margin: 0;
}
.rev-bonus-math-label {
  color: var(--accent-primary);
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 0.06em;
  margin-right: 6px;
}

.rev-table {
  width: 100%;
  border-collapse: collapse;
  border-top: 1px solid var(--border);
}
.rev-table tr { border-bottom: 1px solid var(--border); }
.rev-table th, .rev-table td {
  text-align: left;
  padding: var(--space-3) 0;
  font-size: 14px;
  font-weight: 400;
  color: var(--text-secondary);
  vertical-align: top;
}
.rev-table thead th {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-tertiary);
}
.rev-table tbody th {
  font-weight: 500;
  color: var(--text-primary);
  width: 40%;
  padding-right: var(--space-4);
}
.rev-table-count { color: var(--text-tertiary); font-weight: 400; }

.rev-license-list { list-style: none; padding: 0; margin: 0 0 var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
.rev-license-list li {
  padding: var(--space-4);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
}
.rev-license-auth {
  font-size: var(--text-base);
  font-weight: 500;
  color: var(--text-primary);
  margin: 0 0 4px;
}
.rev-license-meta {
  font-size: 12px;
  color: var(--text-tertiary);
}
.rev-license-meta a { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }

.rev-corp {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  font-size: 14px;
}
@media (min-width: 640px) { .rev-corp { grid-template-columns: repeat(2, 1fr); } }
.rev-corp > div { display: flex; gap: var(--space-3); }
.rev-corp dt { color: var(--text-tertiary); min-width: 110px; }
.rev-corp dd { margin: 0; color: var(--text-primary); }
.rev-corp dd a { color: var(--accent-primary); }

.rev-methodology-intro {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.65;
  margin: 0 0 var(--space-5);
}
.rev-methodology-intro :deep(a) { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }
.rev-methodology-foot {
  font-size: 12px;
  color: var(--text-tertiary);
  margin: var(--space-4) 0 0;
}
.rev-methodology-foot :deep(a) { color: var(--accent-primary); }

.rev-related {
  padding: var(--space-12) 0;
  border-top: 1px solid var(--border);
  background: var(--bg-secondary);
}
.rev-related-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}
@media (min-width: 768px) { .rev-related-grid { grid-template-columns: repeat(3, 1fr); } }
</style>
