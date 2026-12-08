# Production performance review

The measurements use headless Chrome 158 on the review machine. The loading test uses a 390 × 844 CSS-pixel viewport, fourfold CPU slowdown, 65 ms simulated network latency, 200,000 bytes/s download, 90,000 bytes/s upload and a fresh context with cache disabled for each of three runs per route. Transfer sizes include HTTP overhead. A zero in an older LCP sample indicates a missing observer event. The final sampler waits for LCP and records a missing observation as null.

## Loading results

| Production route | Baseline LCP | Final LCP, three runs | Final median | Peak final CLS | JS transfer, baseline → final |
| --- | --- | --- | ---: | ---: | --- |
| Home | 1,108 ms in the only recorded run | 1,892 / 1,312 / 1,428 ms | 1,428 ms | 0.00130 | 122,768 B → 123,123–125,880 B |
| Practice entry | 1,196 / 1,140 / 1,040 ms | 1,200 / 932 / 800 ms | 932 ms | 0.00310 | 127,294 B → 114,128–125,880 B |

All six final loads stayed within the 2.5-second LCP and 0.1 CLS objectives. The practice median improved by **208 ms** over its baseline. Home lacks two baseline LCP observations, so its comparative timing is inconclusive. Each final load recorded one or two long tasks and zero horizontal overflow. JS totals include resources prefetched before the sampling point. The median final transfer was 125,880 bytes on both routes. [Baseline](review/before-metrics.json) · [Intermediate build](review/after-metrics.json) · [Final production measurements](review/final-metrics.json)

Next reported **103 kB** shared first-load JS. Home was **117 kB**, play **109 kB**, the active room **114 kB**, a market **131 kB** and portfolio **121 kB**. These are build estimates for first navigation. The runtime transfer counts use a different measurement boundary.

## Implementation

- The hero retains its three interactive card elements when a category or theme changes. The headline and game instruction keep their place. On narrow screens, radial fills replace large blurred glows, inactive fronts skip paint, and offscreen landing sections defer rendering with reserved space.
- High, balanced and lightweight materials concentrate refraction on navigation. Coarse pointers use the smaller treatment. Reduced transparency and forced colors switch to solid surfaces. Controls give immediate local feedback while the server owns action completion.
- Locally hosted fonts and five 480 px WebP sculptures avoid an external font or art dependency. The spectator chart uses an SVG polyline and measured observations. The wallet SDK loads when a wallet operation needs it.
- A room poll returns its revision and server time when its authorized view is unchanged. Hidden tabs slow their polling. Timers render independently of the rest of the table. Archived markets use the persisted public snapshot and stop live price polling.

## Interaction and memory methodology

The two-frame benchmark times a theme change through two subsequent animation frames. Twenty events produce an order-statistic median and p95. The separate touch benchmark uses browser-generated touchscreen input and Chrome Event Timing grouped by interaction ID. It reports observed event durations at or above 16 ms. These two measurements have different start and end points.

The preserved dossier test measured 90 switches in two batches. The p95 values were **35.6 ms** and **34.5 ms**. Heap use after forced collection was **3,845,944**, **3,882,948** and **3,892,740 bytes**. The final sample is 46,796 bytes above the first. Long-session memory behavior remains unmeasured. [Interaction and heap samples](review/interactions.json)

Before the combined mobile changes, the controlled theme probe measured **255.3 ms median / 343.4 ms p95**. Applying the candidate mobile rules together in that experiment produced **184.8 / 246.4 ms**. Individual changes varied and some were slower in isolation. The earlier per-material run used the same 4× CPU setting and had p95 values of **195.6–212.3 ms**. These runs illustrate the sensitivity to browser and host conditions. [Theme experiments](review/theme-profile.json)

The shipping CSS measured **84.5 ms median / 122.4 ms p95** in the same two-frame probe. The final touchscreen run recorded **20 of 20** theme interactions. Browser Event Timing reported **168 ms median, 184 ms p75 and 200 ms p95**. The tail reached the 200 ms interaction target under emulation. These are local input measurements. [Final theme samples](review/theme-profile.json)

Field INP, physical iOS/Safari and Android frame pacing, long-duration real-user memory and high-concurrency server latency require measurements in their respective environments. Devnet confirmation time is a network operation. The app keeps a trade pending until confirmation. [Operational limits](KNOWN_LIMITATIONS.md)
