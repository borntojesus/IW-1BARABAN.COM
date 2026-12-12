<script setup lang="ts">
import { operatorsByVertical, activeLicenses } from '~/data/operators'

const operators = operatorsByVertical('casino')
const tier1Count = operators.filter(o => activeLicenses(o).some(l => l.tier === 'tier1')).length

useSeoMeta({
  title: 'Best online casinos · independent reviews',
  description: 'Online casino reviews. Verified licenses, honest bonus math. EU and global. Methodology v2.4.',
  ogTitle: 'Online casino reviews · 1baraban',
  ogDescription: `${operators.length} casinos reviewed. ${tier1Count} tier-1 licensed.`,
})

useSchemaOrg([
  defineWebPage({ name: 'Best online casinos' }),
  defineItemList({
    itemListElement: operators.map((op, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `https://1baraban.com/reviews/${op.slug}`,
      name: op.name,
    })),
  }),
])
</script>

<template>
  <VerticalHub
    vertical="casino"
    title="Online casinos, ranked honestly."
    tagline="From crypto-native challengers to MGA-licensed legacy brands, scored on what actually matters: license tier, banking speed, bonus value, and complaint volume."
    intro="We review online casinos against a published 6-pillar methodology. Every operator on this page has been verified against their licensing register, tested for withdrawal speed, and analysed for bonus terms (real wagering math, not headline numbers). Ratings update quarterly. Operators don't pay to appear here, and they can't pay to move up, affiliate relationships are disclosed on every review."
    :operators="operators"
    :facts="[
      { label: 'operators reviewed', value: String(operators.length) },
      { label: 'tier-1 licensed', value: String(tier1Count) },
      { label: 'methodology', value: 'v2.4' },
    ]"
  />
</template>
