/**
 * Pose Analyzer - MediaPipe Pose Landmarker Integration
 * Detects body landmarks and calculates REBA-relevant angles
 */

const PoseAnalyzer = (() => {
    let poseLandmarker = null;
    let isInitialized = false;
    let initPromise = null;

    // MediaPipe Landmark indices
    const LANDMARKS = {
        NOSE: 0,
        LEFT_EYE_INNER: 1,
        LEFT_EYE: 2,
        LEFT_EYE_OUTER: 3,
        RIGHT_EYE_INNER: 4,
        RIGHT_EYE: 5,
        RIGHT_EYE_OUTER: 6,
        LEFT_EAR: 7,
        RIGHT_EAR: 8,
        MOUTH_LEFT: 9,
        MOUTH_RIGHT: 10,
        LEFT_SHOULDER: 11,
        RIGHT_SHOULDER: 12,
        LEFT_ELBOW: 13,
        RIGHT_ELBOW: 14,
        LEFT_WRIST: 15,
        RIGHT_WRIST: 16,
        LEFT_PINKY: 17,
        RIGHT_PINKY: 18,
        LEFT_INDEX: 19,
        RIGHT_INDEX: 20,
        LEFT_THUMB: 21,
        RIGHT_THUMB: 22,
        LEFT_HIP: 23,
        RIGHT_HIP: 24,
        LEFT_KNEE: 25,
        RIGHT_KNEE: 26,
        LEFT_ANKLE: 27,
        RIGHT_ANKLE: 28,
        LEFT_HEEL: 29,
        RIGHT_HEEL: 30,
        LEFT_FOOT_INDEX: 31,
        RIGHT_FOOT_INDEX: 32
    };

    // Skeleton connections for drawing
    const SKELETON_CONNECTIONS = [
        // Trunk
        [LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER],
        [LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP],
        [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_HIP],
        [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP],
        // Left arm
        [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW],
        [LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST],
        // Right arm
        [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW],
        [LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST],
        // Left leg
        [LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE],
        [LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE],
        // Right leg
        [LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE],
        [LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE],
        // Head
        [LANDMARKS.LEFT_EAR, LANDMARKS.LEFT_SHOULDER],
        [LANDMARKS.RIGHT_EAR, LANDMARKS.RIGHT_SHOULDER],
        // Hands
        [LANDMARKS.LEFT_WRIST, LANDMARKS.LEFT_INDEX],
        [LANDMARKS.RIGHT_WRIST, LANDMARKS.RIGHT_INDEX],
        // Feet
        [LANDMARKS.LEFT_ANKLE, LANDMARKS.LEFT_FOOT_INDEX],
        [LANDMARKS.RIGHT_ANKLE, LANDMARKS.RIGHT_FOOT_INDEX],
    ];

    /**
     * Initialize the MediaPipe Pose Landmarker
     */
    async function initialize() {
        if (initPromise) return initPromise;

        initPromise = (async () => {
            try {
                const { PoseLandmarker, FilesetResolver } = await import(
                    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
                );

                const vision = await FilesetResolver.forVisionTasks(
                    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
                );

                poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
                    baseOptions: {
                        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task',
                        delegate: 'GPU'
                    },
                    runningMode: 'IMAGE',
                    numPoses: 1,
                    minPoseDetectionConfidence: 0.5,
                    minPosePresenceConfidence: 0.5,
                    minTrackingConfidence: 0.5
                });

                isInitialized = true;
                console.log('✅ PoseLandmarker initialized successfully');
                return true;
            } catch (error) {
                console.error('❌ Failed to initialize PoseLandmarker:', error);
                // Fallback to lighter model
                try {
                    const { PoseLandmarker, FilesetResolver } = await import(
                        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
                    );
                    const vision = await FilesetResolver.forVisionTasks(
                        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
                    );
                    poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
                        baseOptions: {
                            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
                            delegate: 'CPU'
                        },
                        runningMode: 'IMAGE',
                        numPoses: 1
                    });
                    isInitialized = true;
                    console.log('✅ PoseLandmarker initialized (lite fallback)');
                    return true;
                } catch (fallbackError) {
                    console.error('❌ Fallback also failed:', fallbackError);
                    throw fallbackError;
                }
            }
        })();

        return initPromise;
    }

    /**
     * Analyze an image and return pose landmarks
     * @param {HTMLImageElement} imageElement
     */
    async function analyzeImage(imageElement) {
        if (!isInitialized) {
            await initialize();
        }

        const result = poseLandmarker.detect(imageElement);

        if (!result.landmarks || result.landmarks.length === 0) {
            throw new Error('자세를 감지할 수 없습니다. 전신이 보이는 사진을 사용해주세요.');
        }

        const landmarks = result.landmarks[0];
        const worldLandmarks = result.worldLandmarks?.[0] || landmarks;

        // Calculate all REBA-relevant angles
        const angles = calculateREBAAngles(landmarks, worldLandmarks);

        return {
            landmarks,
            worldLandmarks,
            angles,
            confidence: getAverageConfidence(landmarks)
        };
    }

    /**
     * Calculate angle between three points (angle at point b)
     */
    function calculateAngle(a, b, c) {
        const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
        let angle = Math.abs((radians * 180.0) / Math.PI);
        if (angle > 180.0) {
            angle = 360 - angle;
        }
        return angle;
    }

    /**
     * Calculate angle between a vector and the vertical axis
     * Returns positive for forward flexion, negative for extension
     */
    function calculateFlexionAngle(top, bottom) {
        const dx = top.x - bottom.x;
        const dy = top.y - bottom.y;
        // Angle from vertical (0° = upright)
        const angle = Math.atan2(dx, -dy) * (180 / Math.PI);
        return angle;
    }

    /**
     * Calculate all REBA-relevant angles from landmarks
     */
    function calculateREBAAngles(landmarks, worldLandmarks) {
        const lm = landmarks;

        // ── Trunk Flexion ──
        // Midpoint of shoulders and hips
        const midShoulder = {
            x: (lm[LANDMARKS.LEFT_SHOULDER].x + lm[LANDMARKS.RIGHT_SHOULDER].x) / 2,
            y: (lm[LANDMARKS.LEFT_SHOULDER].y + lm[LANDMARKS.RIGHT_SHOULDER].y) / 2
        };
        const midHip = {
            x: (lm[LANDMARKS.LEFT_HIP].x + lm[LANDMARKS.RIGHT_HIP].x) / 2,
            y: (lm[LANDMARKS.LEFT_HIP].y + lm[LANDMARKS.RIGHT_HIP].y) / 2
        };
        const trunkAngle = Math.abs(calculateFlexionAngle(midShoulder, midHip));

        // ── Neck Flexion ──
        // Midpoint of ears relative to midpoint of shoulders
        const midEar = {
            x: (lm[LANDMARKS.LEFT_EAR].x + lm[LANDMARKS.RIGHT_EAR].x) / 2,
            y: (lm[LANDMARKS.LEFT_EAR].y + lm[LANDMARKS.RIGHT_EAR].y) / 2
        };
        const neckVector = calculateFlexionAngle(midEar, midShoulder);
        const trunkVector = calculateFlexionAngle(midShoulder, midHip);
        let neckAngle = Math.abs(neckVector - trunkVector);
        if (neckAngle > 180) neckAngle = 360 - neckAngle;

        // ── Knee Flexion (both sides, take average or worse) ──
        const leftKneeAngle = 180 - calculateAngle(
            lm[LANDMARKS.LEFT_HIP], lm[LANDMARKS.LEFT_KNEE], lm[LANDMARKS.LEFT_ANKLE]
        );
        const rightKneeAngle = 180 - calculateAngle(
            lm[LANDMARKS.RIGHT_HIP], lm[LANDMARKS.RIGHT_KNEE], lm[LANDMARKS.RIGHT_ANKLE]
        );
        const kneeAngle = Math.max(leftKneeAngle, rightKneeAngle);

        // ── Upper Arm Flexion (both sides) ──
        const leftUpperArmAngle = calculateAngle(
            lm[LANDMARKS.LEFT_HIP], lm[LANDMARKS.LEFT_SHOULDER], lm[LANDMARKS.LEFT_ELBOW]
        );
        const rightUpperArmAngle = calculateAngle(
            lm[LANDMARKS.RIGHT_HIP], lm[LANDMARKS.RIGHT_SHOULDER], lm[LANDMARKS.RIGHT_ELBOW]
        );
        // Convert to flexion from neutral (arm hanging = 0°)
        const leftUpperArm = Math.abs(180 - leftUpperArmAngle);
        const rightUpperArm = Math.abs(180 - rightUpperArmAngle);
        const upperArmAngle = Math.max(leftUpperArm, rightUpperArm);

        // ── Lower Arm (Elbow) Flexion ──
        const leftElbowAngle = calculateAngle(
            lm[LANDMARKS.LEFT_SHOULDER], lm[LANDMARKS.LEFT_ELBOW], lm[LANDMARKS.LEFT_WRIST]
        );
        const rightElbowAngle = calculateAngle(
            lm[LANDMARKS.RIGHT_SHOULDER], lm[LANDMARKS.RIGHT_ELBOW], lm[LANDMARKS.RIGHT_WRIST]
        );
        const lowerArmAngle = Math.min(leftElbowAngle, rightElbowAngle);

        // ── Wrist Flexion ──
        const leftWristAngle = 180 - calculateAngle(
            lm[LANDMARKS.LEFT_ELBOW], lm[LANDMARKS.LEFT_WRIST], lm[LANDMARKS.LEFT_INDEX]
        );
        const rightWristAngle = 180 - calculateAngle(
            lm[LANDMARKS.RIGHT_ELBOW], lm[LANDMARKS.RIGHT_WRIST], lm[LANDMARKS.RIGHT_INDEX]
        );
        const wristAngle = Math.max(Math.abs(leftWristAngle), Math.abs(rightWristAngle));

        return {
            trunk: Math.round(trunkAngle * 10) / 10,
            neck: Math.round(neckAngle * 10) / 10,
            knee: Math.round(Math.abs(kneeAngle) * 10) / 10,
            upperArm: Math.round(upperArmAngle * 10) / 10,
            lowerArm: Math.round(lowerArmAngle * 10) / 10,
            wrist: Math.round(wristAngle * 10) / 10,
            // Detailed per-side values
            detail: {
                leftUpperArm: Math.round(leftUpperArm * 10) / 10,
                rightUpperArm: Math.round(rightUpperArm * 10) / 10,
                leftElbow: Math.round(leftElbowAngle * 10) / 10,
                rightElbow: Math.round(rightElbowAngle * 10) / 10,
                leftKnee: Math.round(Math.abs(leftKneeAngle) * 10) / 10,
                rightKnee: Math.round(Math.abs(rightKneeAngle) * 10) / 10,
                leftWrist: Math.round(Math.abs(leftWristAngle) * 10) / 10,
                rightWrist: Math.round(Math.abs(rightWristAngle) * 10) / 10
            }
        };
    }

    /**
     * Get average confidence from landmarks
     */
    function getAverageConfidence(landmarks) {
        const sum = landmarks.reduce((acc, lm) => acc + (lm.visibility || 0), 0);
        return Math.round((sum / landmarks.length) * 100);
    }

    /**
     * Draw skeleton overlay on canvas
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array} landmarks - normalized landmarks
     * @param {number} width - canvas width
     * @param {number} height - canvas height
     * @param {Object} segmentScores - REBA segment scores for color coding
     */
    function drawSkeleton(ctx, landmarks, width, height, segmentScores = null) {
        if (!landmarks || landmarks.length === 0) return;

        const getColor = (idx1, idx2) => {
            if (!segmentScores) return '#00FF88';

            // Map connection to body segment
            const isArm = [13, 14, 15, 16].includes(idx1) || [13, 14, 15, 16].includes(idx2);
            const isLeg = [25, 26, 27, 28].includes(idx1) || [25, 26, 27, 28].includes(idx2);
            const isTrunk = [11, 12, 23, 24].includes(idx1) && [11, 12, 23, 24].includes(idx2);
            const isNeck = [7, 8].includes(idx1) || [7, 8].includes(idx2);

            if (isNeck) return REBACalculator.getSegmentColor('neck', segmentScores.neck);
            if (isTrunk) return REBACalculator.getSegmentColor('trunk', segmentScores.trunk);
            if (isArm) return REBACalculator.getSegmentColor('upperArm', segmentScores.upperArm);
            if (isLeg) return REBACalculator.getSegmentColor('legs', segmentScores.legs);
            return '#6366F1';
        };

        // Draw connections
        SKELETON_CONNECTIONS.forEach(([idx1, idx2]) => {
            const p1 = landmarks[idx1];
            const p2 = landmarks[idx2];
            if (!p1 || !p2 || (p1.visibility || 0) < 0.3 || (p2.visibility || 0) < 0.3) return;

            const color = getColor(idx1, idx2);

            ctx.beginPath();
            ctx.moveTo(p1.x * width, p1.y * height);
            ctx.lineTo(p2.x * width, p2.y * height);
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.stroke();

            // Glow effect
            ctx.shadowColor = color;
            ctx.shadowBlur = 8;
            ctx.stroke();
            ctx.shadowBlur = 0;
        });

        // Draw landmark points
        landmarks.forEach((lm, idx) => {
            if ((lm.visibility || 0) < 0.3) return;

            const x = lm.x * width;
            const y = lm.y * height;

            // Main joints (larger dots)
            const isMainJoint = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].includes(idx);
            const radius = isMainJoint ? 6 : 3;

            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = '#6366F1';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }

    /**
     * Draw angle annotations on canvas
     */
    function drawAngles(ctx, landmarks, width, height, angles) {
        if (!landmarks || !angles) return;

        ctx.font = 'bold 13px Inter, sans-serif';
        ctx.textAlign = 'center';

        const annotations = [
            {
                label: `몸통 ${angles.trunk}°`,
                x: ((landmarks[LANDMARKS.LEFT_SHOULDER].x + landmarks[LANDMARKS.RIGHT_SHOULDER].x) / 2) * width,
                y: ((landmarks[LANDMARKS.LEFT_SHOULDER].y + landmarks[LANDMARKS.LEFT_HIP].y) / 2) * height
            },
            {
                label: `목 ${angles.neck}°`,
                x: ((landmarks[LANDMARKS.LEFT_EAR].x + landmarks[LANDMARKS.RIGHT_EAR].x) / 2) * width,
                y: landmarks[LANDMARKS.NOSE].y * height - 20
            },
            {
                label: `무릎 ${angles.knee}°`,
                x: landmarks[LANDMARKS.LEFT_KNEE].x * width - 40,
                y: landmarks[LANDMARKS.LEFT_KNEE].y * height
            },
            {
                label: `어깨 ${angles.upperArm}°`,
                x: landmarks[LANDMARKS.LEFT_SHOULDER].x * width - 50,
                y: landmarks[LANDMARKS.LEFT_SHOULDER].y * height
            },
            {
                label: `팔꿈치 ${angles.lowerArm}°`,
                x: landmarks[LANDMARKS.LEFT_ELBOW].x * width - 50,
                y: landmarks[LANDMARKS.LEFT_ELBOW].y * height
            },
            {
                label: `손목 ${angles.wrist}°`,
                x: landmarks[LANDMARKS.LEFT_WRIST].x * width - 40,
                y: landmarks[LANDMARKS.LEFT_WRIST].y * height + 20
            }
        ];

        annotations.forEach(ann => {
            // Background pill
            const textWidth = ctx.measureText(ann.label).width;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.beginPath();
            const pillW = textWidth + 16;
            const pillH = 24;
            const px = ann.x - pillW / 2;
            const py = ann.y - pillH / 2;
            ctx.roundRect(px, py, pillW, pillH, 12);
            ctx.fill();

            // Border
            ctx.strokeStyle = 'rgba(99, 102, 241, 0.6)';
            ctx.lineWidth = 1;
            ctx.stroke();

            // Text
            ctx.fillStyle = '#E2E8F0';
            ctx.fillText(ann.label, ann.x, ann.y + 4);
        });
    }

    return {
        initialize,
        analyzeImage,
        drawSkeleton,
        drawAngles,
        calculateAngle,
        LANDMARKS,
        SKELETON_CONNECTIONS,
        get isReady() { return isInitialized; }
    };
})();
