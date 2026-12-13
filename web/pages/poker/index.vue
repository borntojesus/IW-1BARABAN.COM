<script setup lang="ts">
import { operatorsByVertical, activeLicenses } from '~/data/operators'

// Alphabetical, no scores, no paid placement.
const operators = operatorsByVertical('poker')
const licensedCount = operators.filter(o => activeLicenses(o).some(l => l.authority === 'UK Gambling Commission')).length
const lastChecked = operators.map(o => o.lastVerified).sort().at(-1) ?? 'n/a'

useSeoMeta({
  title: 'Poker rooms with a UK licence · independent reviews',
  description: 'Poker room reviews. Licences checked on the UK Gambling Commission register, facts shown with source and date.',
  ogTitle: 'Poker room reviews · 1baraban',
  ogDescription: `${operators.length} reviewed. ${licensedCount} with an active UK Gambling Commission licence.`,
})

useSchemaOrg([
  defineWebPage({ name: 'Best poker rooms' }),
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
    vertical="poker"
    title="Poker rooms, checked at the source."
    tagline="Poker rooms with a UK Gambling Commission licence, checked on the public register."
    intro="We have not reviewed any poker rooms yet. When we do, each one will be checked on the UK Gambling Commission public register, with the licence number and the date we checked it, and every other fact will show its source and date. The list will be alphabetical, with no scores and no paid placement."
    :operators="operators"
    :facts="[
      { label: 'operators reviewed', value: String(operators.length) },
      { label: 'active UKGC licence', value: String(licensedCount) },
      { label: 'methodology', value: 'v3' },
      { label: 'last checked', value: lastChecked },
    ]"
  />
</template>
