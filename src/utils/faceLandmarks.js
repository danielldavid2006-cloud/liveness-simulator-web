// Retrieve global instances loaded from index.html CDN to avoid memory allocation limit issues during local bundling
const tf = window.tf;
const faceLandmarksDetection = window.faceLandmarksDetection;

let detector = null;
let isModelLoading = false;

/**
 * Initializes the TensorFlow.js face landmark detector.
 */
export async function loadFaceDetector() {
  if (detector) return detector;
  if (isModelLoading) return null;
  
  isModelLoading = true;
  try {
    // Ensure tfjs is ready if available
    if (tf) {
      await tf.ready();
    }
    
    // Create the detector using MediaPipe FaceMesh model with mediapipe runtime
    const model = faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
    detector = await faceLandmarksDetection.createDetector(model, {
      runtime: 'mediapipe',
      solutionPath: 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh',
      refineLandmarks: true,
      maxFaces: 1
    });
    
    console.log('MediaPipe Face Landmark Detector loaded successfully.');
    isModelLoading = false;
    return detector;
  } catch (error) {
    console.error('Failed to load MediaPipe face detector:', error);
    isModelLoading = false;
    throw error;
  }
}

/**
 * Helper to calculate 3D Euclidean distance.
 */
function getDistance(pt1, pt2) {
  if (!pt1 || !pt2) return 0;
  return Math.sqrt(
    Math.pow(pt1.x - pt2.x, 2) +
    Math.pow(pt1.y - pt2.y, 2) +
    Math.pow(pt1.z - pt2.z, 2)
  );
}

/**
 * Calculates Eye Aspect Ratio (EAR) for blink detection.
 * EAR = (dist(top1, bottom1) + dist(top2, bottom2)) / (2 * dist(left, right))
 */
export function calculateEAR(keypoints) {
  // Left eye keypoint indices in FaceMesh
  // top1: 385, bottom1: 380, top2: 387, bottom2: 373, left: 263, right: 362
  const leftEAR = (
    getDistance(keypoints[385], keypoints[380]) +
    getDistance(keypoints[387], keypoints[373])
  ) / (2.0 * getDistance(keypoints[263], keypoints[362]));

  // Right eye keypoint indices in FaceMesh
  // top1: 160, bottom1: 144, top2: 158, bottom2: 153, left: 33, right: 133
  const rightEAR = (
    getDistance(keypoints[160], keypoints[144]) +
    getDistance(keypoints[158], keypoints[153])
  ) / (2.0 * getDistance(keypoints[33], keypoints[133]));

  // Return the average of both eyes
  return (leftEAR + rightEAR) / 2.0;
}

/**
 * Calculates Mouth Aspect Ratio (MAR) and smile extension.
 * Measures mouth width stretching compared to eye distance.
 */
export function analyzeSmile(keypoints) {
  if (!keypoints || keypoints.length < 300) return { mar: 0, isSmiling: false };

  // mouth corners: left: 61, right: 291
  // mouth vertical: top lip inner: 13, bottom lip inner: 14
  const mouthWidth = getDistance(keypoints[61], keypoints[291]);
  const mouthHeight = getDistance(keypoints[13], keypoints[14]);
  
  // Normalize mouth width by eye distance to prevent distance-from-camera scaling issues
  // left eye outer: 263, right eye outer: 33
  const eyeDistance = getDistance(keypoints[33], keypoints[263]);
  const normalizedMouthWidth = mouthWidth / (eyeDistance || 1);

  // Normal expression mouth width ratio is typically around 0.65 - 0.72.
  // A wide smile extends this width ratio to > 0.82.
  const isSmiling = normalizedMouthWidth > 0.80;

  return {
    mar: mouthHeight / (mouthWidth || 1),
    widthRatio: normalizedMouthWidth,
    isSmiling
  };
}

/**
 * Estimates Head Yaw (horizontal turn).
 * Measures symmetry between the nose tip and outer cheek edges.
 * ratio = dist(nose, left_edge) / dist(nose, right_edge)
 */
export function estimateHeadYaw(keypoints) {
  if (!keypoints || keypoints.length < 460) return { direction: 'center', ratio: 1.0 };

  // Nose tip: 1
  // Left cheek edge: 454
  // Right cheek edge: 234
  const distToLeft = getDistance(keypoints[1], keypoints[454]);
  const distToRight = getDistance(keypoints[1], keypoints[234]);
  
  const ratio = distToLeft / (distToRight || 1);

  let direction = 'center';
  if (ratio < 0.65) {
    direction = 'left'; // Turned to the left from camera perspective
  } else if (ratio > 1.55) {
    direction = 'right'; // Turned to the right from camera perspective
  }

  return {
    direction,
    ratio
  };
}

/**
 * Extracts a lightweight facial embedding representation (128 dimensions)
 * from the keypoints relative distances.
 * This is a fast, offline javascript implementation to compare faces
 * based on ratios of key facial bones (eyes, nose, mouth structure).
 */
export function generateFaceEmbeddingFromLandmarks(keypoints) {
  if (!keypoints) return new Array(128).fill(0);

  // We construct a feature vector of distances between key anchor landmarks,
  // normalized by eye distance, and padded/projected to 128 elements.
  const anchorIndices = [
    1, 33, 263, 61, 291, 199, 4, 152, 10, 159, 386, 13, 14, 154, 381
  ];
  
  const eyeDistance = getDistance(keypoints[33], keypoints[263]) || 1;
  const rawFeatures = [];

  // Generate pairwise distances normalized by face size
  for (let i = 0; i < anchorIndices.length; i++) {
    for (let j = i + 1; j < anchorIndices.length; j++) {
      const dist = getDistance(keypoints[anchorIndices[i]], keypoints[anchorIndices[j]]);
      rawFeatures.push(dist / eyeDistance);
    }
  }

  // Pad/replicate to create exactly 128 elements
  const embedding = [];
  for (let i = 0; i < 128; i++) {
    embedding.push(rawFeatures[i % rawFeatures.length]);
  }

  // Normalize embedding vector to unit length (L2 norm)
  const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0)) || 1;
  return embedding.map(val => val / magnitude);
}
