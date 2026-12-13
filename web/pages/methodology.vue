<script setup lang="ts">
const steps = [
  {
    label: 'Licence check',
    summary: 'We look up every operator on the UK Gambling Commission public register.',
    detail: 'We record the licence number, the licence holder, the licensed activities, the status (active or surrendered) and the date we checked. Each review links to the register entry so you can check it yourself. Operators without a UK Gambling Commission licence are not listed as available in Great Britain, and we do not link to them.',
  },
  {
    label: 'Terms at the source',
    summary: 'We read offers and terms on the operator\'s own site, not on other review sites.',
    detail: 'If we cannot open and read the terms at the source, we do not publish the figure. Offers are shown only with the link to the terms and the date we read them. Since 19 January 2026 the UK Gambling Commission limits how many times a bonus must be played through to 10, so we do not show older offers.',
  },
  {
    label: 'Source and date for every fact',
    summary: 'Every fact on a review carries the page it came from and the date we read it.',
    detail: 'That includes regulatory fines, which we take from the Gambling Commission\'s own news pages. If a fact has no source, it is not on the page. We do not open accounts, make deposits or time withdrawals, so we do not publish payout speeds or other test results.',
  },
  {
    label: 'No scores, no paid order',
    summary: 'We do not give operators a score. Lists are alphabetical.',
    detail: 'Operators cannot pay to appear, to move up or to change what we write. Some outbound links are affiliate links and we may be paid when you join through them. That does not decide which operators we list or their order.',
  },
] as const

const changelog = [
  { version: 'v3', date: '2026-12-13', changes: 'Removed the 0 to 10 score and the unverified bonus figures. Earlier versions of this page described payout tests and a scoring formula that we did not actually run. Every listed fact now shows its source and the date we checked it.' },
] as const

useSeoMeta({
  title: 'How we check operators',
  description: 'How 1baraban checks gambling operators: UK Gambling Commission register, terms read at the source, a source and date for every fact, no scores and no paid order.',
  ogTitle: 'How 1baraban checks operators',
  ogDescription: 'Licence on the UK Gambling Commission register, terms at the source, a source and date for every fact.',
  ogType: 'article',
})

useSchemaOrg([
  defineWebPage({
    name: 'How we check operators',
    description: 'How 1baraban checks gambling operators before listing them.',
  }),
])
</script>

<template>
  <article class="meth">
    <section class="meth-hero hero-gradient">
      <div class="container-narrow meth-hero-inner">
        <p class="meth-eyebrow mono">methodology · v3</p>
        <h1 class="meth-title">How we check operators.</h1>
        <p class="meth-tagline">
          Licence on the public register. Terms read at the source. A source and
          a date for every fact. No scores and no paid order.
        </p>
      </div>
    </section>

    <section class="container-narrow meth-body">
      <section class="meth-section">
        <h2 class="meth-h2">What we do</h2>
        <p>
          1baraban lists gambling operators for readers in Great Britain. We do
          not rate them. We check a small set of facts and show where each fact
          came from, so you can check it yourself.
        </p>
        <p>
          We may earn a commission when readers join an operator through our
          links. This is explained in our
          <NuxtLink to="/affiliate-disclosure">affiliate disclosure</NuxtLink>.
        </p>
      </section>

      <section class="meth-section" id="steps">
        <h2 class="meth-h2">The four steps</h2>
        <div class="meth-pillars">
          <article v-for="(p, i) in steps" :key="p.label" class="meth-pillar">
            <header class="meth-pillar-head">
              <h3 class="meth-pillar-name">{{ p.label }}</h3>
              <span class="meth-pillar-weight mono">{{ String(i + 1).padStart(2, '0') }}</span>
            </header>
            <p class="meth-pillar-summary">{{ p.summary }}</p>
            <p class="meth-pillar-detail">{{ p.detail }}</p>
          </article>
        </div>
      </section>

      <section class="meth-section" id="what-we-do-not-do">
        <h2 class="meth-h2">What we do not do</h2>
        <p>
          We do not open player accounts, deposit money, place bets or request
          withdrawals. We do not measure payout speed or test customer support.
          If a page on this site ever said otherwise, it was wrong, and we have
          removed it.
        </p>
      </section>

      <section class="meth-section" id="re-verification">
        <h2 class="meth-h2">When we re-check</h2>
        <p>
          Each review shows the date its facts were last checked. We re-check the
          licence on the register before we change a review, and we fix a fact as
          soon as we learn it is out of date.
        </p>
      </section>

      <section class="meth-section" id="changelog">
        <h2 class="meth-h2">Methodology changelog</h2>
        <ul class="meth-changelog">
          <li v-for="entry in changelog" :key="entry.version">
            <p class="meth-changelog-head">
              <span class="meth-changelog-version mono">{{ entry.version }}</span>
              <span class="meth-changelog-date mono">{{ entry.date }}</span>
            </p>
            <p class="meth-changelog-text">{{ entry.changes }}</p>
          </li>
        </ul>
      </section>

      <section class="meth-section" id="conflicts">
        <h2 class="meth-h2">Corrections</h2>
        <p>
          Found a fact that is wrong or out of date? Email
          <a href="mailto:editorial@1baraban.com">editorial@1baraban.com</a>
          with the operator, the fact and your source. We check it and fix the
          review.
        </p>
      </section>
    </section>
  </article>
</template>

<style scoped>
.meth-hero { padding: var(--space-12) 0 var(--space-12); }
.meth-hero-inner { text-align: center; }
.meth-eyebrow {
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent-primary);
  margin: 0 0 var(--space-3);
}
.meth-title {
  font-size: clamp(2rem, 5vw, 3.5rem);
  letter-spacing: -0.035em;
  line-height: 1.05;
  margin-bottom: var(--space-4);
}
.meth-tagline {
  font-size: var(--text-lg);
  color: var(--text-secondary);
  max-width: 540px;
  margin: 0 auto;
  line-height: 1.55;
}

.meth-body { padding: var(--space-12) var(--space-6) var(--space-16); }
.meth-section {
  margin-bottom: var(--space-12);
  scroll-margin-top: calc(var(--header-height) + var(--space-4));
}
.meth-h2 {
  font-size: clamp(1.5rem, 2.5vw, 2rem);
  letter-spacing: -0.025em;
  margin-bottom: var(--space-5);
}
.meth-section p {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.7;
  margin-bottom: var(--space-4);
}
.meth-section p :deep(a),
.meth-section :deep(a) { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }

.meth-pillars-intro {
  border-left: 2px solid var(--accent-primary);
  padding-left: var(--space-4);
  margin-bottom: var(--space-8);
}
.meth-pillars { display: flex; flex-direction: column; gap: var(--space-4); }
.meth-pillar {
  padding: var(--space-5) var(--space-6);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
.meth-pillar-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--space-3);
}
.meth-pillar-name {
  font-size: var(--text-xl);
  font-weight: 600;
  margin: 0;
}
.meth-pillar-weight {
  font-size: var(--text-2xl);
  font-weight: 600;
  color: var(--accent-primary);
  letter-spacing: -0.02em;
}
.meth-pillar-summary {
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: var(--space-3);
}
.meth-pillar-detail {
  font-size: 14px;
  margin-bottom: 0;
}

.meth-table {
  width: 100%;
  border-collapse: collapse;
  border-top: 1px solid var(--border);
  margin-top: var(--space-3);
}
.meth-table tr { border-bottom: 1px solid var(--border); }
.meth-table th, .meth-table td {
  text-align: left;
  padding: var(--space-3);
  vertical-align: top;
  font-size: 14px;
}
.meth-table thead th {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-tertiary);
  font-weight: 500;
}
.band {
  display: inline-flex;
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 500;
  border-radius: var(--radius-full);
  border: 1px solid currentColor;
}
.band-gold { color: var(--accent-gold); }
.band-good { color: var(--accent-success); }
.band-mid { color: var(--text-secondary); }
.band-warn { color: var(--accent-warn); }
.band-bad { color: var(--accent-danger); }

.meth-changelog { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--space-4); }
.meth-changelog li {
  padding: var(--space-4);
  border-left: 2px solid var(--border);
  padding-left: var(--space-5);
}
.meth-changelog-head {
  display: flex;
  gap: var(--space-3);
  align-items: baseline;
  margin-bottom: var(--space-2) !important;
}
.meth-changelog-version {
  font-weight: 600;
  color: var(--accent-primary);
  font-size: var(--text-base);
}
.meth-changelog-date {
  font-size: 12px;
  color: var(--text-tertiary);
}
.meth-changelog-text {
  font-size: 14px;
  margin-bottom: 0 !important;
}
</style>
