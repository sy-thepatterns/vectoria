-- SQLite-compatible staging schema for teacher/community curriculum contributions.
-- Join to source registries on institution/module/year when clarification is needed.
CREATE TABLE IF NOT EXISTS source_clarification_queue (
    source_domain TEXT NOT NULL,
    sector TEXT NOT NULL,
    institution TEXT NOT NULL,
    source_reference TEXT NOT NULL,
    clarification_type TEXT NOT NULL,
    requested_contribution TEXT NOT NULL,
    priority TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_curriculum_contributions (
    contribution_id TEXT PRIMARY KEY,
    submitted_at TEXT NOT NULL,
    contributor_role TEXT NOT NULL,
    contributor_name TEXT,
    contributor_email TEXT,
    institution TEXT NOT NULL,
    sector TEXT NOT NULL,
    programme TEXT,
    module_code TEXT,
    module_title TEXT,
    academic_year TEXT,
    semester TEXT,
    syllabus_or_module_url TEXT,
    uploaded_document_url TEXT,
    document_sha256 TEXT,
    source_class TEXT NOT NULL DEFAULT 'community_submission',
    topic_list TEXT NOT NULL,
    stated_maturity TEXT,
    evidence_quote TEXT,
    verification_notes TEXT,
    clarification_status TEXT NOT NULL DEFAULT 'submitted',
    reviewer TEXT,
    reviewed_at TEXT,
    license_permission TEXT,
    consent_to_publish INTEGER NOT NULL DEFAULT 0,
    supersedes_contribution_id TEXT,
    FOREIGN KEY (supersedes_contribution_id) REFERENCES teacher_curriculum_contributions(contribution_id)
);
CREATE INDEX IF NOT EXISTS idx_teacher_contrib_lookup ON teacher_curriculum_contributions(institution, programme, module_code, academic_year);
CREATE INDEX IF NOT EXISTS idx_teacher_contrib_status ON teacher_curriculum_contributions(clarification_status, source_class);
CREATE VIEW IF NOT EXISTS v_source_clarification_join AS
SELECT q.*, t.contribution_id, t.module_code, t.module_title, t.academic_year,
       t.syllabus_or_module_url, t.clarification_status, t.reviewer, t.reviewed_at
FROM source_clarification_queue q
LEFT JOIN teacher_curriculum_contributions t
  ON t.institution = q.institution
 AND t.clarification_status IN ('submitted','needs_review','verified','published');
