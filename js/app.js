/**
 * App Controller - Main application logic
 * Handles navigation, form data, photo uploads, analysis orchestration
 */

const App = (() => {
    // ─── State ───
    let currentPage = 'dashboard';
    let assessmentData = {
        basicInfo: {},
        workCondition: { taskLoadItems: [] },
        photos: {},
        analysisResults: {},
        rebaInput: {},
        rebaResults: null,
        hazardAnalysis: { items: [], recommendations: '' }
    };
    let savedAssessments = [];
    let googleSheetsURL = '';

    // ─── Initialize ───
    function init() {
        // Load saved data
        loadSavedAssessments();
        loadGoogleSheetsURL();
        updateDashboardStats();

        // Set default date
        const today = new Date().toISOString().split('T')[0];
        const dateInput = document.getElementById('surveyDate');
        if (dateInput) dateInput.value = today;

        // Survey type toggle
        document.querySelectorAll('input[name="surveyType"]').forEach(radio => {
            radio.addEventListener('change', () => {
                const reasons = document.getElementById('irregular-reasons');
                reasons.classList.toggle('hidden', radio.value !== 'irregular' || !radio.checked);
            });
        });

        // Initialize REBA with default values
        recalculateREBA();

        console.log('✅ ErgoREBA App initialized');
    }

    // ─── Navigation ───
    function navigateTo(page) {
        // Save current page data before navigating
        collectFormData();

        // Update navigation
        document.querySelectorAll('.section-page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

        const pageEl = document.getElementById(`page-${page}`);
        const navEl = document.querySelector(`.nav-item[data-page="${page}"]`);

        if (pageEl) pageEl.classList.add('active');
        if (navEl) navEl.classList.add('active');

        currentPage = page;

        // Scroll to top
        document.getElementById('main-content').scrollTop = 0;

        // Page-specific actions
        if (page === 'step3') {
            syncJobTitle();
            updateAnalyzeButton();
        }
        if (page === 'step4') {
            syncAnglesFromAnalysis();
            recalculateREBA();
        }
        if (page === 'step6') {
            refreshReportPreview();
            updateSheetsStatus();
        }
        if (page === 'dashboard') {
            updateDashboardStats();
        }

        // Close sidebar on mobile
        document.getElementById('sidebar').classList.remove('open');
    }

    function toggleSidebar() {
        document.getElementById('sidebar').classList.toggle('open');
    }

    // ─── Form Data Collection ───
    function collectFormData() {
        // Basic Info
        assessmentData.basicInfo = {
            surveyType: document.querySelector('input[name="surveyType"]:checked')?.value || 'regular',
            irregularReason: Array.from(document.querySelectorAll('input[name="irregularReason"]:checked')).map(c => c.value).join(', '),
            surveyDate: document.getElementById('surveyDate')?.value || '',
            investigator: document.getElementById('investigator')?.value || '',
            department: document.getElementById('department')?.value || '',
            processName: document.getElementById('processName')?.value || '',
            taskName: document.getElementById('taskName')?.value || ''
        };

        // Work Condition - Change Status
        ['equipment', 'workload', 'workSpeed', 'taskChange'].forEach(field => {
            const selected = document.querySelector(`input[name="${field}"]:checked`);
            const sinceInput = document.querySelector(`#${field}-since input`);
            assessmentData.workCondition[field] = {
                status: selected?.value || 'unchanged',
                since: sinceInput?.value || ''
            };
        });

        // Work Condition - Job/Tasks
        assessmentData.workCondition.jobTitle = document.getElementById('jobTitle')?.value || '';
        assessmentData.workCondition.taskDescription = document.getElementById('taskDescription')?.value || '';

        // Task Load Items
        const taskLoadRows = document.querySelectorAll('#task-load-tbody tr');
        assessmentData.workCondition.taskLoadItems = Array.from(taskLoadRows).map(row => ({
            name: row.querySelector('input[type="text"]')?.value || '',
            load: parseInt(row.querySelector('.task-load-a')?.value) || 0,
            frequency: parseInt(row.querySelector('.task-load-b')?.value) || 0
        })).filter(item => item.name);

        // Hazard Analysis
        const hazardRows = document.querySelectorAll('#hazard-tbody tr');
        assessmentData.hazardAnalysis.items = Array.from(hazardRows).map(row => {
            const inputs = row.querySelectorAll('input');
            const select = row.querySelector('select');
            return {
                factor: inputs[0]?.value || '',
                cause: inputs[1]?.value || '',
                severity: select?.value || ''
            };
        }).filter(item => item.factor);

        assessmentData.hazardAnalysis.recommendations = document.getElementById('recommendations')?.value || '';
    }

    // ─── Change Status Toggle ───
    function toggleChangeSince(radio) {
        const name = radio.name;
        const sinceContainer = document.getElementById(`${name}-since`);
        if (!sinceContainer) return;

        if (radio.value === 'unchanged') {
            sinceContainer.classList.remove('visible');
        } else {
            sinceContainer.classList.add('visible');
        }
    }

    // ─── Task Load Table ───
    function addTaskLoadRow() {
        const tbody = document.getElementById('task-load-tbody');
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><input type="text" placeholder="작업 내용"></td>
            <td><select class="task-load-a" onchange="App.calcTaskLoad(this)"><option value="">-</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option></select></td>
            <td><select class="task-load-b" onchange="App.calcTaskLoad(this)"><option value="">-</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option></select></td>
            <td class="task-load-total text-center">-</td>
            <td><button class="btn btn-ghost btn-sm" onclick="App.removeTaskLoadRow(this)">✕</button></td>
        `;
        tbody.appendChild(row);
    }

    function removeTaskLoadRow(btn) {
        const row = btn.closest('tr');
        if (document.querySelectorAll('#task-load-tbody tr').length > 1) {
            row.remove();
        }
    }

    function calcTaskLoad(select) {
        const row = select.closest('tr');
        const a = parseInt(row.querySelector('.task-load-a')?.value) || 0;
        const b = parseInt(row.querySelector('.task-load-b')?.value) || 0;
        const totalCell = row.querySelector('.task-load-total');
        totalCell.textContent = (a && b) ? a * b : '-';
    }

    // ─── Hazard Table ───
    function addHazardRow() {
        const tbody = document.getElementById('hazard-tbody');
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><input type="text" placeholder="유해요인"></td>
            <td><input type="text" placeholder="원인 분석"></td>
            <td><select>
                <option value="">-</option>
                <option value="low">낮음</option>
                <option value="medium">중간</option>
                <option value="high">높음</option>
                <option value="critical">매우 높음</option>
            </select></td>
            <td><button class="btn btn-ghost btn-sm" onclick="App.removeHazardRow(this)">✕</button></td>
        `;
        tbody.appendChild(row);
    }

    function removeHazardRow(btn) {
        const row = btn.closest('tr');
        if (document.querySelectorAll('#hazard-tbody tr').length > 1) {
            row.remove();
        }
    }

    // ─── Photo Handling ───
    function handlePhotoSelect(event, photoNum) {
        const file = event.target.files[0];
        if (!file) return;
        processPhotoFile(file, photoNum);
    }

    function handlePhotoDrop(event, photoNum) {
        event.preventDefault();
        event.currentTarget.classList.remove('dragover');
        const file = event.dataTransfer.files[0];
        if (!file || !file.type.startsWith('image/')) {
            showToast('이미지 파일만 업로드 가능합니다.', 'error');
            return;
        }
        processPhotoFile(file, photoNum);
    }

    function processPhotoFile(file, photoNum) {
        if (file.size > 10 * 1024 * 1024) {
            showToast('파일 크기는 10MB 이하여야 합니다.', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            assessmentData.photos[`photo${photoNum}`] = dataUrl;

            // Update UI
            const zone = document.getElementById(`photo-zone-${photoNum}`);
            zone.classList.add('has-image');
            zone.innerHTML = `
                <input type="file" id="photo-input-${photoNum}" accept="image/*" hidden onchange="App.handlePhotoSelect(event, ${photoNum})">
                <img src="${dataUrl}" alt="작업 ${photoNum} 사진">
                <button class="btn btn-sm btn-danger photo-upload-remove" onclick="event.stopPropagation(); App.removePhoto(${photoNum})">✕ 삭제</button>
            `;

            showToast(`작업 ${photoNum} 사진이 업로드되었습니다.`, 'success');
            updateAnalyzeButton();
        };
        reader.readAsDataURL(file);
    }

    function removePhoto(photoNum) {
        delete assessmentData.photos[`photo${photoNum}`];
        const zone = document.getElementById(`photo-zone-${photoNum}`);
        zone.classList.remove('has-image');
        zone.innerHTML = `
            <input type="file" id="photo-input-${photoNum}" accept="image/*" hidden onchange="App.handlePhotoSelect(event, ${photoNum})">
            <div class="photo-upload-icon" id="photo-icon-${photoNum}">📸</div>
            <p class="photo-upload-text" id="photo-text-${photoNum}">클릭하거나 드래그하여<br><strong>사진을 업로드</strong>하세요</p>
            <p class="photo-upload-hint">JPEG, PNG (최대 10MB)</p>
        `;
        zone.onclick = () => document.getElementById(`photo-input-${photoNum}`).click();
        updateAnalyzeButton();
    }

    function updateAnalyzeButton() {
        const btn = document.getElementById('analyze-btn');
        const hasPhotos = assessmentData.photos.photo1 || assessmentData.photos.photo2;
        btn.disabled = !hasPhotos;
    }

    function syncJobTitle() {
        const jobTitle = document.getElementById('jobTitle')?.value || '';
        const step3Input = document.getElementById('jobTitleStep3');
        if (step3Input) step3Input.value = jobTitle;
    }

    // ─── AI Analysis ───
    async function runAnalysis() {
        const hasPhotos = assessmentData.photos.photo1 || assessmentData.photos.photo2;
        if (!hasPhotos) {
            showToast('분석할 사진을 먼저 업로드해주세요.', 'warning');
            return;
        }

        showLoading('AI 자세 분석 모델을 초기화하고 있습니다...');

        try {
            await PoseAnalyzer.initialize();
            setLoadingText('자세를 분석하고 있습니다...');

            const resultsContainer = document.getElementById('analysis-images');
            resultsContainer.innerHTML = '';

            let bestAngles = null;

            for (const photoNum of [1, 2]) {
                const photoData = assessmentData.photos[`photo${photoNum}`];
                if (!photoData) continue;

                setLoadingText(`작업 ${photoNum} 사진을 분석하고 있습니다...`);

                // Create image element for analysis
                const img = new Image();
                img.crossOrigin = 'anonymous';
                await new Promise((resolve, reject) => {
                    img.onload = resolve;
                    img.onerror = reject;
                    img.src = photoData;
                });

                try {
                    const result = await PoseAnalyzer.analyzeImage(img);

                    // Create analysis visualization
                    const container = document.createElement('div');
                    container.className = 'analysis-container';
                    container.style.width = '100%';

                    const displayImg = document.createElement('img');
                    displayImg.src = photoData;
                    displayImg.className = 'analysis-image';
                    displayImg.id = `analysis-img-${photoNum}`;

                    const canvas = document.createElement('canvas');
                    canvas.className = 'analysis-canvas';
                    canvas.id = `analysis-canvas-${photoNum}`;

                    container.appendChild(displayImg);
                    container.appendChild(canvas);

                    const wrapper = document.createElement('div');
                    wrapper.innerHTML = `<h4 style="margin-bottom:8px; font-size:14px; color:var(--text-primary);">작업 ${photoNum} 분석 결과 (신뢰도: ${result.confidence}%)</h4>`;
                    wrapper.appendChild(container);
                    resultsContainer.appendChild(wrapper);

                    // Draw skeleton after image loads and has dimensions
                    setTimeout(() => {
                        const rect = displayImg.getBoundingClientRect();
                        canvas.width = rect.width;
                        canvas.height = rect.height;
                        canvas.style.width = rect.width + 'px';
                        canvas.style.height = rect.height + 'px';

                        const ctx = canvas.getContext('2d');

                        // Calculate REBA for this photo to get segment colors
                        const rebaInput = REBACalculator.anglesFromPose(result.angles);
                        const rebaResult = REBACalculator.calculate(rebaInput);

                        PoseAnalyzer.drawSkeleton(ctx, result.landmarks, rect.width, rect.height, rebaResult.segments);
                        PoseAnalyzer.drawAngles(ctx, result.landmarks, rect.width, rect.height, result.angles);

                        // Save analysis canvas as image for report
                        try {
                            const fullCanvas = document.createElement('canvas');
                            fullCanvas.width = rect.width * 2;
                            fullCanvas.height = rect.height * 2;
                            const fCtx = fullCanvas.getContext('2d');
                            fCtx.scale(2, 2);
                            fCtx.drawImage(displayImg, 0, 0, rect.width, rect.height);
                            PoseAnalyzer.drawSkeleton(fCtx, result.landmarks, rect.width, rect.height, rebaResult.segments);
                            PoseAnalyzer.drawAngles(fCtx, result.landmarks, rect.width, rect.height, result.angles);
                            assessmentData.photos[`analysis${photoNum}`] = fullCanvas.toDataURL('image/jpeg', 0.9);
                        } catch (e) {
                            console.warn('Could not save analysis image:', e);
                        }
                    }, 200);

                    // Store angles
                    assessmentData.analysisResults[`photo${photoNum}`] = result;

                    // Use the photo with higher confidence
                    if (!bestAngles || result.confidence > (bestAngles.confidence || 0)) {
                        bestAngles = result;
                    }
                } catch (analyzeError) {
                    const errMsg = document.createElement('div');
                    errMsg.innerHTML = `<div style="padding:20px; text-align:center; color:var(--danger);">
                        <p>⚠️ 작업 ${photoNum} 사진에서 자세를 감지할 수 없습니다.</p>
                        <p style="font-size:12px; color:var(--text-muted);">${analyzeError.message}</p>
                    </div>`;
                    resultsContainer.appendChild(errMsg);
                }
            }

            // Display detected angles
            if (bestAngles) {
                displayDetectedAngles(bestAngles.angles);
                assessmentData.analysisResults.bestAngles = bestAngles.angles;
            }

            // Show results
            document.getElementById('analysis-results').classList.remove('hidden');
            showToast('자세 분석이 완료되었습니다!', 'success');

        } catch (error) {
            console.error('Analysis error:', error);
            showToast('AI 분석 중 오류가 발생했습니다: ' + error.message, 'error');
        } finally {
            hideLoading();
        }
    }

    function displayDetectedAngles(angles) {
        const container = document.getElementById('detected-angles');
        const angleData = [
            { label: '몸통 (Trunk)', value: angles.trunk, unit: '°' },
            { label: '목 (Neck)', value: angles.neck, unit: '°' },
            { label: '무릎 (Knee)', value: angles.knee, unit: '°' },
            { label: '상완 (Upper Arm)', value: angles.upperArm, unit: '°' },
            { label: '전완 (Lower Arm)', value: angles.lowerArm, unit: '°' },
            { label: '손목 (Wrist)', value: angles.wrist, unit: '°' }
        ];

        container.innerHTML = angleData.map(a => `
            <div class="reba-segment-card">
                <div class="reba-segment-label">${a.label}</div>
                <div class="reba-segment-score" style="color: var(--accent-light)">${a.value}</div>
                <div class="reba-segment-angle">${a.unit}</div>
            </div>
        `).join('');
    }

    function syncAnglesFromAnalysis() {
        const angles = assessmentData.analysisResults?.bestAngles;
        if (!angles) return;

        document.getElementById('input-trunk-angle').value = Math.round(angles.trunk);
        document.getElementById('input-neck-angle').value = Math.round(angles.neck);
        document.getElementById('input-knee-angle').value = Math.round(angles.knee);
        document.getElementById('input-upperarm-angle').value = Math.round(angles.upperArm);
        document.getElementById('input-lowerarm-angle').value = Math.round(angles.lowerArm);
        document.getElementById('input-wrist-angle').value = Math.round(angles.wrist);
    }

    // ─── REBA Calculation ───
    function recalculateREBA() {
        const input = {
            trunkAngle: parseFloat(document.getElementById('input-trunk-angle')?.value) || 0,
            trunkTwisted: document.getElementById('input-trunk-twist')?.checked || false,
            trunkSideBent: false,
            neckAngle: parseFloat(document.getElementById('input-neck-angle')?.value) || 0,
            neckTwisted: document.getElementById('input-neck-twist')?.checked || false,
            neckSideBent: false,
            legsBilateral: document.getElementById('input-bilateral')?.checked ?? true,
            kneeAngle: parseFloat(document.getElementById('input-knee-angle')?.value) || 0,
            upperArmAngle: parseFloat(document.getElementById('input-upperarm-angle')?.value) || 0,
            armAbducted: document.getElementById('input-arm-abducted')?.checked || false,
            shoulderRaised: document.getElementById('input-shoulder-raised')?.checked || false,
            armSupported: document.getElementById('input-arm-supported')?.checked || false,
            lowerArmAngle: parseFloat(document.getElementById('input-lowerarm-angle')?.value) || 90,
            wristAngle: parseFloat(document.getElementById('input-wrist-angle')?.value) || 0,
            wristTwisted: document.getElementById('input-wrist-twist')?.checked || false,
            loadWeight: parseFloat(document.getElementById('input-load')?.value) || 0,
            loadSudden: document.getElementById('input-load-sudden')?.checked || false,
            couplingQuality: document.getElementById('input-coupling')?.value || 'good',
            staticPosture: document.getElementById('input-static')?.checked || false,
            repetitive: document.getElementById('input-repetitive')?.checked || false,
            rapidChange: document.getElementById('input-rapid-change')?.checked || false,
        };

        assessmentData.rebaInput = input;
        const result = REBACalculator.calculate(input);
        assessmentData.rebaResults = result;

        // Update displays
        updateREBADisplay(result);
    }

    function updateREBADisplay(result) {
        // Final score
        const finalScoreEl = document.getElementById('reba-final-score');
        const badgeEl = document.getElementById('reba-risk-badge');
        const actionEl = document.getElementById('reba-action-text');

        if (finalScoreEl) {
            finalScoreEl.textContent = result.finalScore;
            finalScoreEl.style.color = result.riskLevel.color;
        }
        if (badgeEl) {
            badgeEl.textContent = result.riskLevel.level;
            badgeEl.style.background = result.riskLevel.color + '20';
            badgeEl.style.color = result.riskLevel.color;
        }
        if (actionEl) {
            actionEl.textContent = result.riskLevel.action;
        }

        // Breakdown scores
        const updates = {
            'display-tableA': result.tableAScore,
            'display-load': `+${result.loadScore}`,
            'display-scoreA': result.scoreA,
            'display-tableB': result.tableBScore,
            'display-coupling': `+${result.couplingScore}`,
            'display-scoreB': result.scoreB,
            'display-scoreC': result.scoreC,
            'display-activity': `+${result.activityScore}`,
            'display-final': result.finalScore
        };

        Object.entries(updates).forEach(([id, value]) => {
            const el = document.getElementById(id);
            if (el) {
                el.textContent = value;
                if (id === 'display-final') {
                    el.style.color = result.riskLevel.color;
                }
            }
        });

        // Color code the final score card
        const finalCard = document.getElementById('display-final')?.closest('.reba-segment-card');
        if (finalCard) {
            finalCard.style.borderColor = result.riskLevel.color;
        }
    }

    // ─── Report ───
    function refreshReportPreview() {
        collectFormData();
        const html = ReportGenerator.generateReportHTML(assessmentData);
        document.getElementById('report-preview-content').innerHTML = html;
    }

    async function downloadPDF() {
        collectFormData();
        showLoading('PDF 보고서를 생성하고 있습니다...');
        try {
            await ReportGenerator.downloadPDF(assessmentData);
            showToast('PDF 보고서가 다운로드되었습니다!', 'success');
        } catch (e) {
            showToast('PDF 생성 중 오류가 발생했습니다.', 'error');
        } finally {
            hideLoading();
        }
    }

    function printReport() {
        collectFormData();
        ReportGenerator.printReport(assessmentData);
    }

    // ─── Save / Load ───
    function saveToLocal() {
        collectFormData();
        const id = Date.now().toString();
        const saveData = {
            id,
            timestamp: new Date().toISOString(),
            basicInfo: assessmentData.basicInfo,
            workCondition: assessmentData.workCondition,
            rebaResults: assessmentData.rebaResults,
            hazardAnalysis: assessmentData.hazardAnalysis,
            // Don't save full photo data in list (too large)
            hasPhotos: !!(assessmentData.photos.photo1 || assessmentData.photos.photo2)
        };

        savedAssessments.unshift(saveData);
        if (savedAssessments.length > 50) savedAssessments.pop();

        localStorage.setItem('ergoReba_assessments', JSON.stringify(savedAssessments));
        showToast('평가 데이터가 로컬에 저장되었습니다.', 'success');
        updateDashboardStats();
    }

    function loadSavedAssessments() {
        try {
            savedAssessments = JSON.parse(localStorage.getItem('ergoReba_assessments') || '[]');
        } catch {
            savedAssessments = [];
        }
    }

    function updateDashboardStats() {
        const total = savedAssessments.length;
        const highRisk = savedAssessments.filter(a => (a.rebaResults?.finalScore || 0) >= 8).length;
        const scores = savedAssessments.map(a => a.rebaResults?.finalScore || 0).filter(s => s > 0);
        const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '-';
        const latest = savedAssessments[0]?.timestamp ? new Date(savedAssessments[0].timestamp).toLocaleDateString('ko-KR') : '-';

        document.getElementById('stat-total').textContent = total;
        document.getElementById('stat-high-risk').textContent = highRisk;
        document.getElementById('stat-avg-score').textContent = avgScore;
        document.getElementById('stat-latest').textContent = latest;

        // Recent assessments table
        const container = document.getElementById('recent-assessments');
        if (savedAssessments.length === 0) {
            container.innerHTML = `<p style="color: var(--text-muted); text-align: center; padding: 32px;">
                아직 저장된 평가가 없습니다. 새 평가를 시작해보세요.
            </p>`;
            return;
        }

        container.innerHTML = `
            <table class="assessments-table">
                <thead>
                    <tr>
                        <th>날짜</th>
                        <th>부서</th>
                        <th>작업명</th>
                        <th>REBA 점수</th>
                        <th>위험수준</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    ${savedAssessments.slice(0, 10).map(a => {
                        const risk = a.rebaResults?.riskLevel || { color: '#64748B', level: '-' };
                        return `
                        <tr>
                            <td>${new Date(a.timestamp).toLocaleDateString('ko-KR')}</td>
                            <td>${a.basicInfo?.department || '-'}</td>
                            <td>${a.basicInfo?.taskName || '-'}</td>
                            <td>
                                <span class="score-pill" style="background:${risk.color}20; color:${risk.color}">
                                    ${a.rebaResults?.finalScore || '-'}
                                </span>
                            </td>
                            <td style="color:${risk.color}">${risk.level}</td>
                            <td>
                                <button class="btn btn-ghost btn-sm" onclick="App.deleteAssessment('${a.id}')">🗑️</button>
                            </td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        `;
    }

    function deleteAssessment(id) {
        if (!confirm('이 평가 데이터를 삭제하시겠습니까?')) return;
        savedAssessments = savedAssessments.filter(a => a.id !== id);
        localStorage.setItem('ergoReba_assessments', JSON.stringify(savedAssessments));
        updateDashboardStats();
        showToast('평가 데이터가 삭제되었습니다.', 'info');
    }

    function resetAssessment() {
        if (!confirm('현재 평가를 초기화하시겠습니까? 저장하지 않은 데이터는 삭제됩니다.')) return;

        assessmentData = {
            basicInfo: {},
            workCondition: { taskLoadItems: [] },
            photos: {},
            analysisResults: {},
            rebaInput: {},
            rebaResults: null,
            hazardAnalysis: { items: [], recommendations: '' }
        };

        // Reset forms
        document.querySelectorAll('.form-input, .form-textarea').forEach(el => {
            if (el.type === 'date') {
                el.value = new Date().toISOString().split('T')[0];
            } else {
                el.value = '';
            }
        });
        document.querySelectorAll('.form-select').forEach(el => el.selectedIndex = 0);
        document.querySelectorAll('input[type="checkbox"]').forEach(el => {
            el.checked = el.id === 'input-bilateral'; // Keep bilateral checked by default
        });

        // Reset photos
        [1, 2].forEach(n => removePhoto(n));

        // Reset analysis
        document.getElementById('analysis-results')?.classList.add('hidden');

        // Reset REBA inputs
        document.getElementById('input-trunk-angle').value = 0;
        document.getElementById('input-neck-angle').value = 0;
        document.getElementById('input-knee-angle').value = 0;
        document.getElementById('input-upperarm-angle').value = 0;
        document.getElementById('input-lowerarm-angle').value = 90;
        document.getElementById('input-wrist-angle').value = 0;

        recalculateREBA();
        navigateTo('dashboard');
        showToast('평가가 초기화되었습니다.', 'info');
    }

    function saveAndFinish() {
        saveToLocal();
        navigateTo('dashboard');
        showToast('✅ 평가가 완료되어 저장되었습니다!', 'success');
    }

    // ─── Google Sheets ───
    function saveGoogleSheetsURL() {
        const url = document.getElementById('sheets-url')?.value?.trim();
        if (!url) {
            showToast('URL을 입력해주세요.', 'warning');
            return;
        }
        localStorage.setItem('ergoReba_sheetsURL', url);
        googleSheetsURL = url;
        showToast('Google Sheets URL이 저장되었습니다!', 'success');
        updateSheetsStatus();
    }

    function loadGoogleSheetsURL() {
        googleSheetsURL = localStorage.getItem('ergoReba_sheetsURL') || '';
        const urlInput = document.getElementById('sheets-url');
        if (urlInput && googleSheetsURL) urlInput.value = googleSheetsURL;
    }

    function updateSheetsStatus() {
        const dot = document.getElementById('sheets-status-dot');
        const text = document.getElementById('sheets-status-text');
        const btn = document.getElementById('submit-sheets-btn');

        if (googleSheetsURL) {
            dot?.classList.add('connected');
            if (text) text.textContent = 'Google Sheets 연동됨';
            if (btn) btn.disabled = false;
        } else {
            dot?.classList.remove('connected');
            if (text) text.textContent = 'Google Sheets 미연동 (설정에서 URL을 입력하세요)';
            if (btn) btn.disabled = true;
        }
    }

    async function submitToSheets() {
        if (!googleSheetsURL) {
            showToast('Google Sheets URL을 먼저 설정해주세요.', 'warning');
            return;
        }

        collectFormData();
        showLoading('Google Sheets에 데이터를 전송하고 있습니다...');

        try {
            const sheetsData = ReportGenerator.prepareForSheets(assessmentData);
            // Add photos (as base64)
            sheetsData.photo1 = assessmentData.photos.photo1 || '';
            sheetsData.photo2 = assessmentData.photos.photo2 || '';

            const response = await fetch(googleSheetsURL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(sheetsData)
            });

            showToast('✅ 데이터가 Google Sheets에 전송되었습니다!', 'success');
        } catch (error) {
            console.error('Sheets submission error:', error);
            showToast('전송 중 오류가 발생했습니다. URL을 확인해주세요.', 'error');
        } finally {
            hideLoading();
        }
    }

    function copyGASCode() {
        const code = document.getElementById('gas-code')?.textContent;
        if (code) {
            navigator.clipboard.writeText(code).then(() => {
                showToast('Google Apps Script 코드가 클립보드에 복사되었습니다!', 'success');
            }).catch(() => {
                showToast('복사에 실패했습니다. 코드를 수동으로 선택해주세요.', 'error');
            });
        }
    }

    // ─── UI Helpers ───
    function showLoading(text = '처리 중...') {
        const overlay = document.getElementById('loading-overlay');
        const textEl = document.getElementById('loading-text');
        if (textEl) textEl.textContent = text;
        overlay.classList.add('active');
    }

    function hideLoading() {
        document.getElementById('loading-overlay').classList.remove('active');
    }

    function setLoadingText(text) {
        const textEl = document.getElementById('loading-text');
        if (textEl) textEl.textContent = text;
    }

    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <span class="toast-icon">${icons[type] || 'ℹ️'}</span>
            <span class="toast-message">${message}</span>
        `;

        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    // ─── Public API ───
    return {
        init,
        navigateTo,
        toggleSidebar,
        toggleChangeSince,
        addTaskLoadRow,
        removeTaskLoadRow,
        calcTaskLoad,
        addHazardRow,
        removeHazardRow,
        handlePhotoSelect,
        handlePhotoDrop,
        removePhoto,
        runAnalysis,
        recalculateREBA,
        refreshReportPreview,
        downloadPDF,
        printReport,
        saveToLocal,
        saveAndFinish,
        resetAssessment,
        deleteAssessment,
        submitToSheets,
        saveGoogleSheetsURL,
        copyGASCode,
        showToast
    };
})();

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => App.init());
