/**
 * site-admin — the generic local CMS admin engine for Ascend Web Design's
 * split-repo Astro sites (content-repo edition).
 *
 * This package is the SINGLE canonical copy of the admin engine. Per-site
 * repos consume it as a git dependency pinned to a version tag and supply
 * everything site-specific through startAdmin(config):
 *
 *   import { startAdmin } from 'site-admin';
 *   import { config } from './admin.config.mjs';
 *   startAdmin(config);
 *
 * Config keys (site-specific values live in the content repo, never here):
 *   root            (required) absolute path to the content repo root. The
 *                   engine only assumes the standard content-repo layout:
 *                   src/content, src/assets/uploads, public/documents.
 *   fields          (required) the FIELDS map: '<collection>/<slug>' → field
 *                   array. See the contract comment in references/admin.config.mjs.
 *                   Field option `thumbnailField` (2.16.0): on a field that
 *                   holds a YouTube link or id, names a sibling 'image' field
 *                   the engine fills with the video's largest thumbnail
 *                   (16:9 WebP in src/assets/uploads/youtube-<id>.webp) on
 *                   save when it is empty, or when the link changes and the
 *                   image is engine-made. An editor's own image is never
 *                   replaced; a failed download never blocks the save.
 *   siteTitle       (required) e.g. 'Example Community Centre' — sidebar logo + console.
 *   developerName   (required) shown in client-facing error messages.
 *   developerEmail  (required) shown in client-facing error messages.
 *   sections        SECTIONS map: collection → field-name → {label, hint}.
 *   pageLabels      '<collection>/<slug>' → friendly page name.
 *   navStructure    sidebar groups mirroring the live site's menu:
 *                   [{ label, breadcrumb?: false, items: [{ key, sub? } |
 *                   { dynamic: '<collection>', sub?, exclude?: string[] }] }].
 *                   breadcrumb:false omits that group's label from the top-bar
 *                   trail (use it on the main "Website Pages" group). A
 *                   dynamic item mounts that collection's entries and "+ New"
 *                   control at that point in the sidebar. `exclude` can keep
 *                   entries that belong under a different configured hub out
 *                   of that mount; unmounted dynamic collections still render
 *                   as their own sections. `newLinksFirst: true` on a group
 *                   lifts every "+ New" link in it above all its entries
 *                   (for a group mounting two growing collections).
 *   dynamicCollections   optional; collections the client can add/delete
 *                   entries in from the admin UI, keyed by collection name:
 *                     { <collection>: { fields, titleField, label,
 *                                       orderField?, sortFields?, sortDirection? } }
 *                   `fields` is the FIELDS-style array applied to every entry
 *                   in that collection (existing and new — there is no
 *                   static per-slug FIELDS entry for a dynamic collection,
 *                   since slugs don't exist ahead of time). `titleField`
 *                   names which submitted field is slugified for the new
 *                   file's filename. `label` is the singular noun shown in
 *                   UI copy ("+ New <label>", "Delete this <label>?").
 *                   `orderField`, when provided, names a numeric field used
 *                   to sort that collection's sidebar entries and enables
 *                   click-and-drag reordering. Reordering updates only that
 *                   field and still requires Publish Changes.
 *                   `sortFields` + `sortDirection` are the OTHER, automatic
 *                   way to order a dynamic collection's sidebar entries — no
 *                   dragging, no stored order field, just a live sort by each
 *                   entry's own real frontmatter value(s) every time the list
 *                   is read. `sortFields` is an array of field names (e.g.
 *                   ['date', 'service']) compared in order — the first
 *                   field breaks ties with the second, and so on. Values are
 *                   compared as plain strings (a missing field sorts as
 *                   '') — this is deliberate, not a limitation: an ISO
 *                   'YYYY-MM-DD' date string already sorts correctly as a
 *                   string with no date parsing needed, and a two-value enum
 *                   like 'am'/'pm' sorts correctly too ('pm' > 'am'). Don't
 *                   reach for real date parsing here unless a site's actual
 *                   date field isn't already zero-padded ISO. `sortDirection`
 *                   is 'asc' or 'desc' (required when sortFields is set — no
 *                   default, so a site always states its intent explicitly)
 *                   and applies to every key in sortFields uniformly. A
 *                   collection using sortFields should NOT also set
 *                   orderField — the automatic sort recomputes the order on
 *                   every read, which would fight a dragged position
 *                   immediately; sortFields wins if both are set (drag
 *                   reordering is simply disabled, matching orderField being
 *                   absent). A collection not listed here at all keeps
 *                   today's behavior exactly: a fixed, developer-defined set
 *                   of entries that can never be added to or deleted via the
 *                   admin.
 *   tasks           start-screen shortcuts: [{ goto, field?, label }].
 *   shortcodes      optional; controls which "advanced content" toolbar
 *                   buttons appear in every markdown body editor:
 *                     { include?: string[], custom?: [...] }
 *                   `include` lists built-in shortcode ids (see admin.html's
 *                   BUILTIN_SHORTCODES catalog) to show, REPLACING the
 *                   default set — omit `shortcodes` entirely to keep
 *                   today's default 6 advanced buttons unchanged. `custom`
 *                   lists site-specific declarative entries appended after
 *                   the built-ins (no functions — this crosses the JSON
 *                   wire to the browser, see the contract comment in
 *                   references/admin.config.mjs).
 *   siteUrl         optional; the base URL of the site an editor should see
 *                   when they click "View live site" (e.g.
 *                   'https://staging.example.com' while a rebuild hasn't
 *                   cut over DNS yet, or the real domain once it has). The
 *                   button is hidden entirely if this is omitted.
 *                   Also where the post-publish deploy check looks for
 *                   `<siteUrl>/version.json` ({"commit": "<sha>"}, written
 *                   by the site's build): when it reports the commit just
 *                   published (or a later one), the Publish button says the
 *                   website is updated. Without it the button falls back to
 *                   a link to the deploy workflow's runs. Since 2.21.0 the
 *                   deploy workflow can also report building / failed /
 *                   deployed (and a cold image cache) on a one-file
 *                   `deploy-status` branch; see CHANGELOG 2.21.0.
 *   urlPatterns     optional; '<collection>' -> a path template using
 *                   '{slug}', e.g. { pages: '{slug}', services:
 *                   'services/{slug}' }. A collection with no entry here
 *                   (or mapped to null, e.g. settings) never shows the
 *                   button for its entries. The slug 'home' always maps to
 *                   the site root ('') regardless of pattern — every site
 *                   in this fleet treats it as the special index page.
 *   startScreenIntro / startScreenNote   optional start-screen copy
 *                   (note may contain simple HTML: <br>, <strong>).
 *   browserTitle    optional browser-tab title, default '<siteTitle> — Content Admin'.
 *   altPlaceholder  optional example text for single-image description inputs.
 *   port            default port (env ADMIN_PORT always wins), default 4322.
 *   gitIdentity     { name, email } used only when the machine has no git
 *                   identity at all; defaults to '<siteTitle> (<computer login>)'
 *                   <site-admin@<siteUrl host>> (site-admin@invalid without siteUrl).
 *   pullOnStart     optional; false disables the best-effort startup pull
 *                   for CI and read-only verification. Defaults to true.
 *   adminUi         optional; set to 'legacy' for a temporary rollback to
 *                   the 1.x interface. V2 remains available at /v2 and the
 *                   legacy interface always remains available at /legacy.
 *                   DEPRECATED (see RELEASING.md): logs a console warning
 *                   at boot when set, and again the first time /legacy or
 *                   ?legacy=1 is actually visited. Will be removed in a
 *                   future major version once no known site still sets it.
 *   renamable       optional; string[] of '<collection>/<slug>' keys for
 *                   STATIC (non-dynamic) pages the client may rename from
 *                   the admin UI, in addition to every dynamicCollections
 *                   entry (which is always renamable). Use this to allow
 *                   renaming a specific hub/landing page without opening
 *                   rename up to every static page on the site.
 *   externalLinkSurfaces   optional; string[] of plain-English descriptions
 *                   shown verbatim in the rename warning dialog, e.g.
 *                   ['Main navigation menu', 'Footer quick links',
 *                   'Breadcrumb schema on service pages']. These are
 *                   things the engine has no reach into on rename (they
 *                   live in the source repo, not this content repo) — list
 *                   whatever is actually true for this site so the warning
 *                   is accurate, not generic boilerplate.
 *   crossListable   optional; '<collection>' -> { field, targetCollection,
 *                   label? }, for a collection whose entries can ALSO be
 *                   cross-listed on another collection's hub grid via
 *                   their own boolean field (e.g. a site's flagship
 *                   pages/<service-page> setting
 *                   also_in_services: true to also appear as a card on
 *                   the Services hub). Purely informational — shown as a
 *                   badge on the entry's identity card ("Also shown on:
 *                   <label>") when that entry's `field` is true. Does not
 *                   change urlPatterns or rendering; the field itself
 *                   still lives in this collection's own FIELDS array.
 *   menuSlots       optional; '<slotKey>' -> { label }, developer-declared
 *                   permanent IDs for where a source-repo template renders
 *                   a named menu (e.g. { header_primary: { label: 'Header
 *                   — Primary Nav' } }). Each declared slot gets exactly
 *                   one auto-provisioned menu (see
 *                   src/content/.site-admin/menus.json, MENUS.md) the
 *                   admin can rename and edit the items of — never a
 *                   freely-creatable/deletable/reassignable pool, since a
 *                   site's templates only ever have one real place a given
 *                   slot's menu can go. Slot keys never change even if the
 *                   admin renames that menu, so a developer's template
 *                   wiring never breaks from an admin-side rename. A site
 *                   that declares no menuSlots at all never shows "Manage
 *                   menus" in the admin — its templates were never wired
 *                   up to render anything from this system.
 *   deployWorkflowFile  optional; the .github/workflows/*.yml filename
 *                   that builds and deploys this site (default
 *                   'publish-deploy.yml', true for every site in the
 *                   fleet today — only set this if a site names its
 *                   deploy workflow something else). Used to link the
 *                   post-publish banner's live status badge and "View
 *                   deploy details" link at the right GitHub Actions
 *                   workflow — see DeployStatusBanner.tsx. The repo itself
 *                   (owner/name) is never configured; it's derived from
 *                   the origin git remote at boot.
 *   brand           optional; a defineBrand() input ({ colors, roles?,
 *                   fonts?, radius? }, see site-admin/elements). Only a
 *                   stand-in: the brand is defined in the source repo and
 *                   the deployed site publishes it at
 *                   <siteUrl>/_ascend/brand.json, which GET /api/brand
 *                   prefers. Use this for a site that isn't deployed yet.
 *   uniquePdfNames  optional; true makes a PDF upload never overwrite an
 *                   existing file in public/documents: a name already
 *                   taken by different contents gets -2, -3, ... (the same
 *                   file uploaded again reuses its name). Default false: an
 *                   upload with the same name replaces the file and keeps
 *                   its URL, which suits one-document-per-purpose sites but
 *                   lets a carelessly named upload ("study-1.pdf") replace
 *                   another page's document.
 *
 * Every route, the sharp upload pipeline, the git publish flow, upload
 * pruning, search, history/restore, and page renaming (with 301-redirect
 * bookkeeping in src/content/.site-admin/redirects.json — see
 * REDIRECTS.md for the consumption contract) live here. The admin UI
 * (admin.html, shipped in this package) is fully generic — it fetches all
 * site-specific values from GET /api/config at boot.
 */
import http from 'http';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import matter from './safe-matter.mjs';
import sharp from 'sharp';
import Busboy from 'busboy';
import { sortChatGptHtml } from './rich-html.mjs';
import { loadRedirects, saveRedirects, recordRedirect, resolveUrl } from './redirects.mjs';
import { findInternalLinks, fixInternalLinks } from './linkFixer.mjs';
import { loadMenus, saveMenus } from './menus.mjs';
import { createVariants, pruneMedia } from './media.mjs';
import { brandJson, defineBrand, isBrandJson } from './elements/brand.mjs';
import { unseenNotes } from './whats-new.mjs';
import { checkImagePresets, publicImageSizes, resizeOptions, resolveImageSizes } from './image-presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

// Replaced/removed images and PDFs would otherwise sit in the working tree
// (and every deploy) forever. At publish time, delete any upload/document no
// page references — but only if it's older than 48 hours, so a photo the
// editor uploaded this session and hasn't saved yet can never be swept away.
// Git history still keeps every committed file, which is what makes the
// version-restore feature able to bring pruned files back.
const PRUNE_AGE_MS = 48 * 60 * 60 * 1000;


export function startAdmin(config) {
  for (const key of ['root', 'fields', 'siteTitle', 'developerName', 'developerEmail']) {
    if (!config?.[key]) throw new Error(`site-admin: config.${key} is required`);
  }

  const ROOT     = path.resolve(config.root);
  const CONTENT  = path.join(ROOT, 'src', 'content');
  // V3 media (opt-in, `media: { avif: true }`): every image upload also gets
  // an AVIF width ladder in public/media/, encoded once here so site builds
  // never encode images. Off by default: 2.x sites use Astro's own pipeline
  // and shouldn't gain files nothing reads.
  const MEDIA_ENABLED = config.media?.avif === true;
  let brandCache = null; // GET /api/brand: the live site's brand.json, once fetched
  async function encodeMedia(uploadName, source, resize) {
    if (!MEDIA_ENABLED) return;
    try {
      await createVariants(ROOT, uploadName, { source, resize });
    } catch (e) {
      // The upload itself succeeded; `npx site-admin-media backfill` can fill this in later.
      console.warn(`  ! Could not create AVIF copies of ${uploadName}: ${e.message}`);
    }
  }
  const UPLOADS  = path.join(ROOT, 'src', 'assets', 'uploads');
  const ASSETS   = path.join(ROOT, 'src', 'assets');
  const DOCS     = path.join(ROOT, 'public', 'documents');
  const CONTENT_ASSETS = path.join(ROOT, 'public', 'content-assets');
  const PORT     = parseInt(process.env.ADMIN_PORT || String(config.port || 4322), 10);
  const ADMIN_DIST = path.join(__dirname, 'dist', 'admin');

  const FIELDS   = config.fields;
  const SECTIONS = config.sections || {};
  const DYNAMIC  = config.dynamicCollections || {};
  for (const [col, d] of Object.entries(DYNAMIC)) {
    if (d.sortFields?.length && d.sortDirection !== 'asc' && d.sortDirection !== 'desc') {
      throw new Error(`site-admin: dynamicCollections.${col}.sortDirection must be 'asc' or 'desc' when sortFields is set`);
    }
  }

  // A `blocks` field's own block types are themselves ordinary FieldConfig
  // arrays — but two field types don't make sense one level down and would
  // otherwise fail confusingly at first-save instead of at boot: 'blocks'
  // (no nesting for v1 — a block palette inside a block palette has no
  // matching Zod discriminated-union shape on the Astro side) and
  // 'markdown' (a block isn't a full page body; the shortcode/MarkdownEditor
  // pipeline is scoped to one top-level field, not one block instance).
  // Checked once at boot, across every FIELDS/dynamicCollections field
  // template, so a bad config fails loudly at server start rather than
  // silently misbehaving the first time an editor opens the form.
  function validateBlockTypeConfig(fields, where) {
    for (const f of fields) {
      if (f.type !== 'blocks') continue;
      for (const blockType of f.blockTypes || []) {
        for (const sub of blockType.fields || []) {
          if (sub.type === 'blocks' || sub.type === 'markdown') {
            throw new Error(`site-admin: ${where} field "${f.name}" — block type "${blockType.id}" has a "${sub.name}" field of type '${sub.type}', which is not allowed inside a block (no nesting, and a block isn't a full page body).`);
          }
        }
      }
    }
  }
  for (const [key, fields] of Object.entries(FIELDS)) validateBlockTypeConfig(fields, `fields["${key}"]`);
  for (const [col, d] of Object.entries(DYNAMIC)) validateBlockTypeConfig(d.fields, `dynamicCollections.${col}.fields`);

  // `thumbnailField` (2.16.0) on a YouTube field names a sibling `image`
  // field the engine fills with that video's thumbnail on save. Checked at
  // boot so a typo fails loudly instead of silently never filling anything.
  function validateThumbnailConfig(fields, where) {
    for (const f of fields) {
      if (!f.thumbnailField) continue;
      const target = fields.find(t => t.name === f.thumbnailField);
      if (!target || target.type !== 'image') {
        throw new Error(`site-admin: ${where} field "${f.name}" has thumbnailField "${f.thumbnailField}", which must name an 'image' field in the same list.`);
      }
    }
  }
  for (const [key, fields] of Object.entries(FIELDS)) validateThumbnailConfig(fields, `fields["${key}"]`);
  for (const [col, d] of Object.entries(DYNAMIC)) validateThumbnailConfig(d.fields, `dynamicCollections.${col}.fields`);
  // Presets (built-in hero/gallery + the site's imageSizes) and the checks on
  // them live in image-presets.mjs, shared with verifySite and the UI. A
  // field naming an undefined preset would be cropped to the gallery preset,
  // so say so at startup (verifySite fails on it).
  const IMAGE_SIZES = resolveImageSizes(config);
  for (const problem of checkImagePresets(config).errors) console.warn(`site-admin: ${problem}`);
  const { siteTitle, developerName, developerEmail } = config;

  // adminUi: 'legacy' and /legacy are deprecated (kept working as the
  // documented V2 rollback path — see RELEASING.md) but will be removed in
  // a future major version once no known site still sets adminUi: 'legacy'.
  // Warned once at boot for a persistent site-level config choice; the
  // route handlers below warn once more, deduped, for the more ephemeral
  // case of someone visiting /legacy or ?legacy=1 directly.
  if (config.adminUi === 'legacy') {
    console.warn('site-admin: adminUi: \'legacy\' is deprecated and will be removed in a future major version. Switch to the default V2 interface when convenient.');
  }
  let warnedLegacyRoute = false;
  function warnLegacyRoute() {
    if (warnedLegacyRoute) return;
    warnedLegacyRoute = true;
    console.warn('site-admin: the legacy admin interface is deprecated and will be removed in a future major version. The default V2 interface covers everything it does, plus page rename and Menu Manager.');
  }

  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.mkdirSync(DOCS,    { recursive: true });
  fs.mkdirSync(path.join(CONTENT, '.site-admin'), { recursive: true });
  if (config.richHtmlImport) fs.mkdirSync(CONTENT_ASSETS, { recursive: true });

  const git = (args, options = {}) => execFileSync(
    'git', ['-C', ROOT, ...args],
    { encoding: 'utf-8', stdio: 'pipe', ...options },
  );
  // For calls made while the editor waits on a poll (deploy status): a
  // network fetch must not block every other request to this server.
  const execFileAsync = promisify(execFile);
  const gitAsync = async (args, options = {}) => (await execFileAsync('git', ['-C', ROOT, ...args], { encoding: 'utf-8', ...options })).stdout;

  // Build progress written by the site's own deploy workflow (2.21.0): a
  // one-file `deploy-status` branch in this repo, force-pushed at each stage
  // with {commit, state: building|failed|deployed, cold, step, startedAt}.
  // Fetched with the editor's existing git access, so no token is needed
  // and a private repo works. A repo whose workflow doesn't write it just
  // has no branch: the deploy check then behaves exactly as before.
  const BUILD_STATES = new Set(['building', 'failed', 'deployed']);
  let buildFetchedAt = 0;
  const readBuildStatus = async () => {
    if (Date.now() - buildFetchedAt > 8000) {
      buildFetchedAt = Date.now();
      try { await gitAsync(['fetch', '--quiet', '--no-tags', 'origin', '+refs/heads/deploy-status:refs/remotes/origin/deploy-status'], { timeout: 20000 }); }
      catch (_) { /* no branch yet, or offline: use what we have */ }
    }
    try {
      const s = JSON.parse(await gitAsync(['show', 'refs/remotes/origin/deploy-status:status.json']));
      if (!s || !/^[0-9a-f]{7,40}$/i.test(String(s.commit)) || !BUILD_STATES.has(s.state)) return null;
      return { commit: String(s.commit), state: s.state, cold: s.cold === true, step: typeof s.step === 'string' ? s.step : '', startedAt: typeof s.startedAt === 'string' ? s.startedAt : '' };
    } catch (_) { return null; }
  };
  // Is `later` the same commit as `commit`, or built on top of it? (A
  // newer publish replaces a waiting one in the deploy queue, and its
  // build then carries both.) Fetches once when `later` isn't known here.
  const sameOrLater = async (commit, later) => {
    const a = commit.toLowerCase(), b = later.toLowerCase();
    if (a.startsWith(b) || b.startsWith(a)) return true;
    const known = async () => { try { await gitAsync(['cat-file', '-e', later + '^{commit}']); return true; } catch (_) { return false; } };
    if (!(await known())) { try { await gitAsync(['fetch', '--quiet'], { timeout: 20000 }); } catch (_) {} }
    if (!(await known())) return false;
    try { await gitAsync(['merge-base', '--is-ancestor', commit, later]); return true; } catch (_) { return false; }
  };

  // Raw ChatGPT pastes and import undo snapshots are operational recovery
  // data, not website content. Git's private metadata directory keeps them
  // durable for this clone without ever making them publishable or showing
  // them as untracked files in the content repo.
  const CHATGPT_IMPORT_STORE = (() => {
    try { return path.resolve(ROOT, git(['rev-parse', '--git-path', 'ascend-site-admin/chatgpt-imports']).trim()); }
    catch { return path.join(ROOT, '.git', 'ascend-site-admin', 'chatgpt-imports'); }
  })();
  const CHATGPT_IMPORT_STAGING = path.join(path.dirname(CHATGPT_IMPORT_STORE), 'chatgpt-import-staging');

  // "What's new" (whats-new.mjs): the last engine version whose notes were
  // dismissed on this computer. Kept in git's private metadata, beside the
  // ChatGPT store, so it is per clone (per computer), survives the admin
  // moving to another port (which would empty browser storage), and is
  // never published.
  const WHATS_NEW_SEEN = path.join(path.dirname(CHATGPT_IMPORT_STORE), 'whats-new-seen');
  const whatsNew = () => {
    let seen = '';
    try { seen = fs.readFileSync(WHATS_NEW_SEEN, 'utf8').trim(); } catch (_) { /* never dismissed */ }
    let workflowText = '';
    try { workflowText = fs.readFileSync(path.join(ROOT, '.github', 'workflows', config.deployWorkflowFile || 'publish-deploy.yml'), 'utf8'); } catch (_) { /* no workflow here */ }
    return unseenNotes({ config, workflowText, seen, engineVersion: ENGINE_VERSION });
  };
  if (config.richHtmlImport) {
    fs.mkdirSync(CHATGPT_IMPORT_STORE, { recursive: true });
    fs.mkdirSync(CHATGPT_IMPORT_STAGING, { recursive: true });
  }

  function recoveryPageDir(collection, slug) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(collection) || !/^[a-z0-9][a-z0-9._-]*$/i.test(slug)) throw new Error('Invalid ChatGPT recovery location.');
    const result = path.join(CHATGPT_IMPORT_STORE, collection, slug);
    if (!isInside(CHATGPT_IMPORT_STORE, result)) throw new Error('Invalid ChatGPT recovery location.');
    return result;
  }

  function recoveryRecordDir(collection, slug, id) {
    if (!/^\d{13}-[a-f0-9]{12}$/i.test(id || '')) throw new Error('Invalid ChatGPT import id.');
    return path.join(recoveryPageDir(collection, slug), 'records', id);
  }

  async function writeRecoveryJson(filePath, value) {
    const temporary = `${filePath}.${crypto.randomUUID()}.tmp`;
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(temporary, JSON.stringify(value, null, 2), 'utf8');
    await fsp.rename(temporary, filePath);
  }

  async function readRecoveryJson(filePath) {
    try { return JSON.parse(await fsp.readFile(filePath, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }

  async function activeRecoveryId(collection, slug) {
    return (await readRecoveryJson(path.join(recoveryPageDir(collection, slug), 'active.json')))?.id || null;
  }

  async function listRecoveryRecords(collection, slug) {
    const recordsDir = path.join(recoveryPageDir(collection, slug), 'records');
    let ids = [];
    try { ids = await fsp.readdir(recordsDir); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const records = [];
    for (const id of ids) {
      if (!/^\d{13}-[a-f0-9]{12}$/i.test(id)) continue;
      const metadata = await readRecoveryJson(path.join(recordsDir, id, 'metadata.json'));
      if (metadata) records.push(metadata);
    }
    return records.sort((a, b) => b.createdAt - a.createdAt);
  }

  async function pruneRecoveryRecords(collection, slug) {
    const activeId = await activeRecoveryId(collection, slug);
    const records = await listRecoveryRecords(collection, slug);
    const keep = new Set(records.slice(0, 5).map(record => record.id));
    if (activeId) keep.add(activeId);
    for (const record of records) {
      const recordDir = recoveryRecordDir(collection, slug, record.id);
      if (!keep.has(record.id)) await fsp.rm(recordDir, { recursive: true, force: true });
      else if (record.id !== activeId) await fsp.rm(path.join(recordDir, 'previous-assets'), { recursive: true, force: true });
    }
  }

  async function beginChatGptRecovery({ collection, slug, source, previousBody, outputDir }) {
    const newest = (await listRecoveryRecords(collection, slug))[0];
    const createdAt = Math.max(Date.now(), (newest?.createdAt || 0) + 1);
    const id = `${createdAt}-${crypto.randomBytes(6).toString('hex')}`;
    const recordDir = recoveryRecordDir(collection, slug, id);
    const previousAssets = path.join(recordDir, 'previous-assets');
    const hadAssets = fs.existsSync(outputDir);
    const metadata = { schema: 1, id, collection, slug, targetKey: `${collection}/${slug}`, createdAt, state: 'pending', hadAssets };
    await fsp.mkdir(recordDir, { recursive: true });
    await fsp.writeFile(path.join(recordDir, 'original.html.gz'), gzipSync(Buffer.from(source, 'utf8')));
    await fsp.writeFile(path.join(recordDir, 'previous-body.md'), previousBody, 'utf8');
    if (hadAssets) await fsp.cp(outputDir, previousAssets, { recursive: true });
    await writeRecoveryJson(path.join(recordDir, 'metadata.json'), metadata);
    return { metadata, recordDir };
  }

  async function finishChatGptRecovery(record) {
    const { collection, slug, id } = record.metadata;
    const oldActiveId = await activeRecoveryId(collection, slug);
    if (oldActiveId && oldActiveId !== id) {
      const oldDir = recoveryRecordDir(collection, slug, oldActiveId);
      const oldMetadata = await readRecoveryJson(path.join(oldDir, 'metadata.json'));
      if (oldMetadata) await writeRecoveryJson(path.join(oldDir, 'metadata.json'), { ...oldMetadata, state: 'superseded' });
    }
    record.metadata.state = 'active';
    await writeRecoveryJson(path.join(record.recordDir, 'metadata.json'), record.metadata);
    await writeRecoveryJson(path.join(recoveryPageDir(collection, slug), 'active.json'), { id });
    await pruneRecoveryRecords(collection, slug);
    return { id, targetKey: `${collection}/${slug}`, createdAt: record.metadata.createdAt, state: 'active', canUndo: true, hasOriginalPaste: true };
  }

  async function failChatGptRecovery(record, error) {
    record.metadata.state = 'failed';
    record.metadata.error = String(error?.message || error).slice(0, 1000);
    await fsp.rm(path.join(record.recordDir, 'previous-assets'), { recursive: true, force: true }).catch(() => {});
    await writeRecoveryJson(path.join(record.recordDir, 'metadata.json'), record.metadata).catch(() => {});
    await pruneRecoveryRecords(record.metadata.collection, record.metadata.slug).catch(() => {});
  }

  async function renameDirectoryWithRetry(from, to, attempts = 6) {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try { await fsp.rename(from, to); return; }
      catch (error) {
        if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
        if (attempt === attempts - 1) throw new Error('A file for this page is in use. Close any image previews and try the import again.', { cause: error });
        await new Promise(resolve => setTimeout(resolve, Math.min(100 * (2 ** attempt), 800)));
      }
    }
  }

  async function replaceDirectoryFromSnapshot(targetDir, snapshotDir, hadSnapshot) {
    const transactionDir = await fsp.mkdtemp(path.join(CHATGPT_IMPORT_STAGING, 'restore-'));
    const nextDir = path.join(transactionDir, 'next');
    const currentDir = path.join(transactionDir, 'current');
    let movedCurrent = false;
    try {
      if (hadSnapshot) await fsp.cp(snapshotDir, nextDir, { recursive: true });
      await fsp.mkdir(path.dirname(targetDir), { recursive: true });
      if (fs.existsSync(targetDir)) { await renameDirectoryWithRetry(targetDir, currentDir); movedCurrent = true; }
      try {
        if (hadSnapshot) await renameDirectoryWithRetry(nextDir, targetDir);
      } catch (error) {
        if (movedCurrent) await renameDirectoryWithRetry(currentDir, targetDir);
        throw error;
      }
    } finally {
      await fsp.rm(transactionDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
    }
  }

  async function recoverySummary(collection, slug) {
    const records = await listRecoveryRecords(collection, slug);
    const latest = records.find(record => record.state !== 'pending');
    if (!latest) return null;
    const activeId = await activeRecoveryId(collection, slug);
    return {
      id: latest.id,
      targetKey: `${collection}/${slug}`,
      createdAt: latest.createdAt,
      state: latest.state,
      canUndo: latest.state === 'active' && activeId === latest.id,
      hasOriginalPaste: fs.existsSync(path.join(recoveryRecordDir(collection, slug, latest.id), 'original.html.gz')),
    };
  }

  async function undoChatGptRecovery(collection, slug, id) {
    if (await activeRecoveryId(collection, slug) !== id) throw new Error('That ChatGPT import has already been undone or replaced by a newer import.');
    const recordDir = recoveryRecordDir(collection, slug, id);
    const metadata = await readRecoveryJson(path.join(recordDir, 'metadata.json'));
    if (!metadata || metadata.state !== 'active') throw new Error('That ChatGPT import can no longer be undone.');
    const outputDir = path.join(CONTENT_ASSETS, collection, slug);
    if (!isInside(CONTENT_ASSETS, outputDir)) throw new Error('Invalid asset location.');
    await replaceDirectoryFromSnapshot(outputDir, path.join(recordDir, 'previous-assets'), metadata.hadAssets);
    const body = await fsp.readFile(path.join(recordDir, 'previous-body.md'), 'utf8');
    metadata.state = 'undone';
    await writeRecoveryJson(path.join(recordDir, 'metadata.json'), metadata);
    await fsp.rm(path.join(recoveryPageDir(collection, slug), 'active.json'), { force: true });
    await pruneRecoveryRecords(collection, slug);
    return { body, recovery: { ...(await recoverySummary(collection, slug)), canUndo: false } };
  }

  async function restoreContentAssetsFromGit(collection, slug, sha) {
    if (!config.richHtmlImport) return;
    const prefix = `public/content-assets/${collection}/${slug}`;
    let files = [];
    try { files = git(['ls-tree', '-r', '--name-only', sha, '--', prefix]).trim().split('\n').filter(Boolean); }
    catch { files = []; }
    const archiveDir = await fsp.mkdtemp(path.join(CHATGPT_IMPORT_STAGING, 'history-'));
    const snapshotDir = path.join(archiveDir, 'snapshot');
    try {
      for (const file of files) {
        const relative = file.slice(prefix.length).replace(/^\//, '');
        const destination = path.resolve(snapshotDir, relative);
        if (!relative || !isInside(snapshotDir, destination)) continue;
        await fsp.mkdir(path.dirname(destination), { recursive: true });
        await fsp.writeFile(destination, git(['show', `${sha}:${file}`], { encoding: null }));
      }
      await replaceDirectoryFromSnapshot(path.join(CONTENT_ASSETS, collection, slug), snapshotDir, files.length > 0);
    } finally {
      await fsp.rm(archiveDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // 'owner/repo', derived from the origin remote - lets the admin UI link
  // straight to this repo's GitHub Actions runs after a publish, with no
  // new config needed on ordinary sites. Computed once at boot (the remote
  // never changes during a running session); null in the (rare, mostly
  // test-fixture) case of no remote or a non-GitHub host, which callers
  // must treat as "can't show deploy status here," never a crash.
  const GITHUB_REPO = (() => {
    try {
      const url = git(['remote', 'get-url', 'origin']).trim();
      const m = url.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
      return m ? `${m[1]}/${m[2]}` : null;
    } catch { return null; }
  })();

  function isInside(parent, candidate) {
    const rel = path.relative(path.resolve(parent), path.resolve(candidate));
    return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
  }

  // ── Form section headings ────────────────────────────────────────────────
  // Injected at serve time before the named field, so every page's long form
  // is broken into labelled sections without editing each FIELDS array by
  // hand. Several field names may map to the same heading (deduped by label)
  // because pages differ in which field starts a section.
  function withSections(key, fields) {
    const map = SECTIONS[key.split('/')[0]];
    if (!map) return fields;
    const seen = new Set();
    const out  = [];
    for (const f of fields) {
      const sec = map[f.name];
      if (sec && !seen.has(sec.label)) {
        seen.add(sec.label);
        out.push({ name: '_section_' + f.name, label: sec.label, hint: sec.hint, type: 'heading' });
      }
      out.push(f);
    }
    return out;
  }

  // Static FIELDS entries keep working exactly as before; a collection
  // listed in DYNAMIC has no per-slug entry (slugs don't exist ahead of
  // time) so its shared field template applies to every one of its entries.
  function resolveFields(collection, slug) {
    const key = collection + '/' + slug;
    if (FIELDS[key]) return FIELDS[key];
    if (DYNAMIC[collection]) return DYNAMIC[collection].fields;
    return null;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  function jsonResp(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  }

  function serveAdminAsset(res, filename, cache = false) {
    if (!fs.existsSync(filename) || !fs.statSync(filename).isFile()) return false;
    const mime = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.map': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.woff2': 'font/woff2',
    }[path.extname(filename).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': cache ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(filename).pipe(res);
    return true;
  }

  function parseJsonBody(req) {
    return new Promise((resolve, reject) => {
      let buf = '';
      req.on('data', c => (buf += c));
      req.on('end', () => { try { resolve(JSON.parse(buf)); } catch (e) { reject(e); } });
    });
  }

  function resolveAssetPath(frontmatterVal, contentFilePath) {
    if (!frontmatterVal || typeof frontmatterVal !== 'string') return null;
    return path.resolve(path.dirname(contentFilePath), frontmatterVal);
  }

  function relFromRoot(absPath) {
    return path.relative(ROOT, absPath).replace(/\\/g, '/');
  }

  function contentFile(collection, slug) {
    return path.join(CONTENT, collection, slug + '.md');
  }

  function richHtmlTargetSlug(collection, requestedSlug, data = {}) {
    if (requestedSlug !== 'new') return requestedSlug;
    const dynamic = DYNAMIC[collection];
    const titleValue = dynamic && data?.[dynamic.titleField];
    if (!titleValue) throw new Error('Enter the page title before uploading images or importing ChatGPT HTML.');
    const base = sanitize(String(titleValue)) || 'untitled';
    const dir = path.join(CONTENT, collection);
    let targetSlug = base;
    let suffix = 2;
    while (fs.existsSync(path.join(dir, targetSlug + '.md'))) targetSlug = `${base}-${suffix++}`;
    return targetSlug;
  }

  function sanitize(name) {
    return name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  // Automatic sidebar ordering for a dynamic collection via
  // DYNAMIC[col].sortFields/sortDirection (see the config contract comment
  // at the top of this file) — an alternative to the manual-drag
  // orderField, for collections that should just always read in real
  // frontmatter order (newest sermon first, etc.) with no dragging and no
  // stored position field. Reads every entry's frontmatter once per call;
  // fine at fleet-realistic collection sizes (hundreds of entries, not
  // reading anything upload-heavy). String comparison only, deliberately —
  // see the contract comment for why that's correct for ISO dates and
  // short enums without needing real date parsing.
  //
  // gray-matter's underlying YAML parser auto-coerces an UNQUOTED
  // ISO-8601-looking scalar (date: 2026-01-05, no quotes) into a real JS
  // Date object, not a string — every admin-saved date is written quoted
  // (date: "2026-01-05") specifically to avoid this, but hand-edited or
  // differently-migrated content can still arrive unquoted. String(dateObj)
  // produces something like "Sun Jan 04 2026 13:00:00 GMT+0000 ..." which
  // sorts nothing like the ISO string it displays as — caught by this
  // function's own test using an unquoted fixture date and sorting wrong.
  // toDateAwareString() normalizes a Date back to its ISO calendar date
  // before the plain string comparison, so both quoted and unquoted dates
  // sort identically.
  function toDateAwareString(value) {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value ?? '');
  }
  function sortDynamicSlugs(col, slugs) {
    const dyn = DYNAMIC[col];
    const fieldsToSort = dyn?.sortFields;
    if (!fieldsToSort?.length) return slugs;
    const dir = dyn.sortDirection === 'asc' ? 1 : -1;
    const keyed = slugs.map(slug => {
      const fp = contentFile(col, slug);
      let data = {};
      if (fs.existsSync(fp)) {
        try { ({ data } = matter(fs.readFileSync(fp, 'utf-8'))); } catch { /* malformed entry sorts as all-blank keys, not fatal */ }
      }
      return { slug, keys: fieldsToSort.map(f => toDateAwareString(data?.[f])) };
    });
    keyed.sort((a, b) => {
      for (let i = 0; i < a.keys.length; i++) {
        if (a.keys[i] < b.keys[i]) return -1 * dir;
        if (a.keys[i] > b.keys[i]) return 1 * dir;
      }
      return 0;
    });
    return keyed.map(k => k.slug);
  }

  // A page's filename is its only identity today (no separate content ID
  // anywhere in the schema) — stable_id gives rename logic (and, in a later
  // release, hub-ownership tracking) something that survives the filename
  // changing. Safe to write into every site's frontmatter unconditionally:
  // Zod's default z.object() (no site in the fleet uses .strict()) silently
  // drops unknown keys, so this needs no content-schema change to be safe —
  // only if a site later wants to *read* the value at build time.
  function ensureStableId(data) {
    if (typeof data.stable_id === 'string' && data.stable_id) return data;
    return { ...data, stable_id: crypto.randomUUID() };
  }

  // One-time (per file), idempotent sweep so every pre-existing content file
  // gets a stable_id on first boot after upgrading. Runs after the startup
  // pull so it never stamps a fresh ID onto content about to be replaced by
  // a teammate's already-ID'd version from origin.
  // A content file that can't be read safely (malformed YAML, or JavaScript
  // front matter, which safe-matter refuses to run) is skipped by whole-site
  // scans instead of taking the admin, search or the menu picker down with
  // it, and is never rewritten. Logged once per file per session; opening
  // that one page still shows the reason.
  const reportedUnreadable = new Set();
  function readContentOrSkip(fp) {
    try {
      return matter(fs.readFileSync(fp, 'utf-8'));
    } catch (e) {
      if (!reportedUnreadable.has(fp)) {
        reportedUnreadable.add(fp);
        console.warn(`  ! Skipped ${path.relative(ROOT, fp)}: ${e.message}`);
      }
      return null;
    }
  }

  function backfillStableIds() {
    if (!fs.existsSync(CONTENT)) return 0;
    let touched = 0;
    for (const entry of fs.readdirSync(CONTENT, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === '.site-admin') continue;
      const dir = path.join(CONTENT, entry.name);
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.md')) continue;
        const fp = path.join(dir, file);
        const parsed = readContentOrSkip(fp);
        if (!parsed) continue;
        if (typeof parsed.data.stable_id === 'string' && parsed.data.stable_id) continue;
        parsed.data.stable_id = crypto.randomUUID();
        fs.writeFileSync(fp, matter.stringify(parsed.content, parsed.data), 'utf-8');
        touched++;
      }
    }
    if (touched) console.log(`  Assigned stable_id to ${touched} content file(s) — this will show up as a larger-than-usual diff on the next Publish. This is expected, one-time, and additive-only.`);
    return touched;
  }

  // Every content page with its title and stable_id — the one full scan
  // both resolveStableId() (rename-proof resolution for menus.json's
  // page-type items) and GET /api/menu-pages (the "link to a page" picker,
  // which needs stable_id to build a menu item and it's exposed nowhere
  // else — GET /api/search only ever includes FIELDS-declared fields,
  // never the engine-internal stable_id) both need. Re-scans on every
  // call rather than caching, same "just re-read on every request"
  // approach as loadRedirects; acceptable at the file counts a local CMS
  // actually sees (backfillStableIds already does a full-repo scan at
  // boot with no concern).
  function allContentPages() {
    if (!fs.existsSync(CONTENT)) return [];
    const pages = [];
    for (const entry of fs.readdirSync(CONTENT, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === '.site-admin') continue;
      const collection = entry.name;
      const dir = path.join(CONTENT, collection);
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.md')) continue;
        const slug = file.slice(0, -3);
        const parsed = readContentOrSkip(path.join(dir, file));
        if (!parsed) continue;
        const { data } = parsed;
        pages.push({ collection, slug, key: `${collection}/${slug}`, title: typeof data.title === 'string' ? data.title : slug, stableId: typeof data.stable_id === 'string' ? data.stable_id : null });
      }
    }
    return pages;
  }

  function resolveStableId(stableId) {
    const page = allContentPages().find(p => p.stableId === stableId);
    return page ? { collection: page.collection, slug: page.slug, path: resolveUrl(config, page.collection, page.slug) } : null;
  }


  // Accepts flexible human date input for a `date` field — any of -, /, .
  // or space as the delimiter, in either ISO (YYYY-MM-DD) or Australian
  // (DD-MM-YYYY) order, determined by which group is 4 digits (the year).
  // A 2-digit year, or input with no 4-digit group at either end, is
  // genuinely ambiguous (is 08-30-2026 US-style MM-DD-YYYY, or a typo?) and
  // is rejected rather than guessed at — a wrong guess would silently
  // misfile a sermon on the wrong year's archive page, since
  // sortDynamicSlugs() above sorts on this string verbatim. Deliberately
  // never constructs a JS Date object — see toDateAwareString()'s comment
  // above for the exact class of timezone bug that would reintroduce.
  function parseFuzzyDate(input) {
    if (typeof input !== 'string') return null;
    const m = input.trim().match(/^(\d{1,4})[-/.\s]+(\d{1,2})[-/.\s]+(\d{1,4})$/);
    if (!m) return null;
    const [, a, b, c] = m;
    let year, month, day;
    if (a.length === 4) { year = a; month = b; day = c; }
    else if (c.length === 4) { year = c; month = b; day = a; }
    else return null;
    const y = Number(year), mo = Number(month), d = Number(day);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (d > daysInMonth[mo - 1]) return null;
    return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // Convert what the browser sent into what the .md file must store, per
  // field type. The critical one is `number`: a text input sends a STRING,
  // and gray-matter/js-yaml writes the JS string "1600" as the QUOTED YAML
  // string '1600', which z.number() then rejects — breaking the whole site
  // build on the client's next publish. Coerce to a real JS number here so
  // the YAML stays unquoted. (Keep z.coerce.number() in content.config.ts as
  // defense in depth.)
  function coerceValue(f, v) {
    if (v === null || v === undefined || v === '') return v;
    if (f.type === 'number') {
      const n = parseFloat(String(v).replace(/[$,\s]/g, ''));
      return Number.isFinite(n) ? n : v; // invalid input is caught by validateData
    }
    if (f.type === 'date' && typeof v === 'string') {
      return parseFuzzyDate(v) ?? v; // invalid input is caught by validateData
    }
    if (f.type === 'list' && Array.isArray(v)) {
      // Drop fully-empty rows, but do NOT trim items — leading/trailing
      // spaces can be meaningful inside delimited list formats.
      return v.filter(item => String(item).trim() !== '');
    }
    if (f.type === 'blocks' && Array.isArray(v)) {
      const byType = Object.fromEntries((f.blockTypes || []).map(bt => [bt.id, bt]));
      return v.map(block => {
        const def = block && typeof block === 'object' ? byType[block.type] : null;
        if (!def) return block; // unrecognized type — passed through, validateData rejects it
        const subByName = Object.fromEntries(def.fields.map(sub => [sub.name, sub]));
        const out = { type: block.type }; // UI-only `id` deliberately dropped here — never reaches YAML
        for (const [k, val] of Object.entries(block)) {
          if (k === 'id' || k === 'type') continue;
          const sub = subByName[k];
          const coerced = sub ? coerceValue(sub, val) : val;
          // Same empty-string convention the top-level save routes already
          // apply (index.mjs's POST /api/content/:collection/:slug) — an
          // optional sub-field left blank is omitted rather than written as
          // `''`, so a block re-saved without every optional value filled
          // in produces the same clean YAML either way.
          if (coerced !== null && coerced !== undefined && coerced !== '') out[k] = coerced;
        }
        return out;
      });
    }
    return v;
  }

  // Friendly, field-level validation errors — shown verbatim in the admin UI.
  // This is what stands between a client's typo and a broken Netlify build.
  function validateData(fields, merged) {
    const errors = [];
    for (const f of fields) {
      const v = merged[f.name];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
      if (f.required && empty) {
        errors.push(`"${f.label}" cannot be empty.`);
      }
      if (f.type === 'number' && !empty && typeof v !== 'number') {
        errors.push(`"${f.label}" must be a number, e.g. 495 or 840.50 — no $ sign, commas or letters.`);
      }
      if (f.type === 'date' && !empty && (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v))) {
        errors.push(`"${f.label}" isn't a valid date. Use YYYY-MM-DD or DD/MM/YYYY, e.g. 2026-08-30 or 30/08/2026.`);
      }
      if (f.type === 'blocks' && Array.isArray(v)) {
        const byType = Object.fromEntries((f.blockTypes || []).map(bt => [bt.id, bt]));
        if (typeof f.min === 'number' && v.length < f.min) errors.push(`"${f.label}" needs at least ${f.min} block${f.min === 1 ? '' : 's'}.`);
        if (typeof f.max === 'number' && v.length > f.max) errors.push(`"${f.label}" allows at most ${f.max} block${f.max === 1 ? '' : 's'}.`);
        v.forEach((block, index) => {
          const def = block && typeof block === 'object' ? byType[block.type] : null;
          const position = `Section ${index + 1}${def ? ` ("${def.label}")` : ''}`;
          if (!def) { errors.push(`${position}: unrecognized block type "${block?.type}".`); return; }
          for (const nested of validateData(def.fields, block)) errors.push(`${position}: ${nested}`);
        });
      }
    }
    return errors;
  }

  // Image values are { src, alt } objects (alt = client-written description,
  // rendered on the site for Google and screen readers); bare strings are
  // legacy content from before alt-text existed.
  function imgSrc(v) {
    return typeof v === 'string' ? v : (v && typeof v === 'object' ? v.src : null);
  }

  function buildPreviews(data, fields, filePath) {
    const previews = {};
    for (const f of fields) {
      if (f.type === 'image' && data[f.name]) {
        const abs = resolveAssetPath(imgSrc(data[f.name]), filePath);
        if (abs && fs.existsSync(abs)) {
          previews[f.name] = '/api/preview?p=' + encodeURIComponent(relFromRoot(abs));
        }
      }
      if (f.type === 'images' && Array.isArray(data[f.name])) {
        previews[f.name] = data[f.name].map(p => {
          const abs = resolveAssetPath(imgSrc(p), filePath);
          return (abs && fs.existsSync(abs))
            ? '/api/preview?p=' + encodeURIComponent(relFromRoot(abs))
            : null;
        });
      }
      if (f.type === 'blocks' && Array.isArray(data[f.name])) {
        const byType = Object.fromEntries((f.blockTypes || []).map(bt => [bt.id, bt]));
        // One preview-map per block, same recursive shape one level down —
        // BlocksField reads previews[field.name][blockIndex][subFieldName].
        previews[f.name] = data[f.name].map(block => {
          const def = block && typeof block === 'object' ? byType[block.type] : null;
          return def ? buildPreviews(block, def.fields, filePath) : {};
        });
      }
    }
    return previews;
  }

  // "Find anything" search (see /api/search below) flattened into a single
  // field per top-level value — a `blocks` field needs its own case since
  // its value is an array of differently-shaped objects, not one flat
  // value. Emits one labelled row PER SUB-FIELD of every block, so a
  // client searching for text buried inside, say, a testimonial block's
  // "quote" still finds the page it's on — the generic Array.isArray
  // fallback below would instead flatten a whole block into one noisy,
  // unlabelled blob.
  function searchRowsForBlocks(f, data) {
    const blocks = Array.isArray(data[f.name]) ? data[f.name] : [];
    const byType = Object.fromEntries((f.blockTypes || []).map(bt => [bt.id, bt]));
    return blocks.flatMap((block, index) => {
      const def = block && typeof block === 'object' ? byType[block.type] : null;
      if (!def) return [];
      const sectionLabel = `Section ${index + 1} — ${def.label}`;
      return (def.fields || []).filter(sub => sub.type !== 'heading').map(sub => {
        const v = block[sub.name];
        let value = '';
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') value = String(v);
        else if (v && typeof v === 'object' && 'alt' in v) value = String(v.alt || '');
        return { name: `${f.name}[${index}].${sub.name}`, label: `${sectionLabel} — ${sub.label}`, hint: sub.hint || '', value };
      });
    });
  }

  // ── Orphaned upload pruning ──────────────────────────────────────────────

  function pruneOrphanUploads() {
    const referenced = new Set();
    (function walk(dir) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.md')) {
          const txt = fs.readFileSync(p, 'utf-8');
          for (const m of txt.matchAll(/(?:uploads|documents)\/([A-Za-z0-9._-]+)/g)) referenced.add(m[1]);
        }
      }
    })(CONTENT);

    const removed = [];
    for (const dir of [UPLOADS, DOCS]) {
      for (const name of fs.readdirSync(dir)) {
        // A dotfile (.gitkeep, .gitignore, .DS_Store, ...) is never a real
        // upload - most commonly a placeholder deliberately committed so
        // git can track an otherwise-empty directory at all (git has no
        // concept of an empty directory). Pruning one here breaks that
        // placeholder's whole purpose: the directory silently disappears
        // from the repo the moment it holds zero real files again, which
        // then fails CI's `rsync public/documents/...` with "No such file
        // or directory" - and every subsequent publish keeps failing the
        // same way regardless of what content actually changed, since the
        // pipeline dies before it even reaches the real changes. Confirmed
        // live on a client site (2026-09-06): a .gitkeep added
        // 2026-08-26 for exactly this reason got silently pruned once it
        // crossed the 48-hour age threshold, breaking every deploy for two
        // days with the CMS still reporting "Published OK" throughout
        // (that only ever confirmed the git push, never the actual build).
        if (name.startsWith('.')) continue;
        const p  = path.join(dir, name);
        const st = fs.statSync(p);
        if (!st.isFile() || referenced.has(name)) continue;
        if (Date.now() - st.mtimeMs < PRUNE_AGE_MS) continue;
        try { fs.unlinkSync(p); removed.push(name); } catch (_) { /* locked file — next publish */ }
      }
    }
    if (removed.length) console.log('  Pruned ' + removed.length + ' unused upload(s):', removed.join(', '));
    return removed;
  }

  // A fresh Git install has no user.name/user.email, and the first commit on
  // a client's machine fails with a raw "Please tell me who you are" error.
  // Set a repo-local identity (never --global — don't touch the client's own
  // config).
  //
  // Whoever has their own git identity keeps it. The fallback names the site
  // and the computer's login ("Proclaim Anglican Church (noah)") with an
  // address that isn't the developer's: before 2.19.1 it was
  // Website Admin <developerEmail>, which GitHub showed as the developer's
  // own commits. That old repo-local default is replaced on the next start.
  function ensureGitIdentity() {
    const read = (args) => { try { return git(['config', ...args]).trim(); } catch (_) { return ''; } };
    const legacy = read(['--local', 'user.name']) === 'Website Admin' && read(['--local', 'user.email']) === developerEmail;
    if (legacy) {
      try { git(['config', '--local', '--unset', 'user.name']); git(['config', '--local', '--unset', 'user.email']); }
      catch (_) { /* non-fatal; the identity below overwrites it anyway */ }
    }
    if (read(['user.email'])) return;
    let login = '';
    try { login = os.userInfo().username; } catch (_) { /* no login name on this machine */ }
    let host = 'invalid';
    try { if (config.siteUrl) host = new URL(config.siteUrl).hostname.replace(/^www\./, ''); } catch (_) { /* bad siteUrl */ }
    const id = { name: login ? `${siteTitle} (${login})` : siteTitle, email: `site-admin@${host}`, ...(config.gitIdentity || {}) };
    try {
      git(['config', 'user.name', String(id.name)]);
      git(['config', 'user.email', String(id.email)]);
    } catch (_) { /* non-fatal; publish will surface any real git problem */ }
  }

  // ── YouTube thumbnails (2.16.0) ──────────────────────────────────────────
  // A field with `thumbnailField: '<image field>'` holds a YouTube link (or
  // bare id). On save, when that image field is empty, or the link changed
  // and the current image is one the engine made itself, the video's
  // largest thumbnail is downloaded, cropped to 16:9 (the 4:3 sizes carry
  // black bars) and saved as an ordinary upload the image field points to.
  // The site build then never contacts YouTube, and the editor can replace
  // the image with their own (never overwritten). A failed download
  // (offline, timeout) never blocks the save; the next save tries again.
  const YT_THUMB_SIZES = [
    { name: 'maxresdefault', w: 1280 },
    { name: 'hq720', w: 1280 },
    { name: 'sddefault', w: 640 },
    { name: 'hqdefault', w: 480 },
  ];
  const YT_THUMB_PREFIX = 'youtube-';

  function youtubeIdFrom(value) {
    const s = String(value || '').trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  async function downloadYoutubeThumbnail(id) {
    for (const size of YT_THUMB_SIZES) {
      const r = await fetch(`https://i.ytimg.com/vi/${id}/${size.name}.jpg`, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      const outName = `${YT_THUMB_PREFIX}${id}.webp`;
      const resize = { width: size.w, height: Math.round(size.w * 9 / 16), fit: 'cover' };
      await sharp(buf)
        .rotate()
        .resize(resize)
        .webp({ quality: 82 })
        .toFile(path.join(UPLOADS, outName));
      await encodeMedia(outName, buf, resize);
      return '../../assets/uploads/' + outName;
    }
    return null;
  }

  // Mutates `merged`; returns true when an image field was (re)filled.
  async function applyYoutubeThumbnails(fields, merged) {
    let filled = false;
    for (const f of fields) {
      if (!f.thumbnailField) continue;
      const id = youtubeIdFrom(merged[f.name]);
      if (!id) continue;
      const current = imgSrc(merged[f.thumbnailField]);
      const engineMade = !current || path.basename(current).startsWith(YT_THUMB_PREFIX);
      const stale = current && engineMade && path.basename(current) !== `${YT_THUMB_PREFIX}${id}.webp`;
      if (current && !stale) continue;
      try {
        const src = await downloadYoutubeThumbnail(id);
        if (src) { merged[f.thumbnailField] = { src, alt: '' }; filled = true; }
      } catch (e) {
        console.warn(`site-admin: could not fetch the YouTube thumbnail for ${id} (${e.message}); will retry on the next save.`);
      }
    }
    return filled;
  }

  // ── File upload handlers ─────────────────────────────────────────────────

  async function handleImageUpload(req) {
    return new Promise((resolve, reject) => {
      const bb = Busboy({ headers: req.headers, limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
      let imgType  = 'hero';
      let buffer   = null;
      let tooBig   = false;
      let origName = 'upload';

      bb.on('field', (name, val) => { if (name === 'imageType') imgType = val; });
      bb.on('file', (_name, file, info) => {
        origName = path.parse(info.filename || 'upload').name;
        const chunks = [];
        file.on('data', d => chunks.push(d));
        file.on('limit', () => { tooBig = true; });
        file.on('close', () => { buffer = Buffer.concat(chunks); });
      });
      bb.on('close', async () => {
        if (tooBig)  { reject(new Error('That image is over 25 MB. Please use a smaller photo.')); return; }
        if (!buffer) { reject(new Error('No file data')); return; }
        // Each field sends its own preset name; resizeOptions() is the same
        // function presetTarget() describes to the editor, so what the admin
        // says a slot becomes is what it becomes.
        const resize   = resizeOptions(IMAGE_SIZES, imgType);
        const stamp    = Date.now();
        const outName  = stamp + '-' + sanitize(origName) + '.webp';
        const outPath  = path.join(UPLOADS, outName);
        try {
          // rotate() applies the photo's EXIF orientation; without it, photos
          // from phones and cameras that store "rotate 90" were saved sideways.
          await sharp(buffer)
            .rotate()
            .resize(resize)
            .webp({ quality: 82 })
            .toFile(outPath);
          await encodeMedia(outName, buffer, resize);
          resolve({
            // Relative from src/content/<collection>/<slug>.md so the source
            // repo's zod image() helper resolves it natively.
            name:    outName,
            path:    '../../assets/uploads/' + outName,
            preview: '/api/preview?p=' + encodeURIComponent('src/assets/uploads/' + outName),
          });
        } catch (e) {
          reject(new Error('Could not read that image. Please use a JPG, PNG or WebP photo. iPhone HEIC photos may need converting first — open the photo and Save As JPG, or email it to yourself (which usually converts it).'));
        }
      });
      req.pipe(bb);
    });
  }

  async function handlePageImageUpload(req, collection, requestedSlug) {
    return new Promise((resolve, reject) => {
      const bb = Busboy({ headers: req.headers, limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
      let buffer = null;
      let tooBig = false;
      let origName = 'page-image';
      let data = {};

      bb.on('field', (name, value) => {
        if (name !== 'data') return;
        try { data = JSON.parse(value); } catch (_) { data = {}; }
      });
      bb.on('file', (_name, file, info) => {
        origName = path.parse(info.filename || 'page-image').name;
        const chunks = [];
        file.on('data', chunk => chunks.push(chunk));
        file.on('limit', () => { tooBig = true; });
        file.on('close', () => { buffer = Buffer.concat(chunks); });
      });
      bb.on('close', async () => {
        if (tooBig) { reject(new Error('That image is over 25 MB. Please use a smaller photo.')); return; }
        if (!buffer) { reject(new Error('No file data')); return; }
        try {
          const targetSlug = richHtmlTargetSlug(collection, requestedSlug, data);
          if (!/^[a-z0-9][a-z0-9._-]*$/i.test(targetSlug)) throw new Error('Invalid page name.');
          const imageDir = path.join(CONTENT_ASSETS, collection, targetSlug, 'images');
          if (!isInside(CONTENT_ASSETS, imageDir)) throw new Error('Invalid asset location.');
          await fsp.mkdir(imageDir, { recursive: true });
          const baseName = `${Date.now()}-${sanitize(origName) || 'page-image'}`;
          let outName = `${baseName}.webp`;
          let suffix = 2;
          while (fs.existsSync(path.join(imageDir, outName))) outName = `${baseName}-${suffix++}.webp`;
          const outPath = path.join(imageDir, outName);
          await sharp(buffer)
            .rotate()
            .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 82 })
            .toFile(outPath);
          const publicPath = `/content-assets/${collection}/${targetSlug}/images/${outName}`;
          resolve({
            name: outName,
            path: publicPath,
            preview: '/api/preview?p=' + encodeURIComponent(relFromRoot(outPath)),
          });
        } catch (error) {
          reject(new Error(error.message?.startsWith('Enter the page title') ? error.message : 'Could not read that image. Please use a JPG, PNG or WebP photo.'));
        }
      });
      req.pipe(bb);
    });
  }

  function listPageImages(collection, requestedSlug, data) {
    const targetSlug = richHtmlTargetSlug(collection, requestedSlug, data);
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(targetSlug)) throw new Error('Invalid page name.');
    const imageDir = path.join(CONTENT_ASSETS, collection, targetSlug, 'images');
    if (!isInside(CONTENT_ASSETS, imageDir) || !fs.existsSync(imageDir)) return [];
    return fs.readdirSync(imageDir)
      .filter(name => /\.(?:webp|jpe?g|png|gif|avif)$/i.test(name))
      .map(name => ({ name, mtime: fs.statSync(path.join(imageDir, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)
      .map(({ name }) => ({
        name,
        path: `/content-assets/${collection}/${targetSlug}/images/${name}`,
        preview: '/api/preview?p=' + encodeURIComponent(relFromRoot(path.join(imageDir, name))),
      }));
  }

  // uniquePdfNames: a taken name gets -2, -3, ... so an upload can never
  // replace a different document that something else links to. The same
  // bytes uploaded again reuse their existing file instead of a copy.
  async function freePdfName(filename, buffer) {
    const base = filename.slice(0, -'.pdf'.length);
    for (let n = 1; ; n++) {
      const name = n === 1 ? filename : `${base}-${n}.pdf`;
      let existing;
      try { existing = await fsp.readFile(path.join(DOCS, name)); } catch { return name; }
      if (existing.equals(buffer)) return name;
    }
  }

  async function handlePdfUpload(req) {
    return new Promise((resolve, reject) => {
      const bb = Busboy({ headers: req.headers, limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
      let buffer   = null;
      let tooBig   = false;
      let filename = 'document.pdf';

      bb.on('file', (_name, file, info) => {
        // Stable filename on purpose: replacing a PDF keeps its public URL
        // (unless config.uniquePdfNames, see freePdfName).
        filename = sanitize(info.filename || 'document.pdf');
        if (!filename.endsWith('.pdf')) filename += '.pdf';
        const chunks = [];
        file.on('data', d => chunks.push(d));
        file.on('limit', () => { tooBig = true; });
        file.on('close', () => { buffer = Buffer.concat(chunks); });
      });
      bb.on('close', async () => {
        if (tooBig)  { reject(new Error('That PDF is over 25 MB. Please compress it first.')); return; }
        if (!buffer) { reject(new Error('No file data')); return; }
        if (config.uniquePdfNames) filename = await freePdfName(filename, buffer);
        await fsp.mkdir(DOCS, { recursive: true });
        await fsp.writeFile(path.join(DOCS, filename), buffer);
        resolve({ path: '/documents/' + filename });
      });
      req.pipe(bb);
    });
  }

  // ── HTTP Server ──────────────────────────────────────────────────────────

  const server = http.createServer(async (req, res) => {
    const url   = new URL(req.url, 'http://localhost:' + PORT);
    const path_ = url.pathname;

    const allowedOrigins = new Set([
      `http://localhost:${PORT}`,
      `http://127.0.0.1:${PORT}`,
    ]);
    const origin = req.headers.origin;
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method || 'GET');

    // This unauthenticated service is deliberately localhost-only. Reject
    // cross-origin writes so a hostile website cannot drive a running admin
    // through the visitor's browser. Same-origin responses need no CORS.
    if ((origin && !allowedOrigins.has(origin)) || (mutating && !origin)) {
      jsonResp(res, 403, { error: 'Forbidden origin' });
      return;
    }
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204); res.end(); return;
    }

    try {

      if ((path_ === '/' || path_ === '/v2') && req.method === 'GET') {
        const wantsLegacy = path_ === '/' && (config.adminUi === 'legacy' || url.searchParams.get('legacy') === '1');
        const v2Index = path.join(ADMIN_DIST, 'index.html');
        if (!wantsLegacy && serveAdminAsset(res, v2Index)) return;
        warnLegacyRoute();
        serveAdminAsset(res, path.join(__dirname, 'admin.html'));
        return;
      }

      if (path_ === '/legacy' && req.method === 'GET') {
        warnLegacyRoute();
        serveAdminAsset(res, path.join(__dirname, 'admin.html'));
        return;
      }

      if (path_.startsWith('/admin-assets/') && req.method === 'GET') {
        const relative = decodeURIComponent(path_.slice('/admin-assets/'.length));
        const asset = path.resolve(ADMIN_DIST, relative);
        if (!isInside(ADMIN_DIST, asset)) { res.writeHead(403); res.end('Forbidden'); return; }
        if (!serveAdminAsset(res, asset, true)) { res.writeHead(404); res.end('Not found'); }
        return;
      }

      // Everything site-specific the admin UI needs — admin.html is generic
      // and fetches this at boot instead of hardcoding any of it.
      if (path_ === '/api/config' && req.method === 'GET') {
        jsonResp(res, 200, {
          siteTitle,
          browserTitle:     config.browserTitle || (siteTitle + ' — Content Admin'),
          pageLabels:       config.pageLabels   || {},
          navStructure:     config.navStructure || [],
          dynamicCollections: Object.fromEntries(
            // orderField (drag-to-reorder) is suppressed when sortFields is
            // set - the automatic sort would fight a dragged position on
            // the very next read, so the client shouldn't offer dragging.
            Object.entries(DYNAMIC).map(([col, d]) => [col, { label: d.label, titleField: d.titleField, orderField: d.sortFields?.length ? undefined : d.orderField }])
          ),
          tasks:            config.tasks        || [],
          shortcodes:       config.shortcodes   || {},
          siteUrl:          config.siteUrl      || '',
          urlPatterns:      config.urlPatterns  || {},
          renamable:        config.renamable    || [],
          externalLinkSurfaces: config.externalLinkSurfaces || [],
          crossListable:    config.crossListable || {},
          menuSlots:        config.menuSlots     || {},
          githubRepo:       GITHUB_REPO,
          deployWorkflowFile: config.deployWorkflowFile || 'publish-deploy.yml',
          developerName:    config.developerName,
          engineVersion:    ENGINE_VERSION,
          whatsNew:         whatsNew(),
          imageSizes:       publicImageSizes(IMAGE_SIZES),
          startScreenIntro: config.startScreenIntro || 'Pick a page from the left, type in the search box to find any setting, or jump straight to a common task:',
          startScreenNote:  config.startScreenNote  || 'Fields are listed top-to-bottom in the same order they appear on the website.<br>Make your changes, click <strong>Save Draft</strong>, then <strong>Publish Changes</strong> when ready.',
          altPlaceholder:   config.altPlaceholder   || 'e.g. "Guests dining in the main dining room"',
          richHtmlImport:   Boolean(config.richHtmlImport),
        });
        return;
      }

      if (path_ === '/api/content' && req.method === 'GET') {
        const tree = {};
        for (const key of Object.keys(FIELDS)) {
          // Split on the FIRST "/" only, not every "/" - a nested static page
          // key like "pages/about/index" or "pages/awards/hall-of-fame/criteria"
          // has a slug that itself contains slashes. `key.split('/')` used to
          // destructure straight into [col, slug], silently truncating to just
          // the first path segment after the collection (col='pages',
          // slug='about', dropping "/index" entirely) - every nested page under
          // the same top-level directory collapsed onto that one truncated
          // slug, which duplicated and mislabeled them in the sidebar's Other
          // bucket and 404'd when opened, since no content file actually lives
          // at that truncated path. Confirmed against a client
          // site (2026-09-02) that uses this nested key convention
          // throughout (pages/*/index, pages/events/rules/*, etc.).
          const slashIndex = key.indexOf('/');
          const col = key.slice(0, slashIndex);
          const slug = key.slice(slashIndex + 1);
          (tree[col] = tree[col] || []).push(slug);
        }
        // Dynamic collections have no static FIELDS entries — the files on
        // disk ARE the source of truth for which entries exist.
        for (const col of Object.keys(DYNAMIC)) {
          const dir = path.join(CONTENT, col);
          const slugs = fs.existsSync(dir)
            ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3))
            : [];
          tree[col] = sortDynamicSlugs(col, slugs);
        }
        jsonResp(res, 200, tree);
        return;
      }

      // Every editable field on every page — powers the sidebar "find
      // anything" search so editors don't need to know which page a setting
      // lives on. Each entry also carries the field's current saved value so
      // the search matches the words on the website, not just our field
      // names. The client re-fetches this after every save.
      if (path_ === '/api/search' && req.method === 'GET') {
        const index = {};
        const searchKeys = Object.keys(FIELDS);
        for (const col of Object.keys(DYNAMIC)) {
          const dir = path.join(CONTENT, col);
          if (!fs.existsSync(dir)) continue;
          for (const f of fs.readdirSync(dir)) {
            if (f.endsWith('.md')) searchKeys.push(col + '/' + f.slice(0, -3));
          }
        }
        for (const key of searchKeys) {
          // Same first-"/"-only split as /api/content above - see that
          // comment. A truncated slug here meant resolveFields() and
          // contentFile() were both being asked about a path with no
          // corresponding real file, for every nested static page key.
          const slashIndex = key.indexOf('/');
          const col = key.slice(0, slashIndex);
          const slug = key.slice(slashIndex + 1);
          const fields = resolveFields(col, slug) || [];
          let data = {}, body = '';
          const fp = contentFile(col, slug);
          if (fs.existsSync(fp)) {
            const parsed = readContentOrSkip(fp);
            if (!parsed) continue;
            ({ data, content: body } = parsed);
          }
          index[key] = fields
            .filter(f => f.type !== 'heading')
            .flatMap(f => {
              if (f.type === 'blocks') return searchRowsForBlocks(f, data);
              const v = f.type === 'markdown' ? body : data[f.name];
              let value = '';
              if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') value = String(v);
              else if (Array.isArray(v)) value = v.map(x => (x && typeof x === 'object') ? Object.values(x).join(' ') : String(x)).join('\n');
              else if (v && typeof v === 'object') value = Object.values(v).filter(x => typeof x === 'string').join(' ');
              return [{ name: f.name, label: f.label, hint: f.hint || '', value }];
            });
        }
        jsonResp(res, 200, index);
        return;
      }

      // ── Version history & restore ────────────────────────────────────
      // Every Save/Publish is a git commit, so every page already has a full
      // undo trail — these endpoints just expose it. Restore never rewrites
      // history: it materialises the chosen version into the working tree as
      // an ordinary edit (plus any pruned uploads that version references),
      // which the editor then Publishes like any other change. Even a
      // restore can therefore be restored.
      const historyMatch = path_.match(/^\/api\/history\/([^/]+)\/(.+)$/);
      if (historyMatch && req.method === 'GET') {
        const [, collection, slug] = historyMatch;
        if (!resolveFields(collection, slug)) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const rel = `src/content/${collection}/${slug}.md`;
        let out = '';
        try {
          // --follow: a renamed file's history predates the rename commit —
          // without it, a renamed page looks "born" the moment it was renamed.
          out = git(['log', '--follow', '--format=%H%x09%ct%x09%s', '-n', '30', '--', rel]);
        } catch (_) { /* not committed yet — empty history */ }
        const versions = out.trim().split('\n').filter(Boolean).map(line => {
          const [sha, epoch, ...msg] = line.split('\t');
          return { sha, date: parseInt(epoch, 10) * 1000, message: msg.join('\t') };
        });
        jsonResp(res, 200, { versions });
        return;
      }

      const restoreMatch = path_.match(/^\/api\/restore\/([^/]+)\/(.+)$/);
      if (restoreMatch && req.method === 'POST') {
        const [, collection, slug] = restoreMatch;
        if (!resolveFields(collection, slug)) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const { sha } = await parseJsonBody(req);
        if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) { jsonResp(res, 400, { error: 'Bad version id' }); return; }
        const rel = `src/content/${collection}/${slug}.md`;

        let oldContent;
        try {
          oldContent = git(['show', `${sha}:${rel}`]);
        } catch (_) {
          jsonResp(res, 400, { error: 'Could not read that version.' });
          return;
        }

        // Bring back any upload/document that version references but which
        // has since been pruned from the working tree. The file was
        // committed in the same commit as the page that referenced it, so it
        // exists at sha.
        const restoredFiles = [];
        for (const m of oldContent.matchAll(/(uploads|documents)\/([A-Za-z0-9._-]+)/g)) {
          const assetRel = m[1] === 'uploads'
            ? `src/assets/uploads/${m[2]}`
            : `public/documents/${m[2]}`;
          if (fs.existsSync(path.join(ROOT, assetRel))) continue;
          try {
            git(['checkout', sha, '--', assetRel]);
            restoredFiles.push(m[2]);
          } catch (_) { /* asset predates repo or path changed — page still restores */ }
        }

        // The imported body and its page-specific CSS, JavaScript and images
        // are one versioned unit. Restore the complete asset directory from
        // the same commit so an old body is never paired with newer assets.
        await restoreContentAssetsFromGit(collection, slug, sha);
        fs.writeFileSync(path.join(ROOT, rel), oldContent, 'utf-8');
        jsonResp(res, 200, { ok: true, restoredFiles });
        return;
      }

      // ── Dynamic collections: new-entry form + create ─────────────────────
      // Checked ahead of the generic contentMatch routes below, since "new"
      // would otherwise be swallowed as an ordinary (nonexistent) slug.
      const newMatch = path_.match(/^\/api\/content\/([^/]+)\/new$/);
      if (newMatch && req.method === 'GET') {
        const [, collection] = newMatch;
        const dyn = DYNAMIC[collection];
        if (!dyn) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const fields = withSections(collection + '/_new', dyn.fields);
        jsonResp(res, 200, { key: collection + '/new', data: {}, body: '', fields, previews: {} });
        return;
      }

      if (newMatch && req.method === 'POST') {
        const [, collection] = newMatch;
        const dyn = DYNAMIC[collection];
        if (!dyn) { jsonResp(res, 400, { error: 'Not a dynamic collection' }); return; }
        const fields = dyn.fields;
        const { data, body } = await parseJsonBody(req);

        const byName  = Object.fromEntries(fields.map(f => [f.name, f]));
        const coerced = Object.fromEntries(
          Object.entries(data || {}).map(([k, v]) => [k, byName[k] ? coerceValue(byName[k], v) : v])
        );
        const merged = Object.fromEntries(
          Object.entries(coerced).filter(([, v]) => v !== null && v !== undefined && v !== '')
        );

        const errors = validateData(fields, merged);
        if (errors.length) { jsonResp(res, 400, { ok: false, error: errors.join(' ') }); return; }

        const titleVal = merged[dyn.titleField];
        if (!titleVal) {
          const titleLabel = byName[dyn.titleField]?.label || dyn.titleField;
          jsonResp(res, 400, { ok: false, error: `"${titleLabel}" is needed to create a new ${dyn.label}.` });
          return;
        }

        const dir = path.join(CONTENT, collection);
        fs.mkdirSync(dir, { recursive: true });
        const base = sanitize(String(titleVal)) || 'untitled';
        let slug = base, n = 2;
        while (fs.existsSync(path.join(dir, slug + '.md'))) { slug = `${base}-${n++}`; }

        await applyYoutubeThumbnails(fields, merged);
        fs.writeFileSync(path.join(dir, slug + '.md'), matter.stringify(body || '', ensureStableId(merged)), 'utf-8');
        jsonResp(res, 200, { ok: true, slug });
        return;
      }

      // ── Rename ────────────────────────────────────────────────────────
      // Renames a dynamic-collection entry (or a static page explicitly
      // listed in config.renamable) to a new slug: moves its .md file,
      // records a 301 redirect (chain-collapsed against any redirect that
      // already pointed here), and rewrites any hand-authored internal link
      // to the old URL found elsewhere in this content repo. Two-step
      // preview/commit so the warning dialog can show real counts instead
      // of generic copy — commit re-runs the same computation itself rather
      // than trusting the client's (possibly stale) preview response.
      function canRename(collection, slug) {
        if (DYNAMIC[collection]) return true;
        return (config.renamable || []).includes(collection + '/' + slug);
      }

      // Pure computation, no filesystem writes — shared by preview and
      // commit so they can never disagree about what would happen.
      function computeRename(collection, slug, newSlugRaw) {
        const newSlug = sanitize(String(newSlugRaw || ''));
        if (!newSlug) return { ok: false, error: 'Enter a valid URL slug.' };
        if (newSlug === slug) return { ok: false, error: "That is already this page's URL." };

        const oldFile = contentFile(collection, slug);
        const newFile = contentFile(collection, newSlug);
        if (!fs.existsSync(oldFile)) return { ok: false, error: 'Not found.' };

        const oldPath = resolveUrl(config, collection, slug);
        const newPath = resolveUrl(config, collection, newSlug);
        if (!oldPath || !newPath) return { ok: false, error: 'This page has no public URL to redirect from — check urlPatterns for this collection.' };

        const store = loadRedirects(CONTENT);
        let collision = null;
        if (fs.existsSync(newFile)) collision = 'filename';
        else if (Object.prototype.hasOwnProperty.call(store.redirects, newPath)) collision = 'redirect-source';

        return { ok: true, newSlug, oldFile, newFile, oldPath, newPath, store, collision };
      }

      const renamePreviewMatch = path_.match(/^\/api\/rename\/([^/]+)\/([^/]+)\/preview$/);
      if (renamePreviewMatch && req.method === 'POST') {
        const [, collection, slug] = renamePreviewMatch;
        if (!canRename(collection, slug)) { jsonResp(res, 400, { ok: false, error: 'This page cannot be renamed.' }); return; }
        const { newSlug: requested } = await parseJsonBody(req);
        const c = computeRename(collection, slug, requested);
        if (!c.ok) { jsonResp(res, 400, c); return; }
        jsonResp(res, 200, {
          ok: true,
          oldPath: c.oldPath,
          newPath: c.newPath,
          newSlug: c.newSlug,
          collision: c.collision,
          linksToFix: c.collision ? [] : findInternalLinks(CONTENT, c.oldPath),
          cascade: [], // populated by hub-ownership support in a later release
          externalLinkSurfaces: config.externalLinkSurfaces || [],
        });
        return;
      }

      const renameMatch = path_.match(/^\/api\/rename\/([^/]+)\/([^/]+)$/);
      if (renameMatch && req.method === 'POST') {
        const [, collection, slug] = renameMatch;
        if (!canRename(collection, slug)) { jsonResp(res, 400, { ok: false, error: 'This page cannot be renamed.' }); return; }
        const { newSlug: requested } = await parseJsonBody(req);
        const c = computeRename(collection, slug, requested);
        if (!c.ok) { jsonResp(res, 400, c); return; }
        if (c.collision) {
          jsonResp(res, 409, {
            ok: false,
            error: c.collision === 'filename'
              ? `A page already exists at "${c.newSlug}".`
              : `"${c.newPath}" is already used as a redirect target elsewhere. Choose a different URL.`,
          });
          return;
        }

        fs.renameSync(c.oldFile, c.newFile);
        recordRedirect(c.store, c.oldPath, c.newPath, { collection, slug: c.newSlug, reason: 'rename' });
        saveRedirects(CONTENT, c.store);
        const linksFixed = fixInternalLinks(CONTENT, c.oldPath, c.newPath);

        jsonResp(res, 200, {
          ok: true,
          slug: c.newSlug,
          redirect: { from: c.oldPath, to: c.newPath },
          linksFixed: linksFixed.reduce((sum, f) => sum + f.count, 0),
          cascaded: 0, // populated by hub-ownership support in a later release
        });
        return;
      }

      // ── Menus ─────────────────────────────────────────────────────────
      // Exactly one menu per developer-declared `config.menuSlots` entry —
      // never a freely-creatable, unassigned pool. A site with no
      // menuSlots declared has never had its templates wired up to render
      // anything from this system at all, so a client-created menu there
      // would silently do nothing; a site WITH slots declared has exactly
      // one real place each menu can go, so letting the client create an
      // extra unassigned one (or delete a slot's only menu, or swap which
      // menu fills a slot from some other free-floating pool) was pure
      // footgun with no legitimate use — every content repo actually in
      // the fleet has zero menuSlots today, so this was live but unused
      // anywhere, caught auditing a client site's admin (2026-09-03).
      // The client can still rename a slot's menu and edit its items —
      // stored as one JSON blob (menus.mjs) rather than per-slug content
      // files — items can link to an existing page (by stable_id, so a
      // later rename needs no rewrite here at all), an arbitrary
      // URL/anchor, or be a non-clickable heading for a one-level dropdown
      // group. See MENUS.md for the full consumption contract.
      function resolveMenuItem(item) {
        if (item.type !== 'page') return item;
        const resolved = item.stableId ? resolveStableId(item.stableId) : null;
        return { ...item, key: resolved ? `${resolved.collection}/${resolved.slug}` : null, livePath: resolved?.path || null, missing: !resolved };
      }
      function resolveMenu(menu) {
        return {
          ...menu,
          items: menu.items.map(item => item.type === 'heading'
            ? { ...item, children: (item.children || []).map(resolveMenuItem) }
            : resolveMenuItem(item)),
        };
      }

      // Guarantees every declared slot has exactly one real, persisted menu
      // — auto-creating an empty one (named after the slot's own label) the
      // first time a slot is seen with no valid menu assigned. Mutates
      // `store` in place; returns whether anything changed, so the caller
      // only writes to disk when there was actually something new to save.
      function ensureSlotMenus(store, menuSlots) {
        let changed = false;
        for (const [slotKey, slot] of Object.entries(menuSlots || {})) {
          const assignedId = store.slotAssignments[slotKey];
          if (assignedId && store.menus.some(m => m.id === assignedId)) continue;
          const menu = { id: crypto.randomUUID(), name: slot.label || slotKey, items: [] };
          store.menus.push(menu);
          store.slotAssignments[slotKey] = menu.id;
          changed = true;
        }
        return changed;
      }

      if (path_ === '/api/menu-pages' && req.method === 'GET') {
        jsonResp(res, 200, { pages: allContentPages().filter(p => p.stableId).map(p => ({ key: p.key, title: p.title, stableId: p.stableId })) });
        return;
      }

      if (path_ === '/api/menus' && req.method === 'GET') {
        const store = loadMenus(CONTENT);
        if (ensureSlotMenus(store, config.menuSlots)) saveMenus(CONTENT, store);
        jsonResp(res, 200, { menus: store.menus.map(resolveMenu), slotAssignments: store.slotAssignments });
        return;
      }

      const menuMatch = path_.match(/^\/api\/menus\/([^/]+)$/);
      if (menuMatch && req.method === 'POST') {
        const [, id] = menuMatch;
        const { name, items } = await parseJsonBody(req);
        const store = loadMenus(CONTENT);
        const menu = store.menus.find(m => m.id === id);
        if (!menu) { jsonResp(res, 404, { ok: false, error: 'Menu not found.' }); return; }
        if (name !== undefined) {
          if (!String(name).trim()) { jsonResp(res, 400, { ok: false, error: 'Enter a menu name.' }); return; }
          menu.name = String(name).trim();
        }
        if (items !== undefined) {
          if (!Array.isArray(items)) { jsonResp(res, 400, { ok: false, error: 'Invalid menu items.' }); return; }
          menu.items = items;
        }
        saveMenus(CONTENT, store);
        jsonResp(res, 200, { ok: true });
        return;
      }

      const contentMatch = path_.match(/^\/api\/content\/([^/]+)\/(.+)$/);
      if (contentMatch && req.method === 'GET') {
        const [, collection, slug] = contentMatch;
        const fieldTemplate = resolveFields(collection, slug);
        if (!fieldTemplate) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const fp = contentFile(collection, slug);
        if (!fs.existsSync(fp)) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const { data, content: body } = matter(fs.readFileSync(fp, 'utf-8'));
        const fields   = withSections(collection + '/' + slug, fieldTemplate);
        const previews = buildPreviews(data, fields, fp);
        jsonResp(res, 200, { key: collection + '/' + slug, slug, data, body, fields, previews });
        return;
      }

      if (contentMatch && req.method === 'DELETE') {
        const [, collection, slug] = contentMatch;
        if (!DYNAMIC[collection]) { jsonResp(res, 400, { error: 'This page cannot be deleted.' }); return; }
        const fp = contentFile(collection, slug);
        if (!fs.existsSync(fp)) { jsonResp(res, 404, { error: 'Not found' }); return; }
        fs.unlinkSync(fp);
        // No extra git-staging step needed — the publish handler's
        // `git add src/content ...` already stages deletions within that
        // path, same as any other modification.
        jsonResp(res, 200, { ok: true });
        return;
      }

      if (contentMatch && req.method === 'POST') {
        const [, collection, slug] = contentMatch;
        const fields = resolveFields(collection, slug);
        if (!fields) { jsonResp(res, 404, { error: 'Not found' }); return; }
        const fp     = contentFile(collection, slug);
        const { data, body } = await parseJsonBody(req);

        // Coerce incoming values per field type BEFORE merging/writing.
        const byName  = Object.fromEntries(fields.map(f => [f.name, f]));
        const coerced = Object.fromEntries(
          Object.entries(data || {}).map(([k, v]) => [k, byName[k] ? coerceValue(byName[k], v) : v])
        );

        let existing = {};
        if (fs.existsSync(fp)) existing = matter(fs.readFileSync(fp, 'utf-8')).data;
        // Clearing a field removes its key from the .md (falls back to the
        // template default / zod .optional()). `false` is kept — only
        // genuinely empty values are dropped.
        const merged = Object.fromEntries(
          Object.entries({ ...existing, ...coerced }).filter(([, v]) => v !== null && v !== undefined && v !== '')
        );

        const errors = validateData(fields, merged);
        if (errors.length) { jsonResp(res, 400, { ok: false, error: errors.join(' ') }); return; }

        // reload: the engine filled a field the editor's form doesn't have
        // yet (a YouTube thumbnail), so the UI should re-read the entry.
        const reload = await applyYoutubeThumbnails(fields, merged);
        fs.writeFileSync(fp, matter.stringify(body || '', ensureStableId(merged)), 'utf-8');
        jsonResp(res, 200, { ok: true, ...(reload && { reload: true }) });
        return;
      }

      // Persist a complete dynamic-collection order in one request. Validate
      // the entire list before writing so an incomplete request changes no
      // files and can never leave duplicate positions.
      const orderMatch = path_.match(/^\/api\/order\/([^/]+)$/);
      if (orderMatch && req.method === 'POST') {
        const collection = orderMatch[1];
        const dyn = DYNAMIC[collection];
        if (!dyn?.orderField) { jsonResp(res, 400, { error: 'This collection is not orderable.' }); return; }
        const { slugs } = await parseJsonBody(req);
        if (!Array.isArray(slugs) || new Set(slugs).size !== slugs.length || slugs.some(slug => typeof slug !== 'string' || !/^[a-z0-9._-]+$/i.test(slug))) {
          jsonResp(res, 400, { error: 'Invalid entry order.' }); return;
        }
        const dir = path.join(CONTENT, collection);
        const existing = fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => name.endsWith('.md')).map(name => name.slice(0, -3)).sort() : [];
        if ([...slugs].sort().join('\0') !== existing.join('\0')) { jsonResp(res, 400, { error: 'Entry order is incomplete.' }); return; }
        // Read every entry before writing any, so one unreadable file
        // refuses the whole reorder instead of leaving it half-applied.
        const entries = slugs.map(slug => {
          const filename = contentFile(collection, slug);
          return { filename, parsed: matter(fs.readFileSync(filename, 'utf-8')) };
        });
        for (const [index, { filename, parsed }] of entries.entries()) {
          parsed.data[dyn.orderField] = index + 1;
          fs.writeFileSync(filename, matter.stringify(parsed.content, parsed.data), 'utf-8');
        }
        jsonResp(res, 200, { ok: true });
        return;
      }

      // Sidebar drag-to-reorder for a dynamic collection's orderField (see
      // DYNAMIC_COLLECTIONS[col].orderField). A deliberately narrow sibling
      // to the full content POST above: it touches ONLY the order field in
      // each entry's frontmatter, never `body` — the sidebar only has each
      // entry's order value (from /api/search), not its full body, so
      // reusing the full save endpoint would silently wipe every reordered
      // entry's content back to empty.
      const reorderMatch = path_.match(/^\/api\/reorder\/([^/]+)$/);
      if (reorderMatch && req.method === 'POST') {
        const [, collection] = reorderMatch;
        const dyn = DYNAMIC[collection];
        if (!dyn || !dyn.orderField) { jsonResp(res, 400, { error: 'This collection cannot be reordered.' }); return; }
        const { order } = await parseJsonBody(req);
        if (!Array.isArray(order)) { jsonResp(res, 400, { error: 'Invalid order payload.' }); return; }

        // Read every entry before writing any (see the reorder endpoint above).
        const pending = [];
        for (const entry of order) {
          const slug  = entry?.slug;
          const value = entry?.value;
          if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(slug) || !Number.isFinite(value)) continue;
          const fp = contentFile(collection, slug);
          if (!fs.existsSync(fp)) continue;
          pending.push({ slug, value, fp, parsed: matter(fs.readFileSync(fp, 'utf-8')) });
        }
        const updated = [];
        for (const { slug, value, fp, parsed: { data, content: body } } of pending) {
          data[dyn.orderField] = value;
          fs.writeFileSync(fp, matter.stringify(body, data), 'utf-8');
          updated.push(slug);
        }
        jsonResp(res, 200, { ok: true, updated });
        return;
      }

      if (path_ === '/api/upload/image' && req.method === 'POST') {
        try { jsonResp(res, 200, await handleImageUpload(req)); }
        catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      const pageImageUploadMatch = path_.match(/^\/api\/upload\/page-image\/([^/]+)\/(.+)$/);
      if (pageImageUploadMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, requestedSlug] = pageImageUploadMatch;
        if (!resolveFields(collection, requestedSlug === 'new' ? '_new' : requestedSlug)) { jsonResp(res, 404, { error: 'Page not found.' }); return; }
        try { jsonResp(res, 200, await handlePageImageUpload(req, collection, requestedSlug)); }
        catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      const pageImagesMatch = path_.match(/^\/api\/page-images\/([^/]+)\/(.+)$/);
      if (pageImagesMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, requestedSlug] = pageImagesMatch;
        if (!resolveFields(collection, requestedSlug === 'new' ? '_new' : requestedSlug)) { jsonResp(res, 404, { error: 'Page not found.' }); return; }
        try {
          const { data } = await parseJsonBody(req);
          jsonResp(res, 200, { files: listPageImages(collection, requestedSlug, data || {}) });
        } catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      if (path_ === '/api/upload/pdf' && req.method === 'POST') {
        try { jsonResp(res, 200, await handlePdfUpload(req)); }
        catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      const chatGptImportMatch = path_.match(/^\/api\/import\/chatgpt\/([^/]+)\/(.+)$/);
      if (chatGptImportMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, requestedSlug] = chatGptImportMatch;
        const fieldTemplate = resolveFields(collection, requestedSlug === 'new' ? '_new' : requestedSlug);
        if (!fieldTemplate) { jsonResp(res, 404, { error: 'Page not found.' }); return; }
        const { html, data, previousBody } = await parseJsonBody(req);
        let targetSlug;
        try { targetSlug = richHtmlTargetSlug(collection, requestedSlug, data); }
        catch (e) { jsonResp(res, 400, { error: e.message }); return; }
        if (!/^[a-z0-9][a-z0-9._-]*$/i.test(targetSlug)) { jsonResp(res, 400, { error: 'Invalid page name.' }); return; }
        const outputDir = path.join(CONTENT_ASSETS, collection, targetSlug);
        if (!isInside(CONTENT_ASSETS, outputDir)) { jsonResp(res, 400, { error: 'Invalid asset location.' }); return; }
        let recoveryRecord;
        let importApplied = false;
        try {
          let bodyBeforeImport = typeof previousBody === 'string' ? previousBody : '';
          const existingContent = contentFile(collection, targetSlug);
          if (typeof previousBody !== 'string' && fs.existsSync(existingContent)) bodyBeforeImport = matter(fs.readFileSync(existingContent, 'utf8')).content;
          recoveryRecord = await beginChatGptRecovery({
            collection,
            slug: targetSlug,
            source: String(html || ''),
            previousBody: bodyBeforeImport,
            outputDir,
          });
          const result = await sortChatGptHtml({
            source: String(html || ''),
            outputDir,
            publicBase: `/content-assets/${collection}/${targetSlug}`,
            publicDir: path.join(ROOT, 'public'),
            siteUrl: config.siteUrl || '',
            stagingDir: CHATGPT_IMPORT_STAGING,
          });
          importApplied = true;
          const recovery = await finishChatGptRecovery(recoveryRecord);
          jsonResp(res, 200, { ...result, targetSlug, recovery });
        } catch (e) {
          if (recoveryRecord && importApplied) {
            await replaceDirectoryFromSnapshot(outputDir, path.join(recoveryRecord.recordDir, 'previous-assets'), recoveryRecord.metadata.hadAssets).catch(rollbackError => {
              console.error(`Could not roll back failed ChatGPT import recovery setup: ${rollbackError.message}`);
            });
          }
          if (recoveryRecord) await failChatGptRecovery(recoveryRecord, e);
          jsonResp(res, 400, { error: e.message });
        }
        return;
      }

      const chatGptRecoveryMatch = path_.match(/^\/api\/import\/chatgpt-recovery\/([^/]+)\/(.+)$/);
      if (chatGptRecoveryMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, slug] = chatGptRecoveryMatch;
        if (!resolveFields(collection, slug) && !DYNAMIC[collection]) { jsonResp(res, 404, { error: 'Page not found.' }); return; }
        try { jsonResp(res, 200, { recovery: await recoverySummary(collection, slug) }); }
        catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      const chatGptOriginalMatch = path_.match(/^\/api\/import\/chatgpt-original\/([^/]+)\/(.+)$/);
      if (chatGptOriginalMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, slug] = chatGptOriginalMatch;
        try {
          const { id } = await parseJsonBody(req);
          const compressed = await fsp.readFile(path.join(recoveryRecordDir(collection, slug, id), 'original.html.gz'));
          jsonResp(res, 200, { source: gunzipSync(compressed).toString('utf8') });
        } catch (e) { jsonResp(res, 400, { error: e.code === 'ENOENT' ? 'That original paste is no longer available.' : e.message }); }
        return;
      }

      const chatGptUndoMatch = path_.match(/^\/api\/import\/chatgpt-undo\/([^/]+)\/(.+)$/);
      if (chatGptUndoMatch && req.method === 'POST') {
        if (!config.richHtmlImport) { jsonResp(res, 404, { error: 'Rich HTML importing is not enabled for this site.' }); return; }
        const [, collection, slug] = chatGptUndoMatch;
        try {
          const { id } = await parseJsonBody(req);
          jsonResp(res, 200, await undoChatGptRecovery(collection, slug, id));
        } catch (e) { jsonResp(res, 400, { error: e.message }); }
        return;
      }

      // Every image already in uploads/, newest first — powers the "choose an
      // existing photo" picker so editors can reuse a photo that only exists
      // in the CMS without re-uploading it from their device.
      if (path_ === '/api/uploads' && req.method === 'GET') {
        const files = fs.readdirSync(UPLOADS)
          .filter(n => /\.(webp|jpe?g|png|gif|avif)$/i.test(n))
          .map(n => ({ n, m: fs.statSync(path.join(UPLOADS, n)).mtimeMs }))
          .sort((a, b) => b.m - a.m)
          .map(({ n }) => ({
            name:    n,
            path:    '../../assets/uploads/' + n,
            preview: '/api/preview?p=' + encodeURIComponent('src/assets/uploads/' + n),
          }));
        jsonResp(res, 200, { files });
        return;
      }

      if (path_ === '/api/preview' && req.method === 'GET') {
        const p = url.searchParams.get('p') || '';
        const abs = path.resolve(ROOT, p);
        // Previews cover both CMS-uploaded images (src/assets/uploads) and
        // legacy images already in the repo when it was migrated to the CMS
        // (src/assets/images, etc.) — buildPreviews() resolves image fields
        // to wherever the content file's frontmatter actually points, which
        // for pre-CMS content is anywhere under src/assets, not just uploads.
        if ((!isInside(ASSETS, abs) && !isInside(DOCS, abs) && !isInside(CONTENT_ASSETS, abs)) || !isInside(ROOT, abs)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        if (!fs.existsSync(abs)) { res.writeHead(404); res.end('Not found'); return; }
        const ext  = path.extname(abs).toLowerCase();
        const mime = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
        fs.createReadStream(abs).pipe(res);
        return;
      }

      if (path_ === '/api/git/push' && req.method === 'POST') {
        const { message } = await parseJsonBody(req);
        const msg = String(message || 'Content update').replace(/[\r\n]+/g, ' ').slice(0, 200);
        let gitOk     = false;
        let gitOutput = '';
        let pushedCommit = null;
        try {
          // Sweep out uploads nothing references any more (git add below
          // stages the deletions), then commit local changes first so the
          // pull below merges two real commits instead of choking on
          // uncommitted edits.
          pruneOrphanUploads();
          const publishPaths = ['src/content', 'src/assets/uploads', 'public/documents'];
          if (config.richHtmlImport) publishPaths.push('public/content-assets');
          if (MEDIA_ENABLED) {
            // An upload and its AVIF set go together: prune the sets of
            // uploads just removed, and publish the sets with the content.
            await pruneMedia(ROOT);
            if (fs.existsSync(path.join(ROOT, 'public', 'media'))) publishPaths.push('public/media');
          }
          git(['add', ...publishPaths]);
          try { git(['diff', '--cached', '--quiet']); }
          catch (_) { git(['commit', '-m', msg]); }

          // Pull in anything another editor published since this copy was
          // last opened. Two editors is the NORMAL case, not an edge case.
          // Most of the time this merges cleanly (different pages changed);
          // only a real same-file conflict needs a human.
          try {
            // A content editor's just-saved page is authoritative when the
            // same page changed remotely. Git still merges every unrelated
            // remote update, while -X ours removes command-line conflict
            // resolution from the editor's publishing workflow.
            git(['pull', '--no-rebase', '--no-edit', '-X', 'ours']);
          } catch (pullErr) {
            try { git(['merge', '--abort']); } catch (_) {}
            throw Object.assign(
              new Error(`Someone else published changes just before you that overlap with your edit. Please contact ${developerName} so both changes can be combined, then try Publish again.`),
              { friendly: true }
            );
          }

          const out = git(['push']);
          gitOk     = true;
          gitOutput = out || 'Changes pushed successfully.';
          try { pushedCommit = git(['rev-parse', 'HEAD']).trim(); } catch (_) {}
        } catch (e) {
          gitOutput = e.friendly ? e.message : ((e.stdout || '') + (e.stderr || '') || e.message || `Something went wrong publishing your changes. Please try again or contact ${developerName} (${developerEmail}).`);
        }

        // Publishing = pushing the content repo. Netlify watches this repo,
        // so the push itself triggers the rebuild — no build hook, no
        // client-side secrets, no separate "push worked but hook failed"
        // state.
        jsonResp(res, 200, { ok: gitOk, output: gitOutput, commit: pushedCommit });
        return;
      }

      // "Got it" on the start screen's What's new card: these notes stay
      // dismissed on this computer until a newer version brings new ones.
      if (path_ === '/api/whats-new/seen' && req.method === 'POST') {
        try {
          fs.mkdirSync(path.dirname(WHATS_NEW_SEEN), { recursive: true });
          fs.writeFileSync(WHATS_NEW_SEEN, ENGINE_VERSION + '\n');
          jsonResp(res, 200, { ok: true });
        } catch (e) { jsonResp(res, 500, { error: 'Could not save that: ' + e.message }); }
        return;
      }

      // Is the commit just published live yet? The site's build writes
      // <siteUrl>/version.json with the content commit it was built from;
      // fetched here (server side: no CORS, no token, nothing stored) so the
      // UI can poll it. A later commit counts too (someone published again
      // straight after). supported:false when there's no siteUrl or the site
      // doesn't publish a version file - the UI then falls back to the
      // deploy-workflow link.
      if (path_ === '/api/deploy-status' && req.method === 'GET') {
        const commit = new URL(req.url, 'http://localhost').searchParams.get('commit') || '';
        if (!config.siteUrl || !/^[0-9a-f]{7,40}$/i.test(commit)) { jsonResp(res, 200, { supported: false }); return; }
        let liveCommit = null;
        try {
          const r = await fetch(new URL('/version.json?t=' + Date.now(), config.siteUrl), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
          if (r.ok) liveCommit = (await r.json())?.commit || null;
        } catch (_) { /* offline or not deployed yet: report not live */ }
        // Not live yet: what the deploy workflow says about this publish.
        //   building / failed / deployed - its build is this commit (or a
        //     later one that includes it); cold = no image cache, so a
        //     long build is expected
        //   waiting - the latest build is for an earlier commit: this
        //     publish is queued behind it or hasn't started yet
        // Only included when the site's workflow writes the branch.
        const withBuild = async body => {
          const s = await readBuildStatus();
          if (s) {
            body.build = await sameOrLater(commit, s.commit)
              ? { state: s.state, cold: s.cold, step: s.step, startedAt: s.startedAt }
              : { state: 'waiting', behind: s.state === 'building' };
          }
          jsonResp(res, 200, body);
        };
        if (liveCommit === null || !/^[0-9a-f]{7,40}$/i.test(String(liveCommit))) { await withBuild({ supported: liveCommit !== null, live: false }); return; }
        // A different commit is live: the previous version (still
        // deploying), or a newer publish from someone else that includes
        // this one.
        const live = await sameOrLater(commit, String(liveCommit));
        if (live) { jsonResp(res, 200, { supported: true, live: true }); return; }
        await withBuild({ supported: true, live: false });
        return;
      }

      // The brand the editor's colour and tone choices come from (V3
      // elements). The deployed site publishes it at
      // <siteUrl>/_ascend/brand.json (site-admin/astro), with the engine
      // version that built it, so a pin mismatch between this admin and the
      // live build is visible. Before the first deploy, or offline,
      // config.brand stands in. A good fetch is kept for the session.
      if (path_ === '/api/brand' && req.method === 'GET') {
        if (!brandCache && config.siteUrl) {
          try {
            const r = await fetch(new URL('/_ascend/brand.json', config.siteUrl), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
            const data = r.ok ? await r.json() : null;
            if (isBrandJson(data)) brandCache = { brand: data, source: 'site' };
          } catch (_) { /* offline or not deployed yet */ }
        }
        let result = brandCache;
        if (!result && config.brand) {
          try { result = { brand: brandJson(defineBrand(config.brand)), source: 'config' }; }
          catch (e) { jsonResp(res, 200, { brand: null, source: null, error: e.message, engine: { admin: ENGINE_VERSION, site: null } }); return; }
        }
        const site = result?.source === 'site' ? result.brand.engine || null : null;
        jsonResp(res, 200, {
          brand: result?.brand || null,
          source: result?.source || null,
          engine: { admin: ENGINE_VERSION, site, matches: site ? site === ENGINE_VERSION : null },
        });
        return;
      }

      res.writeHead(404); res.end('Not found');

    } catch (e) {
      console.error(e);
      jsonResp(res, 500, { error: e.message });
    }
  });

  // Bind to localhost only — this tool has no auth; it must never be
  // reachable from the network.
  server.listen(PORT, '127.0.0.1', () => {
    console.log('\n  ' + siteTitle + ' Content Admin');
    console.log('  ->  http://localhost:' + PORT);
    console.log('  ->  Make changes -> Save Draft -> Publish Changes -> site rebuilds automatically\n');
    // The same notes as the start screen's card, until they're dismissed
    // there. The browser usually covers this window, so the card is the
    // one people read.
    try {
      const notes = whatsNew();
      if (notes.length) console.log("  What's new:\n" + notes.map(n => '   - ' + n.text).join('\n') + '\n');
    } catch (_) { /* never block startup over release notes */ }

    ensureGitIdentity();

    // Best-effort: start from the latest content another editor may have
    // published, so this session isn't already stale before anyone types.
    if (config.pullOnStart !== false) {
      try { git(['pull', '--no-rebase', '--no-edit', '-X', 'ours']); }
      catch (_) { /* non-fatal — the pull-before-push in /api/git/push still protects publishing */ }
    }

    backfillStableIds();
  });

  return server;
}
