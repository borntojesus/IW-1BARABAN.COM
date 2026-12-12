<script setup lang="ts">
import type { ChatMessage } from '~/composables/useChat'

const props = defineProps<{ message: ChatMessage }>()
const { trackClick } = useChat()

const HELP_REASONS = ['minor', 'self_excluded', 'problem_gambling']
const helpTitle = computed(() =>
  props.message.refusalReason && HELP_REASONS.includes(props.message.refusalReason)
    ? 'Free, confidential help'
    : 'Useful links',
)

function isExternal(href: string) {
  return /^https?:\/\//.test(href) || href.startsWith('tel:')
}

// The card link opens in a new tab; record the click first (sendBeacon survives navigation).
function onCardClick(e: MouseEvent, operatorId: string) {
  if ((e.target as Element | null)?.closest('a.aff-btn')) trackClick(props.message.id, operatorId)
}

// Trivial markdown, just bold via **text**
const html = computed(() => {
  return props.message.content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>')
})
</script>

<template>
  <div class="msg" :class="`role-${message.role}`">
    <div v-if="message.role === 'assistant'" class="msg-avatar" aria-hidden="true">
      <BrandMark size="sm" :with-wordmark="false" />
    </div>
    <div class="msg-bubble">
      <p class="msg-content" :class="{ 'msg-refused': message.refused }"><span v-html="html" /></p>
      <p v-if="message.pending" class="msg-pending mono" aria-live="polite">writing a fuller answer…</p>

      <div v-if="message.cards?.length" class="msg-cards">
        <article
          v-for="c in message.cards"
          :key="c.operator_id"
          class="msg-card"
          @click="onCardClick($event, c.operator_id)"
          @auxclick="onCardClick($event, c.operator_id)"
        >
          <header class="msg-card-head">
            <h3 class="msg-card-name">{{ c.name }}</h3>
            <span class="msg-card-ad mono" title="We are paid when you join through our links">Ad</span>
          </header>
          <ul v-if="c.reason?.length" class="msg-card-reasons">
            <li v-for="r in c.reason" :key="r">{{ r }}</li>
          </ul>
          <p class="msg-card-licence mono">
            {{ c.licence.regulator }} licence {{ c.licence.number }}<template v-if="c.licence.status && c.licence.status.toLowerCase() !== 'active'"> ({{ c.licence.status }})</template>
            · checked {{ c.licence.checked }}
          </p>
          <p v-if="c.app_links?.ios || c.app_links?.android" class="msg-card-apps mono">
            <span>app:</span>
            <a v-if="c.app_links.ios" :href="c.app_links.ios" target="_blank" rel="nofollow noopener">App Store</a>
            <a v-if="c.app_links.android" :href="c.app_links.android" target="_blank" rel="nofollow noopener">Google Play</a>
          </p>
          <div class="msg-card-actions">
            <AffiliateCTA :operator-name="c.name" :href="c.href" size="sm" />
          </div>
          <p class="msg-card-rg mono">
            18+. Ad: we are paid when you join through our links. Gambling can be addictive, play responsibly.
            <a href="https://www.begambleaware.org/" target="_blank" rel="noopener">BeGambleAware.org</a>
          </p>
        </article>
      </div>

      <div v-if="message.helpLinks?.length" class="msg-help" :class="{ 'msg-help-strong': message.refused }">
        <p class="msg-cite-label mono">{{ helpTitle }}</p>
        <ul>
          <li v-for="l in message.helpLinks" :key="l.href">
            <a v-if="isExternal(l.href)" :href="l.href" target="_blank" rel="noopener" class="msg-cite">{{ l.label }}</a>
            <NuxtLink v-else :to="l.href" class="msg-cite">{{ l.label }}</NuxtLink>
          </li>
        </ul>
      </div>

      <div v-if="message.fallbackLinks?.length" class="msg-citations">
        <span class="msg-cite-label mono">guides:</span>
        <NuxtLink v-for="l in message.fallbackLinks" :key="l.href" :to="l.href" class="msg-cite">{{ l.label }}</NuxtLink>
      </div>

      <p v-if="message.disclaimer" class="msg-disclaimer mono">{{ message.disclaimer }}</p>
      <div v-if="message.citations?.length" class="msg-citations">
        <span class="msg-cite-label mono">sources:</span>
        <NuxtLink v-for="(c, i) in message.citations" :key="c.href" :to="c.href" class="msg-cite">
          [{{ i + 1 }}] {{ c.name }}
        </NuxtLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.msg {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-4) 0;
}
.role-user { flex-direction: row-reverse; }
.msg-avatar {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
}
.msg-bubble {
  max-width: 85%;
  font-size: 14px;
  line-height: 1.6;
}
.role-user .msg-bubble {
  background: var(--accent-primary);
  color: #fff;
  border-radius: var(--radius-lg);
  padding: 10px 14px;
}
.role-assistant .msg-bubble {
  color: var(--text-primary);
}
.msg-content { margin: 0; }
.msg-content :deep(strong) { color: var(--accent-primary); font-weight: 600; }
.role-user .msg-content :deep(strong) { color: #fff; }
.msg-citations {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: var(--space-3);
  padding-top: var(--space-2);
  border-top: 1px dashed var(--border);
  font-size: 12px;
}
.msg-cite-label {
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 11px;
}
.msg-cite {
  color: var(--accent-primary);
  border-bottom: 1px dotted var(--accent-primary);
}
.msg-cite:hover { border-bottom-style: solid; }

.msg-refused { color: var(--text-primary); }
.msg-pending {
  margin: var(--space-2) 0 0;
  font-size: 11px;
  color: var(--text-tertiary);
}

.msg-cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-4);
}
.msg-card {
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  transition: border-color var(--duration-base) var(--ease-out);
}
.msg-card:hover { border-color: var(--accent-primary); }
.msg-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.msg-card-name {
  margin: 0;
  font-size: var(--text-base);
  font-weight: 600;
  letter-spacing: -0.01em;
}
.msg-card-ad {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-tertiary);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 2px 8px;
}
.msg-card-reasons {
  margin: 0;
  padding-left: var(--space-5);
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.55;
}
.msg-card-licence {
  margin: 0;
  font-size: 12px;
  color: var(--accent-success);
}
.msg-card-apps {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--text-tertiary);
}
.msg-card-apps a { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }
.msg-card-actions { display: flex; }
.msg-card-rg {
  margin: 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--text-quaternary);
}
.msg-card-rg a { color: var(--text-tertiary); border-bottom: 1px dotted var(--text-tertiary); }

.msg-help {
  margin-top: var(--space-3);
  padding-top: var(--space-2);
  border-top: 1px dashed var(--border);
  font-size: 13px;
}
.msg-help-strong {
  border: 1px solid var(--border);
  border-left: 2px solid var(--accent-success);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  background: var(--accent-success-soft);
}
.msg-help ul {
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.msg-disclaimer {
  margin: var(--space-3) 0 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--text-quaternary);
}
</style>
