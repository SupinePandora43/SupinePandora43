# Profile metrics — what changed & how to apply

Scope: improve the existing lowlighter/metrics setup only. README stays as-is
(one-line embed of `github-metrics.svg`). Nothing is committed — copy the files
into the repo yourself when happy.

## Files

- `.github/workflows/metrics.yml` — the improved workflow (drop-in replacement
  for the current `.github/workflows/metrics.yml` in the profile repo).
- `README.md` — unchanged from the repo's current version (single metrics embed).

## Changes to the workflow vs. the current one

1. **Fixed a dead input**: the old file had `config_animated: yes`. The real
   input is `config_animations` — the typo was silently ignored by GitHub
   Actions. Now set correctly.
2. **Removed dead boilerplate**: the six `plugin_anilist_*` tuning lines under
   `plugin_anilist: no` did nothing (anilist is disabled); dropped.
3. **Languages tuned to current stack**:
   - `plugin_languages_ignored: Java, Python, C++, GLSL, HTML, Objective-C,
     HLSL` — these come from old/forked/one-off repos and clutter the bar.
   - `plugin_languages_limit: 6` — the ignore list alone is not enough: the
     threshold defaults to 0, so the 7th+ busiest language (SCSS, CSS, …)
     would slide in as soon as it crosses the bar. The limit slices the top
     6 by bytes, which is exactly the six in use: C#, C, TypeScript, Lua,
     ShaderLab, JavaScript (verified in a local render).
   - `plugin_languages_details: percentage` — each bar now shows its %.
4. **Achievements left off on purpose** — upstream's achievements GraphQL query
   still requests `projects` (Projects classic), which GitHub has sunset; the
   plugin then fails and the section renders as "Unexpected error" (verified by
   rendering locally against the live API on v3.34.0 and master). There is a
   comment in the workflow marking it for re-enablement once upstream fixes it.
5. **Workflow hygiene**:
   - `concurrency` group so a scheduled run and a push run can't overlap.
   - `permissions: contents: write` — the action pushes the svg with
     `GITHUB_TOKEN`; if the repo's default token permission is read-only the
     commit step fails, so this is stated explicitly.
   - Fixed the stale "Schedule updates (each hour)" comment (cron is daily).
6. **GitHub-default profile info removed** (`base: activity, repositories`):
   - `header` dropped from the base list — it carries the profile name,
     "Joined GitHub", "Followed by N users" and the mini contribution squares.
   - `community` dropped as well — it carries "Member of N organizations" and
     the Following/Followers rows. Side effect: the Sponsoring/Starred/
     Watching counts sit in the same upstream block and have no individual
     gate, so they disappear together with organizations/following. (The
     Stargazers/Forkers/Watchers totals in the Repositories block stay —
     they come from `base.repositories`.)
   - Remaining name occurrence: the section title "On SupinePandora43's
     repositories" (part of the repositories block, not gated upstream).
7. **Stargazers section: one chart, full width, monthly, smoothed**: `plugin_stargazers_charts_type:
   graph` renders SVG line/area charts with a numeric y-axis and labelled
   points (the classic bar charts only label non-zero days). `plugin_stargazers_days:
   90` gives the line a meaningful window (`0` = since account creation).
   Upstream hardcodes two charts (total + per-day increments) and two headings
   ("Stargazers" + "Total stargazers") with no input to change that, so the
   `extras_css` block hides the increments chart and the redundant heading
   (keeping the section title "Stargazers"). The remaining chart is stretched
   to the full card width (`width:100%;height:auto` in `extras_css` plus a
   viewBox added by `extras_js`, since the svg ships with fixed `width`/
   `height` attributes and no viewBox), re-sampled to MONTHLY resolution, and
   its polyline re-emitted as a monotone cubic Hermite spline (Fritsch-
   Carlson tangents: flat runs stay flat, jumps become S-curves, no
   overshoot). Monthly resolution: upstream draws daily points with weekly
   axis ticks/dots/labels, and the Graph util's `ticks`/`labels` options are
   never passed by the plugin (source/plugins/stargazers/index.mjs:72), so
   `extras_js` rewrites the DOM: it recovers the day->x scale linearly from
   the weekly ticks, the y->value scale from the per-tick value labels,
   aggregates the daily series to one point per month start (value = total
   carried into the month), and re-emits month ticks ("Oct", "Nov", …), dots
   and value labels; a window inside a single month falls back to the daily
   line. The extras_js runs in the puppeteer context before
   serialization, so the committed svg already contains the result - important
   because GitHub's image proxy (camo) strips `<script>` tags, so a view-time
   script would not survive on the profile page.
8. **Contributions calendar replaced — skyline wanted, but the service is
   down**: the GitHub Skyline service (skyline.github.com) that the metrics
   skyline plugin scrapes is offline; as of 2026-12-09 every
   `<user>/<year>` page 404s and the site's landing page reads "The lights are
   out for now / They may come back on in the future...". Enabling
   `plugin_skyline` today would commit an "Unexpected error" block on every
   run, so it stays commented out in the workflow with re-enable instructions.
   Interim stand-in: `plugin_isocalendar` + `plugin_isocalendar_duration:
   half-year` — the compact 3D isometric view (swap to `full-year` for a
   taller year-wide version, or delete the two lines for no commit view).
9. **Reactions added, 👎 trimmed**: `plugin_reactions` shows the 👍 ❤️ 😄 …
   breakdown of reactions on your issues/PRs/discussions comments
   ("Overall users reactions from last N comments"). Limits are the upstream
   defaults. There is no plugin input to drop a reaction type
   (`plugin_reactions_ignored` filters *users*), so the thumbs-down gauge is
   hidden with `extras_css`: `.categories .category:nth-of-type(3)` — the
   template renders the eight types in a fixed order (HEART, THUMBS_UP,
   THUMBS_DOWN, …), so 👎 is always the 3rd `.category` div. Caveat: the
   `.categories` class is shared with the leetcode/pagespeed plugins (both
   disabled here); scope the selector if either is ever enabled.
10. **Corner badge row added** (top-right of the card): `extras_css` makes
    `.items-wrapper` a positioning context and styles a `.badge-corner`
    column; `extras_js` (second IIFE in the workflow) builds four shields.io
    badges — YouTube, GitHub followers, "Open to work", "GitHub since 2018" —
    and prepends them to the wrapper. Runs in the puppeteer context before
    serialization, so the committed svg carries them (GitHub's image proxy
    strips `<script>`).
11. **Footer trimmed**: `extras_css` hides the first `<footer>` span
    ("These metrics include/do not include private contributions"); the
    "Last updated …" span stays.
12. **Kept as-is**: template `classic`, followup, languages, timezone
    `Asia/Yekaterinburg`, daily cron, push + manual triggers.

## How to apply

1. Copy `.github/workflows/metrics.yml` over the repo's file (web editor is
   fine), commit.
2. The svg refreshes on that push, or trigger manually:
   **Actions → Metrics → Run workflow**.
3. `github-metrics.svg` in the repo updates automatically — exactly one
   commit per run (the bake step's commit, under the user's noreply identity;
   see "One commit per run" below); the README embed needs no change.

## Notes / tunables

- If a language you ignored comes back into use (e.g. GLSL for a graphics
  project), remove it from `plugin_languages_ignored`.
- Option reference: https://github.com/lowlighter/metrics/blob/master/action.yml

## Local render check (done, for reference)

Rendered the same config locally (metrics web instance, v3.34.0, live API) to
verify the config before you commit it. Latest render (480×1160, no
"Unexpected error"): activity + repositories base blocks (no header, no
community), followup, languages with percentages and the ignored list
applied, compact isometric half-year calendar, one full-width
monthly-resolution smoothed stargazers chart, and the reactions gauge row
(👎 hidden). Saved as
`github-metrics-preview.svg`
(+ `github-metrics-preview.png` screenshot) at the workspace root. Two
upstream quirks observed while doing it, neither caused by this config:

- The base plugin logs a harmless `TypeError ... reading 'repositories'` on a
  double dispatch (it is invoked correctly earlier); production svg has the
  same log and renders fine.
- Puppeteer needs a Chrome binary for the svg resize/fallback step; locally
  that required `PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable`.
  The GitHub Actions docker image ships Chrome, so CI is unaffected.
- Query-key syntax differs between paths: the GitHub Action / embed path
  translates `plugin_foo_bar` into `foo.bar` (source/app/metrics/index.mjs:158),
  but the local web server path does NOT — plugins read the mapped keys
  directly (`reactions=1`, `isocalendar.duration=half-year`,
  `stargazers.charts.type=graph`, `config.timezone=…`, `extras.css=…`,
  `extras.js=…`).
  Passing workflow-style `plugin_reactions=yes` to the local server silently
  renders nothing for that plugin. The `base` string is likewise not parsed
  on the web path; pass `base.header=0&base.community=0` to drop those
  sections (the workflow's `base:` input is translated by the Action).
- The local web server gates plugins through a `plugins` allowlist in
  `.metrics-src/settings.json`. Passing bare enable keys for plugins that are
  not on that list (e.g. `activity=1`, `repositories=1`) makes the local
  render print "Plugin … is disabled on this server" blocks. The workflow
  never enables those standalone plugins, so CI does not render those
  sections at all — the error blocks were a preview-URL artifact, not a
  config problem.
## Monthly-resolution stargazers chart (12-month window)

Follow-up to the full-width/sMOOTHED round: the stargazers graph now covers
**365 days** instead of 90 (`plugin_stargazers_days: 365` in
`.github/workflows/metrics.yml`), re-sampled to **one point per calendar
month** so the x-axis reads `Jan … Dec` instead of week ticks. The
`extras_js` transform in the workflow does the whole job in the puppeteer
context (so the committed svg carries the result; GitHub's image proxy strips
`<script>`):

- parses the daily polyline, aggregates it to month-boundary points
  (value = cumulative total at each month start inside the window);
- rebuilds the x-axis ticks from those boundaries with 3-letter month
  abbreviations. Tick **year anchoring is window-aware and sequential** (DOM
  order, `prev` day): a per-tick `|d − now| < 200d` guard mis-anchored
  months far from "now" into the wrong year on a 365-day window (Feb–Jun
  2026 landed on 2027 candidates, producing a negative axis slope);
- calibrates the y→value scale from the value labels' own `x`/`y`
  attributes (label coords equal the point coords). The earlier
  index-pairing against x-ticks silently bailed out whenever the curve's
  flat plateau spanned more ticks than there were labels;
- re-emits the polyline as a smooth cubic spline (`C` commands) with the
  area fill kept, one circle + value label per month (102 → 120 over the
  window), and a `viewBox="0 0 480 315"` so extras_css can stretch it to
  the full card width;
- drops the year tick (`2026`) — with monthly labels the year adds nothing.

Local rendering no longer uses Chrome (it spawned too many PIDs / RAM).
`.render-local.mjs` at the workspace root mirrors the upstream web-server
startup (`source/instance.mjs`) but replaces `utils.svg.resize` with a
jsdom implementation and reads the URL from `.render-url.txt` (the workflow
`extras_css`/`extras_js` values injected as query params). `DUMP_PRE=1`
dumps the pre-transform svg; `LOCAL_HEIGHT` overrides the card height.
Chrome-free rasterization: `rsvg-convert` cannot render the card's
`foreignObject`, so the standalone chart slice is extracted to
`.chart-preview.svg` (dark `#0d1117` backdrop rect) and rasterized with
`rsvg-convert -w 480`; the duplicated-`xmlns` attributes jsdom emits are
deduped first (`Attribute xmlns redefined` otherwise fails the parse).

Nothing was committed; the workflow change and the local preview artifacts
(`.render-new.svg`, `.chart-preview.svg/.png`) live only in the workspace.

One more local-pipeline quirk found while shipping the monthly chart: jsdom's
`XMLSerializer` re-emits `xmlns` on the `foreignObject` div that the template
markup already carries, producing a duplicate attribute — the serialized card
is then **not well-formed XML** and strict parsers (browsers, rsvg, most
preview panes) drop the whole `foreignObject` subtree, i.e. the entire card
body including the charts. `.render-local.mjs` now collapses repeated `xmlns`
attributes after serialization. The puppeteer/CI path serializes through the
browser, which does not add the attribute twice, so committed svg output was
never affected.

## First README proposal, rendered on its own (no metrics)

The original profile-README proposal (hero + badges + about + tech stack +
featured projects + streak stats) was kept as `README-v1.md` for reference.
`README-v1-nometrics.md` is the same content with the `## 📊 Metrics` section
(embed + commented snake block) removed, rendered as
`preview/proposal-light.png` / `preview/proposal-dark.png` via
`headless-render/render-profile.mjs`, which now takes optional
`[markdownFile] [outputPrefix]` arguments (defaults unchanged).

That render is the one place Chrome is still used: rasterizing HTML with
remote images has no chrome-free local path (`rsvg-convert` cannot handle
`foreignObject`, and there is no other HTML rasterizer on this box). It is a
single browser process, closed right after — unlike the metrics render loop,
which stays chrome-free via `.render-local.mjs`.

## Telegram channel card + tproxy palette (extras round)

`metrics.yml` now ships the tproxy-server-aur-card visual language as page
style via `extras_css` (dark radial/linear gradient `#111a28→#0a0e15` with
`#1793d1` glow, 5px top strip, light `#eef4fa` headings, mono accents) and
injects a `Supine Art` Telegram channel card at the top of the card via
`extras_js` (circle-cropped `cards/ram_avatar_160.png` as data URI, title +
`@supine_art` handle, category/geo/language pills, tgstat link pill, terminal
chip). The corner badge row was reduced to GitHub-since-2018, .NET, Linux,
Vulkan. The standalone `cards/tg-art-card.svg` keeps the same layout for use
outside the metrics card.

Render-loop gotchas found this round: `.build-url.mjs` must emit single-segment
plugin keys without a trailing dot (`followup=1`, not `followup.`) and translate
yaml `yes/no` to `1/0` — otherwise every plugin enable key is dropped and the
card renders with only Activity + Repositories. jsdom cannot measure card
height, so the true content height (1301px at 480w) is measured with one
short-lived Chrome pass, then fed back through `LOCAL_HEIGHT`; a second
one-shot Chrome pass takes the preview screenshot. Both passes exit immediately
— no browser is kept open for iteration.

Round-2 tweaks after the first TG-card render: avatar swapped to the newer
`ram_shush` crop (`cards/ram_avatar_160.png` / `_320.png`); a vector verified
seal (12-lobe scallop, generated path in `.seal-path.txt`) sits after the
channel title in both the metrics card and the standalone card; the tgstat
pill row was dropped and the terminal chip now reads `🎨🖌Творчество👩‍`
in the accent blue; the badge column moved from the top-right corner down to
the empty space right of the Activity block (`top:182px`). Also removed the
palette rule `.field svg path{fill:currentColor}` — it overrode the inline
`fill` attributes on the issues/PR status icons and the language dots and
flattened them to grey; the base theme's own icon colors apply again without
it.

Round-3 seal/badge polish: the verified seal was redesigned to 8 rounded
lobes with a stroked (thicker, shorter) check, moved off the title onto the
top-left corner of the avatar border with a slight outward offset (absolute
position in both cards), and the red/orange/green terminal dots were removed
from the chip row. Badge column raised to `top:176px` (aligned with the
Activity heading) with a 16px gap after the GitHub-since-2018 badge.

Round-4 layout/color fixes: avatar enlarged to 96px with the verified seal
overlapping its top-left border; title row is a flex space-between so
@supine_art sits at the right edge, pill row space-between so Russia·English
sits right, terminal line spans the full body with centered text (.tg-body
got flex:1;min-width:0); badge column top:170px aligns with the Activity
heading; heading colors restored — the section <h2>/<h3> carry class="field",
so the palette rule became `h2,h3,h2.field,h3.field{color:#79c0ff}` to beat
`.field{color:#dce6f0}` (specificity, not order, was the culprit).

Badge alignment final: the Activity h2 box top measures 162px (not the ~170
the earlier eyeball pass suggested), so .badge-corner top is 162px — badge
top and heading top now measure identical in chrome.

Term line text is now piped byte-exact from творчество.txt (workspace root):
🎨🖌Творчество + U+1F469 U+200D U+1F3A4 + U+1F3AD (the previous hand-written
copy was missing the U+1F3AD performing-arts emoji). .tg-term keeps
justify-content:center so the line stays centered in the full-width chip.

Clickable SupineArt block: the card div is now wrapped in
`<a class="tg-link" href="https://supine_art.t.me">` (created in extras_js,
display:block, hover border-glow cue); the title's inner `<a>` was removed to
avoid nested anchors. Works when the svg is opened as a document; on the
profile page the svg arrives via <img>, where links are inert — only a
README-level anchor around the whole image can click there.

CI bake (img context runs no JS): GitHub embeds the svg through <img>, and an
svg in <img> context never runs scripts nor fetches external resources, so
everything extras_js builds must exist in the committed file as static markup.
The metrics action runs extras_js only during its resize step and strips it
from the output — the committed svg was scriptless AND un-injected. Fix lives
in .github/scripts/bake-metrics.mjs, run as a workflow step after the metrics
action: it re-opens the fresh svg in headless Chrome (inside an HTML wrapper,
because extras_js assigns innerHTML fragments and the XML parser is strict),
re-applies extras_js exactly as the action's resize step does, inlines the
shields.io badge imgs as data-URIs, serializes the svg subtree back out and
commits it if anything changed. Idempotent: a file that already has the
injected markup and no <script> is skipped, so repeated runs are no-ops.

Two repairs the bake step adds on top of the static markup:
- height: extras_js appends content (TG card, badge corner) below the sections
  the template measured, so the height attribute clips the drawing (the
  reactions gauges lost their bottom half). Bake measures the real painted
  bottom of every descendant and grows the height attribute (viewBox if
  present) to it plus 4px.
- clickable links: an HTML <a> inside foreignObject never navigates in a
  standalone svg document (Chrome); an SVG <a> does. Bake overlays a
  transparent SVG <a> + rect (pointer-events:all, cursor:pointer) on every
  HTML a[href] region, so the card (supine_art.t.me), the GITHUB SINCE badge
  (github.com/SupinePandora43) and the .NET/.Linux/.Vulkan badges navigate
  when the svg is opened as a document. Inside an <img> — which is how the
  profile page and README embed it — nothing in an svg is clickable at all;
  that is a browser limitation, not something the file can fix.
- height headroom: fonts render taller on other machines than in CI chrome,
  pushing the gauges ~9px past the fixed height; bake padding raised from
  +4 to +13 (user-reported truncation, 2026-12-09).
- footer: extras_css now hides the whole footer block (`footer{display:none}`)
  — both "These metrics … include private contributions" and the
  "Last updated …" line (user asked for the latter gone too).
- branch README points at the metrics-redesign ref of github-metrics.svg so
  the branch preview shows the new design; profile page still renders main's
  copy until the branch is merged.

## One commit per run, user identity, background strip (round 5)

Three user-requested changes (2026-12-09):

- **One commit per run.** The metrics action used to push its own commit
  ("Update github-metrics.svg") and then the bake step pushed a second one.
  Now the action renders to a scratch path (`filename: github-metrics-raw.svg`)
  with its output action disabled (`output_action: none` — core `_action`
  "none" = "no output action apart from file on runner",
  source/app/action/index.mjs:479); the bake step `mv`s the raw file onto
  `github-metrics.svg`, bakes it, and commits — the only commit of the run.
  The scratch file never enters the tree (the commit step stages it with
  `-A` so the removal of the one raw file an earlier run committed is
  recorded too). NB `committer_token: ""` does NOT disable the action's
  commit: index.mjs:262 is `_token || token`, so an empty value falls back
  to `token` (METRICS_TOKEN) and it commits as the token owner.
- **README image links to the profile.** The metrics `<img>` is wrapped in
  `<a href="https://github.com/SupinePandora43">` (user's choice, 2026-12-09)
  so clicking it navigates to the profile instead of opening the raw svg.
  After the merge to main the img src points at the main ref.
- **The raw svg lands in `/metrics_renders`, not the workspace.** The action
  is composite: its run.sh mounts the runner's `/metrics_renders` as the
  container's `/renders` (source/app/action/run.sh:89), and with
  `output_action: none` nothing copies the file into the workspace — the
  bake step therefore `mv`s it from `/metrics_renders/github-metrics-raw.svg`
  (runs 48314974313 / 48315421544 failed with `mv: cannot stat
  'github-metrics-raw.svg'`, 48315788338 with `Permission denied` — the dir
  is root-owned, so the bake step does `sudo mv` + `sudo chown`; an earlier
  branch run only "worked" because a stray tracked copy of the raw file was
  still in the workspace). The checkout step now runs first, so the bake
  commit lands on the branch tip.
- **Commit identity.** The bake commit is authored as `github-actions[bot]`
  <41898282+github-actions[bot]@users.noreply.github.com>. (The user first
  asked for their own noreply identity here, then reversed it the same day,
  2026-12-09.)
- **Background strip.** The dark gradient lives on the HTML `.items-wrapper`
  div, which ends where the content ends; the height headroom bake adds
  below it rendered as a white strip. Bake now paints a full-canvas background
  rect (`#0a0e15`, the wrapper gradient's bottom colour, so the seam is
  invisible) as the first child of the svg, sized to the final height.
