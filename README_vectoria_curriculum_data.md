# Vectoria curriculum data collection

This first research artifact is a reproducible, Singapore-only scraper for mathematics curriculum and tertiary mathematics-module evidence.

## What is included

- `vectoria_curriculum_scrape.ipynb` — source registry, direct HTML/PDF retrieval, MOE linked-syllabus discovery, topic evidence extraction, source-backed prerequisite records, coverage checks and descriptive Plotly analysis.
- `data/` — generated CSV outputs after running the notebook.

## Source policy

The core registry uses official MOE, polytechnic and university pages/documents. Search results were used to discover candidate URLs during research, but the notebook fetches the URLs directly. Every extracted record retains its source URL and retrieval timestamp.

## Interpretation policy

The dataset distinguishes:

- `topic_raw`: a phrase found in source text;
- `evidence`: the surrounding source text;
- `stated_maturity`: an explicit prerequisite or equivalence stated by an institution;
- `analyst_maturity_band`: deliberately empty until a documented coding rubric is agreed.

Topic mention counts are descriptive and must not be interpreted as syllabus weighting, difficulty, student ability or evidence of misconceptions.

## Run

```bash
python -m pip install pandas pdfplumber plotly jupyter
jupyter notebook vectoria_curriculum_scrape.ipynb
```

The notebook writes fetch logs even when a source fails, so incomplete coverage is visible rather than silently dropped.
