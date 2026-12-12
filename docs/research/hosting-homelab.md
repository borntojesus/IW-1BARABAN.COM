---
title: Переїзд хостингу 1baraban.com з Cloudflare Pages на homelab
date: 2026-12-12
---

# Переїзд хостингу 1baraban.com з Cloudflare Pages на homelab

Тільки ресерч. Ніяких змін у коді, DNS, Cloudflare, Coolify чи homelab не робилось. Усе, що позначено **(перевірено)**, я бачив живим 2026-12-12 (curl, ssh read-only на PVE, файли в репо). **(не перевірено)** означає припущення, яке треба підтвердити перед роботою.

## Вердикт одним абзацом

Статичний HTML, який зараз віддає Cloudflare Pages, нічого не виграє від переїзду на homelab: Pages безкоштовний, TTFB 94 мс, а homelab додає ризик (світло, провайдер). Реальна причина переїзду це бекенд для AI (`/ask`, API, кеш, ліміти, доступ до Postgres CT 211 і LLM-черги CT 272). Тому рекомендую **архітектуру А**: повний переїзд на окремий LXC з Nitro `node-server`, Cloudflare попереду з агресивним кешем HTML, а Pages лишається прогрітим статичним фолбеком (ручний або автоматичний прапорець у DNS). Якщо ж мета лише AI-бекенд, **гібрид Б** (HTML на Pages, лише `api.1baraban.com` на homelab) дає те саме при нульовому SEO-ризику, і я б обрав його. Критерій вибору в розділі 4.

## 0. Поточний стан (перевірено)

| Факт | Звідки |
| --- | --- |
| Nuxt 3, `nitro.preset: "netlify_static"`, збірка `nuxi generate` у `web/dist`, 45 маршрутів | `web/nuxt.config.ts`, `DEPLOY.md` |
| Хост: Cloudflare Pages, проєкт `1baraban-com`, direct upload (`wrangler pages deploy`), без Workers/Functions | `DEPLOY.md`, `docs/cloudflare-pages-migration.md` |
| Зона `1baraban.com` в акаунті `borntojesus` (`6bdf0f7918b89392f43859b4d6aec9a8`, NS howard/stella), apex і www проксовані (188.114.96.11/.97.11) | `docs/cloudflare-pages-migration.md`, `dig` |
| `/go/<slug>` дає 302 на `affiliateUrl` з `web/data/operators.ts`, 5 правил у `_redirects`, генерує hook `nitro:init` | `nuxt.config.ts`, `curl -I /go/stake` дає `302 https://stake.com/?c=1baraban` |
| TTFB головної 94 мс, повний час 183 мс, `cf-cache-status: DYNAMIC` (HTML на краю не кешується), `cache-control: public, max-age=0, must-revalidate` | `curl`, 2026-12-12 |
| sitemap без слеша, канонікали без слеша (`/about`), але живий хост віддає `308 /about → /about/` | `curl`, 2026-12-12 |
| `/ask/` сьогодні `index, follow` (у `docs/cloudflare-pages-migration.md` було про noindex, це застаріло) | `curl` |
| `routeRules` вже містить `isr: 600/3600` для `/online-casinos/**`, `/reviews/**` тощо та `/ask: { ssr: true }`, але на статичному пресеті це ні на що не впливає | `nuxt.config.ts` |
| Контактна форма на гілці `feat/contact-form` шле на `forms.antonyuk.org/contact` (Turnstile) | `docs/cloudflare-pages-migration.md` |

Побічна знахідка: коли був Netlify, URL без слеша віддавався 200 (так і описано в UAT), а на Pages з 2026-12-04 `/about` редіректить 308 на `/about/`, хоча канонікал і sitemap без слеша. Це випадковість Pages, а не рішення. Переїзд можна використати, щоб привести поведінку до канонікала (див. 3.3).

## 1. Цільове налаштування

### 1.1 Де хостити: новий LXC, не наявний

Розглянув чотири місця:

| Варіант | Висновок |
| --- | --- |
| Devbox CT 229 (docker) | **Ні.** Це CI-вузол: 14 раннерів, піки load 97 і 679, прод amcred уже ловив 502 від паралельних збірок (`~/.claude/HOMELAB.md`, записи 2026-11-14 і 2026-11-15). Публічний прод поруч зі збірками не ставимо. |
| Coolify CT 210 (pve2) | Можна: прецеденти docdoc.com.ua, apps-api, fin-forex.com. Мінуси: спільна точка відмови, логи деплою лише в БД Coolify, зайвий шар для одного Node-процесу. Запасний варіант. |
| Caddy CT 213 | Тільки статика, і це файлосховище, змонтоване з NAS (див. правило про NAS). Для SSR не годиться. |
| **Новий LXC** | **Рекомендую.** Прецедент: CT 272 `llm-queue` (Node 22, systemd, свій CT, `HL-LLM-QUEUE`). |

Параметри нового CT (пропозиція): Debian 12, unprivileged, 1 vCPU, 768 MB RAM, swap 0 (OOM у CT, а не thrash хоста, як на CT 260), диск 8 GB, `onboot 1`, `startup` order після мережі. Вузол **pve2** (192.168.31.183) або pve3, не вузол 1: на вузлі 1 живе все критичне, і він мав 7 жорстких інцидентів за 60 днів (`wiki/specs/homelab-resilience-2026-11-16.md`). Вільна пам'ять pve2 на ту дату була 25 GiB (не перевірено на сьогодні). Реєстрація: CT-номер вільний 276 і далі (останній у `pct list` 275 `alpina-finance`, **перевірено**), порт у `~/github/wiki/fleet/PORTS.md` (1121 це dev, прод-порт треба зареєструвати, не вигадувати `PORT=`).

### 1.2 Nitro і процес

- Пресет `node-server` (змінити `nitro.preset`, прибрати `nitro:init` hook з `_redirects`/`_headers`, замінити на `routeRules` з редіректами `/go/<slug>` у 302, згенерованими з тих самих `operators.ts`). Збірка `nuxi build`, артефакт `.output/`.
- Усі 45 маршрутів лишаються **prerender** (HTML вже в `.output/public`, Nitro віддає їх як статику без SSR). `isr` у `routeRules` на node-server не працює: це опція Netlify/Vercel. Замінити на `swr: 600` / `cache` там, де справді потрібен SSR.
- Процес: `systemd` юніт `1baraban.service` (`ExecStart=/usr/bin/node /opt/1baraban/current/server/index.mjs`, `User=app`, `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=<зареєстрований>`, `Restart=always`, `MemoryMax=512M`, `NoNewPrivileges`). PM2 і Docker не потрібні: один процес, прецедент CT 272 і `brand-studio` на CT 213 (`PORTS.md`).
- Caddy на цьому CT **не потрібен**: cloudflared дивиться прямо на `http://127.0.0.1:<port>`; редіректи, заголовки і слеш обслуговує Nitro. Єдиний плюс Caddy (try_files як у UAT) покривається Nitro.
- Секрети (ключ LLM, токен CF для purge): `/etc/1baraban/env`, 0600, значення першою дією в 1Password / гейтвей `secret_put`, не в репо.

### 1.3 Cloudflare Tunnel: який і як додається хост

Це найважливіша знахідка. Усі наявні тунелі не підходять напряму:

- `homelab-antonyuk` (`0d6d34aa-…`, акаунт `63b9814a…`) обслуговує `*.antonyuk.org` і заводить хост лише правилом ingress. Але зона `1baraban.com` в **іншому** акаунті (`6bdf0f79…`), тому хост на цьому тунелі дає Cloudflare **1014** (прецедент: rümpl-michi.de в `HOMELAB.md`, запис 2026-11-14).
- `homelab-trinity` (`31710373-…`) якраз в акаунті `6bdf0f79…`, але **його не чіпаємо** за правилом.
- Прецедент вирішення: окремий тунель на сайт, `fin-forex-homelab` (`ee6677db-…`, `cloudflared-finforex.service`, прод з 2026-12-07, Pages-фолбек) (**перевірено** в таблиці тунелів `HOMELAB.md`).

Рекомендація: **новий тунель `1baraban-homelab` в акаунті `6bdf0f79…`** (токен з правом Cloudflare Tunnel Edit, зберегти через гейтвей). Таблиця в `HOMELAB.md` каже, що юніти cloudflared лежать на CT 200, але CT 200 чіпати заборонено, тому **cloudflared ставимо в сам новий CT** (`cloudflared service install`, свій юніт, ingress `1baraban.com`, `www.1baraban.com`, `preview.1baraban.com` на `http://127.0.0.1:<port>`, catch-all `http_status:404`). Заодно це ізолює відмови вузла 1. Запис хоста: ingress-правило в тунелі + проксований CNAME `<uuid>.cfargotunnel.com` (apex через CNAME flattening). Після чого зняти запис Pages або лишити його як фолбек (див. 3.5). Бекап конфігу тунелю перед кожною зміною (як `cf-antonyuk-tunnel-backup-*.json` на PVE, **перевірено**, лежать у `/root/.homelab-creds/`).

### 1.4 CI: GitHub Actions на раннері CT 229

- Раннери на CT 229 і CT 263 (`ci-runner2`, pve2) мають лейбли `self-hosted, Linux, X64, homelab, devbox`, тож `runs-on: [self-hosted, homelab]` підходить (`HOMELAB.md`, запис 2026-11-18). Раннери **пер-репо**, тому для `borntojesus/IW-1BARABAN.COM` треба зареєструвати раннер (агент `homelab-builder`). Чи він уже є, не перевірено.
- Workflow `.github/workflows/deploy.yml`, тригер `push` у `main` і `workflow_dispatch`:
  1. `pnpm install --frozen-lockfile`, `tsc --noEmit`, `pnpm build` (`nuxi build`) у `web/`, потужність збірки обмежити `MemoryMax` на раннері (інцидент 2026-11-14: збірка без ліміту поклала хост).
  2. Архів `.output` на CT 1baraban: `rsync` у `/opt/1baraban/releases/<sha>/` окремим deploy-ключем з `command=` на скрипт `deploy-release` (за зразком `ci-ssh-gate` на PVE: ключ раннерів уже обмежений `from=192.168.31.229`, `no-pty`).
  3. Скрипт: перемкнути symlink `current`, `systemctl restart 1baraban`, health check `curl -f 127.0.0.1:<port>/` і `/sitemap.xml`; не пройшов, повернути попередній symlink, job червоний.
  4. Purge кешу Cloudflare (URL з sitemap або purge everything, токен лише Cache Purge).
  5. `deploy/post-deploy-check.sh 1baraban.com prod` (уже є в репо) і SEO-перевірка KT-SEO-SVC (check API `192.168.31.229:4852`, LAN/Tailscale).
- Деплой на прод лише з коміту, який уже на remote (правило флоту).

### 1.5 Відкат, моніторинг, бекапи

**Відкат:** (а) symlink `current` на попередній реліз, зберігати 5 релізів, 10 секунд; (б) аварійний: перемкнути DNS назад на Pages (1 запис, проксований, діє за секунди, без очікування TTL).

**Моніторинг:**
- Prometheus CT 206: blackbox-job на `https://1baraban.com/` і `/sitemap.xml` через Cloudflare, правила в `/opt/logs/prometheus-rules/` (прецедент `ma-platform.yml`, **перевірено** в `HOMELAB.md`).
- Помилки застосунку: GlitchTip CT 207, окремий проєкт у org `alpina` (прецедент `ma-platform`).
- Добовий огляд: HL-DOMAIN-RADAR (`radar.antonyuk.org`, 05:15 Kyiv) вже збирає health сайтів.
- **Критично:** весь алерт-шлях (Prometheus, Alertmanager, ntfy) живе на вузлі 1 і мовчить, коли немає світла. Потрібен зовнішній ping поза хомлабом (безкоштовний UptimeRobot чи подібне, або off-site watchdog з `HL-HOMELAB-WATCHDOG`, пункт 3 консиліуму 2026-11-16). Не перевірено, що саме з цього вже розгорнуто.

**Бекапи:** застосунок без стану (код у git, контент у `web/data` і `pages`), тож справжній бекап це `git` плюс відтворення за 5 хвилин. Додатково: CT у щоденному vzdump на NAS (чи новий CT потрапляє в job, не перевірено), стан AI (логи розмов, кеш, лічильники) лише у файлі/SQLite у `/var/lib/1baraban`, його включити у restic (`/etc/1baraban` і `/var/lib/1baraban`). Нагадування з консиліуму: копія vzdump одна (NAS), і HA вимикає NAS при блекаутах.

## 2. Що це дає

### 2.1 SSR: кому реально корисний

Контентні сторінки (огляди, порівняння, автори, методологія) статичні за природою, SSR їм нічого не додає, лише навантаження. SSR (або кеш на сервері) виправданий для:

1. **`/ask`** (AI-консьєрж): API-роути, стрімінг відповіді, сервер тримає ключі.
2. **Гео-залежний вміст.** Для gambling-афіліату це реальна цінність: прихований/доданий список операторів, дисклеймери й `/go/` за країною з `CF-IPCountry`. Але тут обережно: різний HTML для краулера і людини це клоакінг, тож гео-варіант допустимий лише як окремий блок, що не міняє основного контенту (не перевірено юридично/за політикою Google, прийняти рішення окремо).
3. Свіжі дані (бонуси, ліцензії) з кешем `swr` замість повної перезбірки. Сьогодні це `isr`, який нічого не робить.

### 2.2 Бекенд для AI

Nitro-роути в `web/server/api/*`: `/api/ask` (SSE), кеш `defineCachedEventHandler` з сховищем `fs` чи `redis`, ліміти по IP (`unstorage` у пам'яті, плюс правило Cloudflare Rate Limiting попереду, на free-плані одне правило, не перевірено), Turnstile (вже підключений для `forms.antonyuk.org`). Доступ усередині LAN до Postgres CT 211 (БД на сайт, `ma_<slug>` як прецедент), до `HL-LLM-QUEUE` (`llm-queue.antonyuk.org`, CT 272, OpenAI-сумісний, виконується на pc3090 через pull-воркер) чи просто до Claude API з ключем з гейтвея. Залежність від pc3090 це ще одна точка відмови (світло): для прод-чату тримати хмарний фолбек.

Чесне зауваження: **безкоштовні Pages Functions / Workers теж можуть бути бекендом** для чату (I/O-bound, ключ у secret), без жодного homelab. Обмеження free-плану (100k запитів на добу, мало CPU) не перевірені. Homelab виграє, лише якщо потрібні Postgres, локальна LLM, довгі задачі або нуль залежності від ліміту Cloudflare.

### 2.3 Вартість проти Pages

| | CF Pages | Homelab |
| --- | --- | --- |
| Гроші | 0, необмежені статичні запити | 0 нових підписок (Cloudflare free, тунель безкоштовний), електрика CT ≈ мала (не міряв) |
| Час на ops | майже 0 | реліз-скрипт, моніторинг, ключі, апдейти Node/ОС, відповіді на інциденти |
| Доступність HTML | глобальний CDN, SLA | прив'язана до світла і провайдера, див. 3.6 |
| Збірки | `wrangler pages deploy`, власна машина | runner CT 229, безкоштовно |

Економії немає, є плата часом. Причина переїзду лише функціональна.

## 3. SEO-ризики і як їх уникнути

### 3.1 Нуль простою: blue/green

1. Підняти homelab-копію паралельно, Pages не чіпати.
2. Приватний прев'ю без noindex: ingress-хост `preview.1baraban.com` на тунелі, перед ним правило WAF «пропускати лише із секретним заголовком, інакше 403». Індексувати нічого (відповідь 403), `noindex` і `Disallow` не ставимо. **Увага:** `seo.redirectToCanonicalSiteUrl: true` у `nuxt.config.ts` редіректить будь-який інший хост на `1baraban.com`, тож для прев'ю або виставити `NUXT_SITE_URL=https://preview.1baraban.com` у цьому CT (і не збирати з ним прод), або тестувати прод-хост запитом із заголовком. Не Cloudflare Access (заборонено).
3. VPN-варіант уже є: `https://uat-1baraban.antonyuk.org` (Caddy CT 213, `deploy/publish.sh uat`, **перевірено** в `DEPLOY.md`). Але він віддає статику з Caddy, а не Nitro, тож для SSR-перевірки не еквівалентний.
4. Порівняльний краул: усі URL із sitemap (зараз 18, плюс 45 маршрутів збірки) на Pages і на homelab, diff по: статус, `Location`, канонікал, `meta robots`, `Content-Type`, хеш тіла (з поправкою на nonce/timestamp), заголовки. Інструмент: `deploy/post-deploy-check.sh` і KT-SEO-SVC.
5. Перемикання: змінити apex і www проксований запис із Pages на `<tunnel-uuid>.cfargotunnel.com`. Записи проксовані, тому зміна діє за секунди без очікування TTL, і відкат такий самий. Зробити в тиху годину, першу добу дивитися Google Search Console (Crawl stats, Coverage), `gsc_query`.
6. Netlify/Pages-копію тримати 7+ днів як у `docs/cloudflare-pages-migration.md`.

### 3.2 Усі URL збережені

`web/pages/*` не змінюється, структура та сама. Перевірити: 45 маршрутів збірки, 18 URL sitemap, `/_nuxt/*` (хеші змінюються з кожною збіркою, зберігати попередні файли на час кешу, інакше старий HTML з кешу CF покаже 404 на ассети), `/brand/*`, `/operators/*`, `/scripts/consent.js`, `favicon.ico`, `og.png`, `googlea8fbc4c9f6798490.html` (верифікація GSC), `ai.txt`, `llms.txt`.

### 3.3 Слеш

Сьогодні: sitemap і канонікал без слеша, живий хост 308 на слеш (Pages-поведінка). Варіанти:

- **Паритет:** повторити 308 на слеш. Консистентно з тим, що Google бачить 8 днів, але суперечить канонікалу.
- **Рекомендую:** слеш-less як 200, `/x/` 301 на `/x` (як було на Netlify і як у UAT з `try_files`, **перевірено** в `DEPLOY.md`). Узгоджено зі sitemap і канонікалом. Зміна однократна, зробити окремим, видимим кроком і зафіксувати в логах. Перевірити, що Nitro не додає слеш сам (не перевірено).

### 3.4 `/go/<slug>`, sitemap, robots, llms.txt, заголовки

- `/go/<slug>`: 302 на точний `affiliateUrl` з `operators.ts`, перевірити, що Location байт-в-байт ті самі (`curl -I` для всіх 5). Не кешувати 302 агресивно. Ідея стійкості: тримати редіректи також на краю (Cloudflare Redirect Rules), щоб афіліатні кліки не залежали від homelab. Ліміти free-плану не перевірені.
- `robots.txt` віддає модуль `@nuxtjs/seo` (джерело `web/public/_robots.txt`), поточна відповідь `200`, `cache-control: public, max-age=14400`. Перевірити, що немає `Disallow`/noindex, зокрема `X-Robots-Tag` на `/_nuxt` (модуль додає, hook у конфігу його зараз прибирає: на node-server потрібно прибрати інакше, через `routeRules` чи конфіг модуля).
- `sitemap.xml` (`content-type: text/xml`, `max-age=600`), `llms.txt`, `ai.txt`: ті самі шляхи, ті самі типи.
- Заголовки: `x-content-type-options: nosniff`, HTML `max-age=0, must-revalidate`. Тепер HTML `DYNAMIC` на краю; на homelab додати Cache Rule з `s-maxage` (див. 3.6). 404 це просто код 404 без noindex (правило флоту), перевірити кастомну 404 на node-server.
- **Жодного noindex ніде:** ні `meta`, ні `X-Robots-Tag`, ні `Disallow`. Перевірка в CI: `grep -ri noindex` у `.output` і `curl -I` на кожен URL.

### 3.5 Cloudflare попереду

Зона вже проксована, тому: SSL mode Full (Strict не потрібен, тунель шифрує сам), HTTP/3 і Early Hints лишаються (зараз 103). Cache Rule: HTML і `/_nuxt/*` кешувати за заголовками origin (`/_nuxt` immutable рік; HTML `s-maxage=300, stale-while-revalidate=86400, stale-if-error=86400`), purge після кожного деплою. Тоді більшість запитів, включно з краулерами, не доходить до homelab, TTFB така ж, як зараз. Чи Cloudflare віддає stale за `stale-if-error` коли тунель відповідає 530/1033 (а не 5xx origin), **не перевірено**, перевірити обов'язково у прев'ю, інакше «стелю» кешу як захист від падіння вважати недіючою.

### 3.6 Швидкість і аптайм homelab (світло в Україні)

Виміряно (2026-12-12):

- TTFB зараз: 94 мс, повністю 183 мс (Pages, HTML `DYNAMIC`).
- TTFB існуючого публічного сервісу через тунель `homelab-antonyuk` до Coolify (`apps-api.antonyuk.org/health`), 5 запитів: 104 до 140 мс. Тобто без кешу на краю origin-запит ≈ 105 до 140 мс, і з кешем нічим не гірший за Pages.
- Журнал інтернет-перебоїв PVE `/var/log/internet-outages/*.csv` (28 днів, проби роутера і шлюзу провайдера): 68 перебоїв загалом 2160 с (0,6 год), тобто ≈ 99,91% доступності каналу. **Застереження:** це лише канал, поки сам вузол працює; повне відключення світла гасить і вузол, і зонд, і в журналі його немає. Тривалість реальних блекаутів звідси не видно.
- Відкрите питання з консиліуму 2026-11-16 (не закрите): чи ONT провайдера й роутер на ДБЖ, і чи BIOS вузла 1 стоїть «After Power Loss = Power On» (пункт 11, відкладено). HA вимикає NAS при блекаутах. Без цього відповіді доступність сайту невідома.

**Що буде, коли homelab лежить, і як це пом'якшити:**

1. Кеш Cloudflare з `stale-if-error`/`stale-while-revalidate` (див. 3.5): часткове покриття, залежить від поведінки CF при відсутності конектора (не перевірено).
2. **Pages лишається прогрітим фолбеком.** Деплоїти в Pages теж із того самого коміту (workflow має два кроки: homelab і `wrangler pages deploy`). Аварійне перемикання: DNS-запис назад на Pages (1 дія, секунди). Автоматичне (CF Load Balancer з health check, ≈ $5/міс, не перевірено) або Worker з fallback `fetch` (безкоштовно до ліміту) знімає ручний крок. Прецедент ручного фолбека: fin-forex.com, Pages-фолбек до 2026-12-21.
3. Google терпить короткі 5xx (години), але тривале падіння (дні) знижує краулінг. Тому фолбек не опція, а умова.
4. Вузол краще на pve2/pve3 (див. 1.1), а живлення й канал це спільна доля з усім homelab.

Якщо блекаути довгі й ДБЖ немає, повний переїзд HTML на homelab гірший за статус-кво. Це ключова причина, чому гібрид Б нічого не втрачає.

## 4. Рекомендація

### Архітектура А (повний переїзд, рекомендована для задачі «переїхати»)

- Новий LXC (pve2/pve3), Nitro `node-server`, systemd, 127.0.0.1, без Caddy.
- Окремий тунель `1baraban-homelab` в акаунті `6bdf0f79…`, cloudflared у цьому ж CT, не CT 200, не `homelab-trinity`.
- Cloudflare попереду з Cache Rules, purge у деплої.
- CI: `[self-hosted, homelab]`, релізні каталоги, health check, авто-відкат, паралельний деплой у Pages як прогрітий фолбек.
- Зовнішній uptime-зонд, Prometheus CT 206, GlitchTip CT 207.
- Порядок: прев'ю за заголовком, порівняльний краул, перемикання DNS в тиху годину, 7 днів гарячий фолбек.

Чому: єдиний SEO-небезпечний момент (перемикання) відкочується одним DNS-записом за секунди; прецеденти всіх елементів уже є (fin-forex-homelab, CT 272, `ma-platform` моніторинг, `ci-ssh-gate`); AI-бекенд отримує LAN-доступ до БД і черги LLM.

### Гібрид Б (HTML на Pages, лише API на homelab)

`api.1baraban.com` (проксований CNAME на той самий новий тунель) віддає тільки `/api/*` з Nitro. HTML лишається на Pages.

| Плюси | Мінуси |
| --- | --- |
| Нуль SEO-ризику: HTML, URL, слеш, `/go/`, заголовки не змінюються | Cross-origin: CORS, CSRF, Turnstile на іншому хості, cookie не діляться |
| Падіння homelab ламає лише чат, а не індексацію; чат деградує до «тимчасово недоступно» | Немає SSR для сторінок, гео-варіанти й свіжі дані лишаються на клієнті |
| Швидко: 1 CT + тунель, без міграції збірки | Два місця деплою, два пайплайни |
| Pages далі безкоштовний і глобальний | `api.` це хост, який Google теоретично може знайти; віддавати JSON з `X-Robots-Tag` **заборонено** правилом, тож просто нічого не лінкувати |

**Мій вибір:** якщо потрібні лише AI-фічі, робити гібрид Б зараз. Повний перехід А робити тільки коли з'явиться реальна потреба в SSR (гео-блоки, живі дані) і буде закрито питання ДБЖ/блекаутів (3.6). Фази: Б першою, А потім без повторної роботи (CT, тунель, CI, моніторинг ті самі).

## 5. Що не перевірено

- Наявність раннера для репо `borntojesus/IW-1BARABAN.COM` на CT 229/263.
- Чи новий CT потрапить у щоденний vzdump, актуальна вільна RAM pve2.
- Поведінка Cloudflare з `stale-if-error` при відсутньому конекторі тунелю.
- Токен CF з правом Tunnel Edit у акаунті `6bdf0f79…` (чи існує, чи потрібен новий).
- Ліміти free-плану: Rate Limiting rules, Redirect Rules, Workers/Pages Functions, ціна Load Balancer.
- Слеш-поведінка Nitro node-server для prerendered сторінок; `X-Robots-Tag` на `/_nuxt` на node-server.
- Фактичні блекаути (тривалість, ДБЖ на ONT і роутер, BIOS After Power Loss).
- Як зараз працює `/ask` (у `web/pages/ask.vue` я не знайшов викликів API, схоже клієнтська заглушка).
