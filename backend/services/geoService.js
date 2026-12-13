/**
 * LocalConnect - Geo Location Matching Service
 * GPS-based matching using Haversine formula
 * Radius: Default 20 km for Bengaluru target market
 */

// Earth radius in kilometers
const EARTH_RADIUS_KM = 6371;

/**
 * Calculates distance between two coordinates in kilometers using Haversine Formula
 */
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) {
    return 999.0;
  }

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = EARTH_RADIUS_KM * c;
  return parseFloat(distance.toFixed(1)); // 1 decimal place e.g. 3.4 km
}

function toRad(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Filter items within radius (default 20 km)
 */
function filterWithinRadius(items, userLat, userLon, radiusKm = 20) {
  return items
    .map(item => {
      const distance = calculateDistanceKm(
        userLat,
        userLon,
        item.latitude || item.location?.latitude,
        item.longitude || item.location?.longitude
      );
      return { ...item, distanceKm: distance };
    })
    .filter(item => item.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Worker Recommendation Ranking Algorithm
 * Prioritises based on:
 * 1. Distance from workplace
 * 2. Number of successfully completed jobs
 * 3. Reliability rating (1 to 5)
 * 4. Last-minute cancellation history (heavy penalty)
 * 5. Current availability
 */
function rankWorkers(workers, jobLat, jobLon) {
  return workers
    .map(worker => {
      const distance = calculateDistanceKm(
        jobLat,
        jobLon,
        worker.latitude || worker.location?.latitude,
        worker.longitude || worker.location?.longitude
      );

      const stats = worker.statistics || {
        totalJobsShown: 20,
        totalJobsAccepted: 15,
        totalJobsCompleted: 14,
        totalCancellations: 1,
        lastMinuteCancellations: 0,
        reliabilityScore: 4.8
      };

      // Scoring factors
      // Distance score (max 40 pts): closer gets higher points
      const distanceScore = Math.max(0, 40 - (distance * 2));
      
      // Completion score (max 30 pts)
      const completionScore = Math.min(30, (stats.totalJobsCompleted || 0) * 2);
      
      // Reliability score (max 20 pts): 5.0 rating = 20 pts
      const reliabilityScore = ((stats.reliabilityScore || 4.5) / 5) * 20;

      // Cancellation penalties
      const cancelPenalty = (stats.totalCancellations || 0) * 3;
      const lastMinutePenalty = (stats.lastMinuteCancellations || 0) * 10;

      // Availability boost
      const availabilityBoost = worker.availabilityStatus === 'AVAILABLE' ? 10 : -50;

      const totalScore = distanceScore + completionScore + reliabilityScore + availabilityBoost - cancelPenalty - lastMinutePenalty;

      return {
        ...worker,
        distanceKm: distance,
        matchScore: Math.max(0, Math.round(totalScore)),
        statistics: stats
      };
    })
    .filter(w => w.distanceKm <= 20)
    .sort((a, b) => b.matchScore - a.matchScore);
}

module.exports = {
  calculateDistanceKm,
  filterWithinRadius,
  rankWorkers
};

