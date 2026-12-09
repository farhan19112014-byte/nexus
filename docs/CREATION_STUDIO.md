# NEXUS Creation Studio

Open it at **/create**, from the **Create** button in the app, or just ask in the conversation. For example, "NEXUS, create a 15-slide presentation about artificial intelligence" opens the studio and starts the work there. Every maker accepts typed or spoken follow-up commands.

| Maker | What it makes | Files |
|---|---|---|
| Presentations | brief → outline you review → slides written in batches → edit or regenerate any slide | PowerPoint (native charts, tables, notes), PDF |
| Documents | reports, proposals, letters, project documents, meeting summaries, notes, resumes | Word, PDF (header, footer, page X of Y) |
| Spreadsheets | typed columns, formula columns, totals, highlights, charts, Summary sheet, analysis | Excel (live formulas, native charts), CSV |
| Designs | posters, banners, infographics, flowcharts, mind maps, process diagrams | PNG, SVG |
| Media | video script / storyboard / shot list from one scene plan; audio → transcript → summary | Word, PDF, PowerPoint (storyboard), Excel (shot list), TXT |
| My files | every creation: preview, open and edit, rename, download, rebuild from the original request, delete | — |

## How it is built

- **Shared models** (`shared/deck.ts`, `deckLayout.ts`, `docDraft.ts`, `sheetBook.ts`, `design.ts`, `media.ts`)
  - Every boundary is validated with zod.
  - Layout and formula code runs the same way in the browser and on the server, so the preview shows exactly what the file will contain.
- **AI tasks** (`server/creation.ts`)
  - User text and file text are fenced as data.
  - The model's JSON is validated, and the model is asked again once if it fails.
- **Files**
  - Built in memory on every download (`server/files/deckRender.ts`, `create.ts`, `sheetRender.ts`) and never stored.
  - Designs are SVG drawn on the device; PNG is rendered in the browser.
- **Saving:** creations are saved in this browser only (IndexedDB database `nexus-creations`).

## Numbers are never made up

- **Slides:** a chart with values that are not known is marked *needs data*, and export stays blocked until you enter the values.
- **Documents:** a missing fact becomes a `[placeholder]`, and every placeholder is listed before export.
- **Spreadsheets:** your data is kept exactly as given. The AI only changes structure, and the server rejects any number cell that is not in your words.
- **Designs:** the server rejects any figure that is not in the request or the details.
- **Media:** scene lengths must add up to the target. Summaries come from the transcript alone.

## Server routes

| Route | Purpose |
|---|---|
| `POST /api/create/deck/outline`, `/deck/slides`, `/deck/slide` | plan, write and rewrite slides |
| `POST /api/create/doc/plan`, `/doc/sections`, `/doc/section` | plan, write and rewrite document sections |
| `POST /api/create/sheet/design`, `/sheet/enhance` | design a workbook; change a sheet's structure |
| `POST /api/create/design`, `/design/rewrite` | write and rewrite design content |
| `POST /api/create/media/plan`, `/media/scene`, `/audio/summary` | video plans and audio summaries |
| `POST /api/create/transcribe` | full-length transcription (24 MB) through the configured speech-to-text |
| `POST /api/files/deck`, `/files/sheet`, `/files/create` | build PPTX/PDF, XLSX, and DOCX/PDF downloads |

## Setup

- **Required:** an AI model, configured as before (`LLM_PROVIDER` and that provider's key).
- **Optional:**
  - `IMAGE_MODEL` + `GEMINI_API_KEY` enable AI pictures for designs and storyboard frames.
  - `STT_PROVIDER` / `STT_MODEL` enable audio transcription.
- No new dependencies.

## Known limits

- **Media:** NEXUS plans videos and summarises audio; it does not generate video or audio.
- **Transcription:** recordings must be 24 MB or smaller.
- **Design fonts:** text in designs is measured with an average character width, so an unusual system font may fit slightly differently in the PNG.
- **Documents:**
  - In PDFs that contain non-Latin text (for example Hindi or ₹), the embedded Noto font is used and the serif option is ignored.
  - The page view is a reading preview; page breaks are decided when the file is built.
- **Storage:** creations live in one browser. Clearing site data removes them; download anything you need to keep.
