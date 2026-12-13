<script setup lang="ts">
useSeoMeta({
  title: 'Affiliate disclosure',
  description: 'How 1baraban earns money from affiliate links, and what that money does not change.',
  ogTitle: '1baraban affiliate disclosure',
  ogDescription: 'How affiliate links work on 1baraban, and what they do not buy.',
})

useSchemaOrg([
  defineWebPage({
    name: 'Affiliate disclosure',
    description: 'How affiliate links work on 1baraban.',
  }),
])
</script>

<template>
  <article class="aff">
    <section class="aff-hero">
      <div class="container-narrow aff-hero-inner">
        <p class="aff-eyebrow mono">disclosure</p>
        <h1 class="aff-title">How we make money.</h1>
        <p class="aff-tagline">
          Some links on this site are affiliate links. If you join an operator
          through one, the operator may pay us. Here is what that does and does
          not change.
        </p>
      </div>
    </section>

    <section class="container-narrow aff-body">
      <section class="aff-section">
        <h2 class="aff-h2">The short version</h2>
        <ul class="aff-bullets">
          <li>We may earn a commission when you follow a link to an operator and sign up.</li>
          <li>We earn nothing when you read a page or use the concierge.</li>
          <li>We do not give operators a score. Lists are alphabetical.</li>
          <li>No operator can pay to be listed, to move up a list, or to change what we write.</li>
          <li>Outbound operator buttons are marked as affiliate links and use <code>rel="sponsored nofollow noopener"</code>.</li>
          <li>We only link to operators that held a UK Gambling Commission licence when we last checked the public register.</li>
        </ul>
      </section>

      <section class="aff-section">
        <h2 class="aff-h2">What commission does not buy</h2>
        <ul class="aff-bullets">
          <li><strong>A place in a list.</strong> Lists are alphabetical and follow our <NuxtLink to="/methodology">methodology</NuxtLink>.</li>
          <li><strong>Softer wording.</strong> Fines and licence problems stay on the review, with their source.</li>
          <li><strong>Removal of facts.</strong> We change a fact only when a better source shows it is wrong.</li>
          <li><strong>Sight of a review before it goes live.</strong> Operators do not see reviews before they are published.</li>
        </ul>
      </section>

      <section class="aff-section">
        <h2 class="aff-h2">Operators we do not link to</h2>
        <p>
          Some operators on this site have no outbound link, for example
          because they no longer hold a UK Gambling Commission licence. Their
          review says so in place of the link.
        </p>
      </section>

      <section class="aff-section">
        <h2 class="aff-h2">Where to escalate</h2>
        <p>
          If you think a review has been influenced by money, email
          <a href="mailto:editorial@1baraban.com">editorial@1baraban.com</a>
          with the operator and the claim. We will check it and reply.
        </p>
      </section>
    </section>
  </article>
</template>

<style scoped>
.aff-hero { padding: var(--space-16) 0; text-align: center; border-bottom: 1px solid var(--border); }
.aff-hero-inner { max-width: 640px; }
.aff-eyebrow {
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent-primary);
  margin: 0 0 var(--space-4);
}
.aff-title {
  font-size: clamp(2rem, 5vw, 3.5rem);
  letter-spacing: -0.035em;
  line-height: 1.05;
  margin-bottom: var(--space-4);
}
.aff-tagline {
  font-size: var(--text-lg);
  color: var(--text-secondary);
  max-width: 540px;
  margin: 0 auto;
  line-height: 1.55;
}
.aff-body { padding: var(--space-12) var(--space-6) var(--space-16); }
.aff-section { margin-bottom: var(--space-10); }
.aff-h2 {
  font-size: clamp(1.5rem, 2.5vw, 1.75rem);
  letter-spacing: -0.025em;
  margin-bottom: var(--space-5);
}
.aff-section p {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.7;
  margin-bottom: var(--space-4);
}
.aff-bullets { padding-left: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); margin-bottom: var(--space-4); }
.aff-bullets li {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.6;
}
.aff-bullets li :deep(strong),
.aff-section :deep(strong) { color: var(--text-primary); font-weight: 600; }
.aff-section :deep(a) { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }
code {
  font-family: var(--font-mono);
  font-size: 0.85em;
  padding: 1px 6px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-sm);
  color: var(--accent-primary);
}
</style>
