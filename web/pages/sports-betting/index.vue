<script setup lang="ts">
import { operatorsByVertical, activeLicenses } from '~/data/operators'

// Alphabetical, no scores, no paid placement.
const operators = operatorsByVertical('sportsbook')
const licensedCount = operators.filter(o => activeLicenses(o).some(l => l.authority === 'UK Gambling Commission')).length
const lastChecked = operators.map(o => o.lastVerified).sort().at(-1) ?? 'n/a'

useSeoMeta({
  title: 'Sportsbooks with a UK licence · independent reviews',
  description: 'Sportsbook reviews. Betting licences checked on the UK Gambling Commission register, facts shown with source and date.',
  ogTitle: 'Sportsbook reviews · 1baraban',
  ogDescription: `${operators.length} reviewed. ${licensedCount} with an active UK Gambling Commission licence.`,
})

useSchemaOrg([
  defineWebPage({ name: 'Best sportsbooks' }),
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
    vertical="sportsbook"
    title="Sportsbooks, checked at the source."
    tagline="Bookmakers with a UK Gambling Commission betting licence, checked on the public register."
    intro="Every operator on this page was checked on the UK Gambling Commission public register for a betting licence, with the licence number and the date we checked it. Other facts come from the operator's own pages and are shown with their source and date. We do not give scores. The list is alphabetical, and operators cannot pay for a place in it."
    :operators="operators"
    :facts="[
      { label: 'operators reviewed', value: String(operators.length) },
      { label: 'active UKGC licence', value: String(licensedCount) },
      { label: 'methodology', value: 'v3' },
      { label: 'last checked', value: lastChecked },
    ]"
  />
</template>
