import React, { useState, useEffect } from 'react';
import {
  Wrench,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Star,
  Calendar,
  ToggleLeft,
  ToggleRight,
  Edit3,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getServiceProviderProfile,
  saveServiceProviderProfile,
  toggleServiceProviderAvailability,
  subscribeProviderBookings,
  updateServiceBookingStatus,
  submitReview
} from '../../services/firestoreService';

const CATEGORIES = [
  'Electrical work',
  'Plumbing',
  'House cleaning',
  'Painter',
  'Painting',
  'Carpentry',
  'Repair and maintenance'
];

export function ProviderDashboard() {
  const { currentUser, currentGps } = useAuth();
  const providerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;

  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [isQuickLocOpen, setIsQuickLocOpen] = useState(false);
  const [quickLocText, setQuickLocText] = useState(currentGps?.address || 'Bengaluru');
  const [isQuickServiceOpen, setIsQuickServiceOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'Electrical work',
    experience: '2 Years',
    description: '',
    charges: '300',
    location: currentGps?.address || 'Bengaluru',
    isManualLocation: false,
    workingDays: 'Mon, Tue, Wed, Thu, Fri, Sat',
    timeSlots: '09:00 AM - 12:00 PM, 12:00 PM - 03:00 PM, 03:00 PM - 06:00 PM'
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [reviewBooking, setReviewBooking] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!providerId) {
      setLoading(false);
      return;
    }

    getServiceProviderProfile(providerId)
      .then((prof) => {
        if (prof) {
          setProfile(prof);
          setForm({
            category: prof.serviceType || prof.category || 'Electrical work',
            experience: prof.experience || '',
            description: prof.description || '',
            charges: String(prof.charges || 300),
            location: prof.locationText || prof.location || currentGps?.address || 'Bengaluru',
            isManualLocation: Boolean(prof.isManualLocation),
            workingDays: Array.isArray(prof.workingDays) ? prof.workingDays.join(', ') : '',
            timeSlots: Array.isArray(prof.timeSlots) ? prof.timeSlots.join(', ') : ''
          });
        }
      })
      .catch(() => {});
  }, [providerId]);

  // Subscribe to ServiceBookings matching the provider's CURRENT serviceType + city (refreshes immediately on change)
  useEffect(() => {
    if (!providerId) {
      setLoading(false);
      return;
    }
    const activeService = profile?.serviceType || profile?.category || form.category;
    const activeCity = profile?.locationText || profile?.location || form.location || 'Bengaluru';
    const unsub = subscribeProviderBookings(providerId, activeService, activeCity, (list) => {
      setBookings(list);
      setLoading(false);
    });
    return () => unsub();
  }, [providerId, profile?.serviceType, profile?.category, profile?.locationText, profile?.location, form.category, form.location]);

  const handleToggleAvailability = async () => {
    if (!providerId) return;
    const next = !(profile?.availability ?? true);
    try {
      await toggleServiceProviderAvailability(providerId, next);
      setProfile((prev) => ({ ...(prev || {}), availability: next }));
    } catch (err) {
      setFeedback(err?.message || 'Could not update availability');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!providerId) return;
    try {
      setSavingProfile(true);
      const saved = await saveServiceProviderProfile(providerId, {
        name: currentUser?.fullName || currentUser?.name || 'Service Provider',
        phone: currentUser?.mobileNumber || currentUser?.phone || '',
        category: form.category,
        serviceType: form.category,
        services: [form.category],
        experience: form.experience,
        description: form.description,
        charges: Number(form.charges || 0),
        location: form.location,
        locationText: form.location,
        isManualLocation: Boolean(form.isManualLocation),
        workingDays: form.workingDays.split(',').map((s) => s.trim()).filter(Boolean),
        timeSlots: form.timeSlots.split(',').map((s) => s.trim()).filter(Boolean),
        availability: profile?.availability ?? true
      });
      setProfile(saved);
      setIsEditOpen(false);
      setIsEditingLocation(false);
      setFeedback('Service Provider profile saved to Firestore!');
    } catch (err) {
      setFeedback(err?.message || 'Failed to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleQuickChangeServiceType = async (nextType) => {
    if (!providerId || !nextType) return;
    try {
      setSavingProfile(true);
      const saved = await saveServiceProviderProfile(providerId, {
        ...(profile || {}),
        name: profile?.name || currentUser?.fullName || currentUser?.name || 'Service Provider',
        phone: profile?.phone || currentUser?.mobileNumber || currentUser?.phone || '',
        category: nextType,
        serviceType: nextType,
        services: [nextType],
        location: profile?.locationText || profile?.location || form.location || 'Bengaluru'
      });
      setProfile(saved);
      setForm((prev) => ({ ...prev, category: nextType }));
      setIsQuickServiceOpen(false);
      setFeedback(`Service type updated to ${nextType}!`);
    } catch (err) {
      setFeedback(err?.message || 'Failed to update service type');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleQuickSaveLocation = async () => {
    if (!providerId || !quickLocText.trim()) return;
    try {
      setSavingProfile(true);
      const saved = await saveServiceProviderProfile(providerId, {
        ...(profile || {}),
        name: profile?.name || currentUser?.fullName || currentUser?.name || 'Service Provider',
        phone: profile?.phone || currentUser?.mobileNumber || currentUser?.phone || '',
        category: profile?.category || form.category,
        serviceType: profile?.serviceType || profile?.category || form.category,
        location: quickLocText.trim(),
        locationText: quickLocText.trim(),
        isManualLocation: true
      });
      setProfile(saved);
      setForm((prev) => ({ ...prev, location: quickLocText.trim(), isManualLocation: true }));
      setIsQuickLocOpen(false);
      setFeedback('Service location updated!');
    } catch (err) {
      setFeedback(err?.message || 'Failed to update location');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookingStatus = async (booking, newStatus) => {
    try {
      const provName = profile?.name || currentUser?.fullName || currentUser?.name || 'Service Provider';
      await updateServiceBookingStatus({ booking, newStatus, actorId: providerId, providerName: provName });
      setFeedback(`Booking ${newStatus}.`);
    } catch (err) {
      setFeedback(err?.message || 'Failed to update booking');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking) return;
    try {
      await submitReview({
        bookingId: reviewBooking.bookingId || reviewBooking.id,
        fromUserId: providerId,
        fromUserName: currentUser?.fullName || 'Service Provider',
        toUserId: reviewBooking.customerId,
        rating,
        comment
      });
      setReviewBooking(null);
      setComment('');
      setRating(5);
      setFeedback('Review submitted!');
    } catch (err) {
      setFeedback(err?.message || 'Failed to submit review');
    }
  };

  const isAvailable = profile?.availability ?? true;

  return (
    <div className="p-4 space-y-4 pb-12">
      {/* Provider Header Card */}
      <div className="bg-gradient-to-r from-purple-700 to-indigo-800 rounded-2xl p-4 text-white shadow-md space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[11px] text-purple-200 uppercase font-bold">Service Provider</span>
            <h2 className="text-lg font-black mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{profile?.serviceType || profile?.category || 'Setup Your Service Profile'}</span>
              <button
                type="button"
                onClick={() => setIsQuickServiceOpen(!isQuickServiceOpen)}
                className="px-2 py-0.5 bg-white/20 hover:bg-white/30 text-white rounded-md text-[10px] font-extrabold"
              >
                Change
              </button>
            </h2>
            <p className="text-xs text-purple-200 flex items-center gap-2 flex-wrap mt-0.5">
              <span>{profile ? `₹${profile.charges || 0} • ${profile.locationText || profile.location || 'Bengaluru'}` : 'Tap Edit to publish your service'}</span>
              <button
                type="button"
                onClick={() => {
                  setQuickLocText(profile?.locationText || profile?.location || form.location || 'Bengaluru');
                  setIsQuickLocOpen(!isQuickLocOpen);
                }}
                className="px-2 py-0.5 bg-white/20 hover:bg-white/30 text-white rounded-md text-[10px] font-extrabold"
              >
                Change
              </button>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="px-3 py-1.5 bg-white text-purple-900 rounded-xl text-xs font-black flex items-center gap-1"
          >
            <Edit3 size={13} /> {profile ? 'Edit' : 'Setup'}
          </button>
        </div>

        {isQuickServiceOpen && (
          <div className="bg-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <select
              value={form.category}
              onChange={(e) => handleQuickChangeServiceType(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-900 bg-white outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsQuickServiceOpen(false)}
              className="px-2.5 py-1.5 bg-white/20 text-white rounded-lg text-xs font-bold"
            >
              Close
            </button>
          </div>
        )}

        {isQuickLocOpen && (
          <div className="bg-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <input
              type="text"
              value={quickLocText}
              onChange={(e) => setQuickLocText(e.target.value)}
              placeholder="Hessarghatta, Doddaballapura, Chikkaballapura, Rajanukunte, Yelahanka..."
              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-900 bg-white outline-none"
            />
            <button
              type="button"
              disabled={savingProfile || !quickLocText.trim()}
              onClick={handleQuickSaveLocation}
              className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-black shrink-0"
            >
              Save
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-white/20">
          <span className="text-xs font-bold">
            Availability: {isAvailable ? 'Available for Bookings' : 'Currently Busy'}
          </span>
          <button
            type="button"
            onClick={handleToggleAvailability}
            className="flex items-center gap-1.5 px-3 py-1 bg-white/20 rounded-full text-xs font-black"
          >
            {isAvailable ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
            <span>{isAvailable ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold">
          {feedback}
        </div>
      )}

      {/* Incoming Service Bookings: New Requests + My Bookings */}
      {(() => {
        const isOpenStatus = (s) => {
          const low = String(s || '').toLowerCase();
          return low === 'open' || low === 'pending' || low.includes('awaiting');
        };
        const newRequests = bookings.filter((b) => isOpenStatus(b.status));
        const myAcceptedBookings = bookings.filter((b) => !isOpenStatus(b.status));

        const renderBookingCard = (b) => {
          const id = b.bookingId || b.id;
          return (
            <div
              key={id}
              className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full uppercase">
                    {b.serviceType || b.category}
                  </span>
                  <h4 className="font-black text-sm text-slate-900 mt-1">
                    {b.customerName || 'Customer'}
                  </h4>
                  <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                    <Calendar size={12} className="text-blue-600" />
                    Visit Date: {b.visitDate || b.date || 'TBD'} • {b.timeSlot || '10:00 AM'}
                  </p>
                  {(b.userLocation || b.address) && (
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin size={11} className="text-red-500" /> {b.userLocation || b.address}
                    </p>
                  )}
                  <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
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

              {b.notes && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-xl">{b.notes}</p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {isOpenStatus(b.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBookingStatus(b, 'Accepted')}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 size={14} /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBookingStatus(b, 'Rejected')}
                      className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1"
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  </>
                )}

                {(b.status === 'Accepted' || String(b.status || '').startsWith('Painter Confirmed')) && (
                  <button
                    type="button"
                    onClick={() => handleBookingStatus(b, 'In Progress')}
                    className="flex-1 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black"
                  >
                    Start Work (In Progress)
                  </button>
                )}

                {b.status === 'In Progress' && (
                  <button
                    type="button"
                    onClick={() => handleBookingStatus(b, 'Completed')}
                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black"
                  >
                    Mark Completed
                  </button>
                )}

                {b.status === 'Completed' && (
                  <button
                    type="button"
                    onClick={() => setReviewBooking(b)}
                    className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1"
                  >
                    <Star size={14} /> Rate Customer
                  </button>
                )}
              </div>
            </div>
          );
        };

        return (
          <div className="space-y-5">
            {/* Section 1: New Requests */}
            <div>
              <h3 className="font-black text-sm text-slate-900 mb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Wrench size={16} className="text-amber-600" />
                  New Service Requests for You ({newRequests.length})
                </span>
              </h3>
              {loading ? (
                <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <RefreshCw size={20} className="animate-spin text-purple-600" />
                  <span>Loading service requests...</span>
                </div>
              ) : newRequests.length === 0 ? (
                <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 space-y-1">
                  <Clock size={24} className="mx-auto text-slate-300" />
                  <p className="font-bold text-xs text-slate-700">
                    No open requests for {profile?.serviceType || profile?.category || form.category}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">{newRequests.map(renderBookingCard)}</div>
              )}
            </div>

            {/* Section 2: My Bookings */}
            <div>
              <h3 className="font-black text-sm text-slate-900 mb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 size={16} className="text-purple-600" />
                  My Bookings ({myAcceptedBookings.length})
                </span>
              </h3>
              {myAcceptedBookings.length === 0 ? (
                <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-slate-500">
                  No accepted bookings yet.
                </div>
              ) : (
                <div className="space-y-3">{myAcceptedBookings.map(renderBookingCard)}</div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Edit Service Provider Profile Modal */}
      {isEditOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfile}
            className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-black text-base text-slate-900">Service Provider Profile</h3>
              <button type="button" onClick={() => setIsEditOpen(false)} className="p-1.5 bg-slate-100 rounded-full">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Experience</label>
                  <input
                    type="text"
                    value={form.experience}
                    onChange={(e) => setForm({ ...form, experience: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Charges (₹)</label>
                  <input
                    type="number"
                    required
                    value={form.charges}
                    onChange={(e) => setForm({ ...form, charges: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe your services..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Location</label>
                <div className="p-2.5 rounded-xl border border-slate-300 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 truncate">
                      Location: {form.location}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingLocation(!isEditingLocation)}
                      className="px-2.5 py-1 bg-white border border-blue-200 text-blue-700 rounded-lg text-[11px] font-extrabold shrink-0"
                    >
                      {isEditingLocation ? 'Done' : 'Change'}
                    </button>
                  </div>
                  {isEditingLocation && (
                    <input
                      type="text"
                      required
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value, isManualLocation: true })}
                      placeholder="Hessarghatta, Doddaballapura, Chikkaballapura, Rajanukunte, Yelahanka..."
                      className="w-full px-3 py-2 border border-blue-300 rounded-xl bg-white text-slate-900 outline-none"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Working Days</label>
                <input
                  type="text"
                  value={form.workingDays}
                  onChange={(e) => setForm({ ...form, workingDays: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Available Time Slots</label>
                <input
                  type="text"
                  value={form.timeSlots}
                  onChange={(e) => setForm({ ...form, timeSlots: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3 bg-purple-700 hover:bg-purple-800 text-white font-black rounded-xl text-xs"
            >
              {savingProfile ? 'Saving...' : 'Save Service Profile'}
            </button>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReview} className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900">Rate Customer</h3>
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
              placeholder="Write a review..."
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
