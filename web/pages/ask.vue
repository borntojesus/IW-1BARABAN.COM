<script setup lang="ts">
import AIChatMessage from '~/components/AI/AIChatMessage.vue'
import { MAX_QUESTION } from '~/composables/useChat'

const route = useRoute()
const config = useRuntimeConfig()
const { messages, isStreaming, blocked, initBlock, send, reset } = useChat()
const { verified, declined, init: initAge, confirm: confirmAge, decline: declineAge } = useAgeGate()
const input = ref('')
const scroller = ref<HTMLDivElement | null>(null)
const mounted = ref(false)
const pendingQuery = ref('')

const initialQuery = computed(() => {
  const q = route.query.q
  return Array.isArray(q) ? q[0] ?? '' : q ?? ''
})

// The chat opens only after the visitor confirms they are 18+ (remembered in localStorage).
const canChat = computed(() => mounted.value && verified.value && !blocked.value)

const starters = [
  'Where can I bet on Joshua vs Fury in the UK?',
  'Which betting app accepts PayPal?',
  'Is Betway licensed in the UK?',
  'Which UK bookmakers have an app for iPhone?',
  'How do I check if a bookmaker is licensed?',
  'What are the terms of the 888sport welcome offer?',
]

const faq = [
  {
    q: 'What can I ask here?',
    a: 'Ask where you can bet on an event in the UK, which betting app takes a payment method such as PayPal, whether a bookmaker holds a UK Gambling Commission licence, or what a welcome offer requires. Answers come from facts we checked ourselves, each with a check date.',
  },
  {
    q: 'Do you give betting tips or predictions?',
    a: 'No. We do not say who will win, which odds are good or how much to bet. We only help you find a licensed operator and its terms.',
  },
  {
    q: 'Which operators can the chat suggest?',
    a: 'Only operators that hold an active UK Gambling Commission licence on the public register when we last checked. Offshore sites and sites that are not covered by GAMSTOP are never suggested.',
  },
  {
    q: 'Are the suggestions adverts?',
    a: 'Yes. Operator cards are marked Ad because we may be paid when you join through our links. Payment does not decide which operators are shown. The order follows our published methodology.',
  },
  {
    q: 'What happens to my question?',
    a: 'Your question goes to our own server so we can answer it. We keep questions for up to 30 days to improve the answers and never keep your IP address in readable form. Our privacy page has the details.',
  },
  {
    q: 'Where can I get help with gambling?',
    a: 'In Great Britain, call the National Gambling Helpline on 0808 8020 133 (free, 24/7), visit BeGambleAware.org or GamCare, or block all UK licensed sites at once with GAMSTOP.',
  },
] as const

// Cloudflare Turnstile: loaded only on this page and only when a site key is configured.
const turnstileKey = String(config.public.turnstileSiteKey || '')
const turnstileBox = ref<HTMLDivElement | null>(null)
type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  execute: (id: string) => void
  reset: (id: string) => void
}
let widgetId: string | null = null
let tokenWaiter: ((t: string | undefined) => void) | null = null

if (turnstileKey) {
  useHead({
    script: [
      {
        key: 'turnstile',
        src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
        async: true,
        defer: true,
      },
    ],
  })
}

function turnstile(): TurnstileApi | undefined {
  return (globalThis as unknown as { turnstile?: TurnstileApi }).turnstile
}

async function ensureWidget(): Promise<boolean> {
  if (widgetId) return true
  for (let i = 0; i < 50 && !turnstile(); i++) await new Promise(r => setTimeout(r, 100))
  const ts = turnstile()
  if (!ts || !turnstileBox.value) return false
  widgetId = ts.render(turnstileBox.value, {
    sitekey: turnstileKey,
    execution: 'execute',
    appearance: 'interaction-only',
    theme: 'auto',
    callback: (t: string) => { tokenWaiter?.(t); tokenWaiter = null },
    'error-callback': () => { tokenWaiter?.(undefined); tokenWaiter = null },
    'expired-callback': () => {},
  })
  return true
}

// A fresh single-use token per question; undefined when Turnstile is off (dev).
async function getToken(): Promise<string | undefined> {
  if (!turnstileKey) return undefined
  if (!(await ensureWidget()) || !widgetId) return undefined
  const ts = turnstile()!
  return new Promise<string | undefined>((resolve) => {
    const timer = setTimeout(() => { tokenWaiter = null; resolve(undefined) }, 15000)
    tokenWaiter = (t) => { clearTimeout(timer); resolve(t) }
    ts.reset(widgetId!)
    ts.execute(widgetId!)
  })
}

async function ask(text: string) {
  if (!canChat.value) return
  await send(text, getToken)
  await scrollToBottom()
}

async function handleSend() {
  const q = input.value.trim()
  if (!q || isStreaming.value) return
  input.value = ''
  await ask(q)
}

async function handleStarter(text: string) {
  if (isStreaming.value) return
  await ask(text)
}

async function handleConfirmAge() {
  confirmAge()
  if (pendingQuery.value && !messages.value.length) {
    const q = pendingQuery.value
    pendingQuery.value = ''
    await ask(q)
  }
}

async function scrollToBottom() {
  await nextTick()
  const el = scroller.value
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
}

onMounted(async () => {
  initAge()
  initBlock()
  mounted.value = true
  if (initialQuery.value && !messages.value.length) {
    if (canChat.value) await ask(initialQuery.value)
    else pendingQuery.value = initialQuery.value
  }
})

watch(messages, () => scrollToBottom(), { deep: true })

useSeoMeta({
  title: 'Ask 1baraban: where to bet in the UK, licensed bookmakers and apps',
  description: 'Ask where to bet on an event in the UK, which betting app takes PayPal or whether a bookmaker is licensed. Answers use only operators we checked on the UK Gambling Commission register.',
})

useSchemaOrg([
  defineWebPage({ '@type': 'FAQPage' }),
  ...faq.map(f => defineQuestion({ name: f.q, acceptedAnswer: f.a })),
])
</script>

<template>
  <div class="ask">
    <section class="ask-hero hero-gradient">
      <div class="container-narrow ask-hero-inner">
        <p class="ask-eyebrow mono">1baraban concierge</p>
        <h1 class="ask-title">Find a licensed place to bet.</h1>
        <p class="ask-tagline">
          Ask about an event, a betting app or a payment method. Answers use only
          operators we checked on the UK Gambling Commission register, with the
          licence number and the date we checked it.
        </p>
      </div>
    </section>

    <section class="container-narrow ask-shell">
      <div class="ask-intro">
        <p>
          The concierge looks up our own operator data and shows the bookmakers
          that match your question, with their licence, app links and the terms
          we could confirm. It does not give tips, predictions or betting advice,
          and it never suggests offshore sites. 18+ only.
        </p>
      </div>

      <div ref="scroller" class="ask-scroll">
        <div v-if="!mounted" class="ask-empty">
          <p class="ask-empty-title">Loading the concierge…</p>
        </div>

        <div v-else-if="declined || blocked" class="ask-empty ask-gate" role="region" aria-label="Safer gambling">
          <p class="ask-empty-title">The concierge is for adults only.</p>
          <p class="ask-gate-text">
            Gambling is illegal under 18 in the UK. If gambling is worrying you or
            someone you know, free and confidential help is available.
          </p>
          <ul class="ask-gate-links">
            <li><a href="https://www.begambleaware.org/" target="_blank" rel="noopener">BeGambleAware.org</a></li>
            <li><a href="https://www.gamcare.org.uk/" target="_blank" rel="noopener">GamCare</a>, National Gambling Helpline <span class="mono">0808 8020 133</span></li>
            <li><a href="https://www.gamstop.co.uk/" target="_blank" rel="noopener">GAMSTOP</a> self-exclusion</li>
            <li><NuxtLink to="/responsible-gambling">Our responsible gambling page</NuxtLink></li>
          </ul>
        </div>

        <div v-else-if="!verified" class="ask-empty ask-gate" role="region" aria-labelledby="ask-gate-title">
          <p id="ask-gate-title" class="ask-empty-title">Are you 18 or over?</p>
          <p class="ask-gate-text">
            This concierge talks about real-money betting. Please confirm your age
            before you ask your first question.
          </p>
          <div class="ask-gate-actions">
            <button type="button" class="ask-send" @click="handleConfirmAge">Yes, I am 18+</button>
            <button type="button" class="ask-reset mono" @click="declineAge()">No, I am under 18</button>
          </div>
        </div>

        <div v-else-if="!messages.length" class="ask-empty">
          <p class="ask-empty-title">Try one of these to start</p>
          <div class="ask-starters">
            <button
              v-for="s in starters"
              :key="s"
              type="button"
              class="ask-starter"
              :disabled="isStreaming"
              @click="handleStarter(s)"
            >
              {{ s }}
            </button>
          </div>
          <p class="ask-empty-foot mono">
            answers come from our checked operator data · no tips or predictions · 18+
          </p>
        </div>

        <div v-else class="ask-thread">
          <AIChatMessage v-for="(m, i) in messages" :key="i" :message="m" />
          <div v-if="isStreaming" class="ask-thinking" aria-live="polite">
            <span class="dot" /><span class="dot" /><span class="dot" />
          </div>
        </div>
      </div>

      <form class="ask-form" @submit.prevent="handleSend">
        <input
          v-model="input"
          type="text"
          class="ask-input"
          placeholder="Ask the concierge…"
          aria-label="Ask the concierge"
          autocomplete="off"
          :maxlength="MAX_QUESTION"
          :disabled="isStreaming || !canChat"
        />
        <button
          v-if="messages.length"
          type="button"
          class="ask-reset mono"
          :disabled="isStreaming"
          @click="reset()"
        >
          new chat
        </button>
        <button type="submit" class="ask-send" :disabled="!input.trim() || isStreaming || !canChat" aria-label="Send">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 8h10m0 0L9 4m4 4l-4 4" />
          </svg>
          <span>Send</span>
        </button>
      </form>
      <div v-if="turnstileKey" ref="turnstileBox" class="ask-turnstile" />

      <p class="ask-disclaimer mono">
        Answers can be wrong. Check the operator's terms at the source. 18+. Gamble responsibly:
        <a href="https://www.begambleaware.org/" rel="noopener" target="_blank">BeGambleAware</a>.
      </p>

      <section class="ask-faq" aria-labelledby="ask-faq-title">
        <h2 id="ask-faq-title" class="ask-faq-title">Questions about the concierge</h2>
        <div v-for="f in faq" :key="f.q" class="ask-faq-item">
          <h3 class="ask-faq-q">{{ f.q }}</h3>
          <p class="ask-faq-a">{{ f.a }}</p>
        </div>
        <p class="ask-faq-a">
          More: <NuxtLink to="/methodology">how we check operators</NuxtLink>,
          <NuxtLink to="/affiliate-disclosure">how we make money</NuxtLink>,
          <NuxtLink to="/privacy">privacy</NuxtLink>,
          <NuxtLink to="/responsible-gambling">responsible gambling</NuxtLink>.
        </p>
      </section>
    </section>
  </div>
</template>

<style scoped>
.ask {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - var(--header-height) - var(--bottom-nav-height));
}
@media (min-width: 768px) {
  .ask { min-height: calc(100vh - var(--header-height)); }
}

.ask-hero { padding: var(--space-12) 0 var(--space-8); }
.ask-hero-inner { text-align: center; }
.ask-eyebrow {
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent-primary);
  margin: 0 0 var(--space-3);
}
.ask-title {
  font-size: clamp(2rem, 5vw, 3rem);
  letter-spacing: -0.035em;
  line-height: 1.1;
  margin-bottom: var(--space-4);
}
.ask-tagline {
  font-size: var(--text-lg);
  color: var(--text-secondary);
  max-width: 540px;
  margin: 0 auto;
  line-height: 1.55;
}

.ask-shell {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--space-6) var(--space-6) var(--space-12);
  gap: var(--space-4);
}

.ask-scroll {
  flex: 1;
  min-height: 320px;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  overflow-y: auto;
}

.ask-empty {
  padding: var(--space-8) var(--space-3);
  text-align: center;
}
.ask-empty-title {
  font-size: var(--text-base);
  color: var(--text-secondary);
  margin: 0 0 var(--space-5);
}
.ask-starters {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-2);
  max-width: 540px;
  margin: 0 auto var(--space-8);
}
@media (min-width: 640px) { .ask-starters { grid-template-columns: 1fr 1fr; } }
.ask-starter {
  text-align: left;
  padding: var(--space-3) var(--space-4);
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  font-size: 13px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--duration-fast) var(--ease-out);
}
.ask-starter:hover:not(:disabled) {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
  background: var(--accent-primary-soft);
}
.ask-starter:disabled { opacity: 0.5; cursor: not-allowed; }
.ask-empty-foot {
  font-size: 11px;
  color: var(--text-quaternary);
  max-width: 480px;
  margin: 0 auto;
  line-height: 1.55;
}

.ask-thread { display: flex; flex-direction: column; }
.ask-thinking {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: var(--space-3) 0;
}
.ask-thinking .dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--text-tertiary);
  animation: dot-pulse 1.2s var(--ease-in-out) infinite;
}
.ask-thinking .dot:nth-child(2) { animation-delay: 0.15s; }
.ask-thinking .dot:nth-child(3) { animation-delay: 0.3s; }
@keyframes dot-pulse {
  0%, 100% { opacity: 0.3; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(-2px); }
}

.ask-form {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}
.ask-form:focus-within {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px var(--accent-primary-soft);
}
.ask-input {
  flex: 1;
  height: 44px;
  padding: 0 var(--space-3);
  background: transparent;
  border: 0;
  outline: 0;
  font-family: inherit;
  font-size: var(--text-base);
  color: var(--text-primary);
  min-width: 0;
}
.ask-reset {
  font-size: 11px;
  color: var(--text-tertiary);
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 8px 12px;
  cursor: pointer;
  transition: color var(--duration-fast), border-color var(--duration-fast);
}
.ask-reset:hover { color: var(--text-primary); border-color: var(--border-strong); }
.ask-reset:disabled { opacity: 0.5; cursor: not-allowed; }
.ask-send {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 44px;
  padding: 0 var(--space-4);
  background: var(--accent-primary);
  color: #fff;
  border-radius: var(--radius-md);
  font-weight: 500;
  font-size: 14px;
  transition: background var(--duration-fast);
}
.ask-send:hover:not(:disabled) { background: var(--accent-primary-hover); }
.ask-send:disabled { opacity: 0.5; cursor: not-allowed; }

.ask-disclaimer {
  font-size: 11px;
  color: var(--text-quaternary);
  text-align: center;
  margin: 0;
}
.ask-disclaimer a { color: var(--text-tertiary); border-bottom: 1px dotted var(--text-tertiary); }
.ask-disclaimer a:hover { color: var(--accent-primary); border-bottom-color: var(--accent-primary); }

.ask-intro p {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--text-secondary);
  line-height: 1.7;
}

.ask-gate-text {
  font-size: var(--text-sm);
  color: var(--text-secondary);
  line-height: 1.6;
  max-width: 480px;
  margin: 0 auto var(--space-5);
}
.ask-gate-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}
.ask-gate-actions .ask-reset { height: 44px; padding: 0 var(--space-4); }
.ask-gate-links {
  list-style: none;
  padding: 0;
  margin: 0 auto;
  max-width: 480px;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--text-secondary);
}
.ask-gate-links a { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }
.ask-turnstile:empty { display: none; }

.ask-faq {
  margin-top: var(--space-8);
  padding-top: var(--space-8);
  border-top: 1px solid var(--border);
}
.ask-faq-title {
  font-size: clamp(1.5rem, 2.5vw, 2rem);
  letter-spacing: -0.025em;
  margin-bottom: var(--space-5);
}
.ask-faq-item { margin-bottom: var(--space-5); }
.ask-faq-q {
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 var(--space-2);
}
.ask-faq-a {
  font-size: var(--text-base);
  color: var(--text-secondary);
  line-height: 1.7;
  margin: 0;
}
.ask-faq-a a { color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); }
</style>
