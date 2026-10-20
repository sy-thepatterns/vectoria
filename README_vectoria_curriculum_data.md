# Vectoria curriculum data collection

This is a Singapore-only, source-backed mathematics curriculum collection. It is descriptive rather than hypothesis-driven: topic records retain official syllabus/module wording, while stated maturity is recorded only when an institution explicitly states a prerequisite, equivalence or assumed knowledge.

## Current coverage

- MOE secondary: G1 Mathematics; G2 and G3 Mathematics; G2 and G3 Additional Mathematics.
- MOE A-Level: H1 Mathematics; H2 Mathematics; H2 Further Mathematics; H3 Mathematics.
- The seven current MOE mathematics PDFs are listed in `moe_syllabus_registry.csv`.
- The MOE topic table contains numbered topic/subtopic headings extracted from all seven PDFs, with the official PDF URL and PDF-text line locator.
- Polytechnic evidence currently covers current official pages for NYP, NP, RP, SP and TP. It records topic/module wording published on those pages; it does not infer topics when a public page does not state them.

The “available years” field is not estimated. The notebook records the syllabus edition/year explicitly stated by the live MOE index/PDF. Historical editions are not treated as current unless discoverable from an official source.

## What is included

- `vectoria_curriculum_scrape.ipynb` — source registry, direct HTML/PDF retrieval, MOE linked-syllabus discovery, topic evidence extraction, source-backed prerequisite records, coverage checks and descriptive Plotly analysis.
- `data/` — generated CSV outputs after running the notebook.
- `moe_syllabus_registry.csv` — exact current MOE PDF records, index URL, edition/year and retrieval date.
- `moe_topic_records.csv` — numbered topic/subtopic records extracted from all seven current MOE mathematics PDFs.
- `polytechnic_topic_records.csv` — current official Polytechnic module/topic records with evidence text.
- `topic_evidence.csv` — combined MOE and Polytechnic evidence table.
- `source_registry.csv` — current official URLs used for the collection; stale URLs were removed.
- `stated_maturity.csv` — explicit prerequisite/expectation statements only; no inferred difficulty bands.
- `topic_evidence_seed.csv` — earlier seed file retained for provenance; use `topic_evidence.csv` for current evidence.

## Source policy

The core registry uses official MOE, polytechnic and university pages/documents. Search results were used to discover candidate URLs during research, but the notebook fetches the URLs directly. Every extracted record retains its source URL and an evidence locator or evidence statement.

The MOE pages use a Next.js-rendered payload. The notebook therefore keeps the exact current PDF URLs in `moe_syllabus_registry.csv` rather than depending only on client-rendered link discovery.

## Interpretation policy

The dataset distinguishes:

- `topic_raw`: a phrase found in source text;
- `evidence`: the surrounding source text;
- `stated_maturity`: an explicit prerequisite or equivalence stated by an institution;
- `analyst_maturity_band`: deliberately empty until a documented coding rubric is agreed.

Topic mention counts are descriptive and must not be interpreted as syllabus weighting, difficulty, student ability or evidence of misconceptions.

No “easy/medium/hard” or qualification-equivalence band is inferred from topic overlap. A missing topic on a page is not evidence that the topic is absent from an institution’s curriculum.

## Run

```bash
python -m pip install pandas pdfplumber plotly jupyter
jupyter notebook vectoria_curriculum_scrape.ipynb
```

The notebook writes fetch logs even when a source fails, so incomplete coverage is visible rather than silently dropped.
