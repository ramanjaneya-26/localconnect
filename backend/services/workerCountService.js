/**
 * LocalConnect - Worker Requirement Management Service
 * 
 * Rules:
 * - Automatically tracks: Required Workers, Confirmed Workers, Remaining Workers
 * - Auto-updates when a worker is confirmed or cancelled
 * - Prevents confirming more workers than required (Strict validation)
 */

function initializeWorkerRequirement(requiredCount) {
  const req = parseInt(requiredCount, 10) || 1;
  return {
    requiredWorkers: req,
    confirmedWorkers: 0,
    remainingWorkers: req,
    confirmedWorkerIds: []
  };
}

/**
 * Confirms a worker for a job posting.
 * Throws error if quota is full.
 */
function confirmWorkerForJob(job, workerId) {
  if (!job) {
    throw new Error('Job posting not found');
  }

  // Ensure fields exist
  job.requiredWorkers = parseInt(job.requiredWorkers, 10) || 1;
  job.confirmedWorkers = parseInt(job.confirmedWorkers, 10) || 0;
  job.confirmedWorkerIds = job.confirmedWorkerIds || [];

  // Check if already confirmed
  if (job.confirmedWorkerIds.includes(workerId)) {
    throw new Error('Worker is already confirmed for this job');
  }

  // Strict quota check: Prevent employer from confirming more than required
  if (job.confirmedWorkers >= job.requiredWorkers) {
    throw new Error(`Worker quota full! Required: ${job.requiredWorkers}, Already Confirmed: ${job.confirmedWorkers}. No remaining spots available.`);
  }

  // Increment confirmed, update remaining
  job.confirmedWorkers += 1;
  job.remainingWorkers = job.requiredWorkers - job.confirmedWorkers;
  job.confirmedWorkerIds.push(workerId);

  // Status check: if full, status can update to CONFIRMED
  if (job.remainingWorkers === 0) {
    job.status = 'CONFIRMED';
  } else {
    job.status = 'ACCEPTED';
  }

  return {
    requiredWorkers: job.requiredWorkers,
    confirmedWorkers: job.confirmedWorkers,
    remainingWorkers: job.remainingWorkers,
    status: job.status
  };
}

/**
 * Handle worker cancellation (releases a spot)
 */
function releaseWorkerFromJob(job, workerId) {
  if (!job || !job.confirmedWorkerIds) return;

  const idx = job.confirmedWorkerIds.indexOf(workerId);
  if (idx !== -1) {
    job.confirmedWorkerIds.splice(idx, 1);
    job.confirmedWorkers = Math.max(0, job.confirmedWorkers - 1);
    job.remainingWorkers = job.requiredWorkers - job.confirmedWorkers;
    if (job.remainingWorkers > 0 && job.status === 'CONFIRMED') {
      job.status = 'ACCEPTED';
    }
  }

  return {
    requiredWorkers: job.requiredWorkers,
    confirmedWorkers: job.confirmedWorkers,
    remainingWorkers: job.remainingWorkers,
    status: job.status
  };
}

module.exports = {
  initializeWorkerRequirement,
  confirmWorkerForJob,
  releaseWorkerFromJob
};

