# scripts/update_tracker_html.py
import re
import json

TRACKER_PATH = r"c:\Users\dhruv\Documents\Dhruv-Second-Brain\04 Resources\Tech & Code\gate_2027_ece_tracker.html"

# Read original file
with open(TRACKER_PATH, "r", encoding="utf-8") as f:
    html = f.read()

# 1. Update tab label
html = html.replace(
    '<button type="button" class="nav-tab" role="tab" id="tab-syllabus" aria-selected="false" aria-controls="view-syllabus" tabindex="-1">Syllabus &amp; Weightage (11)</button>',
    '<button type="button" class="nav-tab" role="tab" id="tab-syllabus" aria-selected="false" aria-controls="view-syllabus" tabindex="-1">Syllabus &amp; PYQs (59 Topics · 2,264 PYQs)</button>'
)

# 2. Update view-syllabus section
old_syllabus_section = '''      <!-- VIEW 2: SYLLABUS & WEIGHTAGE -->
      <section id="view-syllabus" class="view-section" role="tabpanel" aria-labelledby="tab-syllabus" hidden>
        <div class="toolbar" style="margin-top: var(--space-4); margin-bottom: var(--space-4);">
          <div class="field" style="max-width: 320px;">
            <label for="syllabus-sort-select">Sort Syllabus Modules</label>
            <select id="syllabus-sort-select" class="select">
              <option value="default">Default Tier Sequence (Tier 1 to 4)</option>
              <option value="w25-desc">Highest 2025 GATE Weightage (Marks)</option>
              <option value="lecs-asc">Lowest Lecture Progress (Needs Attention)</option>
              <option value="lecs-desc">Highest Lecture Progress</option>
              <option value="conf-asc">Lowest Confidence (1 to 5)</option>
              <option value="formula-pending">Formula Sheet Pending First</option>
            </select>
          </div>
          <div class="toolbar-right">
            <span style="font-size:0.85rem; color:var(--text-secondary); font-family:var(--font-mono);" id="syllabus-stats-summary">11 Subjects &middot; Loading stats...</span>
          </div>
        </div>

        <div class="table-wrap" id="syllabus-table-container"></div>
      </section>'''

new_syllabus_section = '''      <!-- VIEW 2: SYLLABUS & PYQs -->
      <section id="view-syllabus" class="view-section" role="tabpanel" aria-labelledby="tab-syllabus" hidden>
        <!-- Sub-view navigation bar -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--space-3); margin-top:var(--space-4); margin-bottom:var(--space-3); padding-bottom:var(--space-3); border-bottom:1px solid var(--border-subtle);">
          <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="toggle-pyq-table-view" aria-pressed="true" style="font-weight:600;">59 Topics PYQ Tracker (2,264 PYQs)</button>
            <button type="button" class="btn btn-sm" id="toggle-syllabus-overview-view" aria-pressed="false">11 Subjects Weightage &amp; Progress</button>
          </div>
          <div style="display:flex; gap:var(--space-2); align-items:center;">
            <button type="button" class="btn btn-sm" id="export-pyqs-csv-direct-btn">Export PYQs (CSV)</button>
          </div>
        </div>

        <!-- SUBVIEW A: 59 TOPICS PYQ TRACKER (PRIMARY) -->
        <div id="pyq-tracker-subview">
          <div class="table-telemetry-bar" id="pyq-telemetry-bar" aria-live="polite" style="margin-bottom:var(--space-4);"></div>
          
          <div class="toolbar" style="margin-bottom:var(--space-4); display:flex; flex-wrap:wrap; gap:var(--space-3); align-items:flex-end;">
            <div class="field" style="min-width:200px; max-width:280px; flex:1;">
              <label for="pyq-search-input">Search Topics &amp; Subjects</label>
              <input type="search" id="pyq-search-input" class="input" placeholder="Search topic or subject...">
            </div>
            <div class="field" style="min-width:140px; max-width:180px;">
              <label for="pyq-tier-filter">Tier</label>
              <select id="pyq-tier-filter" class="select">
                <option value="ALL">All Tiers</option>
                <option value="Tier 1">Tier 1: Core Foundation</option>
                <option value="Tier 2">Tier 2: High Yield Core</option>
                <option value="Tier 3">Tier 3: Hardware Core</option>
                <option value="Tier 4">Tier 4: Advanced</option>
              </select>
            </div>
            <div class="field" style="min-width:160px; max-width:220px;">
              <label for="pyq-subject-filter">Subject</label>
              <select id="pyq-subject-filter" class="select">
                <option value="ALL">All Subjects</option>
              </select>
            </div>
            <div class="field" style="min-width:130px; max-width:160px;">
              <label for="pyq-status-filter">Status</label>
              <select id="pyq-status-filter" class="select">
                <option value="ALL">All Statuses</option>
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div class="toolbar-right" style="align-self:flex-end;">
              <span id="pyq-filter-count" style="font-size:0.85rem; color:var(--text-secondary); font-family:var(--font-mono);"></span>
            </div>
          </div>

          <div class="table-wrap" id="pyq-table-container"></div>
        </div>

        <!-- SUBVIEW B: 11 SUBJECTS WEIGHTAGE & PROGRESS -->
        <div id="syllabus-overview-subview" hidden>
          <div class="toolbar" style="margin-top: var(--space-4); margin-bottom: var(--space-4);">
            <div class="field" style="max-width: 320px;">
              <label for="syllabus-sort-select">Sort Syllabus Modules</label>
              <select id="syllabus-sort-select" class="select">
                <option value="default">Default Tier Sequence (Tier 1 to 4)</option>
                <option value="w25-desc">Highest 2025 GATE Weightage (Marks)</option>
                <option value="lecs-asc">Lowest Lecture Progress (Needs Attention)</option>
                <option value="lecs-desc">Highest Lecture Progress</option>
                <option value="conf-asc">Lowest Confidence (1 to 5)</option>
                <option value="formula-pending">Formula Sheet Pending First</option>
              </select>
            </div>
            <div class="toolbar-right">
              <span style="font-size:0.85rem; color:var(--text-secondary); font-family:var(--font-mono);" id="syllabus-stats-summary">11 Subjects &middot; Loading stats...</span>
            </div>
          </div>

          <div class="table-wrap" id="syllabus-table-container"></div>
        </div>
      </section>'''

if old_syllabus_section in html:
    html = html.replace(old_syllabus_section, new_syllabus_section)
    print("Replaced syllabus section successfully")
else:
    print("WARNING: Could not find exact old_syllabus_section")

# 3. Add Made Easy account & tips card in view-tests
old_test_header = '''        <div class="panel" style="margin-top: var(--space-6);">
          <div class="panel-header">
            <div>
              <h2 class="panel-title" id="test-series-title">Test Series Readiness Progress</h2>'''

new_test_header = '''        <!-- MADE EASY ACCOUNT & EXECUTION TIPS CARD -->
        <div class="panel" id="made-easy-account-card" style="margin-top:var(--space-4); margin-bottom:var(--space-4); border-left:4px solid var(--accent); background:var(--bg-surface); padding:var(--space-4); border-radius:var(--radius-md);">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:var(--space-3);">
            <div>
              <div style="display:flex; align-items:center; gap:var(--space-2);">
                <span class="status-tag status-done">Primary Series</span>
                <h3 style="margin:0; font-family:var(--font-sans); font-size:1.05rem; font-weight:700;">EC - GATE 2027 Online Test Series (MADE EASY)</h3>
              </div>
              <div style="margin-top:var(--space-1); font-size:0.85rem; color:var(--text-secondary); font-family:var(--font-mono);">
                Account: <strong>Dhruv Rai</strong> (<a href="mailto:raidhruv991122@gmail.com" style="color:var(--text-secondary);">raidhruv991122@gmail.com</a>) &middot; <strong>49 Total Tests</strong> (45 Active, 4 Upcoming)
              </div>
            </div>
            <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
              <span class="badge" style="background:var(--bg-recessed); border:1px solid var(--border-subtle); padding:4px 8px; border-radius:4px; font-size:0.75rem; font-family:var(--font-mono);">1 Demo (180m, 65Q)</span>
              <span class="badge" style="background:var(--bg-recessed); border:1px solid var(--border-subtle); padding:4px 8px; border-radius:4px; font-size:0.75rem; font-family:var(--font-mono);">24 Topicwise (45m, 17Q)</span>
              <span class="badge" style="background:var(--bg-recessed); border:1px solid var(--border-subtle); padding:4px 8px; border-radius:4px; font-size:0.75rem; font-family:var(--font-mono);">12 Subjectwise (90m, 33Q)</span>
              <span class="badge" style="background:var(--bg-recessed); border:1px solid var(--border-subtle); padding:4px 8px; border-radius:4px; font-size:0.75rem; font-family:var(--font-mono);">8 Full Syllabus (180m, 65Q)</span>
              <span class="badge" style="background:var(--bg-recessed); border:1px solid var(--border-subtle); padding:4px 8px; border-radius:4px; font-size:0.75rem; font-family:var(--font-mono); color:var(--status-prog-fg);">4 Mocks (Starts Jan 15)</span>
            </div>
          </div>
          <div style="margin-top:var(--space-3); padding-top:var(--space-3); border-top:1px solid var(--border-subtle); display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:var(--space-3); font-size:0.83rem;">
            <div style="background:var(--bg-canvas); padding:var(--space-2) var(--space-3); border-radius:var(--radius-sm); border-left:3px solid var(--border-control);">
              <strong style="color:var(--text-primary);">Weekly Rhythm (Phase 1):</strong>
              <span style="color:var(--text-secondary); display:block; margin-top:2px;">Take Topicwise tests Mon–Thu alongside revision, and save the 90-minute Subjectwise tests for Fri–Sun.</span>
            </div>
            <div style="background:var(--bg-canvas); padding:var(--space-2) var(--space-3); border-radius:var(--radius-sm); border-left:3px solid var(--accent);">
              <strong style="color:var(--text-primary);">Analysis Rule:</strong>
              <span style="color:var(--text-secondary); display:block; margin-top:2px;">Spend at least half the test duration reviewing unattempted and wrong questions—classify each miss as conceptual gap, calculation slip, or misread trap.</span>
            </div>
          </div>
        </div>

        <div class="panel" style="margin-top: var(--space-6);">
          <div class="panel-header">
            <div>
              <h2 class="panel-title" id="test-series-title">Test Series Readiness Progress</h2>'''

if old_test_header in html:
    html = html.replace(old_test_header, new_test_header)
    print("Replaced test header successfully")
else:
    print("WARNING: Could not find exact old_test_header")

# 4. Add Export PYQs button to Export Modal
old_export_btns = '''        <button type="button" class="btn" id="export-sprint-csv-btn" style="justify-content: flex-start;">
          <strong>Export Sprint Schedule (CSV)</strong> : 40-Day topics &amp; lectures
        </button>'''

new_export_btns = '''        <button type="button" class="btn" id="export-pyqs-csv-btn" style="justify-content: flex-start;">
          <strong>Export 59-Topic PYQ Tracker (CSV)</strong> : 2,264 PYQs with accuracy &amp; progress
        </button>
        <button type="button" class="btn" id="export-sprint-csv-btn" style="justify-content: flex-start;">
          <strong>Export Sprint Schedule (CSV)</strong> : 40-Day topics &amp; lectures
        </button>'''

if old_export_btns in html:
    html = html.replace(old_export_btns, new_export_btns)
    print("Replaced export buttons successfully")
else:
    print("WARNING: Could not find exact old_export_btns")

with open(TRACKER_PATH, "w", encoding="utf-8") as f:
    f.write(html)

print("Updated HTML structure.")
