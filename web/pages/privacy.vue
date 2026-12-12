<script setup lang="ts">
useSeoMeta({
  title: 'Privacy',
  description: 'Privacy notice for 1baraban: a static site that measures visits with Google Analytics 4, sets analytics cookies, and keeps one local 18+ confirmation.',
})
useSchemaOrg([
  defineWebPage({ name: 'Privacy', description: 'Privacy notice for 1baraban.' }),
])
</script>

<template>
  <ComplianceProsePage eyebrow="Privacy" title="Privacy notice" lead="1baraban is a static website. We measure visits with Google Analytics 4, which sets analytics cookies. We run no ads and keep no accounts.">
    <p class="pp-meta">Last updated 12 December 2026</p>

    <h2>What stays in your browser</h2>
    <p>When you confirm you are 18+, your browser stores a single local value (localStorage) so we do not ask again. Your cookie choice is kept the same way. Neither leaves your device and we cannot read them. Clear your site data to remove them.</p>

    <h2>Analytics</h2>
    <p>We use Google Analytics 4, loaded through Google Tag Manager, to count visits and see which pages are read. It records things like the pages you view, your approximate location, your device and browser, and how you reached the site. Google processes this data for us; see the <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">Google privacy policy</a>.</p>

    <h2 id="cookies">Cookies and your choice</h2>
    <p>With your consent Google Analytics sets two first party cookies, <code>_ga</code> and <code>_ga_THSBBY8Y7C</code>, which tell visits apart and last up to two years. We set no advertising cookies.</p>
    <p>Visitors in the UK, the EEA and Switzerland are asked first: until you press Accept in the cookie banner, no analytics cookies are set and Google receives only cookieless signals. Elsewhere measurement is on by default and the same banner lets you turn it off. You can change your choice at any time with <button type="button" class="pp-inline-button" data-consent-open>Cookie settings</button>, which is also in the footer of every page. You can also block or delete cookies in your browser settings, or install the <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener" target="_blank">Google Analytics opt-out add-on</a>. The site works the same without them.</p>

    <h2 id="concierge">The concierge chat</h2>
    <p>When you ask a question on <a href="/ask">/ask</a>, the question goes to our own server at api.1baraban.com so we can answer it. We keep questions for up to 30 days to check and improve the answers. We do not keep your IP address in readable form: rate limits use a scrambled version that changes regularly. Your browser keeps a random chat session number (sessionStorage) until you close the tab. When you click an operator in the chat, we record that click so we know which answers helped.</p>
    <p>To keep automated traffic out, the chat page uses <a href="https://www.cloudflare.com/turnstile-privacy-policy/" rel="noopener" target="_blank">Cloudflare Turnstile</a>, which checks your browser without tracking cookies. It loads only on /ask.</p>

    <h2>What we do not do</h2>
    <ul>
      <li>No tracking pixels, no advertising cookies.</li>
      <li>No accounts or newsletters. The only form is the concierge chat described above.</li>
      <li>No ads or AdSense.</li>
    </ul>

    <h2>Hosting logs</h2>
    <p>The site is served by Cloudflare Pages. Like any host, Cloudflare processes technical data such as IP address and requested page, and adds a country code to each request. See the <a href="https://www.cloudflare.com/privacypolicy/" rel="noopener" target="_blank">Cloudflare privacy policy</a>. The concierge chat runs on our own server, reached through Cloudflare; it does not store your IP address.</p>

    <h2>Links to other sites</h2>
    <p>Operator and regulator sites you reach by clicking a link have their own cookies and privacy policies, which we do not control.</p>

    <h2>Your rights</h2>
    <p>Under UK GDPR you can ask what personal data we hold, and ask for correction or deletion. We hold none beyond what you send us by email. Email <a href="mailto:editorial@1baraban.com">editorial@1baraban.com</a>. You can also complain to the <a href="https://ico.org.uk/" rel="noopener" target="_blank">Information Commissioner's Office</a>.</p>
  </ComplianceProsePage>
</template>

<style scoped>
.pp-inline-button {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--accent-primary);
  border-bottom: 1px solid var(--accent-primary-soft);
  cursor: pointer;
}
.pp-inline-button:hover { border-bottom-color: var(--accent-primary); }
</style>
