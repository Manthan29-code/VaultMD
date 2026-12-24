<p align="center">
  <img src="assets/logo-animated.svg" alt="VaultMD Logo" width="140" />
</p>

# VaultMD

An **offline-first, local-first Markdown vault and knowledge manager** for Android and iOS built with Expo SDK 58, React Native Paper (Material Design 3), SQLite (FTS5), and hardened offline WebViews.

Your `.md` files and embedded images live directly on your device (`vault_files/` and `vault_assets/`), indexed in a local SQLite database (`vault.db`) with zero cloud lock-in and zero network requests from note content.

---

## Features

### Vault & Organization
- **Folder Tree & Navigation Drawer:** Nested folders, Root Notes, All Notes, cycle-safe folder moving, and sibling name uniqueness.
- **Pinned Notes:** Horizontal pinned strip for one-tap access.
- **Trash & Recovery:** Soft delete (hides notes from search and backlinks), restore to original folder or Root, folder deletion sending subtree notes to Trash, and confirmed permanent deletion (`pending_deletes` crash-safe cleanup).
- **Startup Reconciliation:** Automatically recovers orphan `.md` files on disk, finishes interrupted deletes/renames, and flags missing-file records.

### Editing & Knowledge Graph
- **CodeMirror 6 Editor:** Syntax-highlighted Markdown editing, 500 ms debounced auto-save with live save status, and automatic flush on backgrounding or navigation exit.
- **Sticky Keyboard Toolbar:** `Heading`, `Bold`, `Italic`, `Code`, `Checklist`, `Table`, `Mermaid Block`, `Embed Image`, and `Link Note`.
- **Undo / Redo & Find / Replace:** Appbar Undo/Redo and a native Find & Replace bar (`Replace`, `Replace All`, match counter) powered by `@codemirror/search`.
- **Interactive Checklists:** Tap checkboxes directly in Preview to update the exact source line and save (blocked safely if another save is pending).
- **Wikilinks & Backlinks:** `[[Target]]`, `[[Target|Alias]]`, `note://<id>` links, live `[[` autocomplete, Backlinks panel, and **safe journaled renaming** that rewrites `[[Old]]` and `[[Old|alias]]` across linking notes while skipping code blocks.
- **YAML Frontmatter & Tags:** Parsed safely with `yaml` (invalid YAML never blocks saving), tag chips, and tag filtering in Vault Explorer and the Drawer.
- **Full-Text Search:** SQLite FTS5 search with `bm25` ranking and highlighted snippets.
- **Local Image Embedding & Cleanup:** Pick from photo library or capture via camera, resize/compress with `expo-image-manipulator`, store in `vault_assets/`, and clean unused images (preserving images referenced by trashed notes).

### Rich Rendering, Diagrams & Export
- **Extended Markdown:** Scrollable tables, footnotes (`markdown-it-footnote`), callouts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), and collapsible `<details>` blocks.
- **Code Highlighting & Copy:** `highlight.js` syntax highlighting, language badge, one-tap **Copy** button, and monospaced scrollable ASCII art.
- **Offline Math & Diagrams:**
  - Inline and block LaTeX math via **KaTeX** with `.woff2` fonts bundled offline as `data:` URIs.
  - Lazy-rendered **Mermaid** (flowchart, sequence, class, state, ER, Gantt, mindmap, pie), **Graphviz** (`@viz-js/viz` WASM), and sanitized **SVG** blocks with Expand buttons and error boxes.
- **Full-Screen Diagram Viewer:** Pinch-to-zoom up to 5x, 1-finger pan, double-tap reset, landscape orientation lock toggle, and **PNG / SVG export**.
- **Outline, Info & Copy:** H1–H3 Outline sheet scrolling both Editor and Preview, Note Info sheet (words, characters, headings, linked notes, ~200 WPM reading time), and Copy Whole Note (raw Markdown or plain text).
- **PDF Export:** Renders math and diagrams in a light print stylesheet with inline base64 images, generates a PDF via `expo-print`, and opens the system share sheet.

### Backup, Import, Export & Open With
- **Single-Note Export & Multi-File Import:** Import `.md`/`.txt` files into any folder and share individual notes as `.md`.
- **ZIP Backup & Restore (`jszip`):**
  - Export full vault or a single folder subtree with real folder paths, depth-accurate relative `.md` links and `_assets/` image paths, plus `manifest.json`.
  - Restore with path traversal (`..` / absolute path) rejection, 100 MB unpacked size cap, temp-unpack-then-commit safety, duplicate ID skip/copy handling, and manifest-less Markdown ZIP support.
- **Open With (`VIEW` & `SEND`):** Open `.md`/`.txt` files from other apps (`file://`, `content://`, or Share Sheet) in **Read Only (Quick View)** or **Import into Vault**.
- **Material Design 3 & Privacy:** Light, Dark, OLED Black (`#000000`), and Android 12+ dynamic color; `android.allowBackup: false`; strict WebView CSP with per-mount cryptographic nonces.

---

## Tech Stack & Why Each Was Used

| Area | Choice | Why |
| :--- | :--- | :--- |
| **Framework & Routing** | Expo SDK 58 + `expo-router` | File-based typed routes (`src/app/`), CNG (`app.config.ts`), and native intent interception (`+native-intent.tsx`). |
| **UI & Theme** | `react-native-paper` v5 + `@pchmn/expo-material3-theme` | Stable Material Design 3 components with Android 12+ dynamic color extraction, fallback palette, and OLED `#000000` mode. |
| **Database & Search** | `expo-sqlite` + `drizzle-orm` + FTS5 | Fast synchronous local SQLite in `Paths.document`, typed schema/migrations, transactions, and full-text search with `bm25` + snippets. |
| **File Storage** | `expo-file-system` (`File`, `Directory`, `Paths`) | `.md` files remain the source of truth with atomic `.tmp` writes and local `vault_assets/` binary storage. |
| **Editor** | CodeMirror 6 (`codemirror`, `@codemirror/*`) | Built-in undo/redo history, Markdown syntax highlighting, and `@codemirror/search` find/replace inside a dedicated offline WebView. |
| **Preview & Diagrams** | `markdown-it`, `katex`, `mermaid`, `@viz-js/viz`, `highlight.js`, `dompurify` | Full GFM, math, and diagram rendering 100% offline inside a CSP-locked WebView, bundled into single HTML strings with `esbuild`. |
| **Backup & Export** | `jszip`, `expo-print`, `expo-sharing`, `expo-clipboard` | Portable ZIP archives with `manifest.json`, printable light PDFs, and native share sheets. |

---

## Project Structure

```text
VaultMD/
├── app.config.ts              # Expo config, permissions, VIEW/SEND intent filters, plugins
├── eas.json                   # EAS Build profiles (development, preview, production)
├── drizzle.config.ts          # Drizzle Kit config for expo-sqlite
├── web/                       # Browser-targeted WebView sources
│   ├── editor/main.ts         # CodeMirror 6 bundle entry
│   ├── preview/main.ts        # markdown-it, KaTeX, Mermaid, Graphviz, hljs, DOMPurify entry
│   ├── diagram/main.ts        # Full-screen pan/zoom + PNG/SVG export entry
│   └── build.mjs              # esbuild script compiling offline HTML into src/generated/
└── src/
    ├── app/                   # Expo Router routes only (_layout, index, note/[id], search, trash, diagram, external, settings, +native-intent)
    ├── screens/               # Screen UI implementations
    ├── components/            # Reusable explorer/, editor/, preview/, and common/ components
    ├── services/              # Business logic (storage, reconcile, indexer, rename, assets, zip, pdf, intents)
    ├── repositories/          # All SQLite / Drizzle database access
    ├── db/                    # schema.ts, client.ts, and SQL migrations
    ├── markdown/              # Pure TS parsers (title, frontmatter, wikilinks, stats, zip-paths)
    ├── bridge/                # Typed WebView message protocol + per-mount CSP nonce injection
    ├── theme/                 # Light, Dark, OLED themes and spacing/radius tokens
    └── generated/             # Auto-generated offline HTML bundles (built by web/build.mjs)
```

Architecture rule: **screens call services → services call repositories → only repositories touch the database.**

---

## Important Commands

### Setup & Build WebView Bundles

```powershell
# Install JS & native dependencies
npm install

# Compile offline Editor, Preview (with KaTeX fonts), and Diagram HTML bundles into src/generated/
node web/build.mjs
```

### Run the App

```powershell
# Run in Expo Go (QR code in terminal; dynamic color falls back to built-in M3 palette)
npx expo start --go

# Run in Expo Go over tunnel (if phone and PC are on different networks)
npx expo start --go --tunnel

# Build & run a local Android development build (supports dynamic color, intents, full native APIs)
npx expo run:android

# Start dev server for an existing development build
npx expo start --dev-client
```

### Verification & Tooling

```powershell
# Check Expo config and SDK 58 dependency compatibility
npx expo-doctor

# TypeScript typecheck
npx tsc --noEmit

# ESLint check
npx expo lint

# Run unit and stress tests
npx jest
```

### Database & Cloud Builds (EAS)

```powershell
# Generate SQL migrations after editing src/db/schema.ts
npx drizzle-kit generate

# Build development or production APK/AAB with EAS
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile production --platform android
```
