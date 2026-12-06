# Changelog

## 2.24.0 - 2026-12-06

### New: every image field says the shape it needs

Uploads have always been cropped to their field's preset (`imageSizes`,
sharp fit cover) to enforce each slot's dimensions, but the admin only
mentioned a preset in its "too small" error, so editors had no way to know
a slot's shape before uploading. Now:

- Every `image`/`images` field, and the photo picker, shows a line such as
  "📐 Shape: 3:2 landscape · at least 1920 × 1280 px · other shapes are
  cropped to fit" (a `fit: 'inside'` preset says "Any shape").
- After an upload of a different shape, the notice says it was cropped
  ("It was 4:3 landscape, so it was cropped to A4 portrait...").
- An existing photo that isn't the slot's shape is flagged next to its size
  ("not this spot's shape (needs 3:2 landscape)"), in the picker too.
  Reusing it is still allowed.
- A4/A5/A6 is a named shape (1:√2).

The wording is computed by the server from the same resize options the
upload uses (new `image-presets.mjs`, sent as `imageSizes[name].target` in
`/api/config`), so what the admin says can't drift from what it crops to.
The UI now resolves a field's preset exactly as the server does, including
falling back to `gallery` for an undefined name. Crop behaviour itself is
unchanged.

### New: preset checks in `verifySite` and at startup

So that no field is quietly cropped to the wrong preset:

- A field whose `size` names a preset the site doesn't define (it would be
  cropped to `gallery`) now **fails `verifySite`**, and is logged at startup.
- `verifySite` warns about every field that relies on the built-in `hero`
  (1920x600) or `gallery` (1200x400) default instead of a site preset of its
  own, and about a cropping preset whose `w`/`h` minimum is below its
  `maxWidth`/`maxHeight` (photos in between keep their own shape, because
  the engine never enlarges).

Fields inside `blocks` and dynamic collections are included.

## 2.23.0 - 2026-11-29

### New: `newLinksFirst` for sidebar sections

A `navStructure` section can set `newLinksFirst: true` to lift every
"+ New X" link in it above all of its entries. Without it, each dynamic
collection's "+ New" link sits at the top of that collection's own list, so
in a section that mounts two growing collections the second link sat below
every entry of the first (hundreds of rows down). Opt-in; sections without
the flag are unchanged.

## 2.22.0 - 2026-11-22

### New: "What's new" for editors

The start screen shows a short "What's new" card the first time someone
opens a version with changes they'll notice, with a "Got it" button. The
same lines print in the terminal at startup, until dismissed (the browser
usually covers that window, so the card is what people read).

- Notes live in `whats-new.mjs`: one or two plain sentences per release,
  only for things an editor will notice, written for the editor rather
  than a developer. Most releases need none. See the file's header for the
  rules.
- A note can name a feature it needs (`requires`). It is hidden on sites
  without it: `deployStatus` (the deploy workflow reports to the
  `deploy-status` branch, 2.21.0) or any `admin.config.mjs` flag.
- "Got it" is remembered per clone, in git's private metadata
  (`.git/ascend-site-admin/whats-new-seen`), so it is per computer, never
  published, and survives the admin moving to another port. An editor who
  skips several versions sees the 3 newest unseen notes.
- `/api/config` gains `engineVersion` and `whatsNew`; `POST
  /api/whats-new/seen` records the dismissal.

First note (2.21.0, sites with deploy-status reporting): the Publish button
now says when a publish will take longer or something went wrong.

## 2.21.0 - 2026-11-22

### New: the Publish button can tell a slow deploy from a failed one

Until now the admin only knew a publish was done when the live site's
`version.json` showed it. A failed build looked exactly like a slow one: the
timer ran for 45 minutes, then fell back to a link to GitHub Actions. An
editor facing a long build with no explanation tends to publish again (and
again), and a real failure went unnoticed.

The site's deploy workflow can now report its own progress on a one-file
`deploy-status` branch in the content repo, force-pushed at each stage:

```json
{ "commit": "<content sha>", "state": "building|failed|deployed",
  "cold": false, "step": "", "startedAt": "<ISO time>" }
```

`cold: true` means the workflow found no image cache, so every image is
re-encoded and the build takes many times longer than usual. `step` names
the step that failed. The admin fetches the branch with the editor's
existing git access (no token, private repos work) at most every 8
seconds, and `GET /api/deploy-status` adds a `build` field:

- `building` / `failed` / `deployed` for this publish, or for a later
  publish that includes it (a newer publish replaces a queued one);
- `waiting` when the latest build is an earlier publish's (`behind: true`
  while that build is still running).

What the editor sees:

- **Cold build:** a status card, "This publish will take about 30
  minutes ... no need to publish again".
- **Queued:** "Waiting for the previous publish".
- **Failed:** the persistent publish-failure banner says the live site
  hasn't changed, the changes are saved and the developer (config
  `developerName`, now sent to the UI) has been notified, and the toolbar
  shows "Website not updated". The Publish button is available again.
- A normal build looks exactly as before.

A site whose workflow doesn't write the branch behaves exactly as before
(the response has no `build` field). With reports, the admin waits up to
90 minutes instead of 45, since the workflow itself says when it fails.
The git calls this needs run asynchronously, so polling never blocks the
admin's other requests.

Workflow side (template in the split-repo setup): write the status at
start, after the image cache restore (with `cold`), after the deploy, and
in an `if: failure() || cancelled()` step that also alerts the developer.
Set a job `timeout-minutes` so a hung build reports as failed.

Also in this release: V3 phase 1, part 3 (Astro integration, brand and
performance budget), merged after 2.20.0; its notes are further down.

## 2.20.0 - 2026-11-07

### New: safer ChatGPT imports with one-click recovery

ChatGPT HTML imports now validate local files and JavaScript before changing
the page, reject unstable Astro build URLs, repair common uploaded-image paths,
and replace page assets transactionally. Windows directory swaps retry short
file locks from previews, antivirus and Explorer; a persistent lock leaves the
old page in place and produces a plain-English editor error.

Every attempted paste is retained exactly in the repository's private Git
metadata, never in publishable website files. After a successful import the
editor can copy the original paste or undo the import, restoring both the
previous body and its complete CSS, JavaScript and image directory. Published
History restores now recover the matching page asset directory too.

Same-site URL localization is limited to `/content-assets/` and `/documents/`.
Visible website addresses and JSON-LD structured data remain unchanged.

## 2.19.2 - 2026-11-07

### Fix: importing pasted HTML no longer deletes images the page still uses

Re-importing a page's pasted HTML deleted every image saved by earlier
imports, then saved only the images embedded in the new paste. A paste
that linked an existing image by its address (rather than embedding it
again) lost that image, and the build then failed on a missing file.
Earlier images are now removed only when the new paste's HTML, CSS and
scripts no longer refer to them.

The importer now checks local asset paths before replacing a page. Full
URLs on the configured site host are converted to local root-relative
paths. A missing page image is matched to its timestamp-prefixed uploaded
file when there is exactly one match; otherwise the editor sees a warning
listing the images still to upload. Combined page JavaScript is syntax
checked before files are changed, and a bad paste is rejected with a clear
editor-facing error. Non-JavaScript script types are no longer executed;
JSON-LD is preserved unchanged in the page body.

## 2.19.1 - 2026-10-28

### New: photo sizes in the picker

Every photo in "Choose a photo", and the chosen photo under an image
field, shows its real size and shape, e.g. "1200 × 400 px · 3:1 wide".
Photos under the field's minimum size are marked in red with the size it
needs, so editors can tell a sharp, well-shaped image from a poor one
before using it. File names in the picker are slightly larger too.

### Fix: content edits no longer look like the developer's

On a computer with no git identity of its own, the admin committed as
"Website Admin" with the developer's email, so GitHub showed a client's
edits as the developer's. The fallback is now the site and the
computer's login, e.g. "Proclaim Anglican Church (noah)"
<site-admin@proclaim.org.au> (from `siteUrl`; `site-admin@invalid`
without one). The old default is replaced on the next start. Anyone
with their own git identity keeps it, and `gitIdentity` in the config
still overrides the fallback.

### Fix: field hints are easier to read

The help text under each field and section heading was small enough that
editors skipped it (0.8rem, about 13px). It is now 0.9rem, about 14px.
Hints inside shortcode dialogs go from 0.68rem to 0.8rem.

## 2.19.0 - 2026-10-27

### New: `uniquePdfNames` (opt-in)

With `uniquePdfNames: true` in `admin.config.mjs`, a PDF upload never
overwrites an existing file in `public/documents`. A name already taken by
a different file gets `-2`, `-3` and so on; uploading the very same file
again reuses its name. This stops a carelessly named upload ("study-1.pdf")
silently replacing another page's document. Off by default: other sites
keep replacing a same-named file in place, which keeps its URL.

### Fix: photos from phones and cameras no longer saved sideways

Uploads ignored the photo's EXIF orientation, so a picture stored as
"rotate 90 degrees" (common from phones and cameras) was saved on its side.
Every image upload, YouTube thumbnail and page image is now rotated upright
before resizing. Photos uploaded before this release are unchanged.

### V3 phase 1, part 3: Astro integration, brand and performance budget

- **`site-admin/astro`**, an Astro integration for source repos, plus
  `<BuilderHead>` and `<BuilderLayout>` components. Pages render with the
  same functions as the admin preview, and the output is identical to
  rendering in Node (proved by a real Astro 7 build in the tests). The
  integration inlines all stylesheets, ships only the CSS for the elements
  a page uses (minified), serves the WebP fallbacks in `astro dev` and
  copies them at build time.
- **Brand:** `defineBrand()` in `site-admin/elements` takes up to 5 named
  colours and makes 7 OKLCH shades of each, plus the role colours the
  elements use. Its CSS sits in a low-priority layer, so a site's own CSS
  still wins. The build publishes `/_ascend/brand.json`: the colours, and
  for each section background which colours pass WCAG AA contrast (body
  text, and large text). Editors will only be offered those. Contrast
  problems in the brand itself show as build warnings.
- **`GET /api/brand`** in the admin reads the live site's `brand.json`,
  with a `brand` entry in `admin.config.mjs` as the stand-in before the
  first deploy, and reports whether the live site was built with the
  same engine version.
- **Performance budget:** `checkPage()` checks a finished page for
  render-blocking stylesheets and scripts, third-party or swapping fonts,
  more than one high-priority image, images without size or an AVIF
  version, and inline CSS (80 KB) and JS (20 KB) over budget. The
  integration runs it on every builder page; `strict: true` fails the build.
- **`verifySite`** now renders every stored layout (a layout saved by a
  newer engine fails here, not in the client's deploy), lists element types
  the engine doesn't know, and warns when the installed engine differs from
  the content repo's pin. Results gain `layouts` and `warnings`.
- **Deploy workflow** (template in the split-repo setup): new steps copy
  `public/media/` and install the content repo's engine version into the
  source checkout. Both do nothing on sites that don't use them.

### V3 phase 1, part 2: AVIF encoded once, at upload (opt-in)

Sites that set `media: { avif: true }` in `admin.config.mjs` get, for every
image upload, an AVIF width ladder (400 to 1920 px, capped at the photo's
own width, quality 50) in `public/media/`, recorded in
`public/media/manifest.json`. Site builds never encode images. Off by
default: 2.x sites keep using Astro's own image pipeline.

- Encoded from the original photo with the same crop as the stored WebP.
- Publish commits `public/media/` with the content, and an upload and its
  AVIF set are pruned together.
- The WebP fallback is the existing upload, copied into place at build time
  (`copyFallbacks` in `site-admin/media`), never stored twice.
- `npx site-admin-media backfill` encodes existing uploads (and re-encodes
  any made with older settings or since replaced); `prune` and `stats` too.
- `site-admin/elements` exports `mediaResolver(manifest)`, the renderer's
  image source for both the build and the admin preview.
- sharp is always given file bytes, never paths: with a path, libvips keeps
  the file open, which on Windows blocks pruning or replacing that upload.

## 2.18.0 - 2026-10-21

### Security: content files can no longer run code

The admin read content files with gray-matter, which by default treats a
file whose front matter opens with `---js` (or `---javascript`, any casing)
as JavaScript and runs it with `eval()`. Anyone able to get such a file into
a content repo (a compromised GitHub account, a careless merge) could run
code on the editor's computer the next time the admin opened. No such file
is known to exist; this closes the hole.

- New `safe-matter.mjs` wraps gray-matter with its JavaScript engine
  replaced by one that refuses. YAML (the norm) and JSON front matter work
  exactly as before. Everything in the engine reads files through it, and
  a test fails if anything imports gray-matter directly.
- A file that can't be read safely (JavaScript front matter, or malformed
  YAML) no longer takes the admin down at launch: the startup `stable_id`
  backfill, search and the menu page picker skip it and log
  `! Skipped <file>: <reason>` once. It is never rewritten. Opening that
  page shows the reason instead.
- Reordering a collection reads every entry before writing any, so one
  unreadable file refuses the whole reorder instead of half-applying it.

### V3 page-builder element library (not yet used by the admin)

First part of V3 phase 1: the page-builder element library, exported as
`site-admin/elements` (and `site-admin/elements/css` for Node). Nothing in the
admin uses it yet, so existing sites are unaffected.

- Layout tree with a load/save pipeline: integer schema migrations, defaults,
  unique node ids, rich-text sanitising, and an optimiser that stores only
  chosen values in a stable order (re-saving is a no-op).
- One renderer for the site build and the admin preview, with the
  cross-cutting rules built in: AVIF `<picture>` with a WebP fallback,
  automatic `sizes`, exactly one LCP image, unique heading ids, collapsing of
  empty blocks, and one FAQPage JSON-LD object per page.
- Schema-bound rich text: paragraphs, bold, italic, links and lists (plus
  H2/H3 in articles) survive; everything else is unwrapped or dropped.
- First elements: Section, Article, Text, Heading, Image, Buttons, Callout
  and FAQ, styled only with clamp() tokens that default to clamp-css names.
- Content alignment: a section can be left-aligned or centred. Headings,
  text and button rows follow it ("Same as section") or override it;
  centred text gets a shorter line, lists inside it keep left-aligned
  items, and callouts, FAQs and articles stay left-aligned. A centred
  section with a lot of text raises a readability warning.
- Tests: HTML validity of every element in build and preview mode, the
  clamp-token CSS lint, migrations, idempotent saving and sanitising.
  `html-validate` added as a dev dependency.
- `npm run playground`: a local test bench (not shipped) for trying the
  elements in a browser as the published site and as the editor preview,
  across screen widths and site brands, with real AVIF/WebP encoding.

## 2.17.0 - 2026-10-15

After Publish, the button only said "Publishing..." for the few seconds the
git push took, then a small "Pushed to GitHub" note. Editors had no sign
that the site was still being built, or when their change was actually
live (a cold build that re-encodes every image can take half an hour).

- The Publish button now reports the whole publish: "Sending changes..."
  during the push, then "Compiling and deploying website..." with a
  running timer ("Deploying..." in the narrow mobile bar). While it's busy
  it keeps the brand colour (aria-busy) instead of the greyed-out
  disabled look.
- New `GET /api/deploy-status?commit=<sha>`: fetches `<siteUrl>/version.json`
  (server side, no token) and reports whether the live site runs that
  commit or a later one. `/api/git/push` now returns the pushed `commit`.
  When the live site has it, the button returns to Publish with "Website
  updated · View site" beside it.
- Sites opt in by having their build write `version.json` =
  `{"commit": "<content repo commit>"}` (GitHub Actions' GITHUB_SHA in the
  publish workflow). Without it (or without `siteUrl`), the button shows
  the deploying state for 2 minutes, then the existing deploy-workflow
  link, reworded to "Changes sent. Check deploy status".
- Saving a new draft mid-deploy re-enables Publish; a note keeps showing
  the earlier deploy's progress.

## 2.16.0 - 2026-10-14

Sites that embed YouTube videos had their thumbnails hotlinked from
i.ytimg.com by every visitor, or downloaded during each site build (which
makes builds depend on YouTube, and CI caches expire after 7 days unused,
about one publish interval for a weekly site).

- New field option `thumbnailField: '<image field>'` on a field holding a
  YouTube link or id. On save the engine downloads the video's largest
  thumbnail (maxresdefault, then hq720, sddefault, hqdefault), crops it to
  16:9 (the 4:3 sizes carry black bars) and saves it as an ordinary upload,
  `src/assets/uploads/youtube-<id>.webp`, that the image field points to.
  Committed with the content, so the site build never contacts YouTube.
- Fills only an empty image field, or replaces one the engine made itself
  when the link changes. An image the editor uploaded is never replaced.
- A failed download (offline, timeout) never blocks the save; the next save
  tries again. The save response carries `reload: true` when a thumbnail
  was filled, and the UI re-reads the entry so it shows straight away.
- Boot fails loudly if `thumbnailField` doesn't name an `image` field.
- Opt-in: sites without `thumbnailField` are unaffected.

## 2.15.2 - 2026-09-08

2.15.0/1's post-publish deploy-status message was a separate floating,
modal-styled banner - fixed position, its own card, a dismiss button.
Reasonable for PublishBanner's failure case (a failed publish can mean
the live site didn't update, so it deliberately stays on screen with
room for the full error output) but unnecessary weight for a plain
status link with nothing to inspect.

- Replaced `DeployStatusBanner` with `DeployStatusNote`: a small inline
  note next to the Publish button itself, in the topbar - no floating
  overlay, no dismiss button, nothing else on screen affected.
- Copy changed from "Published — your site is rebuilding now" (banner
  header) to "Pushed to GitHub" (inline note) - more accurate either
  way, since a successful git push is the only thing actually confirmed
  at that point, not that the site is live.
- `PublishBanner` (the failure case) is unchanged.

## 2.15.1 - 2026-09-08

2.15.0's post-publish banner embedded GitHub's workflow status badge
directly, reasoning it would render using the editor's own
already-authenticated github.com browser session. Checked before this
shipped to any real site: that assumption doesn't hold. Nothing about
a successful Publish (which only proves git's own cached credential
works - a completely separate thing from a browser's github.com login
cookie) guarantees the editor's browser has an active session at all,
and a logged-out viewer gets an ugly broken-image icon or an opaque
404, not a helpful sign-in prompt - worse than no status shown at all.

- Replaced the embedded badge with a plain "Check deploy status" link
  to the workflow's run history page. GitHub's own site already
  handles "not signed in yet" correctly on its own - a logged-out
  click lands on GitHub's login page, then redirects straight back to
  the intended page on success; a logged-in editor goes straight
  there. Either way real, authoritative status - just never assumed
  to render inside the CMS itself.
- `githubRepo`/`deployWorkflowFile` (2.15.0) are unchanged - only the
  banner's own rendering changed.

## 2.15.0 - 2026-09-08

"Published successfully" (a toast that fades in a few seconds) only ever
confirmed the git push itself succeeded - it said nothing about whether
the downstream GitHub Actions build/deploy subsequently succeeded. That
gap is exactly what let a client-site incident
(2.14.1) go unnoticed for two days: every publish kept reporting success
while every actual deploy silently failed.

Properly polling real deploy status from the engine would need a GitHub
API token with Actions-read access, and there's no secrets story for
where a client's own machine would keep one safely - not something to
take on for this. Instead:

- A successful Publish now shows a persistent banner (not a fading
  toast) with GitHub's own live workflow status badge, embedded via a
  plain `<img>` - since it renders in the editor's own browser, which
  already has an authenticated github.com session from accepting their
  collaborator invite, the badge shows real pass/fail status with zero
  new infrastructure on the engine side.
- A "View deploy details" link straight to the repo's Actions page is
  always shown alongside it, never conditionally - reading the badge's
  own pass/fail out of its SVG would need a credentialed cross-origin
  fetch, a real CORS complication for no real benefit when the link is
  right there either way.
- `GET /api/config` now derives `githubRepo` ('owner/repo') from the
  origin git remote automatically - no per-site config needed on an
  ordinary site. New optional `deployWorkflowFile` config (defaults to
  `publish-deploy.yml`, already true for every site in the fleet) covers
  the rare site that names its deploy workflow something else.

## 2.14.1 - 2026-09-08

`pruneOrphanUploads()` treated a `.gitkeep` (or any dotfile) the same as
a real upload: unreferenced by any content and older than 48 hours means
pruned. A `.gitkeep` is usually a deliberate placeholder committed so git
can track an otherwise-empty `src/assets/uploads` or `public/documents`
directory at all (git cannot track an empty directory) - pruning it
breaks that purpose outright: the directory silently disappears from the
repo the moment it holds zero real files again, which then fails a
split-repo site's CI rsync step ("No such file or directory") - and every
subsequent publish keeps failing the same way regardless of what content
actually changed, since the pipeline dies before it even reaches the real
changes. Live on a client site for two days
(2026-09-06 to 2026-09-08): a `.gitkeep` added specifically for this
reason got pruned once it crossed the 48-hour threshold, and nothing
Bogdan (the client) published in that window ever actually went live -
the CMS still reported "Published OK" throughout, since that only ever
confirmed the git push succeeded, never that the site actually rebuilt.

- Pruning now skips any filename starting with `.` entirely, in both
  `src/assets/uploads` and `public/documents`.

## 2.14.0 - 2026-09-03

Menu Manager (2.7.0) let a client freely create any number of named
menus and manually assign one to each developer-declared slot -
flexible, but with two real footguns neither caught before now, since
no site in the fleet had actually adopted it yet: a site with no
`menuSlots` declared at all still showed a fully-functional "Manage
menus" link and "no menus yet, create one" screen, with literally
nowhere for anything created there to render; and a site WITH slots
declared could still end up with extra unassigned menus, or a slot
pointing at nothing after a delete - both silent, both invisible until
someone actually checked the live site. Found auditing a client
site's admin.

- The "Manage menus" sidebar link, and the whole Menus screen, no
  longer appear at all for a site with no `menuSlots` declared.
- For a site that does declare slots, exactly one menu is
  auto-provisioned per slot (named after the slot's own `label`) the
  moment it's needed, and stays permanently assigned - the client can
  rename it and edit its items, but there is no longer any way to
  create an extra menu, delete a slot's only menu, or reassign a
  slot to a different one. Every slot always has exactly one real
  menu; there's nothing else it could be.
- Removed `POST /api/menus` (create), `DELETE /api/menus/:id`, and
  `POST /api/menu-slots/:slotKey` (reassign) entirely - not just
  hidden client-side. `POST /api/menus/:id` (rename + edit items) is
  unchanged.
- No site in the fleet had `menuSlots` declared, so nothing currently
  live is affected either way; a site adopting Menu Manager going
  forward just declares slots and gets one ready-to-edit menu per
  slot, no separate creation/assignment step.

## 2.13.1 - 2026-09-03

The 2.12.0 and 2.13.0 PRs (the `date` field type and its live preview)
changed `ui/src` but never rebuilt `dist/admin` - unlike every prior
UI-affecting release, which committed the rebuilt bundle alongside the
source change. `npm run verify`'s own `npm run build` step exercises
the build but doesn't persist its output back into the repo, so CI
stayed green while the two tags shipped a `dist/admin` that still
predates both features - any site pinned to v2.12.0 or v2.13.0 got the
old plain-string date input in its actual browser UI, even though the
server-side normalization/validation in `index.mjs` was correct.

- Rebuilt and committed `dist/admin` with no source changes. Sites
  should pin v2.13.1 (or later) to actually see the `date` field type
  and its live preview in the admin UI.

## 2.13.0 - 2026-09-03

A `date` field (2.12.0) accepts several delimiters and both ISO and
Australian day/month order, which means a mis-ordered or ambiguous
value could previously only be caught by the server's rejection after
Publish was clicked - nothing confirmed *how* fuzzy input was actually
understood while the editor was still typing it.

- Added a live preview line under any `date` field, shown the moment
  the current input parses successfully - e.g. typing `30/08/2026`
  immediately shows "Sunday, 30 August 2026" beneath the box. Weekday
  + long month name + year is deliberately unambiguous regardless of
  which order the raw input used.
- New `formatFriendlyDate()` in `ui/src/lib/content.ts`, alongside
  `parseFuzzyDate()`. Both avoid ever constructing a `Date` from an ISO
  *string* (only from already-parsed y/m/d integers via the local
  constructor), so this can't reintroduce the timezone-shift class of
  bug `index.mjs`'s `toDateAwareString()` already guards against.

## 2.12.0 - 2026-09-03

Added a `date` field type. Previously a date was just a plain `string`
field with a hint telling the editor to type `YYYY-MM-DD` exactly -
easy to get subtly wrong (a different delimiter, day/month swapped),
and any collection using `sortFields` on that field sorts by plain
string comparison, so a mis-typed date doesn't just look wrong, it
silently sorts into the wrong place with no visible error.

- `type: 'date'` accepts flexible human input: `-`, `/`, `.` or a space
  as the delimiter, in either ISO (`YYYY-MM-DD`) or Australian
  (`DD-MM-YYYY`) order, identified by which group is the 4-digit year.
- Always normalized server-side to canonical `YYYY-MM-DD` before it's
  written, regardless of how the editor typed it in - `30/08/2026`,
  `30-08-2026` and `30.08.2026` all save identically.
- A 2-digit year, or input with no 4-digit year group at either end
  (e.g. US-style `08-30-2026`), is rejected with a friendly error
  rather than guessed at - a wrong guess would silently misfile an
  entry under the wrong sort position.
- Client-side validation gives the same early feedback before save,
  mirroring the existing `number` field's pattern.

## 2.11.1 - 2026-09-02

`/api/content` and `/api/search` both parsed a FIELDS key by splitting it on
every `/` and destructuring straight into `[col, slug]`, keeping only the
first segment after the collection. That's exact for a flat key
(`boardMembers/john-clark`), but a nested static page key's slug is itself
allowed to contain `/` (`pages/about/index`, or two directories deep like
`pages/awards/hall-of-fame/criteria`) - every nested key sharing that first
segment collapsed onto the same truncated slug, which the sidebar's
orphan-detection then duplicated once per colliding key (generically
mislabeled, since the truncated slug doesn't match any real `pageLabels`
entry), and 404s when opened, reaching for a file that was never at that
truncated path. Found on a client site
(2026-09-02) that uses this nested key convention throughout - every
site whose `admin.config.mjs` keys any static page more than one directory
deep hit this the moment that page count grew past a handful, since the
generic "Other" bucket duplicate count scales with however many sibling
files share the truncated first segment.

- Both endpoints now split on the *first* `/` only (`key.indexOf('/')` +
  `slice`), preserving the full remainder as the slug - matching what
  `resolveFields()` and `contentFile()` already expected.
- Added a regression test covering both a two-deep and a three-deep nested
  key in one fixture; confirmed it fails against the old code (collapsing
  to the exact duplicate/truncated pattern observed live) and passes
  against the fix.

The React app's own topbar (App.tsx) had the identical `key.split('/')`
mistake computing `collection`/`slug` for the current entry, found while
wiring up `siteUrl`/`urlPatterns` (the "View live page" button) for the
first time on a site with nested static keys - the button would have
linked one level too deep, or 404d, for any such page. Fixing it surfaced
a second, previously-latent bug in the same computation: `liveUrl` ran
`encodeURIComponent()` on the whole multi-segment slug at once, which also
escapes `/` (into `%2F`), mangling a nested slug's own path separators
into one bogus segment - invisible before now only because the truncation
bug meant a multi-segment slug never actually reached that line.

- Extracted the key-splitting and live-URL-building logic out of App.tsx
  into two small, independently tested pure functions in `lib/content.ts`
  (`splitKey`, `liveUrlFor`) rather than leaving it inline and untested a
  second time. `liveUrlFor` now encodes each path segment individually and
  rejoins with `/`, instead of encoding the slug as one unit.
- 12 new unit tests for the two functions, covering the nested-nothing,
  nested-one-level, nested-two-levels, bare-"index", "home", and
  special-character-within-a-segment cases. Full suite: 22 server tests +
  59 UI tests passing, typecheck clean.

## 2.11.0 - 2026-09-02

A plain `select` field always got a hardcoded `— Choose —` placeholder
prepended, even for a field where "nothing selected" is itself a real,
meaningful choice (e.g. a hero-image style field where unset means
"show the plain regular photo," not "unanswered question") - forcing
that field's own answer for the empty state into a second, redundant
option instead.

- `select` fields (not `allowCustom`) now skip the generic placeholder
  when the field's own `options` already includes an entry with
  `value: ''` - so a field can supply its own label (e.g. `{ value: '',
  label: 'Regular Image' }`) as the real first, pre-selected choice
  instead of getting `— Choose —` above it. A field that doesn't
  define its own empty option keeps the exact previous behavior.

## 2.10.0 - 2026-09-01

The "Paste ChatGPT HTML" importer already rehosts embedded base64
*images* as real files (`DATA_IMAGE_PATTERN`). Nothing stopped it
accepting any other embedded file the same way ChatGPT sometimes
produces one when it has no access to a site's real uploads: a PDF (or
similar) either as a non-image `data:` URI, or (seen in the wild)
the whole file base64-encoded into a `<script>`, decoded with
`atob()` and handed out via `Blob()`/`createObjectURL()` at runtime.
Both work for visitors, but ship the file as unreplaceable dead
weight with no real URL, easy to miss because the page still renders
looking correct, and a second copy waiting to drift from a real
upload of the same file added later.

- `sortChatGptHtml()` now rejects the paste outright in both cases,
  with a message pointing the editor at the page's own PDF/file
  upload field instead. Detection: a non-image `data:...;base64,`
  URI anywhere in the extracted markup/CSS/scripts, or `atob(`
  together with `new Blob(`/`createObjectURL(` in the same script
  (both signals required, so ordinary clipboard/decode code that
  uses only one doesn't false-positive).

## 2.8.0 - 2026-08-30

Deprecates the legacy (1.x, `admin.html`) interface. It keeps working
exactly as before — `adminUi: 'legacy'` and `/legacy` are unchanged
functionally — but this is the start of retiring it now that V2 has
covered every legacy feature plus page rename and Menu Manager.

- Boot-time `console.warn` when `config.adminUi === 'legacy'` is set, and
  a second one (deduped) the first time `/legacy` or `?legacy=1` is
  actually visited.
- A static warning banner at the top of the legacy interface itself,
  pointing at `/v2`.
- Removed the "Open legacy admin" link from V2's own sidebar — `/legacy`
  still works for anyone who navigates there directly, or a developer
  doing an actual rollback, it's just no longer a discoverable option
  inside the interface you're supposed to be migrating away from.
- Reconciled `RELEASING.md`'s rollback section with `index.mjs`'s own
  contract comment (the two had drifted: one mentioned `/legacy` staying
  available, the other only mentioned `/v2`) and added the deprecation
  timeline: removal target is a future major version, once no known site
  in the fleet still sets `adminUi: 'legacy'`.

## 2.7.0 - 2026-08-30

The Rename control shipped in 2.6.0 was a topbar icon button — invisible
on mobile entirely (global.css already hid every topbar icon-button below
a width breakpoint), and there was nowhere in the admin that showed
whether a page would render nested under a hub's URL prefix or flat at
the top level. Separately, a site's main nav was either a hardcoded array
in the source repo or, since this session's earlier per-page-flag work,
a single flat menu — no way for a client to run more than one named menu,
link to an external URL or anchor, or build a dropdown group.

- Move Rename into a new identity card rendered above every other section
  of the entry form (including Schema) — reachable on every viewport now,
  not just desktop. The same card shows a plain-English sentence for
  where this entry actually lives ("Top-level page" vs "Nested under
  `<hub>`"), computed from `config.urlPatterns`, and — when the new
  optional `config.crossListable` names a per-collection boolean field —
  whether this entry is also cross-listed on another collection's hub
  grid (e.g. a flagship page also shown on a Services grid).
- Add a Menus screen: create, rename, and delete any number of named
  menus, each holding an ordered list of items that are a link to an
  existing page (by `stable_id`, so a later rename needs no rewrite —
  see `MENUS.md`), an arbitrary URL/anchor, or a non-clickable heading
  with one level of dropdown children. A new optional
  `config.menuSlots` lets a developer declare permanent slot IDs a
  template renders, so the admin can freely reassign which menu fills a
  slot without ever touching template code.
- New `GET /api/menu-pages` endpoint backs the "link to a page" picker —
  `stable_id` wasn't exposed anywhere else client-side (`GET /api/search`
  only ever includes `FIELDS`-declared fields).
- Strengthened the rename dialog's redirect/SEO messaging into a
  highlighted callout on both steps, instead of one easy-to-miss sentence.
- This coexists with, rather than replaces, the simpler per-page
  `in_main_nav`/`nav_label`/`nav_order` flag pattern for sites that only
  need one flat top-level menu — see `MENUS.md`'s "Coexisting" section.

## 2.6.0 - 2026-08-29

Renaming a page's slug/URL after creation was previously impossible — the
slug was derived from the Title once, at creation, was never shown anywhere
in the admin UI, and there was no concept of a redirect anywhere in the
engine. Found while renaming a page by hand on a live site and discovering
the CMS itself couldn't do it.

- Add a Rename action (topbar, next to History/Delete) for every dynamic-
  collection entry, plus any static page listed in the new
  `config.renamable`. Shows a two-step dialog: edit the URL with a live
  sanitize preview, then confirm — the confirm step shows the real old→new
  path, blocks on a genuine collision (existing filename or an existing
  redirect already targeting that path), reports how many other pages will
  have their internal links auto-updated, and lists
  `config.externalLinkSurfaces` (nav/footer/breadcrumbs — things living in a
  separate source repo the engine has no reach into) so the editor knows
  what still needs a developer's manual follow-up.
- A rename records a 301 in `src/content/.site-admin/redirects.json`
  (already inside the existing Publish path — see `REDIRECTS.md` for the
  consumption contract every consuming site's build/worker can read
  against), collapsing chains automatically (rename A→B then B→C leaves a
  direct A→C, never a dangling A→B) and rewrites hand-authored internal
  links to the old URL found elsewhere in the content repo.
- `GET /api/history/:collection/:slug` now uses `git log --follow`, so a
  renamed page's history no longer looks like it was "born" at the rename
  commit.
- Every content file now gets a permanent `stable_id` (a one-time backfill
  on first boot after upgrading, and on every create/update from then on) —
  a page's filename was its only identity before this; renaming needs
  something that survives the filename changing. Purely additive
  frontmatter, safe for every site without any content-schema change.
- `GET /api/content/:collection/:slug` now includes `slug` in its response.

## 2.5.1 - 2026-08-22

- Fix `sortChatGptHtml()` throwing (and failing the whole save) if one of
  the old `page-<hash>.css/js` or `image-<hash>.webp` files it clears before
  writing new ones is briefly held by something else — antivirus scanning
  it, Explorer generating a thumbnail, a sync client. Each removal now gets
  a few short retries (real locks like this clear within milliseconds) and
  falls back to skipping that one file with a log message rather than
  crashing the save, the same tradeoff `pruneOrphanUploads()` already makes
  elsewhere in this engine.

## 2.5.0 - 2026-08-17

- Add `allowCustom: true` to the `select` field type: renders a text
  input with a `<datalist>` of `field.options` instead of a strict
  `<select>`, so the editor can pick a suggested value or type a new
  one — for fields whose vocabulary should stay open-ended (e.g. a
  project category site owners will keep adding to) rather than fixed
  by whoever wrote `admin.config.mjs`. `select` without `allowCustom`
  keeps the exhaustive-dropdown behaviour from 2.4.0 unchanged.

## 2.4.0 - 2026-08-17

- Add a `select` field type: a fixed-choice dropdown (`field.options: {
  value, label }[]`) for frontmatter fields that should be a small
  controlled vocabulary — e.g. a project's category — instead of free
  text, where a typo would either fail schema validation on publish or
  silently create a new, uncategorised bucket. Required-field validation
  applies the same as every other field type.

## 2.3.0 - 2026-08-12

Closes the remaining gaps between the React admin (introduced in 2.0.0) and
the legacy single-file interface it replaced, found by direct comparison
against `admin.html` after a client reported drag-and-drop working "before."

- Add drag-and-drop to the markdown editor's page-content text box —
  dropping a photo onto it while writing uploads it and opens the same
  required-alt-text panel the toolbar's Photo button uses, instead of
  requiring the toolbar every time.
- Add drag-and-drop to multi-image ("gallery") fields' "+ Add photo" zone,
  including multiple files in one drop, alongside the existing drag-to-
  reorder for photos already added.
- Replace the publish-failure toast, which showed the same detail as the
  legacy banner but auto-dismissed after 8 seconds, with a persistent
  banner that stays until the editor dismisses it — a failed publish can
  mean the live site did not update, so its detail is no longer easy to
  miss.

## 2.2.0 - 2026-08-12

- Add drag-and-drop upload to single-image fields (Hero Image, Hub Card
  Image, etc.) — dropping a photo onto the field uploads it directly,
  matching the ChatGPT HTML image workflow's existing drop zone.
- Fix a single-image field showing the wrong photo after a fresh pick or
  drop: the preview preferred the server's once-computed, never-refreshed
  `preview` snapshot over the field's own current value, so the old photo
  kept reappearing no matter what was newly selected. The field's live
  value now takes priority, matching the pattern the multi-image field
  already used.

## 2.1.1 - 2026-08-04

- Publishing now resolves concurrent edits to the same content file in favour of the editor's saved local page while retaining unrelated remote updates.
- Startup pulls use the same deterministic content-editor policy instead of leaving a checkout in an unresolved merge state.

## 2.1.0 - 2026-08-04

- Add a page-specific drag-and-drop image library to the ChatGPT HTML workflow.
- Process uploaded JPG, PNG and WebP files into WebP and show their final public
  paths with individual and bulk copy actions for ChatGPT.
- Preserve uploaded page images when a later HTML import replaces generated
  page CSS, JavaScript and embedded-image assets.

## 2.0.1 - 2026-08-04

- Preserve pasted inline style attributes directly so their browser cascade
  semantics remain exact, including normal and `!important` declarations.

## 2.0.0 - 2026-08-04

- Replace the default single-file interface with a responsive React and
  TypeScript application while retaining `/legacy` as a rollback path.
- Add “Paste ChatGPT HTML”, which separates complete generated documents into
  editable page content, page-scoped CSS and JavaScript, and compressed WebP
  assets instead of leaving base64 images in Markdown.
- Preserve the v1.10 dynamic collection ordering contract in both interfaces.
- Add browser workflow coverage and a production content migration utility.

## 1.10.0 - 2026-08-03

- Add click-and-drag ordering for dynamic collection sidebar entries when the
  consuming site configures an `orderField`.
- Save reordered values through a narrow endpoint that preserves page body and
  unrelated frontmatter, then prompt the editor to publish the changes.
- Reject traversal-style slugs in reorder requests.
