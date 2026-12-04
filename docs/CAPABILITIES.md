# Capability matrix

The live version of this table is in the app under **Status → Capabilities**, computed from the server's `/api/status`
and the browser's actual APIs. This is the static reference.

| Capability | Without configuration | With configuration | Notes |
|---|---|---|---|
| Conversation | Demo brain — commands, skills, memory only; says it is not an LLM | Any OpenAI-compatible endpoint or Anthropic | Quality depends on the model |
| Streaming | No (demo answers in one piece) | Yes for OpenAI-compatible & Anthropic | Head metadata first, then text, then trailing metadata |
| Research | Unavailable (stated in reply) | Wikipedia (free) / SearXNG / Tavily | Sources shown with retrieval time; untrusted data |
| Memory | IndexedDB in this browser | — | Consent-based; off switch; delete removes records |
| Skill learning | Yes (procedural generator) | LLM can also author keyframes/compositions/expressions | Always validated; new skills need approval |
| Voice input | Browser-dependent (Chrome/Edge) | — | Optional review before sending |
| Voice output | Browser/OS voices | — | Approximate mouth shapes |
| Desktop notifications | Optional, permission-gated | — | Only when the tab is hidden; content-free |
| Model training | **Not available** | **Not available** | By design |
| Model routing | One provider (`LLM_PROVIDER`) | Per-task first choice (`LLM_ROUTE_CHAT/VISION/TASKS`) + cross-provider fallbacks (`LLM_FALLBACK_PROVIDERS`) | Status → `/api/status` `routing` lists each task's chain; no fallback after text was shown |
| Image / screenshot understanding | Unavailable (demo brain cannot see) | Any vision-capable model (Gemini) | Attach button or paste (Ctrl+V) in the text box; scaled to ≤1600 px JPEG; sent once, never stored |
| Studios (`/studios`) | Overview only (studios need an AI model) | Documents, Research, Education, Developer, Data, Creative | See below |

## Studios (`/studios`)

| Studio | What works | Limits |
|---|---|---|
| Documents | Read PDF, .docx, .xlsx, .pptx, CSV, text (≤10 MB, in memory, never stored); summarise, extract data to Excel, make slides; convert between formats without AI; write new Word / Excel / PowerPoint / PDF files | Scanned PDFs have no text (attach a page as an image instead); legacy .doc/.xls/.ppt refused; PDF output uses standard fonts, so non-Latin scripts (e.g. Hindi) become "?" — use Word for those |
| Research | Multi-query search, claims checked across sources, cited report (citations to non-existent sources are removed), PDF / Word export | Wikipedia only unless `RESEARCH_PROVIDER=tavily` or `searxng` |
| Education | MCQs, practice tests, question papers, flashcards from a topic or uploaded notes; difficulty and class level; answers hidden until checked; paper and answer key as separate files | Questions are AI-written — a teacher should review papers before use |
| Board question paper (Education) | Full exam paper from a blueprint (CBSE-style, BSEB-style, unit test, or your own sections / marks / OR choices) in English, Hindi or Hindi + English; separate answer key; PDF and Word | Presets are starting templates, not official schemes — check the latest sample paper; AI-written questions must be reviewed before printing; one paper ≤ 80 questions |
| Developer | Review (bugs/security first), explain, debug; starter projects as .zip | Code is read, never run; no GitHub connection yet |
| Data | Exact statistics computed in code (types, missing values, mean/median/quartiles/std, outliers, trends, correlations), charts, plain-language explanation that may only use those numbers, PDF/Word/Excel report | First sheet/table selection is manual; ≤5000 rows read per sheet |
| Creative | Image generation (with `IMAGE_MODEL`), writing and design concepts | Image generation unverified without a key in CI |

