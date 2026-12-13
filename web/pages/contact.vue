<script setup lang="ts">
useSeoMeta({
  title: 'Contact',
  description: 'How to reach 1baraban: the editorial desk for corrections and questions, an anonymous tip line, and a separate address for operators and partners.',
})
useSchemaOrg([
  defineWebPage({ '@type': 'ContactPage', name: 'Contact', description: 'How to reach the 1baraban editorial team.' }),
])
</script>

<template>
  <ComplianceProsePage eyebrow="Contact" title="Contact 1baraban" lead="We are a small editorial team and email is how we work. Pick the address that fits and a person will read it.">
    <h2>Editorial</h2>
    <p>Spotted an error in a review, an offer that changed, or a licence that lapsed? Tell us at <a href="mailto:editorial@1baraban.com">editorial@1baraban.com</a>. We check it, fix the review and update its checked date.</p>

    <h2>Tips</h2>
    <p>If you have a story about an operator, such as a withdrawal that never arrived or terms that changed after you deposited, write to <a href="mailto:tips@1baraban.com">tips@1baraban.com</a>. You do not have to give your name.</p>

    <h2>Operators and partners</h2>
    <p>Press, partnership and affiliate questions go to <a href="mailto:partnerships@1baraban.com">partnerships@1baraban.com</a>. Partners cannot buy a rating or a position on a list; the <NuxtLink to="/affiliate-disclosure">affiliate disclosure</NuxtLink> explains how the money works.</p>

    <h2>Need help with gambling?</h2>
    <p>We are not a support service. If gambling is causing you harm, our <NuxtLink to="/responsible-gambling">responsible gambling page</NuxtLink> lists free and confidential helplines.</p>
  </ComplianceProsePage>
</template>
