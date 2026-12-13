<script setup lang="ts">
import { operatorsByVertical, activeLicenses } from '~/data/operators'

// Alphabetical, no scores, no paid placement.
const operators = operatorsByVertical('casino')
const licensedCount = operators.filter(o => activeLicenses(o).some(l => l.authority === 'UK Gambling Commission')).length
const lastChecked = operators.map(o => o.lastVerified).sort().at(-1) ?? 'n/a'

useSeoMeta({
  title: 'Online casinos with a UK licence · independent reviews',
  description: 'Online casino reviews. Every licence checked on the UK Gambling Commission register, every fact with its source and date.',
  ogTitle: 'Online casino reviews · 1baraban',
  ogDescription: `${operators.length} reviewed. ${licensedCount} with an active UK Gambling Commission licence.`,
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
    title="Online casinos, checked at the source."
    tagline="Casinos with a UK Gambling Commission licence. We check the licence on the public register and read the terms on the operator's own site."
    intro="Every operator on this page was checked on the UK Gambling Commission public register, with the licence number and the date we checked it. Other facts come from the operator's own pages and are shown with their source and date. We do not give scores. The list is alphabetical, and operators cannot pay for a place in it. Some links are affiliate links, see our disclosure."
    :operators="operators"
    :facts="[
      { label: 'operators reviewed', value: String(operators.length) },
      { label: 'active UKGC licence', value: String(licensedCount) },
      { label: 'methodology', value: 'v3' },
      { label: 'last checked', value: lastChecked },
    ]"
  />
</template>
