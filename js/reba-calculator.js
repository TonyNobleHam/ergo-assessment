/**
 * REBA (Rapid Entire Body Assessment) Calculator
 * Complete scoring engine with Tables A, B, C
 */

const REBACalculator = (() => {

    // ─── Table A: Trunk × Neck × Legs ───
    // tableA[trunk-1][neck-1][legs-1]
    const TABLE_A = [
        // Trunk 1
        [[1, 2, 3, 4], [1, 2, 3, 4], [3, 3, 5, 6]],
        // Trunk 2
        [[2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7]],
        // Trunk 3
        [[2, 4, 5, 6], [4, 5, 6, 7], [5, 6, 7, 8]],
        // Trunk 4
        [[3, 5, 6, 7], [5, 6, 7, 8], [6, 7, 8, 9]],
        // Trunk 5
        [[4, 6, 7, 8], [6, 7, 8, 9], [7, 8, 9, 9]]
    ];

    // ─── Table B: Upper Arms × Lower Arms × Wrists ───
    // tableB[upperArm-1][lowerArm-1][wrist-1]
    const TABLE_B = [
        // Upper Arm 1
        [[1, 2, 2], [1, 2, 3]],
        // Upper Arm 2
        [[1, 2, 3], [2, 3, 4]],
        // Upper Arm 3
        [[3, 4, 5], [4, 5, 5]],
        // Upper Arm 4
        [[4, 5, 5], [5, 6, 7]],
        // Upper Arm 5
        [[6, 7, 8], [7, 8, 8]],
        // Upper Arm 6
        [[7, 8, 8], [8, 9, 9]]
    ];

    // ─── Table C: Score A × Score B ───
    // tableC[scoreA-1][scoreB-1]
    const TABLE_C = [
        [1, 1, 1, 2, 3, 3, 4, 5, 6, 7, 7, 7],
        [1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8],
        [2, 3, 3, 3, 4, 5, 6, 7, 7, 8, 8, 8],
        [3, 4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9],
        [4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9, 9],
        [6, 6, 6, 7, 8, 8, 9, 9, 10, 10, 10, 10],
        [7, 7, 7, 8, 9, 9, 9, 10, 10, 11, 11, 11],
        [8, 8, 8, 9, 10, 10, 10, 10, 10, 11, 11, 11],
        [9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12],
        [10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12, 12],
        [11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12],
        [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12]
    ];

    // ─── Risk Levels ───
    const RISK_LEVELS = [
        { min: 1, max: 1, level: '무시가능', action: '조치 불필요', color: '#22C55E', actionLevel: 0 },
        { min: 2, max: 3, level: '낮음', action: '변경 고려 필요', color: '#84CC16', actionLevel: 1 },
        { min: 4, max: 7, level: '중간', action: '추가 조사 및 변경 필요', color: '#F59E0B', actionLevel: 2 },
        { min: 8, max: 10, level: '높음', action: '조사 및 변경 즉시 시행', color: '#EF4444', actionLevel: 3 },
        { min: 11, max: 15, level: '매우 높음', action: '즉각적인 변경 필요', color: '#9333EA', actionLevel: 4 }
    ];

    /**
     * Calculate trunk score from angle
     * @param {number} angle - trunk flexion angle in degrees
     * @param {boolean} twisted - trunk is twisted
     * @param {boolean} sideBent - trunk is side-bent
     */
    function getTrunkScore(angle, twisted = false, sideBent = false) {
        let score;
        if (angle === 0) {
            score = 1;
        } else if (angle > 0 && angle <= 20) {
            score = 2;
        } else if (angle > 20 && angle <= 60) {
            score = 3;
        } else if (angle > 60) {
            score = 4;
        } else if (angle < 0) {
            // Extension
            score = 2;
        } else {
            score = 1;
        }
        if (twisted || sideBent) score += 1;
        return Math.min(score, 5);
    }

    /**
     * Calculate neck score from angle
     * @param {number} angle - neck flexion angle in degrees
     * @param {boolean} twisted - neck is twisted
     * @param {boolean} sideBent - neck is side-bent
     */
    function getNeckScore(angle, twisted = false, sideBent = false) {
        let score;
        if (angle >= 0 && angle <= 20) {
            score = 1;
        } else {
            score = 2; // >20° flexion or extension
        }
        if (twisted || sideBent) score += 1;
        return Math.min(score, 3);
    }

    /**
     * Calculate legs score
     * @param {boolean} bilateral - weight on both legs
     * @param {number} kneeAngle - knee flexion angle in degrees
     */
    function getLegsScore(bilateral = true, kneeAngle = 0) {
        let score = bilateral ? 1 : 2;
        if (kneeAngle >= 30 && kneeAngle <= 60) {
            score += 1;
        } else if (kneeAngle > 60) {
            score += 2;
        }
        return Math.min(score, 4);
    }

    /**
     * Calculate upper arm score
     * @param {number} angle - shoulder flexion/extension angle
     * @param {boolean} abducted - arm is abducted
     * @param {boolean} shoulderRaised - shoulder is raised
     * @param {boolean} armSupported - arm is leaning/supported
     */
    function getUpperArmScore(angle, abducted = false, shoulderRaised = false, armSupported = false) {
        let score;
        const absAngle = Math.abs(angle);
        if (absAngle <= 20) {
            score = 1;
        } else if (absAngle > 20 && absAngle <= 45) {
            score = 2;
        } else if (absAngle > 45 && absAngle <= 90) {
            score = 3;
        } else {
            score = 4;
        }
        if (abducted) score += 1;
        if (shoulderRaised) score += 1;
        if (armSupported) score -= 1;
        return Math.max(1, Math.min(score, 6));
    }

    /**
     * Calculate lower arm score
     * @param {number} angle - elbow flexion angle
     */
    function getLowerArmScore(angle) {
        if (angle >= 60 && angle <= 100) {
            return 1;
        }
        return 2;
    }

    /**
     * Calculate wrist score
     * @param {number} angle - wrist flexion/extension angle
     * @param {boolean} twisted - wrist is twisted/deviated
     */
    function getWristScore(angle, twisted = false) {
        let score;
        const absAngle = Math.abs(angle);
        if (absAngle <= 15) {
            score = 1;
        } else {
            score = 2;
        }
        if (twisted) score += 1;
        return Math.min(score, 3);
    }

    /**
     * Get load/force score
     * @param {number} load - load weight in kg
     * @param {boolean} sudden - sudden/rapid buildup
     */
    function getLoadScore(load, sudden = false) {
        let score;
        if (load < 5) {
            score = 0;
        } else if (load <= 10) {
            score = 1;
        } else {
            score = 2;
        }
        if (sudden) score += 1;
        return score;
    }

    /**
     * Get coupling score
     * @param {string} quality - 'good', 'fair', 'poor', 'unacceptable'
     */
    function getCouplingScore(quality) {
        const scores = { 'good': 0, 'fair': 1, 'poor': 2, 'unacceptable': 3 };
        return scores[quality] || 0;
    }

    /**
     * Get activity score
     * @param {boolean} staticPosture - held for >1 min
     * @param {boolean} repetitive - repeated >4x/min
     * @param {boolean} rapidChange - rapid large range of motion changes
     */
    function getActivityScore(staticPosture = false, repetitive = false, rapidChange = false) {
        let score = 0;
        if (staticPosture) score += 1;
        if (repetitive) score += 1;
        if (rapidChange) score += 1;
        return score;
    }

    /**
     * Look up Table A score
     */
    function lookupTableA(trunkScore, neckScore, legsScore) {
        const t = Math.min(Math.max(trunkScore, 1), 5) - 1;
        const n = Math.min(Math.max(neckScore, 1), 3) - 1;
        const l = Math.min(Math.max(legsScore, 1), 4) - 1;
        return TABLE_A[t][n][l];
    }

    /**
     * Look up Table B score
     */
    function lookupTableB(upperArmScore, lowerArmScore, wristScore) {
        const u = Math.min(Math.max(upperArmScore, 1), 6) - 1;
        const la = Math.min(Math.max(lowerArmScore, 1), 2) - 1;
        const w = Math.min(Math.max(wristScore, 1), 3) - 1;
        return TABLE_B[u][la][w];
    }

    /**
     * Look up Table C score
     */
    function lookupTableC(scoreA, scoreB) {
        const a = Math.min(Math.max(scoreA, 1), 12) - 1;
        const b = Math.min(Math.max(scoreB, 1), 12) - 1;
        return TABLE_C[a][b];
    }

    /**
     * Get risk level from final REBA score
     */
    function getRiskLevel(finalScore) {
        for (const level of RISK_LEVELS) {
            if (finalScore >= level.min && finalScore <= level.max) {
                return level;
            }
        }
        return RISK_LEVELS[RISK_LEVELS.length - 1];
    }

    /**
     * Calculate complete REBA assessment
     * @param {Object} input - all input parameters
     */
    function calculate(input) {
        // Individual scores
        const trunkScore = getTrunkScore(input.trunkAngle, input.trunkTwisted, input.trunkSideBent);
        const neckScore = getNeckScore(input.neckAngle, input.neckTwisted, input.neckSideBent);
        const legsScore = getLegsScore(input.legsBilateral, input.kneeAngle);
        const upperArmScore = getUpperArmScore(input.upperArmAngle, input.armAbducted, input.shoulderRaised, input.armSupported);
        const lowerArmScore = getLowerArmScore(input.lowerArmAngle);
        const wristScore = getWristScore(input.wristAngle, input.wristTwisted);

        // Table lookups
        const tableAScore = lookupTableA(trunkScore, neckScore, legsScore);
        const tableBScore = lookupTableB(upperArmScore, lowerArmScore, wristScore);

        // Add adjustments
        const loadScore = getLoadScore(input.loadWeight || 0, input.loadSudden || false);
        const couplingScore = getCouplingScore(input.couplingQuality || 'good');
        const activityScore = getActivityScore(input.staticPosture, input.repetitive, input.rapidChange);

        const scoreA = tableAScore + loadScore;
        const scoreB = tableBScore + couplingScore;

        // Final score
        const scoreC = lookupTableC(scoreA, scoreB);
        const finalScore = scoreC + activityScore;
        const riskLevel = getRiskLevel(finalScore);

        return {
            // Individual segment scores
            segments: {
                trunk: trunkScore,
                neck: neckScore,
                legs: legsScore,
                upperArm: upperArmScore,
                lowerArm: lowerArmScore,
                wrist: wristScore
            },
            // Group scores
            tableAScore,
            tableBScore,
            // Adjustments
            loadScore,
            couplingScore,
            activityScore,
            // Combined scores
            scoreA,
            scoreB,
            scoreC,
            // Final
            finalScore: Math.min(finalScore, 15),
            riskLevel
        };
    }

    /**
     * Convert angles from pose analysis to REBA input
     * @param {Object} angles - detected angles from pose analysis
     */
    function anglesFromPose(angles) {
        return {
            trunkAngle: angles.trunk || 0,
            trunkTwisted: false,
            trunkSideBent: false,
            neckAngle: angles.neck || 0,
            neckTwisted: false,
            neckSideBent: false,
            legsBilateral: true,
            kneeAngle: angles.knee || 0,
            upperArmAngle: angles.upperArm || 0,
            armAbducted: false,
            shoulderRaised: false,
            armSupported: false,
            lowerArmAngle: angles.lowerArm || 90,
            wristAngle: angles.wrist || 0,
            wristTwisted: false,
            loadWeight: 0,
            loadSudden: false,
            couplingQuality: 'good',
            staticPosture: false,
            repetitive: false,
            rapidChange: false
        };
    }

    /**
     * Get color for a specific body segment based on its score
     */
    function getSegmentColor(segmentName, score) {
        const maxScores = {
            trunk: 5, neck: 3, legs: 4,
            upperArm: 6, lowerArm: 2, wrist: 3
        };
        const max = maxScores[segmentName] || 5;
        const ratio = (score - 1) / (max - 1);

        if (ratio <= 0.25) return '#22C55E'; // Green
        if (ratio <= 0.5) return '#F59E0B';  // Yellow/Orange
        if (ratio <= 0.75) return '#EF4444'; // Red
        return '#9333EA'; // Purple
    }

    return {
        calculate,
        anglesFromPose,
        getTrunkScore,
        getNeckScore,
        getLegsScore,
        getUpperArmScore,
        getLowerArmScore,
        getWristScore,
        getLoadScore,
        getCouplingScore,
        getActivityScore,
        getRiskLevel,
        getSegmentColor,
        RISK_LEVELS
    };
})();
