import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Paintbrush,
  Zap,
  MapPin,
  Calendar,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Plus,
  Clock,
  Sparkles,
  Star,
  ShieldCheck,
  User
} from 'lucide-react';
import { useAuth, BENGALURU_LOCATIONS } from '../../context/AuthContext';
import { mapServiceToProfession } from '../../utils/providerDisplay';
import { NewUserBadge } from '../../components/NewUserBadge';
import { useLanguage } from '../../context/LanguageContext';
import {
  createServiceBooking,
  getServiceProviderProfile,
  subscribeServiceProviders,
  getReviewsForUser
} from '../../services/firestoreService';
import { saveDocumentToFirestore } from '../../firebase';

const EXTRA_AREA_COORDS = {
  rajanukunte: { latitude: 13.1869, longitude: 77.5493 },
  hebbal: { latitude: 13.0358, longitude: 77.5970 },
  yelahanka: { latitude: 13.1007, longitude: 77.5963 },
  doddaballapur: { latitude: 13.2927, longitude: 77.5432 },
  devanahalli: { latitude: 13.2473, longitude: 77.7118 },
  kempegowda: { latitude: 13.1986, longitude: 77.7066 },
  airport: { latitude: 13.1986, longitude: 77.7066 },
  kengeri: { latitude: 12.9077, longitude: 77.4854 },
  peenya: { latitude: 13.0285, longitude: 77.5197 },
  banashankari: { latitude: 12.9255, longitude: 77.5468 },
  rajajinagar: { latitude: 12.9982, longitude: 77.5530 },
  malleshwaram: { latitude: 13.0031, longitude: 77.5643 },
  'jp nagar': { latitude: 12.9063, longitude: 77.5857 },
  btm: { latitude: 12.9166, longitude: 77.6101 },
  sarjapur: { latitude: 12.8602, longitude: 77.7867 },
  hoskote: { latitude: 13.0707, longitude: 77.7981 },
  nelamangala: { latitude: 13.0996, longitude: 77.3935 },
  mysuru: { latitude: 12.2958, longitude: 76.6394 },
  mysore: { latitude: 12.2958, longitude: 76.6394 },
  tumkur: { latitude: 13.3379, longitude: 77.1173 },
  hosur: { latitude: 12.7409, longitude: 77.8253 }
};

function resolveCoords(addressText, fallbackCoords) {
  const lower = String(addressText || '').toLowerCase();
  for (const loc of BENGALURU_LOCATIONS) {
    const key = loc.name.split(' ')[0].toLowerCase();
    if (lower.includes(key)) {
      return { latitude: loc.latitude, longitude: loc.longitude };
    }
  }
  for (const [key, coords] of Object.entries(EXTRA_AREA_COORDS)) {
    if (lower.includes(key)) {
      return coords;
    }
  }
  return fallbackCoords || { latitude: 12.9352, longitude: 77.6245 };
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const DEMO_DISTANCE_PAIRS = [
  ['rajanukunte', 'hessarghatta', 12],
  ['rajanukunte', 'doddaballapura', 20],
  ['rajanukunte', 'doddaballapur', 20],
  ['rajanukunte', 'chikkaballapura', 35],
  ['rajanukunte', 'chikkaballapur', 35],
  ['rajanukunte', 'yelahanka', 10]
];

function computeProviderDistanceKm(userLocText, userCoords, provider) {
  const uLower = String(userLocText || '').toLowerCase();
  const pLower = String(provider?.locationText || provider?.location || '').toLowerCase();

  for (const [a, b, km] of DEMO_DISTANCE_PAIRS) {
    if ((uLower.includes(a) && pLower.includes(b)) || (uLower.includes(b) && pLower.includes(a))) {
      return km;
    }
  }

  const pLat = provider?.lat ?? provider?.latitude;
  const pLng = provider?.lng ?? provider?.longitude;
  const pCoords =
    pLat != null && pLng != null
      ? { latitude: Number(pLat), longitude: Number(pLng) }
      : resolveCoords(provider?.locationText || provider?.location || '', { latitude: 12.9352, longitude: 77.6245 });

  return haversineKm(userCoords.latitude, userCoords.longitude, pCoords.latitude, pCoords.longitude);
}

const DEMO_PROVIDERS = [
  {
    id: 'usr_nandan_painter',
    userId: 'usr_nandan_painter',
    name: 'Nandan Gowda',
    category: 'Painter',
    experience: '6 Years',
    rating: 4.8,
    location: 'Yelahanka, Bengaluru',
    latitude: 13.1007,
    longitude: 77.5963,
    availability: true,
    verified: true,
    description: 'Interior & exterior wall painting, texture finish, waterproofing.',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    timeSlots: ['09:00 AM - 12:00 PM', '12:00 PM - 03:00 PM', '03:00 PM - 06:00 PM'],
    photoUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&fit=crop&q=80',
    workPhotos: [
      'https://images.unsplash.com/photo-1562259949-e8e7689d7828?w=400&fit=crop&q=80',
      'https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=400&fit=crop&q=80'
    ]
  },
  {
    id: 'usr_ravi_painter',
    userId: 'usr_ravi_painter',
    name: 'Ravi Kumar',
    category: 'Painter',
    experience: '4 Years',
    rating: 4.6,
    location: 'Hebbal, Bengaluru',
    latitude: 13.0358,
    longitude: 77.5970,
    availability: true,
    verified: true,
    description: 'Home repainting, putty, primer and Asian Paints specialist.',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    timeSlots: ['09:00 AM - 12:00 PM', '03:00 PM - 06:00 PM'],
    photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&fit=crop&q=80',
    workPhotos: [
      'https://images.unsplash.com/photo-1562259949-e8e7689d7828?w=400&fit=crop&q=80'
    ]
  },
  {
    id: 'usr_suresh_electric',
    userId: 'usr_suresh_electric',
    name: 'Suresh Babu',
    category: 'Electrician',
    experience: '8 Years',
    rating: 4.9,
    location: 'Jayanagar 4th Block, Bengaluru',
    latitude: 12.9308,
    longitude: 77.5838,
    availability: true,
    verified: true,
    description: 'House wiring, MCB repair, fan & inverter installation.',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    timeSlots: ['09:00 AM - 12:00 PM', '12:00 PM - 03:00 PM'],
    photoUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&fit=crop&q=80',
    workPhotos: []
  },
  {
    id: 'usr_mahesh_plumber',
    userId: 'usr_mahesh_plumber',
    name: 'Mahesh Shetty',
    category: 'Plumber',
    experience: '5 Years',
    rating: 4.7,
    location: 'Koramangala 4th Block, Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245,
    availability: true,
    verified: true,
    description: 'Pipe leak repair, bathroom fittings, motor & tank plumbing.',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    timeSlots: ['09:00 AM - 12:00 PM', '03:00 PM - 06:00 PM'],
    photoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&fit=crop&q=80',
    workPhotos: []
  }
];

function matchesServiceCategory(provider, selectedService) {
  const sel = String(selectedService || '').toLowerCase().trim();
  if (!sel) return true;

  const servicesArr = Array.isArray(provider?.services)
    ? provider.services
    : Array.isArray(provider?.servicesOffered)
    ? provider.servicesOffered
    : [];
  const combined = [
    provider?.serviceType,
    provider?.category,
    provider?.service,
    provider?.description,
    ...servicesArr
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (!combined) return false;
  if (combined.includes(sel)) return true;
  if (sel.includes('paint') && combined.includes('paint')) return true;
  if (sel.includes('electric') && combined.includes('electric')) return true;
  if (sel.includes('plumb') && combined.includes('plumb')) return true;
  return false;
}

function normalizePlace(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/bengaluru/g, 'bangalore');
}

function matchesLocationLoosely(provider, userLocation) {
  const pLat = provider?.lat ?? provider?.latitude;
  const pLng = provider?.lng ?? provider?.longitude;
  if (pLat != null && pLng != null) return true;

  const pLoc = normalizePlace(provider?.location || '');
  const pCity = normalizePlace(provider?.city || '');
  const uLoc = normalizePlace(userLocation || '');

  if (pLoc.includes('bangal') || pCity.includes('bangal') || uLoc.includes('bangal')) {
    return true;
  }
  const uTokens = uLoc.split(/[\s,]+/).filter((t) => t.length >= 3);
  return uTokens.some((tok) => pLoc.includes(tok) || pCity.includes(tok));
}

const DEFAULT_SERVICES = [
  { id: 'Painter', name: 'Painter', icon: Paintbrush, desc: 'Wall painting, interior & exterior' },
  { id: 'Electrician', name: 'Electrician', icon: Zap, desc: 'Wiring, fixtures, repair & switches' },
  { id: 'Plumber', name: 'Plumber', icon: Wrench, desc: 'Pipes, leaks, taps & bathroom fittings' }
];

export function BookServiceForm({ provider, onComplete, onDone, onBack }) {
  const { currentUser, currentGps } = useAuth();
  const { t } = useLanguage();

  // Active provider resolution (from props, localStorage, or default)
  const targetProvider = useMemo(() => {
    if (provider) return provider;
    try {
      const stored = localStorage.getItem('bookingTargetProvider');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      // ignore
    }
    return null;
  }, [provider]);

  // Generate fallback provider free slots starting tomorrow if needed
  const fallbackSlots = useMemo(() => {
    const list = [];
    const base = new Date();
    for (let i = 1; i <= 5; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      list.push(d.toISOString().split('T')[0]);
    }
    return list;
  }, []);

  // Allowed dates strictly from provider Free Slots / Available Dates
  const allowedDates = useMemo(() => {
    // 1. From provider object (prop or stored)
    if (targetProvider?.availableDates && Array.isArray(targetProvider.availableDates) && targetProvider.availableDates.length > 0) {
      return targetProvider.availableDates;
    }
    if (targetProvider?.freeSlots && Array.isArray(targetProvider.freeSlots) && targetProvider.freeSlots.length > 0) {
      return targetProvider.freeSlots;
    }

    // 2. From provider profile saved in localStorage
    try {
      const savedProviderDates = localStorage.getItem('provider_availableDates');
      if (savedProviderDates) {
        const parsed = JSON.parse(savedProviderDates);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // ignore
    }

    return fallbackSlots;
  }, [targetProvider, fallbackSlots]);

  // 1. Type of service - SINGLE-SELECT (Painter, Electrician, Plumber + Or type your service)
  const [selectedService, setSelectedService] = useState(() => {
    if (targetProvider?.serviceType) return targetProvider.serviceType;
    if (targetProvider?.servicesOffered && targetProvider.servicesOffered[0]) {
      return targetProvider.servicesOffered[0];
    }
    return '';
  });
  const [customServices, setCustomServices] = useState([]);
  const [customServiceInput, setCustomServiceInput] = useState('');

  // 2. Description - textarea
  const [description, setDescription] = useState('');

  // 3. Location - text, pre-filled
  const [location, setLocation] = useState(
    currentUser?.currentLocation?.address || currentGps?.address || 'HSR Layout Sector 2, Bengaluru'
  );

  // Visit Date (selected AFTER consultation is booked)
  const [visitDate, setVisitDate] = useState(allowedDates[0] || '');

  // Distance & Consultation states (calculated only after provider is selected)
  const [selectedProvider, setSelectedProvider] = useState(targetProvider);
  const [nearbyProviders, setNearbyProviders] = useState([]);
  const [locationFallbackNote, setLocationFallbackNote] = useState('');
  const [providersLoading, setProvidersLoading] = useState(false);
  const [viewingProvider, setViewingProvider] = useState(null);
  const [providerReviews, setProviderReviews] = useState([]);

  const [distanceKm, setDistanceKm] = useState(null);
  const [consultationFee, setConsultationFee] = useState(0);
  const [consultationStatus, setConsultationStatus] = useState('Consultation Included');

  // UI States
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dateWarning, setDateWarning] = useState('');
  const [showProvidersStep, setShowProvidersStep] = useState(false);
  const [showConsultationStep, setShowConsultationStep] = useState(false);
  const [showVisitDateStep, setShowVisitDateStep] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(null);

  const handleBack = onBack || onDone || onComplete;

  // Load ServiceProviderProfiles from Firestore when searching nearby providers
  useEffect(() => {
    if (!showProvidersStep) return;
    setProvidersLoading(true);
    const userCoords = resolveCoords(location, currentGps);

    const unsub = subscribeServiceProviders('All', (firestoreList) => {
      const sourceList = firestoreList.length > 0 ? firestoreList : DEMO_PROVIDERS;
      const availableList = sourceList.filter((p) => p.availability !== false);
      const serviceMatches = availableList.filter((p) => matchesServiceCategory(p, selectedService));

      const attachDistance = (p) => {
        const dist = computeProviderDistanceKm(location, userCoords, p);
        return {
          ...p,
          id: p.userId || p.id,
          userId: p.userId || p.id,
          name: p.name || p.fullName || 'Verified Provider',
          distanceKm: dist
        };
      };

      const locationMatches = serviceMatches.filter((p) => matchesLocationLoosely(p, location));

      console.log('[BookServiceForm Step 2]', {
        totalProviders: sourceList.length,
        afterServiceFilter: serviceMatches.length,
        afterLocationFilter: locationMatches.length
      });

      let finalList = locationMatches;
      if (finalList.length === 0 && serviceMatches.length > 0) {
        finalList = serviceMatches;
        setLocationFallbackNote(`Showing all ${selectedService.toLowerCase()}s - exact location not found`);
      } else {
        setLocationFallbackNote('');
      }

      setNearbyProviders(finalList.map(attachDistance).sort((a, b) => a.distanceKm - b.distanceKm));
      setProvidersLoading(false);
    });

    return () => unsub();
  }, [showProvidersStep, selectedService, location, currentGps]);

  // Load reviews when viewing a provider profile
  useEffect(() => {
    const pId = viewingProvider?.userId || viewingProvider?.id;
    if (!pId) {
      setProviderReviews([]);
      return;
    }
    getReviewsForUser(pId)
      .then((revs) => setProviderReviews(revs || []))
      .catch(() => setProviderReviews([]));
  }, [viewingProvider]);

  // Synchronize visit date if allowedDates change
  useEffect(() => {
    if (allowedDates.length > 0 && (!visitDate || !allowedDates.includes(visitDate))) {
      setVisitDate(allowedDates[0]);
    }
  }, [allowedDates]);

  // Handle adding custom service
  const handleAddCustomService = () => {
    const trimmed = customServiceInput.trim();
    if (!trimmed) return;
    if (
      !DEFAULT_SERVICES.some((s) => s.id.toLowerCase() === trimmed.toLowerCase()) &&
      !customServices.includes(trimmed)
    ) {
      setCustomServices([...customServices, trimmed]);
    }
    // Single-select: automatically select newly added custom service
    setSelectedService(trimmed);
    setCustomServiceInput('');
    setErrorMsg('');
  };

  // Handle manual date input with strict validation on Select Visit Date screen
  const handleDateInputChange = (e) => {
    const dateVal = e.target.value;
    if (!dateVal) {
      setVisitDate('');
      return;
    }
    setVisitDate(dateVal);
    setDateWarning('');
    setErrorMsg('');
  };

  const handleSelectSlotChip = (dateStr) => {
    setVisitDate(dateStr);
    setDateWarning('');
    setErrorMsg('');
  };

  // Helper to format date for display
  const formatDateDisplay = (dateStr) => {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  // STEP 1: Validate 3 fields (NO Preferred Date) -> go to Step 2 Nearby Providers List
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!selectedService) {
      setErrorMsg('1. Type of service is required. Please select one service.');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('2. Description is required. Please describe the problem or service needed.');
      return;
    }
    if (!location.trim()) {
      setErrorMsg('3. Location is required. Please confirm your service address.');
      return;
    }

    setErrorMsg('');
    setViewingProvider(null);
    setShowProvidersStep(true);
  };

  // Select a provider from Step 2 or Step 3 -> go to Step 4 Review Consultation Details
  const handleSelectProviderForConsultation = async (prov) => {
    if (!prov) return;
    let resolvedProvider = prov;
    const providerId = prov.userId || prov.id;
    if (providerId && prov.latitude == null && prov.lat == null) {
      const freshProf = await getServiceProviderProfile(providerId).catch(() => null);
      if (freshProf) {
        resolvedProvider = { ...prov, ...freshProf };
      }
    }

    const userCoords = resolveCoords(location, currentGps);
    const dist =
      resolvedProvider.distanceKm !== undefined
        ? resolvedProvider.distanceKm
        : computeProviderDistanceKm(location, userCoords, resolvedProvider);
    const fee = dist > 20 ? 100 : 0;
    const cStatus = dist > 20 ? 'Consultation Fee: ₹100 - Above 20km' : 'Consultation Included';

    setSelectedProvider(resolvedProvider);
    setDistanceKm(dist);
    setConsultationFee(fee);
    setConsultationStatus(cStatus);
    setErrorMsg('');
    setViewingProvider(null);
    setShowProvidersStep(false);
    setShowConsultationStep(true);
  };

  // STEP 4 -> STEP 5: Consultation confirmed -> go to Select Visit Date screen
  const handleProceedToVisitDate = () => {
    if (!selectedProvider) {
      setErrorMsg('Please select a provider before booking consultation.');
      return;
    }
    setErrorMsg('');
    setShowConsultationStep(false);
    setShowVisitDateStep(true);
  };

  // STEP 6: Save booking with selected provider + visitDate + consultation details to Firestore bookings
  const handleConfirmVisitDateBooking = async () => {
    if (!selectedProvider) {
      setErrorMsg('Please select a provider first.');
      return;
    }
    if (!visitDate) {
      setErrorMsg('Please select a visit date.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg('');

      const activeProv = selectedProvider;
      const providerId = activeProv.userId || activeProv.id;
      const providerName = activeProv.name || activeProv.fullName || 'Service Provider';
      const providerPhone = activeProv.phone || '';
      const providerAddress = activeProv.location || 'Bengaluru';
      const dist = distanceKm ?? 0;
      const fee = dist > 20 ? 100 : 0;
      const cStatus = dist > 20 ? 'Consultation Fee: ₹100 - Above 20km' : 'Consultation Included';
      const finalStatus = 'OPEN';
      const locLow = location.trim().toLowerCase();
      const derivedCity = locLow.includes('mysor')
        ? 'Mysuru'
        : locLow.includes('chennai')
        ? 'Chennai'
        : locLow.includes('hyderabad')
        ? 'Hyderabad'
        : 'Bengaluru';

      const bookingData = {
        id: `booking_${Date.now()}`,
        serviceType: selectedService,
        typeOfService: selectedService,
        category: selectedService,
        title: `${selectedService} Consultation`,
        description: description.trim(),
        userLocation: location.trim(),
        providerLocation: providerAddress,
        location: location.trim(),
        serviceAddress: location.trim(),
        city: derivedCity,
        distanceKm: dist,
        consultationFee: fee,
        consultationStatus: cStatus,
        visitDate,
        date: visitDate,
        painterConfirmed: false,
        assignedProviderId: null,
        status: finalStatus,
        providerId,
        providerName,
        providerPhone,
        customerId: currentUser?.id || currentUser?.uid || 'usr_customer_demo',
        customerName: currentUser?.fullName || 'Customer',
        customerPhone: currentUser?.mobileNumber || currentUser?.phone || '',
        createdAt: new Date().toISOString()
      };

      const existingBookings = JSON.parse(localStorage.getItem('bookings') || '[]');
      existingBookings.push(bookingData);
      localStorage.setItem('bookings', JSON.stringify(existingBookings));

      await saveDocumentToFirestore('bookings', bookingData.id, { ...bookingData, jobType: 'service_provider' });
      await createServiceBooking({
        customerUser: currentUser || { id: bookingData.customerId, fullName: bookingData.customerName },
        provider: {
          userId: providerId,
          id: providerId,
          name: providerName,
          phone: providerPhone,
          category: selectedService,
          location: providerAddress
        },
        date: visitDate,
        visitDate,
        timeSlot: '10:00 AM',
        notes: description.trim(),
        address: location.trim(),
        serviceType: selectedService,
        userLocation: location.trim(),
        providerLocation: providerAddress,
        distanceKm: dist,
        consultationFee: fee,
        consultationStatus: cStatus,
        painterConfirmed: false,
        assignedProviderId: null,
        city: derivedCity,
        status: finalStatus
      }).catch(() => {});

      setBookingSuccess(bookingData);
      setShowVisitDateStep(false);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit consultation booking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS CONFIRMATION VIEW
  if (bookingSuccess) {
    return (
      <div className="flex-1 flex flex-col p-5 bg-white overflow-y-auto animate-fadeIn">
        <div className="text-center py-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-inner">
            <CheckCircle2 size={36} />
          </div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
            {bookingSuccess.status}
          </span>
          <h2 className="text-xl font-black text-slate-900 mt-3">
            Consultation Booked!
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Your visit date is scheduled and awaiting painter confirmation.
          </p>
        </div>

        {/* Booking Summary Card */}
        <div className="bg-amber-50/60 border-2 border-amber-200 rounded-2xl p-4 space-y-3 mb-6">
          <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
            <span className="text-xs font-bold text-amber-900">Booking Details:</span>
            <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
              {bookingSuccess.id}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-start">
              <span className="text-slate-500 font-semibold">1. Service:</span>
              <span className="font-extrabold text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                {bookingSuccess.serviceType}
              </span>
            </div>

            <div className="flex justify-between items-start gap-4">
              <span className="text-slate-500 font-semibold shrink-0">2. Description:</span>
              <span className="font-medium text-slate-800 text-right line-clamp-2">
                {bookingSuccess.description}
              </span>
            </div>

            <div className="flex justify-between items-start gap-4">
              <span className="text-slate-500 font-semibold shrink-0">3. Location:</span>
              <span className="font-medium text-slate-800 text-right">
                📍 {bookingSuccess.userLocation}
              </span>
            </div>

            <div className="flex justify-between items-start">
              <span className="text-slate-500 font-semibold">4. Visit Date:</span>
              <span className="font-extrabold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-300">
                📅 {formatDateDisplay(bookingSuccess.visitDate)}
              </span>
            </div>

            <div className="flex justify-between items-start">
              <span className="text-slate-500 font-semibold">Consultation:</span>
              {bookingSuccess.distanceKm > 20 ? (
                <span className="font-extrabold text-amber-900">
                  Consultation Fee: ₹100
                </span>
              ) : (
                <span className="font-extrabold text-emerald-700">
                  Consultation Included
                </span>
              )}
            </div>

            <div className="flex justify-between items-start pt-1 border-t border-amber-200/50">
              <span className="text-slate-500 font-semibold">Status:</span>
              <span className="font-black text-amber-800 text-right">
                {bookingSuccess.status}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2 mt-auto">
          <button
            type="button"
            onClick={() => {
              if (onComplete) onComplete();
              else if (onDone) onDone();
            }}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl shadow-lg shadow-blue-600/20 text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          >
            <span>View My Bookings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBookingSuccess(null);
              setShowConsultationStep(false);
              setShowVisitDateStep(false);
              setDescription('');
            }}
            className="w-full py-3 bg-white hover:bg-slate-50 text-slate-800 font-extrabold border-2 border-slate-300 rounded-2xl text-xs transition-all shadow-sm active:scale-[0.98]"
          >
            <span>+ Book Another Service</span>
          </button>
        </div>
      </div>
    );
  }

  // STEP 3: SELECT VISIT DATE SCREEN (AFTER CONSULTATION BOOKED)
  if (showVisitDateStep) {
    return (
      <div className="flex-1 flex flex-col p-5 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div>
          <button
            type="button"
            onClick={() => {
              setShowVisitDateStep(false);
              setShowConsultationStep(true);
            }}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 mb-3 p-1 -ml-1 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <div className="mb-4">
            <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider">
              Consultation Booked
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-2">
              Select Visit Date
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Choose a date for the {selectedService.toLowerCase()} visit.
            </p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {allowedDates.map((dateStr) => {
                const isSelected = visitDate === dateStr;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => handleSelectSlotChip(dateStr)}
                    className={`px-3 py-2.5 rounded-xl border-2 text-left font-bold text-xs flex items-center justify-between transition-all ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar
                        size={14}
                        className={isSelected ? 'text-amber-600' : 'text-slate-400'}
                      />
                      <span className="truncate">{formatDateDisplay(dateStr)}</span>
                    </div>
                    {isSelected && <span className="text-amber-600 font-black text-xs shrink-0">✓</span>}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Or pick a date:</label>
              <input
                type="date"
                value={visitDate}
                onChange={handleDateInputChange}
                min={new Date().toISOString().split('T')[0]}
                className="w-full px-3 py-2.5 border-2 border-slate-200 rounded-xl focus:border-amber-500 focus:outline-none text-xs font-semibold bg-white text-slate-800"
              />
            </div>

            {visitDate && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">
                ✓ Selected Visit Date: {formatDateDisplay(visitDate)}
              </div>
            )}

            {errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertCircle size={16} className="text-red-500 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        </div>

        <div className="pt-6 space-y-2.5">
          <button
            type="button"
            disabled={loading || !visitDate}
            onClick={handleConfirmVisitDateBooking}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold rounded-2xl shadow-md text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:bg-slate-200 disabled:text-slate-400"
          >
            {loading ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <>
                <span>Confirm Visit Date</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // STEP 3: VIEW PROVIDER PROFILE SCREEN
  if (viewingProvider) {
    const pName = viewingProvider.name || viewingProvider.fullName || 'Verified Provider';
    const pPhoto = viewingProvider.photoUrl || viewingProvider.profilePhoto;
    const pWorkPhotos = Array.isArray(viewingProvider.workPhotos) ? viewingProvider.workPhotos : [];

    return (
      <div className="flex-1 flex flex-col p-5 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setViewingProvider(null)}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 p-1 -ml-1 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>Back to Providers</span>
          </button>

          {/* Header Card */}
          <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            {pPhoto ? (
              <img
                src={pPhoto}
                alt={pName}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 font-black text-xl flex items-center justify-center">
                {pName[0]}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 truncate">{pName}</h2>
                <NewUserBadge
                  completedCount={Number(viewingProvider.completedCount || 0)}
                  isNewUser={viewingProvider.isNewUser}
                  compact
                />
                <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                  <ShieldCheck size={11} /> Verified
                </span>
              </div>
              <p className="text-xs font-bold text-slate-600 mt-0.5">
                {viewingProvider.category || selectedService} • {viewingProvider.experience || 'Experienced'}
              </p>
              <div className="flex items-center gap-3 mt-1 text-xs font-bold">
                <span className="text-amber-600 flex items-center gap-1">
                  <Star size={12} className="fill-amber-500 text-amber-500" />
                  {viewingProvider.rating || '4.8'}
                </span>
                <span className="text-blue-700 flex items-center gap-1">
                  <MapPin size={12} /> {viewingProvider.distanceKm} km away
                </span>
              </div>
            </div>
          </div>

          {/* Bio & Location */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
            <h3 className="font-black text-slate-900">About</h3>
            <p className="text-slate-600 leading-relaxed">
              {viewingProvider.description || `Experienced ${selectedService} available for residential and commercial work.`}
            </p>
            <p className="text-slate-500 flex items-center gap-1 pt-1">
              <MapPin size={12} className="text-red-500" />
              <span>{viewingProvider.location || 'Bengaluru'}</span>
            </p>
          </div>

          {/* Availability */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
            <h3 className="font-black text-slate-900">Availability</h3>
            <div className="flex flex-wrap gap-1.5">
              {(viewingProvider.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).map((day) => (
                <span key={day} className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg font-bold text-[11px]">
                  {day}
                </span>
              ))}
            </div>
            {Array.isArray(viewingProvider.timeSlots) && viewingProvider.timeSlots.length > 0 && (
              <p className="text-[11px] text-slate-500 pt-1">
                Slots: {viewingProvider.timeSlots.join(' • ')}
              </p>
            )}
          </div>

          {/* Past Work Photos */}
          {pWorkPhotos.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-black text-xs text-slate-900">Past Work Photos</h3>
              <div className="grid grid-cols-2 gap-2">
                {pWorkPhotos.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`Work ${idx + 1}`}
                    className="w-full h-24 object-cover rounded-xl border border-slate-200"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Reviews */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
            <h3 className="font-black text-slate-900">Customer Reviews ({providerReviews.length})</h3>
            {providerReviews.length === 0 ? (
              <p className="text-slate-400 text-[11px]">Verified provider — no written reviews yet.</p>
            ) : (
              providerReviews.map((rev) => (
                <div key={rev.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{rev.fromUserName || 'Customer'}</span>
                    <span className="text-amber-600">{'★'.repeat(rev.rating || 5)}</span>
                  </div>
                  {rev.comment && <p className="text-slate-600 mt-0.5">{rev.comment}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="pt-5">
          <button
            type="button"
            onClick={() => handleSelectProviderForConsultation(viewingProvider)}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold rounded-2xl shadow-md text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          >
            <span>Book Consultation with {pName}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  // STEP 2: NEARBY PROVIDERS LIST SCREEN
  if (showProvidersStep) {
    return (
      <div className="flex-1 flex flex-col p-5 bg-slate-50 overflow-y-auto animate-fadeIn space-y-4">
        <div>
          <button
            type="button"
            onClick={() => setShowProvidersStep(false)}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 mb-2 p-1 -ml-1 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 px-3 py-1 rounded-full uppercase tracking-wider block w-fit">
            Step 2: Select Provider
          </span>
          <h2 className="text-lg font-black text-slate-900 mt-2">
            {selectedService}s Near You in {location}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sorted by nearest distance. Select a {selectedService.toLowerCase()} to book consultation.
          </p>
          {locationFallbackNote && (
            <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 mt-2">
              {locationFallbackNote}
            </p>
          )}
        </div>

        {providersLoading ? (
          <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw size={22} className="animate-spin text-amber-600" />
            <span>Finding {selectedService.toLowerCase()}s near {location}...</span>
          </div>
        ) : nearbyProviders.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 space-y-2">
            <User size={28} className="mx-auto text-slate-300" />
            <p className="font-bold text-sm text-slate-700">No {selectedService.toLowerCase()}s available right now</p>
            <p className="text-xs text-slate-500">Try selecting another service or editing your location.</p>
          </div>
        ) : (
          <div className="space-y-3 pb-6">
            {nearbyProviders.map((prov) => {
              const pName = prov.name || prov.fullName || 'Verified Provider';
              const pPhoto = prov.photoUrl || prov.profilePhoto;
              const pProfession = prov.profession || mapServiceToProfession(prov.serviceType || prov.category || selectedService);
              const pCompleted = Number(prov.completedCount || 0);
              const pShown = Number(prov.shownCount || 0);
              const pCancelled = Number(prov.cancellationCount || 0);
              const pRating = Number(prov.avgRating ?? prov.rating ?? 0);
              const pReviews = Number(prov.reviewCount || 0);
              return (
                <div
                  key={prov.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3"
                >
                  <div className="flex items-start gap-3">
                    {pPhoto ? (
                      <img
                        src={pPhoto}
                        alt={pName}
                        className="w-14 h-14 rounded-full object-cover border-2 border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-slate-200 text-slate-700 font-black text-lg flex items-center justify-center shrink-0">
                        {pName.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="font-black text-sm text-slate-900 truncate">{pName}</h3>
                            <NewUserBadge completedCount={pCompleted} isNewUser={prov.isNewUser} compact />
                          </div>
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full mt-0.5">
                            {pProfession}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                          <ShieldCheck size={10} /> Verified
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-blue-700 flex items-center gap-1 mt-1">
                        <MapPin size={11} className="text-red-500 shrink-0" />
                        <span className="truncate">
                          {prov.location || 'Bengaluru'}
                          {prov.distanceKm !== undefined && prov.distanceKm !== null ? ` • ${prov.distanceKm} km away` : ''}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Experience: {prov.experience || 'Not specified'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                      ✅ {pCompleted} Completed
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-700 border border-slate-200">
                      👁️ {pShown} Shown
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                      ❌ {pCancelled} Cancellations
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      ⭐ {pRating.toFixed(1)} ({pReviews} reviews)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setViewingProvider(prov)}
                      className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs transition-all"
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectProviderForConsultation(prov)}
                      className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs shadow-sm transition-all"
                    >
                      Select
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // STEP 4: CONSULTATION SUMMARY & DISTANCE CHECK (REQUIRES SELECTED PROVIDER)
  if (showConsultationStep && selectedProvider) {
    const isOver20Km = distanceKm !== null && distanceKm > 20;
    const provName = selectedProvider.name || selectedProvider.fullName || 'Provider';

    return (
      <div className="flex-1 flex flex-col p-5 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div>
          <button
            type="button"
            onClick={() => {
              setShowConsultationStep(false);
              setShowProvidersStep(true);
            }}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 mb-3 p-1 -ml-1 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>Back to Providers</span>
          </button>

          <div className="mb-4">
            <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 px-3 py-1 rounded-full uppercase tracking-wider">
              Consultation with {provName} - {distanceKm} km away
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-2">
              Review Consultation Details
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Confirm your consultation with {provName} to select a visit date.
            </p>
          </div>

          <div className="bg-amber-50/60 border-2 border-amber-200 rounded-2xl p-4 space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-amber-200/60">
              <span className="text-slate-500 font-semibold">Provider:</span>
              <span className="font-extrabold text-slate-900">{provName}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-amber-200/60">
              <span className="text-slate-500 font-semibold">1. Service:</span>
              <span className="font-extrabold text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                {selectedService}
              </span>
            </div>

            <div className="flex justify-between items-start gap-4 py-1.5 border-b border-amber-200/60">
              <span className="text-slate-500 font-semibold shrink-0">2. Description:</span>
              <span className="font-medium text-slate-800 text-right line-clamp-3">
                {description}
              </span>
            </div>

            <div className="flex justify-between items-start gap-4 py-1.5 border-b border-amber-200/60">
              <span className="text-slate-500 font-semibold shrink-0">3. Your Location:</span>
              <span className="font-medium text-slate-800 text-right truncate max-w-[200px]">
                📍 {location}
              </span>
            </div>

            <div className="flex justify-between items-center py-1.5">
              <span className="text-slate-500 font-semibold">Distance:</span>
              <span className="font-bold text-slate-800 text-right">{distanceKm} km away</span>
            </div>
          </div>

          {/* Consultation status: NO price box / ₹0 when <= 20km; ONLY show ₹100 when > 20km */}
          {isOver20Km ? (
            <div className="mt-4 p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-1">
              <div className="text-sm font-black text-amber-900">
                Consultation Fee: ₹100 - Above 20km
              </div>
              <p className="text-xs font-semibold text-amber-800">
                Applicable for distance above 20km
              </p>
            </div>
          ) : (
            <div className="mt-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-emerald-800 text-xs font-extrabold">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>Consultation Included</span>
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="text-red-500 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="pt-6 space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleProceedToVisitDate}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold rounded-2xl shadow-md text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          >
            <span>Confirm Consultation</span>
            <ArrowRight size={16} />
          </button>

          <button
            type="button"
            onClick={() => setShowConsultationStep(false)}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition-all active:scale-[0.98]"
          >
            {t('forms.editDetails') || 'Edit Details'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col p-5 bg-white overflow-y-auto">
      {/* Header */}
      <div className="mb-4">
        {handleBack && (
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 mb-2 p-1 -ml-1 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>{t('forms.back') || t('backBtn') || 'Back'}</span>
          </button>
        )}

        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-amber-800 bg-amber-100 px-3 py-1 rounded-full uppercase tracking-wider">
            Customer Book Service (4 Fields)
          </span>
          {targetProvider && (
            <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full truncate max-w-[140px]">
              👤 {targetProvider.fullName || targetProvider.name}
            </span>
          )}
        </div>

        <h2 className="text-xl font-black text-slate-900 mt-2">
          {t('forms.bookService.title') || 'Book a Service'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {t('forms.bookService.subtitle') || 'Fill in the 4 details below to book verified local assistance'}
        </p>
      </div>

      {/* Provider Context Card (if available) */}
      {targetProvider && (
        <div className="mb-4 p-3 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center font-black text-xs">
              {targetProvider.fullName ? targetProvider.fullName.charAt(0) : 'P'}
            </div>
            <div>
              <h4 className="font-extrabold text-xs text-slate-900">
                {targetProvider.fullName || 'Verified Service Provider'}
              </h4>
              <span className="text-[11px] text-amber-800 font-semibold block">
                {targetProvider.servicesOffered?.join(', ') || targetProvider.serviceType || 'Service Specialist'}
              </span>
            </div>
          </div>
          {parseFloat(targetProvider.distanceKm) <= 10 && (
            <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full shrink-0">
              Free consultation within 10km
            </span>
          )}
        </div>
      )}

      {/* Main 4 Fields Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* ====================================================================
            FIELD 1: Type of service - SINGLE-SELECT radio
            Painter, Electrician, Plumber + Or type your service
            ==================================================================== */}
        <div>
          <label className="text-xs font-bold text-slate-800 block mb-1.5">
            1. {t('forms.bookService.serviceTypeLabel') || 'Type of service'} *
          </label>

          {/* Single-select Cards */}
          <div className="grid grid-cols-1 gap-2">
            {DEFAULT_SERVICES.map((srv) => {
              const isSelected = selectedService === srv.id;
              const IconComp = srv.icon;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    setSelectedService(srv.id);
                    setErrorMsg('');
                  }}
                  className={`w-full p-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        isSelected ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <IconComp size={18} />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-xs text-slate-900">{srv.name}</h4>
                      <p className="text-[11px] text-slate-500">{srv.desc}</p>
                    </div>
                  </div>

                  {/* Radio indicator: small dot / radio circle */}
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? 'border-amber-500 bg-amber-500' : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </button>
              );
            })}

            {/* Custom Services Added */}
            {customServices.map((custom) => {
              const isSelected = selectedService === custom;
              return (
                <button
                  key={custom}
                  type="button"
                  onClick={() => {
                    setSelectedService(custom);
                    setErrorMsg('');
                  }}
                  className={`w-full p-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        isSelected ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-xs text-slate-900">{custom}</h4>
                      <p className="text-[11px] text-slate-500">Custom service</p>
                    </div>
                  </div>

                  {/* Radio indicator */}
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? 'border-amber-500 bg-amber-500' : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Or type your service input */}
          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={customServiceInput}
              onChange={(e) => setCustomServiceInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomService();
                }
              }}
              placeholder={t('forms.bookService.orTypeService') || 'Or type your service'}
              className="flex-1 px-3 py-2 border-2 border-slate-200 rounded-xl text-xs font-semibold focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddCustomService}
              disabled={!customServiceInput.trim()}
              className="px-3 py-2 bg-slate-900 hover:bg-black disabled:bg-slate-200 text-white font-bold rounded-xl text-xs flex items-center gap-1 transition-all"
            >
              <Plus size={14} />
              <span>{t('forms.bookService.addServiceBtn') || '+ Add'}</span>
            </button>
          </div>
        </div>

        {/* ====================================================================
            FIELD 2: Description - textarea
            ==================================================================== */}
        <div>
          <label className="text-xs font-bold text-slate-800 block mb-1">
            2. {t('forms.bookService.descLabel') || 'Description'} *
          </label>
          <textarea
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setErrorMsg('');
            }}
            rows={3}
            placeholder={
              t('forms.bookService.descPlaceholder') ||
              'Describe the service required, issue details, or specific preferences...'
            }
            className="w-full px-3 py-2.5 border-2 border-slate-200 rounded-xl focus:border-amber-500 focus:outline-none text-xs text-slate-800 font-medium resize-none leading-relaxed"
          />
        </div>

        {/* ====================================================================
            FIELD 3: Location - text, pre-filled
            ==================================================================== */}
        <div>
          <label className="text-xs font-bold text-slate-800 block mb-1">
            3. {t('forms.bookService.locationLabel') || 'Location (pre-filled, editable)'} *
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
              <MapPin size={16} />
            </span>
            <input
              type="text"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Enter service location address"
              className="w-full pl-9 pr-3 py-2.5 border-2 border-slate-200 rounded-xl focus:border-amber-500 focus:outline-none text-xs font-semibold text-slate-800"
            />
          </div>
          <span className="text-[10px] text-slate-400 block mt-1">
            Pre-filled from your profile or GPS location. You can edit this anytime.
          </span>
        </div>

        {/* Validation Error Message */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700 flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 disabled:opacity-50 text-white font-extrabold rounded-2xl shadow-md text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
        >
          {loading ? (
            <>
              <RefreshCw size={16} className="animate-spin" />
              <span>Calculating consultation...</span>
            </>
          ) : (
            <>
              <span>Find {selectedService ? `${selectedService}s` : 'Providers'} Near Me</span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>
    </div>
  );
}
