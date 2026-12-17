import React, { useState, useEffect } from 'react';
import {
  Wrench,
  MapPin,
  Star,
  Calendar,
  Clock,
  RefreshCw,
  X,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { mapServiceToProfession, calculateDistanceKm } from '../../utils/providerDisplay';
import { NewUserBadge } from '../../components/NewUserBadge';
import { ExactLocationPicker } from '../../components/ExactLocationPicker';
import { hasValidCoords } from '../../utils/locationUtils';
import {
  subscribeServiceProviders,
  subscribeCustomerBookings,
  createServiceBooking,
  updateServiceBookingStatus,
  submitReview
} from '../../services/firestoreService';

const SERVICE_CATEGORIES = [
  'All',
  'Electrical work',
  'Plumbing',
  'House cleaning',
  'Painting',
  'Carpentry',
  'Repair and maintenance'
];

export function CustomerDashboard() {
  const { currentUser, currentGps } = useAuth();
  const customerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
  const customerLat = currentGps?.latitude ?? currentUser?.currentLocation?.latitude ?? null;
  const customerLng = currentGps?.longitude ?? currentUser?.currentLocation?.longitude ?? null;

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [providers, setProviders] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState(null);

  const today = new Date().toISOString().split('T')[0];
  const [bookingDate, setBookingDate] = useState(today);
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingLocationData, setBookingLocationData] = useState(
    hasValidCoords(currentUser?.currentLocation)
      ? currentUser.currentLocation
      : hasValidCoords(currentGps)
      ? currentGps
      : null
  );
  const [submitting, setSubmitting] = useState(false);

  const [reviewBooking, setReviewBooking] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    setLoading(true);
    const unsubProviders = subscribeServiceProviders(selectedCategory, (list) => {
      setProviders(list);
      setLoading(false);
    });
    return () => unsubProviders();
  }, [selectedCategory]);

  useEffect(() => {
    if (!customerId) return;
    const unsubBookings = subscribeCustomerBookings(customerId, (list) => {
      setMyBookings(list);
    });
    return () => unsubBookings();
  }, [customerId]);

  const openBookModal = (provider) => {
    const slots = Array.isArray(provider.timeSlots) && provider.timeSlots.length > 0
      ? provider.timeSlots
      : ['09:00 AM - 12:00 PM', '12:00 PM - 03:00 PM', '03:00 PM - 06:00 PM'];
    setBookingSlot(slots[0]);
    setBookingLocationData(
      hasValidCoords(currentUser?.currentLocation)
        ? currentUser.currentLocation
        : hasValidCoords(currentGps)
        ? currentGps
        : null
    );
    setBookingNotes('');
    setSelectedProvider(provider);
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!selectedProvider || !bookingDate || !bookingSlot) return;
    if (!hasValidCoords(bookingLocationData)) {
      setFeedback({ type: 'error', text: 'Please select exact location from Maps' });
      return;
    }
    try {
      setSubmitting(true);
      await createServiceBooking({
        customerUser: { ...currentUser, currentLocation: bookingLocationData },
        provider: selectedProvider,
        date: bookingDate,
        timeSlot: bookingSlot,
        notes: bookingNotes,
        address: bookingLocationData.fullAddress || bookingLocationData.address
      });
      setSelectedProvider(null);
      setFeedback({ type: 'success', text: 'Booking request sent to service provider!' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to submit booking' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async (booking) => {
    try {
      await updateServiceBookingStatus({
        booking,
        newStatus: 'Cancelled',
        actorId: customerId
      });
      setFeedback({ type: 'success', text: 'Booking cancelled.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Could not cancel booking' });
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking) return;
    try {
      await submitReview({
        bookingId: reviewBooking.bookingId || reviewBooking.id,
        fromUserId: customerId,
        fromUserName: currentUser?.fullName || currentUser?.name || 'Customer',
        toUserId: reviewBooking.providerId || reviewBooking.assignedProviderId,
        reviewerRole: 'CUSTOMER',
        targetRole: 'SERVICE_PROVIDER',
        rating,
        comment
      });
      setReviewBooking(null);
      setComment('');
      setRating(5);
      setFeedback({ type: 'success', text: 'Review submitted!' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to submit review' });
    }
  };

  return (
    <div className="p-4 space-y-4 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl p-4 text-white shadow-md">
        <h2 className="font-black text-base">Book a Service</h2>
        <p className="text-xs text-amber-100 mt-0.5">
          Verified electricians, plumbers, painters, carpenters & cleaners from Firestore
        </p>
      </div>

      {feedback.text && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {SERVICE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
              selectedCategory === cat
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Providers List */}
      <div>
        <h3 className="font-black text-sm text-slate-900 mb-2.5">
          Available Service Providers ({providers.length})
        </h3>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw size={20} className="animate-spin text-amber-600" />
            <span>Loading service providers...</span>
          </div>
        ) : providers.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-1">
            <Wrench size={28} className="mx-auto text-slate-300" />
            <p className="font-black text-sm text-slate-700">No service providers available</p>
            <p className="text-xs text-slate-500">
              Try another category or check back when providers register.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {providers.map((p) => {
              const isOwn = customerId && String(p.userId || p.id) === String(customerId);
              const providerName = p.name || 'Service Provider';
              const profession = p.profession || mapServiceToProfession(p.serviceType || p.category);
              const photo = p.profilePhoto || p.photoUrl || '';
              const locText = p.location || 'Bengaluru';
              const distanceKm =
                p.distanceKm !== undefined && p.distanceKm !== null
                  ? p.distanceKm
                  : calculateDistanceKm(customerLat, customerLng, p.latitude, p.longitude);
              const completedCount = Number(p.completedCount || 0);
              const shownCount = Number(p.shownCount || 0);
              const cancellationCount = Number(p.cancellationCount || 0);
              const avgRating = Number(p.avgRating || 0);
              const reviewCount = Number(p.reviewCount || 0);

              return (
                <div
                  key={p.userId || p.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    {/* Left: 56px Circular Registration Photo or Grey Initials */}
                    {photo ? (
                      <img
                        src={photo}
                        alt={providerName}
                        className="w-14 h-14 rounded-full object-cover border-2 border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-slate-200 text-slate-700 font-black text-lg flex items-center justify-center border-2 border-slate-300 shrink-0">
                        {providerName.trim().charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Right: Name + Profession Badge + Location/Distance + Price/Availability */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-black text-sm text-slate-900 truncate">
                              {providerName}
                            </h4>
                            <NewUserBadge completedCount={completedCount} isNewUser={p.isNewUser} compact />
                          </div>
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full mt-0.5">
                            {profession}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-black text-sm text-emerald-700 block">
                            ₹{p.charges || 0}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
                              p.availability !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.availability !== false ? 'Available' : 'Busy'}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 flex items-center gap-1 mt-1 truncate">
                        <MapPin size={12} className="text-red-500 shrink-0" />
                        <span className="truncate">
                          {locText}
                          {distanceKm !== null ? ` • ${distanceKm} km away` : ''}
                        </span>
                      </p>

                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Experience: {p.experience || 'Not specified'}
                      </p>
                    </div>
                  </div>

                  {p.description && <p className="text-xs text-slate-600">{p.description}</p>}

                  {/* Trust Stats Row */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold pt-1">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                      ✅ {completedCount} Completed
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-700 border border-slate-200">
                      👁️ {shownCount} Shown
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                      ❌ {cancellationCount} Cancellations
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      ⭐ {avgRating.toFixed(1)} ({reviewCount} reviews)
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    {isOwn ? (
                      <span className="text-[11px] font-bold text-slate-400">Your Service Profile</span>
                    ) : (
                      <button
                        type="button"
                        disabled={p.availability === false}
                        onClick={() => openBookModal(p)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 text-white rounded-xl text-xs font-black shadow-sm"
                      >
                        View & Book Slot
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* My Service Bookings */}
      <div>
        <h3 className="font-black text-sm text-slate-900 mb-2.5">
          My Service Bookings ({myBookings.length})
        </h3>
        {myBookings.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-slate-500">
            No bookings yet. Select a provider above to book a service.
          </div>
        ) : (
          <div className="space-y-3">
            {myBookings.map((b) => {
              const id = b.bookingId || b.id;
              return (
                <div
                  key={id}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-black text-sm text-slate-900">
                        {b.serviceType || b.category} — {b.providerName}
                      </h4>
                      <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                        <Calendar size={12} /> {b.visitDate || b.date} • <Clock size={12} /> {b.timeSlot || '10:00 AM'}
                      </p>
                      <p className="text-xs font-bold text-emerald-700 mt-0.5">
                        {Number(b.distanceKm || 0) > 20 ? 'Consultation Fee: ₹100' : 'Consultation Included'}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                        b.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : b.status === 'Accepted' || String(b.status || '').startsWith('Painter Confirmed')
                          ? 'bg-blue-100 text-blue-800'
                          : b.status === 'In Progress'
                          ? 'bg-purple-100 text-purple-800'
                          : b.status === 'Rejected' || b.status === 'Cancelled'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>

                  <div className="flex gap-2 pt-1">
                    {(b.status === 'Pending' ||
                      b.status === 'Accepted' ||
                      b.status === 'Consultation Booked - Awaiting Painter Confirmation' ||
                      String(b.status || '').startsWith('Painter Confirmed')) && (
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b)}
                        className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <XCircle size={13} /> Cancel
                      </button>
                    )}
                    {(() => {
                      const requesterId = b.requesterId || b.customerId;
                      const isCustomerOwner = String(customerId || '') === String(requesterId || '');
                      const isCompleted = String(b.status || '').toUpperCase() === 'COMPLETED';
                      const alreadyRated = Boolean(b.reviewedByCustomer || b.customerRating);
                      if (!isCompleted || !isCustomerOwner) return null;
                      if (alreadyRated) {
                        return (
                          <span className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold">
                            You rated: {'★'.repeat(Math.min(5, Math.max(1, Number(b.customerRating || 5))))}
                          </span>
                        );
                      }
                      const svcName = String(b.serviceType || b.category || '');
                      const rateLabel = svcName.toLowerCase().includes('paint')
                        ? 'Rate Painter'
                        : svcName
                        ? `Rate ${svcName}`
                        : 'Rate Service Provider';
                      return (
                        <button
                          type="button"
                          onClick={() => setReviewBooking(b)}
                          className="px-3 py-1.5 bg-amber-500 text-white rounded-xl text-xs font-black flex items-center gap-1"
                        >
                          <Star size={13} /> {rateLabel}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Book Slot Modal */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBooking}
            className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="font-black text-base text-slate-900">
                  Book {selectedProvider.name || 'Provider'}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedProvider.category} • ₹{selectedProvider.charges || 0}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProvider(null)}
                className="p-1.5 bg-slate-100 rounded-full"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Date</label>
                <input
                  type="date"
                  min={today}
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Time Slot</label>
                <select
                  required
                  value={bookingSlot}
                  onChange={(e) => setBookingSlot(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                >
                  {(Array.isArray(selectedProvider.timeSlots) && selectedProvider.timeSlots.length > 0
                    ? selectedProvider.timeSlots
                    : ['09:00 AM - 12:00 PM', '12:00 PM - 03:00 PM', '03:00 PM - 06:00 PM']
                  ).map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </div>
              <ExactLocationPicker
                value={bookingLocationData}
                onChange={setBookingLocationData}
                label="Service Location *"
                helperText="Pick exact service address via GPS or Maps."
                mapTitle="Set Service Address"
              />
              <div>
                <label className="font-bold text-slate-700 block mb-1">Work Details (Optional)</label>
                <textarea
                  rows={2}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="Describe the issue..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1"
            >
              <CheckCircle2 size={15} />
              {submitting ? 'Submitting...' : 'Submit Booking Request'}
            </button>
          </form>
        </div>
      )}

      {/* Rating & Review Modal */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReview} className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900">
                Rate {reviewBooking.providerName || 'Service Provider'}
              </h3>
              <button type="button" onClick={() => setReviewBooking(null)} className="p-1.5 bg-slate-100 rounded-full">
                <X size={16} />
              </button>
            </div>
            <div className="flex gap-2 justify-center py-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`p-2 rounded-xl border ${rating >= n ? 'bg-amber-100 border-amber-400 text-amber-600' : 'bg-slate-50 border-slate-200 text-slate-400'}`}
                >
                  <Star size={20} fill={rating >= n ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`How was ${reviewBooking.providerName || 'Provider'}'s work?`}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <button type="submit" className="w-full py-3 bg-amber-500 text-white font-black rounded-xl text-xs">
              Submit Review
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
