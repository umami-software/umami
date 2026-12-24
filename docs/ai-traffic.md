# AI traffic in Umami

Reviewed 16 December 2026 against `7f8447b6e`.

**Start with the landing URL.** Umami already has enough information to recover some assistant referrals that appear as Direct. The first change should recognize an exact `utm_source=chatgpt.com` on entry when no referrer or competing campaign is present. Measuring crawlers and agents requires a separate source of request data.

## What Umami measures today

- The [tracker](../src/tracker/index.ts#L786) reads the landing URL and `document.referrer`. [Query exclusion](../src/tracker/index.ts#L337) strips parameters before transmission. The [collector](../src/app/api/send/route.ts#L148) parses UTMs, saves the query and removes self-referrals. It sees the analytics request. The site's server or edge sees the original page request.
- The [LLM list](../src/lib/constants.ts#L476) contains `chatgpt.com`, `claude.ai`, `copilot.microsoft.com`, `gemini.google.com`, `meta.ai` and `perplexity.ai`. The [channel query](../src/queries/sql/getChannelMetrics.ts#L58) uses substring matches. That accepts `chatgpt.com.example.org` and misses `chat.deepseek.com`. A matching referrer with `utm_medium=referral` also loses to the earlier generic referral rule.
- For an otherwise unclassified visit with only `utm_source=chatgpt.com`, [standard](../src/queries/sql/getChannelMetrics.ts#L78) and [expanded](../src/queries/sql/getChannelExpandedMetrics.ts#L108) channel reports fall back to Direct. [Revenue](../src/queries/sql/revenue/getRevenueMetrics.ts#L198) can fall back to Unknown for the same input. Each report has its own PostgreSQL and ClickHouse branches. They also select attribution events differently, so comparing filtered totals alone cannot establish the number of visitors that will move.
- [User-agent detection](../src/app/api/send/route.ts#L92) filters likely bots with `isbot` before saving the event unless `DISABLE_BOT_CHECK` is set. It assigns no AI provider. The tracker also misses clients that never run it. Turning off filtering would mix some automation into visits and still miss those clients.

### Reproduce the gap on any site

Use the [metrics endpoint](../src/app/api/websites/%5BwebsiteId%5D/metrics/route.ts#L72) with the same site and date range for each comparison. On ClickHouse, the following filters isolate the signal without exposing landing URLs.

| Metric | Filters | Interpretation |
| --- | --- | --- |
| `channel` | `utmSource=chatgpt.com` | Where tagged traffic goes today |
| `channel` | `utmSource=chatgpt.com` and `referrer=re.^$` | Tagged events with an empty referrer. Check the Direct row. |
| `channel` | `referrer=chatgpt.com` | Control group with an explicit referring host |
| `channel` | No filters | Current total for the LLM channel |

The filters apply **before** the channel query selects an event per visit. These groups overlap. Use the comparisons to locate gaps, then evaluate the effect of a rule change on unfiltered visits. For raw PostgreSQL analysis, account for [nullable referrer domains](../prisma/schema.prisma#L162) as well as empty strings.

## How other analytics tools attribute AI referrals

| Product | Documented rule | Implication for Umami |
| --- | --- | --- |
| [Google Analytics 4](https://support.google.com/analytics/answer/9756891?hl=en) | A known assistant referrer sets the medium to `ai-assistant`. Google AI Overviews and AI Mode stay in Organic Search. | Distinguish Gemini referrals from AI features within Search. |
| [Plausible](https://plausible.io/docs/top-referrers) | Recognizes `utm_source=chatgpt.com`. A generic `utm_source=openai` does not qualify. | Match specific assistant sources. A company name alone is ambiguous. |
| [PostHog](https://posthog.com/docs/data/channel-type) | Checks paid rules first, then recognizes AI via source aliases such as `chatgpt` or referring domains such as `chatgpt.com`. | Keep paid attribution and record the assistant separately. |
| [Matomo](https://matomo.org/faq/general/faq_119/) | Recognized AI assistant sources take precedence over campaigns. It [reports agents and server-side chatbot requests separately](https://matomo.org/faq/reports/what-are-ai-assistants-in-matomo/). | Channel precedence is a product choice. Report automation separately from referrals. |

## Additional signals on the landing page

- **Assistant source.** A tagged link can survive a missing referrer. [OpenAI's citation examples](https://developers.openai.com/api/reference/typescript/resources/beta/subresources/responses/methods/create) include `utm_source=chatgpt.com`. A forwarded link may keep its tags, so treat a tag alone as attributed traffic, with no guarantee of a direct click or a human visitor.
- **Android referrers.** [Plausible](https://plausible.io/docs/top-referrers) also recognizes Android app referrals. When the browser supplies an `android-app://` referrer, compare the package exactly with a verified app listing such as [ChatGPT](https://play.google.com/store/apps/details?id=com.openai.chatgpt). Umami retains the hostname and drops the scheme, so preserve that distinction at collection if adding this signal. A general search app can open both AI and conventional results.
- **Paid ChatGPT.** A nonempty [`oppref` parameter](https://help.openai.com/en/articles/20001409-measuring-conversions-for-chatgpt-ads) indicates a ChatGPT Ads click reference. Use its presence for classification without storing the identifier for that purpose. [Ad review crawlers can also load tagged links](https://help.openai.com/en/articles/20001207-chatgpt-ads-overview-for-advertisers).
- **Google generative AI.** Google [documents `googsrc=ai-uk`](https://developers.google.com/search/docs/monitor-debug/identify-google-search-traffic) for UK organic links from AI Overviews, AI Mode and generative features in Discover. Record a Google AI subsource. The marker does not distinguish those surfaces. A plain Google referrer alone cannot establish which feature sent the visitor.

The [Referrer Policy specification](https://www.w3.org/TR/referrer-policy/) allows the source page to suppress the referrer or send only its origin across sites. When both source tags and referrer are absent, leave the source unknown. Neither [user activation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-User) nor [WebDriver](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/webdriver) identifies a referring assistant. Avoid fingerprinting visitors or assigning Direct traffic based on arrival time, reading behavior or device.

For broader Google coverage, the [Search Console API](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms) now supports `scope: "generativeAi"` for clicks, impressions and CTR by page, date, country or device. [Bing Webmaster Tools](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/) reports citations. Compare trends separately. A citation may generate no click, and a reported click can already be counted by Umami. Neither identifies an individual session.

## Automated requests and current standards

For an optional automation report, collect document requests at the site's CDN, reverse proxy or origin. [Cloudflare](https://developers.cloudflare.com/ai-crawl-control/features/analyze-ai-traffic/) reports crawls and referrals separately and [offers detection beyond user-agent matching](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/). Count requests by provider, declared role, path, status and verification method. Keep them out of visitor, conversion and revenue totals. Exclude assets, deduplicate edge and origin records, and avoid counting agent beacons again as human visits when a trusted integration can identify them.

| Evidence | What it supports |
| --- | --- |
| Verified request signature | [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html) defines HTTP Message Signatures. The [IETF Web Bot Auth profile](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/) remains an Internet-Draft. [ChatGPT](https://developers.openai.com/commerce/agent-access) signs some cloud browser requests and [Google-Agent](https://developers.google.com/crawling/docs/crawlers-fetchers/allow-google-agent) is experimenting with it. Use a trusted verifier or validate the signature, covered fields, freshness and known provider key. A `Signature-Agent` string alone proves nothing. |
| Provider network and matching user agent | Compare the trusted source IP with current role-specific ranges from [OpenAI](https://developers.openai.com/api/docs/bots), [Perplexity](https://docs.perplexity.ai/guides/bots) or [Anthropic](https://support.claude.com/en/articles/18234133-how-do-anthropic-hosted-browsers-identify-themselves-when-they-browse-the-web-on-a-user-s-behalf). Refresh the lists periodically. Anthropic uses the draft [SAIL format](https://datatracker.ietf.org/doc/draft-kelley-webbotauth-sail/). Record this evidence separately from cryptographic verification. |
| User agent alone | A self-declared role. [OpenAI](https://developers.openai.com/api/docs/bots) distinguishes `GPTBot` (training crawler), `OAI-SearchBot` (search), `ChatGPT-User` (user-requested fetch) and `OAI-AdsBot` (ad review). A user-requested fetch can happen without anyone opening the site. The same crawl can serve multiple purposes. |

Use trusted edge metadata or authenticated server ingestion. The [send endpoint accepts caller-supplied IP and user agent](../src/app/api/send/request-schema.ts#L97), and [client detection prefers those values](../src/lib/detect.ts#L137). Never use those overrides to verify a provider. Perform the IP comparison transiently and retain the classification only. Missing signatures leave identity unresolved.

[Robots directives](https://www.rfc-editor.org/rfc/rfc9309.html) and the [IETF AI Preferences draft](https://datatracker.ietf.org/doc/draft-ietf-aipref-vocab/) describe publisher preferences. They cannot attribute a visit. [Google-Extended](https://developers.google.com/crawling/docs/google-extended) is a control token with no dedicated crawler.

## Recommended rollout

1. **Share the rules.** Use one reviewed registry of provider, exact hosts, allowed subdomains, exact UTM aliases and supporting sources. Normalize case, trim whitespace and remove a trailing DNS dot. Allow subdomains only at a dot boundary on approved domains. Start with `chatgpt.com` and review dedicated hosts such as `chat.deepseek.com`, `chat.qwen.ai`, `doubao.com` and `grok.com`. Exclude broad corporate domains and ambiguous names such as `ai`. Generate equivalent rules for both databases and reuse them across all three reports.
2. **Resolve each entry once.** Preserve explicit paid and specific campaign attribution. Recognize an assistant host before generic referral, then use an exact assistant tag when the referrer is missing. Keep the provider and evidence (host, tag, both or conflict) separately from the channel. If an unrelated external referrer and an AI tag disagree, retain both signals and avoid automatically reallocating the visit. Count agreeing signals once. Treat Google AI as an Organic Search detail. Parse exact query keys and values. Honor query exclusion and avoid copying click IDs into new fields.
3. **Compare before switching.** Reclassify the same historical entries under both rules, keeping each report's event selection fixed. Break down changes by previous channel, provider and evidence. Inspect conflicting tags, newly matched hosts and paid traffic. Compare total visits and revenue before and after, and check PostgreSQL and ClickHouse agree on identical inputs. Visitor counts can overlap across channels. Document the rule version and whether historical reports change.
4. **Offer edge collection separately** if customers want crawler and agent coverage. Make the coverage boundary visible. A site with only the JavaScript tracker cannot report total crawler volume.
