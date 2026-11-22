import sys
import zipfile
import xml.etree.ElementTree as ET
import json
import re

workbook_path = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\dhruv\Downloads\GATE ECE Syllabus Tracker.xlsx"

with zipfile.ZipFile(workbook_path, 'r') as z:
    strings = []
    if 'xl/sharedStrings.xml' in z.namelist():
        sst = ET.fromstring(z.read('xl/sharedStrings.xml'))
        for si in sst.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}si'):
            t = ''.join([node.text or '' for node in si.iter('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t')])
            strings.append(t)
    
    def parse_sheet_rows(sheet_xml):
        tree = ET.fromstring(z.read(sheet_xml))
        rows = []
        for row in tree.findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row'):
            r_idx = int(row.attrib.get('r', '0'))
            cells = {}
            for c in row.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}c'):
                r = c.attrib.get('r', '')
                col = ''.join([ch for ch in r if ch.isalpha()])
                t = c.attrib.get('t', '')
                v = c.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}v')
                val = v.text if v is not None else ''
                if t == 's' and val:
                    val = strings[int(val)]
                cells[col] = val
            rows.append((r_idx, cells))
        return rows

    # 1. Parse Subject tracking from sheet2
    sheet2_rows = parse_sheet_rows('xl/worksheets/sheet2.xml')
    subject_map = {
        'Networks': {'id': 'networks', 'tier': 'Tier 1'},
        'Signals and Systems': {'id': 'signals-and-systems', 'tier': 'Tier 1'},
        'Control Systems': {'id': 'control-systems', 'tier': 'Tier 2'},
        'Electronic Devices': {'id': 'electronic-devices', 'tier': 'Tier 3'},
        'Analog Circuits': {'id': 'analog-circuits', 'tier': 'Tier 2'},
        'Communications': {'id': 'communications', 'tier': 'Tier 2'},
        'Electromagnetics': {'id': 'electromagnetics', 'tier': 'Tier 4'},
        'Digital Electronics': {'id': 'digital-electronics', 'tier': 'Tier 3'},
        'General Aptitude': {'id': 'general-aptitude', 'tier': 'Tier 1'},
        'Engineering Mathematics': {'id': 'engineering-mathematics', 'tier': 'Tier 1'},
        'Computer Organisation and Architecture': {'id': 'computer-organisation-and-architecture', 'tier': 'Tier 4'}
    }

    subjects = []
    for r_idx, c in sheet2_rows:
        s_name = c.get('A')
        if s_name in subject_map:
            s_info = subject_map[s_name]
            total_lecs = int(float(c.get('C', '0'))) if c.get('C') else 0
            weightage = c.get('G', '')
            subjects.append({
                'id': s_info['id'],
                'examId': 'gate-ece',
                'name': s_name,
                'tier': s_info['tier'],
                'weightageNote': f'Weightage: {weightage} marks' if weightage else None,
                'sourceTotals': {
                    'sheet': 'Gate Syllabus Tracking',
                    'row': r_idx,
                    'totalLectures': total_lecs,
                    'completedLectures': 0
                }
            })

    # 2. Parse 39 Topics from sheet3 (Topic Tracker)
    sheet3_rows = parse_sheet_rows('xl/worksheets/sheet3.xml')
    topic_slug_map = {
        'Numerical Ability: Percentages, Ratios & Work': 'general-aptitude-numerical-ability',
        'Verbal Reasoning & Critical Thinking': 'general-aptitude-verbal-reasoning',
        'Linear Algebra: Eigenvalues & Cayley-Hamilton': 'eng-math-linear-algebra',
        'Calculus: Maxima/Minima & Vector Calculus': 'eng-math-calculus',
        'Probability & Statistics: Distributions & Bayes': 'eng-math-probability-statistics',
        'Differential Equations & Complex Analysis': 'eng-math-diff-equations-complex',
        'KCL, KVL, Thevenin & Norton Theorems': 'networks-kcl-kvl-theorems',
        'Two-Port Networks & Maximum Power Transfer': 'networks-two-port-mpt',
        'Transient Response: First & Second Order RLC': 'networks-transient-response',
        'AC Network Analysis & Resonance': 'networks-ac-analysis-resonance',
        'Continuous-Time LTI & Graphical Convolution': 'signals-continuous-lti-convolution',
        'Fourier Series & Continuous Fourier Transform': 'signals-fourier-series-transform',
        'Laplace Transform & Region of Convergence (ROC)': 'signals-laplace-roc',
        'Z-Transform & Discrete-Time System Analysis': 'signals-z-transform-discrete',
        'Routh-Hurwitz Stability & Root Locus Rules': 'control-routh-hurwitz-root-locus',
        'Bode Plots & Gain/Phase Margins': 'control-bode-plots-margins',
        'State Space Representations & Controllability': 'control-state-space',
        'Compensators, Controllers & Nyquist Stability': 'control-compensators-nyquist',
        'Op-Amp Ideal Characteristics & Negative Feedback': 'analog-opamp-feedback',
        'BJT & MOSFET Small-Signal Analysis': 'analog-bjt-mosfet-small-signal',
        'Feedback Amplifiers & Stability Analysis': 'analog-feedback-amplifiers-stability',
        'Active Filters, Oscillators & Regulators': 'analog-active-filters-oscillators',
        'Random Variables & Noise Distribution': 'comm-random-variables-noise',
        'Amplitude Modulation (AM, DSB-SC, SSB)': 'comm-amplitude-modulation',
        'Digital Modulation: ASK, FSK, PSK, QAM & BER': 'comm-digital-modulation-ber',
        'Information Theory & Error Correction Coding': 'comm-information-theory-coding',
        'Semiconductor Energy Bands & Carrier Concentrations': 'edc-semiconductor-bands-carriers',
        'PN Junction Diode Physics & Depletion Width': 'edc-pn-junction-diode',
        'MOSFET I-V Characteristics & Capacitances': 'edc-mosfet-characteristics-capacitances',
        'BJT Physics & High-Frequency Models': 'edc-bjt-physics-high-frequency',
        'Boolean Algebra & K-Maps Simplification': 'digital-boolean-algebra-kmaps',
        'Combinational Circuits: Multiplexers & Decoders': 'digital-combinational-circuits',
        'Sequential Logic: Flip-Flops & Finite State Machines': 'digital-sequential-logic-fsm',
        'Data Converters: ADC & DAC Architectures': 'digital-data-converters',
        'Maxwell Equations & Uniform Plane Waves': 'emft-maxwell-plane-waves',
        'Transmission Lines: Reflection Coeff & VSWR': 'emft-transmission-lines-vswr',
        'Waveguides & Radiation / Antenna Basics': 'emft-waveguides-antennas',
        'Machine Instructions, Addressing Modes & ALU': 'coa-machine-instructions-alu',
        'Instruction Pipelining, Cache & Memory Hierarchy': 'coa-pipelining-cache-memory'
    }

    topics = []
    user_progress = {}
    order = 1

    for r_idx, c in sheet3_rows:
        if 14 <= r_idx <= 52:
            s_name = c.get('C', '')
            t_name = c.get('D', '')
            if not s_name or not t_name: continue
            
            s_id = subject_map.get(s_name, {}).get('id', 'general-aptitude')
            slug = topic_slug_map.get(t_name, re.sub(r'[^a-z0-9]+', '-', t_name.lower()).strip('-'))
            
            lec_str = c.get('E', '0 / 0')
            parts = lec_str.split('/')
            lecs_done = int(parts[0].strip()) if len(parts) == 2 else 0
            lecs_total = int(parts[1].strip()) if len(parts) == 2 else 0

            status_raw = c.get('N', 'Not Started').lower()
            if 'mastered' in status_raw:
                status = 'mastered'
            elif 'progress' in status_raw:
                status = 'in-progress'
            else:
                status = 'not-started'

            fs_raw = c.get('L', 'Pending')
            if 'updated' in fs_raw.lower():
                formula_status = 'Updated'
            elif 'progress' in fs_raw.lower():
                formula_status = 'In Progress'
            else:
                formula_status = 'Pending'

            pyq_att = int(float(c.get('F', '0'))) if c.get('F') else 0
            pyq_cor = int(float(c.get('G', '0'))) if c.get('G') else 0

            topics.append({
                'id': slug,
                'subjectId': s_id,
                'name': t_name,
                'lectureTotal': lecs_total,
                'order': order,
                'sourceNote': f'Row {r_idx} in Topic Tracker'
            })

            user_progress[slug] = {
                'topicId': slug,
                'lecturesDone': lecs_done,
                'revisions': {
                    'r1': c.get('I') == '1',
                    'r2': c.get('J') == '1',
                    'r3': c.get('K') == '1'
                },
                'formulaStatus': formula_status,
                'confidence': 5 if status == 'mastered' else (3 if status == 'in-progress' else 1),
                'status': status,
                'notes': c.get('M', ''),
                'externalPyqAttempted': pyq_att,
                'externalPyqCorrect': pyq_cor,
                'updatedAt': '2026-11-22T00:00:00.000Z'
            }
            order += 1

    # 3. Parse Mock Tests from sheet4 (Syllabus & Mock Analysis)
    sheet4_rows = parse_sheet_rows('xl/worksheets/sheet4.xml')
    mocks = []
    for r_idx, c in sheet4_rows:
        if 18 <= r_idx <= 27:
            label_col = c.get('A', '')
            if '|' in label_col:
                parts = label_col.split('|')
                label = parts[0].strip()
                date_str = parts[1].strip()
            else:
                label = f'MT-{r_idx-17:02d}'
                date_str = '2026-11-25'

            score_str = c.get('C', '')
            score = float(score_str) if score_str else 0.0
            max_score = float(c.get('D', '100')) if c.get('D') else 100.0
            time_str = c.get('G', '180 mins')
            mins_match = re.search(r'(\d+)', time_str)
            mins = int(mins_match.group(1)) if mins_match else 180
            silly = int(float(c.get('H', '0'))) if c.get('H') else 0
            concept = int(float(c.get('I', '0'))) if c.get('I') else 0
            action = c.get('J', '')

            mocks.append({
                'id': f'mock-{r_idx-17}',
                'label': label,
                'date': date_str,
                'score': score,
                'maxScore': max_score,
                'minutes': mins,
                'sillyMistakes': silly,
                'conceptMistakes': concept,
                'action': action
            })

    output_data = {
        'syllabus': {
            'examId': 'gate-ece',
            'subjects': subjects,
            'topics': topics
        },
        'userSeed': {
            'topicProgress': user_progress,
            'mocks': mocks
        }
    }
    print(json.dumps(output_data))
