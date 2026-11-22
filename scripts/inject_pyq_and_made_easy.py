# scripts/inject_pyq_and_made_easy.py
import re
import json

TRACKER_PATH = r"c:\Users\dhruv\Documents\Dhruv-Second-Brain\04 Resources\Tech & Code\gate_2027_ece_tracker.html"

# Load the 60 topics from temp_topics.json
with open("temp_topics.json", "r", encoding="utf-8") as f:
    pyq_topics = json.load(f)

# Build Made Easy tests array
made_easy_tests = []
made_easy_tests.append({
    'id': 'ME-DEMO-01',
    'title': 'EC - DEMO TEST',
    'series': 'Made Easy',
    'priority': 'Primary',
    'category': 'Demo Test',
    'mins': 180,
    'qs': 65,
    'maxMarks': 100,
    'availability': 'Mar 23, 2026 – Feb 15, 2027',
    'state': 'Active',
    'status': 'Not Started',
    'date': '',
    'marks': None,
    'timeTaken': None,
    'silly': 0,
    'conceptual': 0,
    'action': ''
})

tw_titles = [
    'Network Test 1', 'Network Test 2',
    'Control Systems Test 1', 'Control Systems Test 2',
    'Electronic Devices Test 1', 'Electronic Devices Test 2',
    'Signal and Systems Test 1', 'Signal and Systems Test 2',
    'Engineering Mathematics Test 1', 'Engineering Mathematics Test 2',
    'General Aptitude Test 1', 'General Aptitude Test 2',
    'Analog Circuit Test 1', 'Analog Circuit Test 2', 'Analog Circuit Test 3',
    'COA Test 1',
    'Digital Circuits Test 1', 'Digital Circuits Test 2',
    'Communications Test 1', 'Communications Test 2', 'Communications Test 3',
    'Electromagnetics Test 1', 'Electromagnetics Test 2', 'Electromagnetics Test 3'
]

for idx, title in enumerate(tw_titles, 1):
    made_easy_tests.append({
        'id': f'ME-TW-{idx:02d}',
        'title': title,
        'series': 'Made Easy',
        'priority': 'Primary',
        'category': 'Topic-wise',
        'mins': 45,
        'qs': 17,
        'maxMarks': 25,
        'availability': 'Apr 1, 2026 – Feb 15, 2027',
        'state': 'Active',
        'status': 'Not Started',
        'date': '',
        'marks': None,
        'timeTaken': None,
        'silly': 0,
        'conceptual': 0,
        'action': ''
    })

sw_titles = [
    ('Networks', 'May 1, 2026 – Feb 15, 2027'),
    ('Control Systems', 'May 1, 2026 – Feb 15, 2027'),
    ('Electronic Devices', 'May 1, 2026 – Feb 15, 2027'),
    ('Signals and Systems', 'May 1, 2026 – Feb 15, 2027'),
    ('Engineering Mathematics', 'May 1, 2026 – Feb 15, 2027'),
    ('General Aptitude', 'May 1, 2026 – Feb 15, 2027'),
    ('Analog Circuits', 'Jun 1, 2026 – Feb 15, 2027'),
    ('Analog Communication Systems', 'Jun 2, 2026 – Feb 15, 2027'),
    ('Digital Communication Systems', 'Jun 3, 2026 – Feb 15, 2027'),
    ('Digital Circuits', 'Jun 4, 2026 – Feb 15, 2027'),
    ('Electromagnetics', 'Jun 5, 2026 – Feb 15, 2027'),
    ('Computer Organisation', 'Jun 5, 2026 – Feb 15, 2027')
]

for idx, (title, avail) in enumerate(sw_titles, 1):
    made_easy_tests.append({
        'id': f'ME-SW-{idx:02d}',
        'title': title,
        'series': 'Made Easy',
        'priority': 'Primary',
        'category': 'Subject-wise',
        'mins': 90,
        'qs': 33,
        'maxMarks': 50,
        'availability': avail,
        'state': 'Active',
        'status': 'Not Started',
        'date': '',
        'marks': None,
        'timeTaken': None,
        'silly': 0,
        'conceptual': 0,
        'action': ''
    })

for idx in range(1, 9):
    level = 'Basic Level' if idx <= 4 else 'Advance Level'
    made_easy_tests.append({
        'id': f'ME-FS-{idx:02d}',
        'title': f'Full Syllabus Test {idx} ({level})',
        'series': 'Made Easy',
        'priority': 'Primary',
        'category': 'Full Subject',
        'mins': 180,
        'qs': 65,
        'maxMarks': 100,
        'availability': 'Jul 10, 2026 – Feb 15, 2027',
        'state': 'Active',
        'status': 'Not Started',
        'date': '',
        'marks': None,
        'timeTaken': None,
        'silly': 0,
        'conceptual': 0,
        'action': ''
    })

for idx in range(1, 5):
    made_easy_tests.append({
        'id': f'ME-MOCK-{idx:02d}',
        'title': f'Mock Test {idx} (All India Mock)',
        'series': 'Made Easy',
        'priority': 'Primary',
        'category': 'Mock Test',
        'mins': 180,
        'qs': 65,
        'maxMarks': 100,
        'availability': 'Starts Jan 15, 2027',
        'state': 'Upcoming',
        'status': 'Not Started',
        'date': '',
        'marks': None,
        'timeTaken': None,
        'silly': 0,
        'conceptual': 0,
        'action': ''
    })

with open(TRACKER_PATH, "r", encoding="utf-8") as f:
    content = f.read()

# Generate JS constants
pyq_topics_js = "const INITIAL_PYQ_TOPICS = " + json.dumps(pyq_topics, indent=2) + ";\n"
made_easy_tests_js = "const MADE_EASY_TESTS_DATA = " + json.dumps(made_easy_tests, indent=2) + ";\n"

# Add tier-tag styles if not present
tier_styles = """
    /* Tier Tag Tokens */
    .tier-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: var(--radius-sm);
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .tier-1 {
      background: rgba(107, 32, 56, 0.12);
      color: var(--accent);
      border: 1px solid var(--accent-soft-border);
    }
    .tier-2 {
      background: rgba(138, 75, 8, 0.12);
      color: var(--status-prog-fg);
      border: 1px solid var(--status-prog-border);
    }
    .tier-3 {
      background: rgba(30, 86, 49, 0.12);
      color: var(--status-done-fg);
      border: 1px solid var(--status-done-border);
    }
    .tier-4 {
      background: var(--bg-sunken);
      color: var(--text-muted);
      border: 1px solid var(--border-subtle);
    }
    [data-theme="dark"] .tier-1 {
      background: rgba(226, 133, 157, 0.15);
      color: var(--accent);
      border-color: rgba(226, 133, 157, 0.3);
    }
    [data-theme="dark"] .tier-2 {
      background: rgba(245, 158, 11, 0.15);
      color: #FBBF24;
      border-color: rgba(245, 158, 11, 0.3);
    }
    [data-theme="dark"] .tier-3 {
      background: rgba(52, 211, 153, 0.15);
      color: #34D399;
      border-color: rgba(52, 211, 153, 0.3);
    }
    [data-theme="dark"] .tier-4 {
      background: rgba(156, 163, 175, 0.15);
      color: #9CA3AF;
      border-color: rgba(156, 163, 175, 0.3);
    }
"""

if ".tier-tag {" not in content:
    content = content.replace(".status-tag {", tier_styles + "\n    .status-tag {")
    print("Injected tier-tag CSS")

# Inject INITIAL_PYQ_TOPICS and MADE_EASY_TESTS_DATA right before INITIAL_SUBJECTS
if "const INITIAL_PYQ_TOPICS = " not in content:
    content = content.replace("const INITIAL_SUBJECTS = [", pyq_topics_js + "\n      " + made_easy_tests_js + "\n      const INITIAL_SUBJECTS = [")
    print("Injected INITIAL_PYQ_TOPICS and MADE_EASY_TESTS_DATA")

# Replace buildInitialTests implementation to use MADE_EASY_TESTS_DATA
old_build_tests = """        addGroup("Made Easy", "Primary", "ME-DEMO", "Demo Test", 1, 180, 100);
        addGroup("Made Easy", "Primary", "ME-TW", "Topic-wise", 24, 45, 25);
        addGroup("Made Easy", "Primary", "ME-SW", "Subject-wise", 12, 90, 50);
        addGroup("Made Easy", "Primary", "ME-FS", "Full Subject", 8, 180, 100);
        addGroup("Made Easy", "Primary", "ME-MOCK", "Mock Test", 4, 180, 100);"""

new_build_tests = """        // Made Easy 49 Tests (45 Active, 4 Upcoming)
        MADE_EASY_TESTS_DATA.forEach(t => list.push(JSON.parse(JSON.stringify(t))));"""

if old_build_tests in content:
    content = content.replace(old_build_tests, new_build_tests)
    print("Updated buildInitialTests with exact 49 Made Easy tests")

# Update defaultState to include pyqTopics and activeSyllabusSubView
old_default_state = """          subjects: JSON.parse(JSON.stringify(INITIAL_SUBJECTS)),
          topics: JSON.parse(JSON.stringify(INITIAL_TOPICS)),
          tests: buildInitialTests(),"""

new_default_state = """          activeSyllabusSubView: "pyq",
          pyqTopics: JSON.parse(JSON.stringify(INITIAL_PYQ_TOPICS)),
          subjects: JSON.parse(JSON.stringify(INITIAL_SUBJECTS)),
          topics: JSON.parse(JSON.stringify(INITIAL_TOPICS)),
          tests: buildInitialTests(),"""

if old_default_state in content:
    content = content.replace(old_default_state, new_default_state)
    print("Updated defaultState with pyqTopics")

# Update loadState to initialize pyqTopics and filters
old_load_state = """          if (!parsed.activePreset) parsed.activePreset = "all";
          if (!parsed.syllabusSort) parsed.syllabusSort = "default";"""

new_load_state = """          if (!parsed.activePreset) parsed.activePreset = "all";
          if (!parsed.syllabusSort) parsed.syllabusSort = "default";
          if (!parsed.activeSyllabusSubView) parsed.activeSyllabusSubView = "pyq";
          if (!parsed.pyqTopics || !Array.isArray(parsed.pyqTopics) || parsed.pyqTopics.length === 0) {
            parsed.pyqTopics = JSON.parse(JSON.stringify(INITIAL_PYQ_TOPICS));
          } else {
            INITIAL_PYQ_TOPICS.forEach(initP => {
              if (!parsed.pyqTopics.some(p => p.id === initP.id)) {
                parsed.pyqTopics.push(JSON.parse(JSON.stringify(initP)));
              }
            });
          }
          if (!parsed.filters.pyqSearch) parsed.filters.pyqSearch = "";
          if (!parsed.filters.pyqTier) parsed.filters.pyqTier = "ALL";
          if (!parsed.filters.pyqSubject) parsed.filters.pyqSubject = "ALL";
          if (!parsed.filters.pyqStatus) parsed.filters.pyqStatus = "ALL";"""

if old_load_state in content:
    content = content.replace(old_load_state, new_load_state)
    print("Updated loadState with pyqTopics migration")

# Enrich tests in loadState to guarantee Made Easy test titles/metadata are updated
old_test_migration = """            const initial = buildInitialTests();
            initial.forEach(initT => {
              if (!parsed.tests.some(t => t.id === initT.id)) {
                parsed.tests.push(initT);
              }
            });"""

new_test_migration = """            const initial = buildInitialTests();
            initial.forEach(initT => {
              const existing = parsed.tests.find(t => t.id === initT.id);
              if (!existing) {
                parsed.tests.push(initT);
              } else {
                if (initT.title) existing.title = initT.title;
                if (initT.qs) existing.qs = initT.qs;
                if (initT.availability) existing.availability = initT.availability;
                if (initT.state) existing.state = initT.state;
              }
            });"""

if old_test_migration in content:
    content = content.replace(old_test_migration, new_test_migration)
    print("Updated test migration in loadState")

# Update renderTestSeries to toggle Made Easy card and display test title / details
old_render_test_series_title = 'document.getElementById("test-series-title").textContent = chartTitle;'
new_render_test_series_title = '''document.getElementById("test-series-title").textContent = chartTitle;
        const meCard = document.getElementById("made-easy-account-card");
        if (meCard) {
          meCard.hidden = !(active === "Made Easy" || active === "ALL");
        }'''

if old_render_test_series_title in content:
    content = content.replace(old_render_test_series_title, new_render_test_series_title)
    print("Updated renderTestSeries to toggle Made Easy card")

# Update test rows in renderTestSeries to show test title and question count if present
old_test_row_html = '''            <tr>
              <td class="sticky-col"><strong>${escapeHtml(t.id)}</strong></td>
              <td>${escapeHtml(t.category)}</td>'''

new_test_row_html = '''            <tr>
              <td class="sticky-col">
                <strong>${escapeHtml(t.id)}</strong>
                ${t.state === "Upcoming" ? '<span class="status-tag status-pend" style="margin-left:4px; font-size:0.68rem;">Upcoming</span>' : ''}
              </td>
              <td>
                <strong>${escapeHtml(t.title || t.category)}</strong>
                <div style="font-size:0.75rem; color:var(--text-muted); font-family:var(--font-mono);">${escapeHtml(t.category)}${t.qs ? ' &middot; ' + t.qs + ' Qs' : ''}${t.availability ? ' &middot; ' + escapeHtml(t.availability) : ''}</div>
              </td>'''

if old_test_row_html in content:
    content = content.replace(old_test_row_html, new_test_row_html)
    print("Updated test table row rendering")

# Write out the new renderPyqTable function and exportPyqsCsv logic
pyq_functions_js = """
      /* 59 Topics PYQ Practice Table Rendering & Formulas */
      function renderPyqTable() {
        const topics = state.pyqTopics || [];
        const searchQ = (state.filters.pyqSearch || "").trim().toLowerCase();
        const tierF = state.filters.pyqTier || "ALL";
        const subjectF = state.filters.pyqSubject || "ALL";
        const statusF = state.filters.pyqStatus || "ALL";

        // Global sums across all 60 topics (2,264 PYQs)
        const totalPYQs = topics.reduce((acc, t) => acc + (Number(t.totalPYQs) || 0), 0);
        const totalAttempted = topics.reduce((acc, t) => acc + (Number(t.attempted) || 0), 0);
        const totalCorrect = topics.reduce((acc, t) => acc + (Number(t.correct) || 0), 0);
        const totalAccuracy = totalAttempted > 0 ? ((totalCorrect / totalAttempted) * 100).toFixed(1) + "%" : "0.0%";
        const totalRemaining = Math.max(0, totalPYQs - totalAttempted);
        const completedCount = topics.filter(t => t.status === "Completed" || (t.attempted >= t.totalPYQs && t.totalPYQs > 0)).length;
        const progressPct = totalPYQs > 0 ? ((totalAttempted / totalPYQs) * 100).toFixed(1) : "0.0";

        // Update telemetry bar
        const telemEl = document.getElementById("pyq-telemetry-bar");
        if (telemEl) {
          telemEl.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--space-3); padding:var(--space-3) var(--space-4); background:var(--bg-surface); border-radius:var(--radius-md); border:1px solid var(--border-subtle); width:100%;">
              <div style="display:flex; gap:var(--space-5); flex-wrap:wrap; align-items:center;">
                <div>
                  <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Total PYQs</div>
                  <div style="font-size:1.35rem; font-weight:800; font-family:var(--font-mono); font-variant-numeric:tabular-nums; color:var(--text-primary);">${totalPYQs.toLocaleString()}</div>
                </div>
                <div>
                  <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Attempted</div>
                  <div style="font-size:1.35rem; font-weight:800; font-family:var(--font-mono); font-variant-numeric:tabular-nums; color:var(--status-prog-fg);">${totalAttempted.toLocaleString()} <span style="font-size:0.8rem; font-weight:500; color:var(--text-muted);">(${progressPct}%)</span></div>
                </div>
                <div>
                  <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Correct</div>
                  <div style="font-size:1.35rem; font-weight:800; font-family:var(--font-mono); font-variant-numeric:tabular-nums; color:var(--status-done-fg);">${totalCorrect.toLocaleString()}</div>
                </div>
                <div>
                  <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Overall Accuracy</div>
                  <div style="font-size:1.35rem; font-weight:800; font-family:var(--font-mono); font-variant-numeric:tabular-nums; color:var(--accent);">${totalAccuracy}</div>
                </div>
                <div>
                  <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:700;">Remaining PYQs</div>
                  <div style="font-size:1.35rem; font-weight:800; font-family:var(--font-mono); font-variant-numeric:tabular-nums; color:var(--text-primary);">${totalRemaining.toLocaleString()}</div>
                </div>
              </div>
              <div>
                <span class="status-tag ${completedCount === 60 ? 'status-done' : (completedCount > 0 ? 'status-prog' : 'status-pend')}" style="font-size:0.82rem; padding:6px 12px;">
                  <span>●</span> ${completedCount} / 60 Topics Completed
                </span>
              </div>
            </div>
          `;
        }

        // Filter topics
        const visible = topics.filter(t => {
          if (tierF !== "ALL" && t.tier !== tierF) return false;
          if (subjectF !== "ALL" && t.subject !== subjectF) return false;
          if (statusF !== "ALL" && t.status !== statusF) return false;
          if (searchQ) {
            const hay = (t.tier + " " + t.subject + " " + t.topic + " " + (t.notes || "")).toLowerCase();
            if (!hay.includes(searchQ)) return false;
          }
          return true;
        });

        const countEl = document.getElementById("pyq-filter-count");
        if (countEl) {
          countEl.textContent = `Showing ${visible.length} of ${topics.length} topics`;
        }

        function tierBadgeClass(tier) {
          if (tier.includes("Tier 1")) return "tier-1";
          if (tier.includes("Tier 2")) return "tier-2";
          if (tier.includes("Tier 3")) return "tier-3";
          return "tier-4";
        }

        const rowsHtml = visible.map(t => {
          // Accuracy (%) formula: =IF(E2=0, 0, F2/E2) formatted as 0.0%
          const acc = t.attempted > 0 ? ((t.correct / t.attempted) * 100).toFixed(1) + "%" : "0.0%";
          // Remaining PYQs formula: =D2-E2
          const remaining = Math.max(0, t.totalPYQs - t.attempted);

          return `
            <tr data-pyq-id="${escapeHtml(t.id)}">
              <td class="sticky-col">
                <span class="tier-tag ${tierBadgeClass(t.tier)}">${escapeHtml(t.tier)}</span>
              </td>
              <td>${escapeHtml(t.subject)}</td>
              <td><strong>${escapeHtml(t.topic)}</strong></td>
              <td class="num">${t.totalPYQs}</td>
              <td class="num" style="padding:4px 6px;">
                <input type="number" class="input input-sm pyq-input" min="0" max="${t.totalPYQs}" value="${t.attempted}" data-pyq-id="${escapeHtml(t.id)}" data-field="attempted" aria-label="Attempted for ${escapeHtml(t.topic)}" style="width:75px; text-align:right; font-family:var(--font-mono); font-variant-numeric:tabular-nums; padding:4px 8px; font-weight:600;">
              </td>
              <td class="num" style="padding:4px 6px;">
                <input type="number" class="input input-sm pyq-input" min="0" max="${t.totalPYQs}" value="${t.correct}" data-pyq-id="${escapeHtml(t.id)}" data-field="correct" aria-label="Correct for ${escapeHtml(t.topic)}" style="width:75px; text-align:right; font-family:var(--font-mono); font-variant-numeric:tabular-nums; padding:4px 8px; font-weight:600;">
              </td>
              <td class="num"><strong style="font-family:var(--font-mono); font-variant-numeric:tabular-nums;">${acc}</strong></td>
              <td class="num"><span style="font-family:var(--font-mono); font-variant-numeric:tabular-nums; font-weight:600;">${remaining}</span></td>
              <td>
                <select class="inline-select pyq-status-select" data-pyq-id="${escapeHtml(t.id)}" data-field="status" aria-label="Status for ${escapeHtml(t.topic)}" style="min-width:110px;">
                  <option value="Not Started" ${t.status === "Not Started" ? "selected" : ""}>Not Started</option>
                  <option value="In Progress" ${t.status === "In Progress" ? "selected" : ""}>In Progress</option>
                  <option value="Completed" ${t.status === "Completed" ? "selected" : ""}>Completed</option>
                </select>
              </td>
              <td style="padding:4px 6px;">
                <input type="text" class="input input-sm pyq-note-input" value="${escapeHtml(t.notes || '')}" placeholder="Add revision note..." data-pyq-id="${escapeHtml(t.id)}" data-field="notes" aria-label="Notes for ${escapeHtml(t.topic)}" style="width:100%; min-width:140px; font-size:0.82rem;">
              </td>
            </tr>
          `;
        }).join("");

        const container = document.getElementById("pyq-table-container");
        if (container) {
          container.innerHTML = `
            <table>
              <thead>
                <tr>
                  <th class="sticky-col">Tier</th>
                  <th>Subject</th>
                  <th>Topic</th>
                  <th class="num">Total PYQs</th>
                  <th class="num">PYQs Attempted</th>
                  <th class="num">PYQs Correct</th>
                  <th class="num">Accuracy (%)</th>
                  <th class="num">Remaining PYQs</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
              <tfoot>
                <tr class="table-total-row" style="background:var(--bg-recessed); font-weight:700; border-top:2px solid var(--border-strong);">
                  <td class="sticky-col"><strong>TOTAL</strong></td>
                  <td>10 Subjects</td>
                  <td><strong>59 Topics (Excl. Microprocessors)</strong></td>
                  <td class="num"><strong>${totalPYQs.toLocaleString()}</strong></td>
                  <td class="num"><strong>${totalAttempted.toLocaleString()}</strong></td>
                  <td class="num"><strong>${totalCorrect.toLocaleString()}</strong></td>
                  <td class="num"><strong style="color:var(--accent); font-family:var(--font-mono);">${totalAccuracy}</strong></td>
                  <td class="num"><strong>${totalRemaining.toLocaleString()}</strong></td>
                  <td>
                    <span class="status-tag ${completedCount === 60 ? 'status-done' : (completedCount > 0 ? 'status-prog' : 'status-pend')}">
                      <span>●</span> ${completedCount}/60 Done
                    </span>
                  </td>
                  <td>-</td>
                </tr>
              </tfoot>
            </table>
          `;
        }
      }

      /* Export PYQs CSV with exact columns and TOTAL row */
      function exportPyqsCsv() {
        const topics = state.pyqTopics || [];
        const totalPYQs = topics.reduce((acc, t) => acc + (Number(t.totalPYQs) || 0), 0);
        const totalAttempted = topics.reduce((acc, t) => acc + (Number(t.attempted) || 0), 0);
        const totalCorrect = topics.reduce((acc, t) => acc + (Number(t.correct) || 0), 0);
        const totalAccuracy = totalAttempted > 0 ? ((totalCorrect / totalAttempted) * 100).toFixed(1) + "%" : "0.0%";
        const totalRemaining = Math.max(0, totalPYQs - totalAttempted);

        let csv = "Tier,Subject,Topic,Total PYQs,PYQs Attempted,PYQs Correct,Accuracy (%),Remaining PYQs,Status,Notes\\n";
        topics.forEach(t => {
          const acc = t.attempted > 0 ? ((t.correct / t.attempted) * 100).toFixed(1) + "%" : "0.0%";
          const rem = Math.max(0, t.totalPYQs - t.attempted);
          const safeTopic = '"' + (t.topic || "").replace(/"/g, '""') + '"';
          const safeSubject = '"' + (t.subject || "").replace(/"/g, '""') + '"';
          const safeNotes = '"' + (t.notes || "").replace(/"/g, '""') + '"';
          csv += `${t.tier},${safeSubject},${safeTopic},${t.totalPYQs},${t.attempted},${t.correct},${acc},${rem},${t.status},${safeNotes}\\n`;
        });
        csv += `TOTAL,10 Subjects,"59 Topics (Excl. Microprocessors)",${totalPYQs},${totalAttempted},${totalCorrect},${totalAccuracy},${totalRemaining},${topics.filter(t => t.status === "Completed").length}/60 Completed,-\\n`;
        downloadBlob(csv, "gate-2027-ece-pyq-tracker.csv", "text/csv;charset=utf-8;");
      }
"""

# Append pyq_functions_js right before renderAll()
if "function renderPyqTable()" not in content:
    content = content.replace("function renderAll() {", pyq_functions_js + "\n      function renderAll() {")
    print("Injected renderPyqTable and exportPyqsCsv functions")

# Add renderPyqTable() and populatePyqSubjectDropdowns() into renderAll()
old_render_all = """        renderSprintTable();
        renderSyllabusTable();"""

new_render_all = """        renderSprintTable();
        renderPyqTable();
        renderSyllabusTable();
        populatePyqSubjectDropdown();
        updateSyllabusSubView();"""

if old_render_all in content:
    content = content.replace(old_render_all, new_render_all)
    print("Added renderPyqTable and view switcher to renderAll")

# Add helper functions and event handlers for PYQ inputs
pyq_events_js = """
      function populatePyqSubjectDropdown() {
        const sel = document.getElementById("pyq-subject-filter");
        if (!sel || sel.options.length > 1) return;
        const subjects = Array.from(new Set(INITIAL_PYQ_TOPICS.map(t => t.subject)));
        subjects.sort().forEach(sub => {
          const opt = document.createElement("option");
          opt.value = sub;
          opt.textContent = sub;
          sel.appendChild(opt);
        });
      }

      function updateSyllabusSubView() {
        const isPyq = state.activeSyllabusSubView === "pyq";
        const pyqView = document.getElementById("pyq-tracker-subview");
        const sylView = document.getElementById("syllabus-overview-subview");
        const pyqBtn = document.getElementById("toggle-pyq-table-view");
        const sylBtn = document.getElementById("toggle-syllabus-overview-view");

        if (pyqView) pyqView.hidden = !isPyq;
        if (sylView) sylView.hidden = isPyq;
        if (pyqBtn) {
          pyqBtn.setAttribute("aria-pressed", String(isPyq));
          pyqBtn.style.fontWeight = isPyq ? "700" : "500";
          pyqBtn.classList.toggle("btn-primary", isPyq);
        }
        if (sylBtn) {
          sylBtn.setAttribute("aria-pressed", String(!isPyq));
          sylBtn.style.fontWeight = !isPyq ? "700" : "500";
          sylBtn.classList.toggle("btn-primary", !isPyq);
        }
      }

      // Wiring PYQ Table Events
      const pyqContainer = document.getElementById("pyq-table-container");
      if (pyqContainer) {
        pyqContainer.addEventListener("change", function(e) {
          const target = e.target;
          const pyqId = target.getAttribute("data-pyq-id");
          const field = target.getAttribute("data-field");
          if (!pyqId || !field) return;

          const topic = (state.pyqTopics || []).find(t => t.id === pyqId);
          if (!topic) return;

          if (field === "attempted") {
            const val = Math.max(0, Math.min(topic.totalPYQs, parseInt(target.value, 10) || 0));
            topic.attempted = val;
            if (topic.correct > val) topic.correct = val;
            if (val > 0 && topic.status === "Not Started") topic.status = "In Progress";
            if (val >= topic.totalPYQs && topic.totalPYQs > 0) topic.status = "Completed";
          } else if (field === "correct") {
            const maxCor = topic.attempted > 0 ? topic.attempted : topic.totalPYQs;
            const val = Math.max(0, Math.min(maxCor, parseInt(target.value, 10) || 0));
            topic.correct = val;
          } else if (field === "status") {
            topic.status = target.value;
          } else if (field === "notes") {
            topic.notes = target.value;
          }

          saveState();
          renderPyqTable();
        });

        pyqContainer.addEventListener("input", function(e) {
          const target = e.target;
          const pyqId = target.getAttribute("data-pyq-id");
          const field = target.getAttribute("data-field");
          if (field === "notes" && pyqId) {
            const topic = (state.pyqTopics || []).find(t => t.id === pyqId);
            if (topic) {
              topic.notes = target.value;
              saveState();
            }
          }
        });
      }

      // Sub-view Toggle buttons
      const togglePyqBtn = document.getElementById("toggle-pyq-table-view");
      if (togglePyqBtn) {
        togglePyqBtn.addEventListener("click", function() {
          state.activeSyllabusSubView = "pyq";
          saveState();
          updateSyllabusSubView();
        });
      }

      const toggleSylBtn = document.getElementById("toggle-syllabus-overview-view");
      if (toggleSylBtn) {
        toggleSylBtn.addEventListener("click", function() {
          state.activeSyllabusSubView = "overview";
          saveState();
          updateSyllabusSubView();
        });
      }

      // Filter events
      const pyqSearchInp = document.getElementById("pyq-search-input");
      if (pyqSearchInp) {
        pyqSearchInp.addEventListener("input", function(e) {
          state.filters.pyqSearch = e.target.value;
          renderPyqTable();
        });
      }

      const pyqTierSel = document.getElementById("pyq-tier-filter");
      if (pyqTierSel) {
        pyqTierSel.addEventListener("change", function(e) {
          state.filters.pyqTier = e.target.value;
          renderPyqTable();
        });
      }

      const pyqSubSel = document.getElementById("pyq-subject-filter");
      if (pyqSubSel) {
        pyqSubSel.addEventListener("change", function(e) {
          state.filters.pyqSubject = e.target.value;
          renderPyqTable();
        });
      }

      const pyqStatusSel = document.getElementById("pyq-status-filter");
      if (pyqStatusSel) {
        pyqStatusSel.addEventListener("change", function(e) {
          state.filters.pyqStatus = e.target.value;
          renderPyqTable();
        });
      }

      // Export PYQs CSV buttons
      const expPyqDirectBtn = document.getElementById("export-pyqs-csv-direct-btn");
      if (expPyqDirectBtn) {
        expPyqDirectBtn.addEventListener("click", exportPyqsCsv);
      }

      const expPyqModalBtn = document.getElementById("export-pyqs-csv-btn");
      if (expPyqModalBtn) {
        expPyqModalBtn.addEventListener("click", function() {
          exportPyqsCsv();
          document.getElementById("export-modal").hidden = true;
        });
      }
"""

if "function populatePyqSubjectDropdown()" not in content:
    content = content.replace("document.getElementById(\"theme-toggle\").addEventListener", pyq_events_js + "\n      document.getElementById(\"theme-toggle\").addEventListener")
    print("Injected PYQ event listeners and handlers")

# Also add the export-pyqs-csv-btn into export-modal if missing
if 'id="export-pyqs-csv-btn"' not in content:
    old_exp = '<button type="button" class="btn" id="export-sprint-csv-btn"'
    new_exp = '<button type="button" class="btn" id="export-pyqs-csv-btn" style="justify-content: flex-start;">\n          <strong>Export 59-Topic PYQ Tracker (CSV)</strong> : 2,264 PYQs with accuracy &amp; progress\n        </button>\n        <button type="button" class="btn" id="export-sprint-csv-btn"'
    content = content.replace(old_exp, new_exp, 1)
    print("Injected Export PYQs button into export modal")

with open(TRACKER_PATH, "w", encoding="utf-8") as f:
    f.write(content)

print("Successfully injected PYQ tracker and Made Easy test series into gate_2027_ece_tracker.html!")
