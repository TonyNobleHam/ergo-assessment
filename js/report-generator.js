/**
 * Report Generator - PDF report compilation
 * Uses html2canvas + jsPDF for PDF generation
 */

const ReportGenerator = (() => {

    /**
     * Generate the HTML content for the printable report
     */
    function generateReportHTML(assessmentData) {
        const { basicInfo, workCondition, rebaResults, photos, hazardAnalysis } = assessmentData;
        const riskLevel = rebaResults?.riskLevel || { level: '-', color: '#6366F1', action: '-' };
        const now = new Date();
        const dateStr = basicInfo?.surveyDate || now.toLocaleDateString('ko-KR');

        return `
        <div class="report-container" id="report-print-area">
            <!-- Cover Page -->
            <div class="report-page report-cover">
                <div class="report-cover-content">
                    <div class="report-logo">⚙️</div>
                    <h1>근골격계 유해요인 조사</h1>
                    <h2>REBA 인체공학적 자세 평가 보고서</h2>
                    <div class="report-cover-divider"></div>
                    <div class="report-cover-info">
                        <div class="report-cover-row">
                            <span>부서명</span>
                            <span>${basicInfo?.department || '-'}</span>
                        </div>
                        <div class="report-cover-row">
                            <span>작업공정명</span>
                            <span>${basicInfo?.processName || '-'}</span>
                        </div>
                        <div class="report-cover-row">
                            <span>작업명</span>
                            <span>${basicInfo?.taskName || '-'}</span>
                        </div>
                        <div class="report-cover-row">
                            <span>조사자</span>
                            <span>${basicInfo?.investigator || '-'}</span>
                        </div>
                        <div class="report-cover-row">
                            <span>조사일시</span>
                            <span>${dateStr}</span>
                        </div>
                    </div>
                    <div class="reba-score-badge" style="background: ${riskLevel.color}20; border: 2px solid ${riskLevel.color}">
                        <span class="reba-score-number" style="color: ${riskLevel.color}">REBA ${rebaResults?.finalScore || '-'}</span>
                        <span class="reba-score-label">위험수준: ${riskLevel.level}</span>
                    </div>
                </div>
            </div>

            <!-- Page 1: Basic Survey Form -->
            <div class="report-page">
                <h2 class="report-section-title">유해요인 기본조사표</h2>
                <table class="report-table">
                    <tr>
                        <th style="width:120px">조사 구분</th>
                        <td colspan="3">
                            ${basicInfo?.surveyType === 'regular' ? '☑ 정기조사' : '☐ 정기조사'} &nbsp;
                            ${basicInfo?.surveyType === 'irregular' ? '☑ 수시조사' : '☐ 수시조사'}
                            ${basicInfo?.surveyType === 'irregular' ? `(${basicInfo?.irregularReason || ''})` : ''}
                        </td>
                    </tr>
                    <tr>
                        <th>조사 일시</th>
                        <td>${dateStr}</td>
                        <th style="width:80px">조사자</th>
                        <td>${basicInfo?.investigator || '-'}</td>
                    </tr>
                    <tr>
                        <th>부서명</th>
                        <td colspan="3">${basicInfo?.department || '-'}</td>
                    </tr>
                    <tr>
                        <th>작업공정명</th>
                        <td colspan="3">${basicInfo?.processName || '-'}</td>
                    </tr>
                    <tr>
                        <th>작업명</th>
                        <td colspan="3">${basicInfo?.taskName || '-'}</td>
                    </tr>
                </table>

                <h3 class="report-subsection">가. 작업장 상황 조사</h3>
                <table class="report-table">
                    <tr>
                        <th style="width:100px">작업 설비</th>
                        <td>${renderChangeStatus(workCondition?.equipment)}</td>
                    </tr>
                    <tr>
                        <th>작업량</th>
                        <td>${renderChangeStatus(workCondition?.workload)}</td>
                    </tr>
                    <tr>
                        <th>작업 속도</th>
                        <td>${renderChangeStatus(workCondition?.workSpeed)}</td>
                    </tr>
                    <tr>
                        <th>업무 변화</th>
                        <td>${renderChangeStatus(workCondition?.taskChange)}</td>
                    </tr>
                </table>

                <h3 class="report-subsection">나. 작업조건 조사</h3>
                <table class="report-table">
                    <tr>
                        <th>직종명</th>
                        <td colspan="3">${workCondition?.jobTitle || '-'}</td>
                    </tr>
                    <tr>
                        <th>작업내용</th>
                        <td colspan="3">${workCondition?.taskDescription || '-'}</td>
                    </tr>
                </table>
                ${workCondition?.taskLoadItems?.length ? `
                <table class="report-table" style="margin-top:8px">
                    <thead>
                        <tr>
                            <th>작업내용</th>
                            <th style="width:100px">작업부하(A)</th>
                            <th style="width:100px">작업빈도(B)</th>
                            <th style="width:100px">총점수(A×B)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${workCondition.taskLoadItems.map(item => `
                        <tr>
                            <td>${item.name || ''}</td>
                            <td style="text-align:center">${item.load || ''}</td>
                            <td style="text-align:center">${item.frequency || ''}</td>
                            <td style="text-align:center">${(item.load && item.frequency) ? item.load * item.frequency : ''}</td>
                        </tr>
                        `).join('')}
                    </tbody>
                </table>
                ` : ''}
            </div>

            <!-- Page 2: Photos + REBA Analysis -->
            <div class="report-page">
                <h2 class="report-section-title">3단계: 유해요인 및 원인 평가서</h2>

                <div class="report-photos-section">
                    <h3 class="report-subsection">유해요인 설명 - 작업 사진</h3>
                    <div class="report-photos-grid">
                        <div class="report-photo-item">
                            <h4>작업 1</h4>
                            ${photos?.photo1 ? `<img src="${photos.photo1}" alt="작업1 사진" class="report-photo-img"/>` : '<div class="report-photo-placeholder">사진 없음</div>'}
                        </div>
                        <div class="report-photo-item">
                            <h4>작업 2</h4>
                            ${photos?.photo2 ? `<img src="${photos.photo2}" alt="작업2 사진" class="report-photo-img"/>` : '<div class="report-photo-placeholder">사진 없음</div>'}
                        </div>
                    </div>
                    ${photos?.analysis1 ? `
                    <h4 style="margin-top:16px">AI 분석 결과</h4>
                    <div class="report-photos-grid">
                        <div class="report-photo-item">
                            <img src="${photos.analysis1}" alt="분석1" class="report-photo-img"/>
                        </div>
                        ${photos?.analysis2 ? `
                        <div class="report-photo-item">
                            <img src="${photos.analysis2}" alt="분석2" class="report-photo-img"/>
                        </div>` : ''}
                    </div>
                    ` : ''}
                </div>

                <h3 class="report-subsection" style="margin-top:24px">REBA 평가 결과</h3>
                <div class="report-reba-summary">
                    <div class="report-reba-score-card" style="border-color: ${riskLevel.color}">
                        <div class="report-reba-final" style="color: ${riskLevel.color}">${rebaResults?.finalScore || '-'}</div>
                        <div class="report-reba-level" style="color: ${riskLevel.color}">${riskLevel.level}</div>
                        <div class="report-reba-action">${riskLevel.action}</div>
                    </div>
                    <div class="report-reba-details">
                        <table class="report-table">
                            <thead>
                                <tr>
                                    <th colspan="2">Group A (몸통/목/다리)</th>
                                    <th colspan="2">Group B (상지)</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td>몸통(Trunk)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.trunk || '-'}</td>
                                    <td>상완(Upper Arm)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.upperArm || '-'}</td>
                                </tr>
                                <tr>
                                    <td>목(Neck)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.neck || '-'}</td>
                                    <td>전완(Lower Arm)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.lowerArm || '-'}</td>
                                </tr>
                                <tr>
                                    <td>다리(Legs)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.legs || '-'}</td>
                                    <td>손목(Wrist)</td>
                                    <td style="text-align:center">${rebaResults?.segments?.wrist || '-'}</td>
                                </tr>
                                <tr>
                                    <th>Table A 점수</th>
                                    <td style="text-align:center">${rebaResults?.tableAScore || '-'}</td>
                                    <th>Table B 점수</th>
                                    <td style="text-align:center">${rebaResults?.tableBScore || '-'}</td>
                                </tr>
                                <tr>
                                    <td>하중/힘 점수</td>
                                    <td style="text-align:center">+${rebaResults?.loadScore || 0}</td>
                                    <td>커플링 점수</td>
                                    <td style="text-align:center">+${rebaResults?.couplingScore || 0}</td>
                                </tr>
                                <tr>
                                    <th>Score A</th>
                                    <td style="text-align:center;font-weight:bold">${rebaResults?.scoreA || '-'}</td>
                                    <th>Score B</th>
                                    <td style="text-align:center;font-weight:bold">${rebaResults?.scoreB || '-'}</td>
                                </tr>
                            </tbody>
                        </table>
                        <table class="report-table" style="margin-top:8px">
                            <tr>
                                <th>Score C (Table C)</th>
                                <td style="text-align:center">${rebaResults?.scoreC || '-'}</td>
                            </tr>
                            <tr>
                                <td>활동 점수</td>
                                <td style="text-align:center">+${rebaResults?.activityScore || 0}</td>
                            </tr>
                            <tr>
                                <th style="font-size:16px">최종 REBA 점수</th>
                                <td style="text-align:center;font-size:20px;font-weight:bold;color:${riskLevel.color}">${rebaResults?.finalScore || '-'}</td>
                            </tr>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Page 3: Hazard Analysis -->
            <div class="report-page">
                <h2 class="report-section-title">유해요인 원인분석 및 개선 권고</h2>
                ${hazardAnalysis?.items?.length ? `
                <table class="report-table">
                    <thead>
                        <tr>
                            <th>유해요인</th>
                            <th>유해요인에 대한 원인</th>
                            <th style="width:80px">위험도</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${hazardAnalysis.items.map(item => `
                        <tr>
                            <td>${item.factor || ''}</td>
                            <td>${item.cause || ''}</td>
                            <td style="text-align:center">${item.severity || ''}</td>
                        </tr>
                        `).join('')}
                    </tbody>
                </table>
                ` : '<p>유해요인 원인분석 데이터가 없습니다.</p>'}

                ${hazardAnalysis?.recommendations ? `
                <h3 class="report-subsection" style="margin-top:24px">개선 권고사항</h3>
                <div class="report-recommendations">
                    ${hazardAnalysis.recommendations}
                </div>
                ` : ''}

                <div class="report-footer">
                    <div class="report-signature">
                        <div class="report-signature-line">
                            <span>조사자: </span>
                            <span class="report-sig-blank">${basicInfo?.investigator || ''}</span>
                            <span> (서명)</span>
                        </div>
                        <div class="report-signature-line">
                            <span>조사일: </span>
                            <span class="report-sig-blank">${dateStr}</span>
                        </div>
                    </div>
                    <p class="report-disclaimer">
                        ※ 본 보고서의 AI 자세 분석 결과는 참고용이며, 전문 인체공학 평가를 대체하지 않습니다.
                        최종 판단은 자격이 있는 산업보건 전문가가 수행해야 합니다.
                    </p>
                </div>
            </div>
        </div>
        `;
    }

    function renderChangeStatus(data) {
        if (!data) return '변화 없음';
        if (data.status === 'unchanged') return '☑ 변화 없음';
        if (data.status === 'changed') return `☑ 변화 있음 (${data.since || ''})`;
        if (data.status === 'decreased') return `줄음 (${data.since || ''})`;
        if (data.status === 'increased') return `늘어남 (${data.since || ''})`;
        return data.status || '변화 없음';
    }

    /**
     * Generate and download PDF report
     */
    async function downloadPDF(assessmentData) {
        // Show report in a container for capture
        const reportContainer = document.getElementById('report-preview-content');
        if (!reportContainer) {
            console.error('Report preview container not found');
            return;
        }

        reportContainer.innerHTML = generateReportHTML(assessmentData);

        // Wait for images to load
        await Promise.all(
            Array.from(reportContainer.querySelectorAll('img')).map(img => {
                if (img.complete) return Promise.resolve();
                return new Promise(resolve => {
                    img.onload = resolve;
                    img.onerror = resolve;
                });
            })
        );

        try {
            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pages = reportContainer.querySelectorAll('.report-page');

            for (let i = 0; i < pages.length; i++) {
                if (i > 0) pdf.addPage();
                const canvas = await html2canvas(pages[i], {
                    scale: 2,
                    useCORS: true,
                    allowTaint: true,
                    backgroundColor: '#FFFFFF',
                    width: pages[i].scrollWidth,
                    height: pages[i].scrollHeight
                });
                const imgData = canvas.toDataURL('image/jpeg', 0.95);
                const pageWidth = pdf.internal.pageSize.getWidth();
                const pageHeight = pdf.internal.pageSize.getHeight();
                const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
                const imgWidth = canvas.width * ratio;
                const imgHeight = canvas.height * ratio;
                pdf.addImage(imgData, 'JPEG', (pageWidth - imgWidth) / 2, 5, imgWidth, imgHeight - 10);
            }

            const filename = `REBA_평가보고서_${assessmentData.basicInfo?.department || '부서'}_${new Date().toISOString().slice(0, 10)}.pdf`;
            pdf.save(filename);
            return true;
        } catch (error) {
            console.error('PDF generation failed:', error);
            alert('PDF 생성에 실패했습니다. 인쇄 기능을 이용해주세요.');
            return false;
        }
    }

    /**
     * Print the report
     */
    function printReport(assessmentData) {
        const printWindow = window.open('', '_blank');
        const html = generateReportHTML(assessmentData);

        printWindow.document.write(`
            <!DOCTYPE html>
            <html lang="ko">
            <head>
                <meta charset="UTF-8">
                <title>REBA 평가 보고서</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500;600;700&display=swap');
                    * { margin: 0; padding: 0; box-sizing: border-box; }
                    body { font-family: 'Noto Sans KR', sans-serif; font-size: 11pt; color: #1a1a2e; background: #fff; }
                    .report-container { max-width: 210mm; margin: 0 auto; }
                    .report-page { padding: 20mm 15mm; page-break-after: always; min-height: 270mm; }
                    .report-page:last-child { page-break-after: auto; }
                    .report-cover { text-align: center; display: flex; align-items: center; justify-content: center; }
                    .report-cover-content { width: 100%; }
                    .report-logo { font-size: 60px; margin-bottom: 30px; }
                    .report-cover h1 { font-size: 26pt; font-weight: 700; margin-bottom: 8px; color: #1a1a2e; }
                    .report-cover h2 { font-size: 16pt; font-weight: 400; color: #555; margin-bottom: 30px; }
                    .report-cover-divider { width: 60%; margin: 20px auto; height: 2px; background: linear-gradient(90deg, transparent, #6366F1, transparent); }
                    .report-cover-info { text-align: left; max-width: 360px; margin: 30px auto; }
                    .report-cover-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
                    .report-cover-row span:first-child { font-weight: 600; color: #555; }
                    .reba-score-badge { display: inline-block; padding: 16px 32px; border-radius: 12px; margin-top: 30px; text-align:center; }
                    .reba-score-number { display: block; font-size: 28pt; font-weight: 800; }
                    .reba-score-label { font-size: 11pt; color: #555; }
                    .report-section-title { font-size: 16pt; font-weight: 700; color: #1a1a2e; border-bottom: 3px solid #6366F1; padding-bottom: 8px; margin-bottom: 16px; }
                    .report-subsection { font-size: 12pt; font-weight: 600; color: #333; margin: 16px 0 8px; padding-left: 8px; border-left: 4px solid #6366F1; }
                    .report-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10pt; }
                    .report-table th, .report-table td { border: 1px solid #ccc; padding: 6px 8px; }
                    .report-table th { background: #f0f0f5; font-weight: 600; text-align: left; }
                    .report-photos-grid { display: flex; gap: 16px; }
                    .report-photo-item { flex: 1; text-align: center; }
                    .report-photo-item h4 { margin-bottom: 8px; }
                    .report-photo-img { max-width: 100%; max-height: 200px; object-fit: contain; border: 1px solid #ddd; border-radius: 4px; }
                    .report-photo-placeholder { width: 100%; height: 150px; display: flex; align-items: center; justify-content: center; border: 2px dashed #ccc; color: #999; border-radius: 4px; }
                    .report-reba-summary { display: flex; gap: 24px; align-items: flex-start; }
                    .report-reba-score-card { padding: 20px; text-align: center; border: 3px solid; border-radius: 12px; min-width: 140px; }
                    .report-reba-final { font-size: 40pt; font-weight: 900; line-height: 1; }
                    .report-reba-level { font-size: 14pt; font-weight: 700; margin-top: 4px; }
                    .report-reba-action { font-size: 9pt; color: #555; margin-top: 4px; }
                    .report-reba-details { flex: 1; }
                    .report-footer { margin-top: 40px; padding-top: 20px; border-top: 2px solid #eee; }
                    .report-signature { margin-bottom: 20px; }
                    .report-signature-line { margin: 8px 0; font-size: 11pt; }
                    .report-sig-blank { display: inline-block; min-width: 150px; border-bottom: 1px solid #333; padding: 0 8px; }
                    .report-recommendations { background: #f8f9ff; padding: 12px 16px; border-radius: 8px; border-left: 4px solid #6366F1; white-space: pre-wrap; }
                    .report-disclaimer { font-size: 8pt; color: #888; margin-top: 20px; font-style: italic; }
                    @media print {
                        .report-page { page-break-after: always; padding: 15mm 12mm; }
                    }
                </style>
            </head>
            <body>${html}</body>
            </html>
        `);

        printWindow.document.close();
        setTimeout(() => printWindow.print(), 500);
    }

    /**
     * Prepare data for Google Sheets submission
     */
    function prepareForSheets(assessmentData) {
        const { basicInfo, workCondition, rebaResults } = assessmentData;
        return {
            surveyDate: basicInfo?.surveyDate || new Date().toISOString(),
            surveyType: basicInfo?.surveyType || '',
            investigator: basicInfo?.investigator || '',
            department: basicInfo?.department || '',
            processName: basicInfo?.processName || '',
            taskName: basicInfo?.taskName || '',
            jobTitle: workCondition?.jobTitle || '',
            taskDescription: workCondition?.taskDescription || '',
            trunkScore: rebaResults?.segments?.trunk || 0,
            neckScore: rebaResults?.segments?.neck || 0,
            legsScore: rebaResults?.segments?.legs || 0,
            upperArmScore: rebaResults?.segments?.upperArm || 0,
            lowerArmScore: rebaResults?.segments?.lowerArm || 0,
            wristScore: rebaResults?.segments?.wrist || 0,
            tableAScore: rebaResults?.tableAScore || 0,
            tableBScore: rebaResults?.tableBScore || 0,
            scoreA: rebaResults?.scoreA || 0,
            scoreB: rebaResults?.scoreB || 0,
            scoreC: rebaResults?.scoreC || 0,
            finalScore: rebaResults?.finalScore || 0,
            riskLevel: rebaResults?.riskLevel?.level || '',
            actionRequired: rebaResults?.riskLevel?.action || ''
        };
    }

    return {
        generateReportHTML,
        downloadPDF,
        printReport,
        prepareForSheets
    };
})();
