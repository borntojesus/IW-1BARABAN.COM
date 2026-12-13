<script setup lang="ts">
useSeoMeta({
  title: 'About 1baraban',
  description: 'Who runs 1baraban and how we check gambling operators for readers in Great Britain.',
  ogTitle: 'About 1baraban',
  ogDescription: 'Licences checked on the UK Gambling Commission register, a source and date for every fact, no scores and no paid order.',
})

useSchemaOrg([
  defineWebPage({ name: 'About 1baraban' }),
  defineOrganization({
    name: '1baraban',
    url: 'https://1baraban.com',
    description: 'Independent information site about licensed gambling operators for readers in Great Britain.',
  }),
])
</script>

<template>
  <article class="about">
    <section class="about-hero hero-gradient">
      <div class="container-narrow about-hero-inner">
        <p class="about-eyebrow mono">about</p>
        <h1 class="about-title">Facts with sources.<br/><span class="gradient-text-violet">No scores.</span></h1>
        <p class="about-tagline">
          1baraban is a small independent site about online casinos and
          sportsbooks for readers in Great Britain. We check a few facts
          carefully and show where each one came from.
        </p>
      </div>
    </section>

    <section class="container-narrow about-body">
      <section class="about-section" id="team">
        <h2 class="about-h2">Who writes it</h2>
        <p>
          Reviews are written and checked by the 1baraban editorial team. We do
          not use individual reviewer bylines.
        </p>
      </section>

      <section class="about-section">
        <h2 class="about-h2">What we do</h2>
        <ul class="about-list">
          <li>
            <p class="about-list-head">Check the licence on the register</p>
            <p>
              We look up each operator on the UK Gambling Commission public
              register and record the licence number and the date we checked.
            </p>
          </li>
          <li>
            <p class="about-list-head">Read terms at the source</p>
            <p>
              Offers and terms come from the operator&rsquo;s own site. If we
              cannot read them there, we do not publish them.
            </p>
          </li>
          <li>
            <p class="about-list-head">A source and date for every fact</p>
            <p>
              Each fact on a review links to where it came from. Our
              <NuxtLink to="/methodology">methodology</NuxtLink> explains the steps.
            </p>
          </li>
          <li>
            <p class="about-list-head">No paid placement</p>
            <p>
              Lists are alphabetical. We may earn from affiliate links, see the
              <NuxtLink to="/affiliate-disclosure">affiliate disclosure</NuxtLink>,
              but no operator can pay for a place or for what we write.
            </p>
          </li>
          <li>
            <p class="about-list-head">A chat that sticks to our data</p>
            <p>
              The <NuxtLink to="/ask">concierge</NuxtLink> only suggests operators
              we checked on the UK Gambling Commission register.
            </p>
          </li>
        </ul>
      </section>

      <section class="about-section">
        <h2 class="about-h2">What we do not do</h2>
        <p>
          We do not open accounts, deposit money, place bets or request
          withdrawals, and we do not give operators a score.
        </p>
      </section>

      <section class="about-section">
        <h2 class="about-h2">Who we serve</h2>
        <p>
          Adults in Great Britain who want to check whether a gambling site is
          licensed before they use it.
        </p>
        <p>
          18+ only. If gambling is causing you harm,
          <a href="https://www.begambleaware.org/" rel="noopener" target="_blank">BeGambleAware</a>,
          <a href="https://www.gamcare.org.uk/" rel="noopener" target="_blank">GamCare</a>, and
          <a href="https://www.gamblingtherapy.org/" rel="noopener" target="_blank">Gambling Therapy</a>
          provide free, confidential support.
        </p>
      </section>

      <section class="about-section">
        <h2 class="about-h2">Get in touch</h2>
        <p>
          Editorial: <a href="mailto:editorial@1baraban.com">editorial@1baraban.com</a><br/>
          Tip line (anonymous welcome): <a href="mailto:tips@1baraban.com">tips@1baraban.com</a><br/>
          Operator press / partnerships: <a href="mailto:partnerships@1baraban.com">partnerships@1baraban.com</a>
        </p>
      </section>
    </section>
  </article>
</template>

<style scoped>
.about-hero { padding: var(--space-16) 0; text-align: center; }
.about-hero-inner { max-width: 720px; }
.about-eyebrow {
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent-primary);
  margin: 0 0 var(--space-4);
}
.about-title {
  font-size: clamp(2.25rem, 6vw, 4rem);
  letter-spacing: -0.04em;
  line-height: 1.05;
  margin-bottom: var(--space-5);
}
.about-tagline {
  font-size: var(--text-xl);
  color: var(--text-secondary);
  max-width: 600px;
  margin: 0 auto;
  line-height: 1.55;
}
.about-body { padding: var(--space-12) var(--space-6) var(--space-16); }
.about-section { margin-bottom: var(--space-12); }
.about-h2 {
  font-size: clamp(1.5rem, 2.5vw, 2rem);
  letter-spacing: -0.025em;
  margin-bottom: var(--space-5);
}
.about-section p {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.7;
  margin-bottom: var(--space-4);
}
.about-section :deep(a) {
  color: var(--accent-primary);
  border-bottom: 1px dotted var(--accent-primary);
}
.about-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--space-6); }
.about-list li {
  padding-left: var(--space-5);
  border-left: 2px solid var(--accent-primary);
}
.about-list-head {
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: var(--space-2) !important;
  font-size: var(--text-lg);
}
</style>
