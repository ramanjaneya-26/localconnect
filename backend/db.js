/**
 * LocalConnect - Persistent Database and Seed Engine
 * Manages all 18 entities required by the master specification
 * Location: Bengaluru, Karnataka, India
 */

const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'data', 'localconnect_db.json');

// Default initial state with realistic Bengaluru seed data
const initialData = {
  users: [
    {
      id: 'usr_manjunath',
      fullName: 'Manjunath Gowda',
      mobileNumber: '9845012345',
      profilePhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&fit=crop&q=80',
      preferredLanguage: 'kn',
      isMobileVerified: true,
      currentLocation: {
        address: 'Koramangala 4th Block, Bengaluru',
        latitude: 12.9352,
        longitude: 77.6245
      },
      roles: ['WORKER'],
      activeRole: 'WORKER',
      isSuspended: false,
      createdAt: '2026-11-01T08:30:00.000Z'
    },
    {
      id: 'usr_rajesh_builder',
      fullName: 'Rajesh Kumar',
      mobileNumber: '9845098765',
      profilePhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&fit=crop&q=80',
      preferredLanguage: 'kn',
      isMobileVerified: true,
      currentLocation: {
        address: 'Indiranagar 100ft Road, Bengaluru',
        latitude: 12.9784,
        longitude: 77.6408
      },
      roles: ['EMPLOYER'],
      activeRole: 'EMPLOYER',
      isSuspended: false,
      createdAt: '2026-11-01T09:00:00.000Z'
    },
    {
      id: 'usr_priya_customer',
      fullName: 'Priya Sharma',
      mobileNumber: '9845033445',
      profilePhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&fit=crop&q=80',
      preferredLanguage: 'en',
      isMobileVerified: true,
      currentLocation: {
        address: 'HSR Layout Sector 2, Bengaluru',
        latitude: 12.9121,
        longitude: 77.6446
      },
      roles: ['CUSTOMER'],
      activeRole: 'CUSTOMER',
      isSuspended: false,
      createdAt: '2026-11-02T10:15:00.000Z'
    },
    {
      id: 'usr_suresh_electrician',
      fullName: 'Suresh Babu',
      mobileNumber: '9845055667',
      profilePhoto: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=300&fit=crop&q=80',
      preferredLanguage: 'kn',
      isMobileVerified: true,
      currentLocation: {
        address: 'Jayanagar 4th Block, Bengaluru',
        latitude: 12.9308,
        longitude: 77.5838
      },
      roles: ['SERVICE_PROVIDER'],
      activeRole: 'SERVICE_PROVIDER',
      isSuspended: false,
      createdAt: '2026-11-02T11:00:00.000Z'
    },
    {
      id: 'usr_admin',
      fullName: 'LocalConnect Administrator',
      mobileNumber: '9999999999',
      profilePhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&fit=crop&q=80',
      preferredLanguage: 'en',
      isMobileVerified: true,
      currentLocation: {
        address: 'MG Road, Bengaluru',
        latitude: 12.9756,
        longitude: 77.6066
      },
      roles: ['ADMIN'],
      activeRole: 'ADMIN',
      isSuspended: false,
      createdAt: '2026-11-01T00:00:00.000Z'
    }
  ],
  workerProfiles: [
    {
      userId: 'usr_manjunath',
      workCategories: ['Construction', 'Packing, loading and unloading', 'General work'],
      skills: ['Masonry', 'Heavy lifting', 'Painting assistance', 'Tile work'],
      experienceYears: 6,
      expectedMinDailyWage: 850,
      availableWorkingHours: '8:00 AM - 6:00 PM',
      availabilityStatus: 'AVAILABLE', // 'AVAILABLE' | 'BUSY'
      workPhotos: [
        'https://images.unsplash.com/photo-1541888946425-d0fbb186c5f9?w=400&fit=crop&q=80',
        'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400&fit=crop&q=80'
      ],
      statistics: {
        totalJobsShown: 34,
        totalJobsAccepted: 28,
        totalJobsCompleted: 27,
        totalCancellations: 1,
        lastMinuteCancellations: 0,
        reliabilityScore: 4.9
      }
    }
  ],
  employerProfiles: [
    {
      userId: 'usr_rajesh_builder',
      businessName: 'Rajesh Infra & Logistics',
      businessType: 'Contracting & Moving',
      businessLocation: 'Indiranagar 100ft Road, Bengaluru',
      businessDescription: 'Commercial and residential construction contractors in East Bengaluru.',
      contactPerson: 'Rajesh Kumar',
      verifiedBusiness: true
    }
  ],
  customerProfiles: [
    {
      userId: 'usr_priya_customer',
      serviceInterests: ['Plumbing', 'Electrical work', 'House cleaning'],
      preferredServiceLocation: 'HSR Layout Sector 2, Bengaluru',
      specialInstructions: 'Prefer early morning service visits.'
    }
  ],
  serviceProviderProfiles: [
    {
      userId: 'usr_suresh_electrician',
      servicesOffered: ['Electrical work', 'Repair and maintenance'],
      skills: ['Wiring', 'Switchboard installation', 'Inverter repair', 'Appliance maintenance'],
      experienceYears: 8,
      minVisitingCharge: 250,
      serviceCoverageRadiusKm: 20,
      availabilityStatus: 'AVAILABLE',
      workPhotos: [
        'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=400&fit=crop&q=80'
      ],
      rating: 4.8,
      totalServicesCompleted: 64
    }
  ],
  jobPostings: [
    {
      id: 'job_001',
      employerId: 'usr_rajesh_builder',
      employerName: 'Rajesh Infra & Logistics',
      workCategory: 'Construction',
      title: 'Commercial Site Concrete & Masonry Helpers',
      description: 'Need skilled helpers for brick handling, cement mixing and clean-up at Indiranagar commercial site.',
      workplaceAddress: 'Indiranagar 100ft Road, Bengaluru',
      latitude: 12.9784,
      longitude: 77.6408,
      photos: ['https://images.unsplash.com/photo-1541888946425-d0fbb186c5f9?w=400&fit=crop&q=80'],
      requiredWorkers: 5,
      confirmedWorkers: 1,
      remainingWorkers: 4,
      confirmedWorkerIds: ['usr_manjunath'],
      wagePerWorker: 900,
      workDate: '2026-11-15',
      startTime: '08:30 AM',
      endTime: '05:30 PM',
      status: 'AWAITING_MEETING_VERIFICATION', // POSTED, APPLICATIONS_RECEIVED, ACCEPTED, CONFIRMED, AWAITING_MEETING_VERIFICATION, VERIFIED_WORK_STARTED, IN_PROGRESS, COMPLETION_PENDING, COMPLETED, CANCELLED
      applicants: [
        {
          workerId: 'usr_manjunath',
          status: 'CONFIRMED',
          appliedAt: '2026-11-12T09:00:00.000Z'
        }
      ],
      createdAt: '2026-11-12T08:00:00.000Z'
    },
    {
      id: 'job_002',
      employerId: 'usr_rajesh_builder',
      employerName: 'Rajesh Infra & Logistics',
      workCategory: 'Packing, loading and unloading',
      title: 'Warehouse Goods Loading & Dispatch',
      description: 'Loading cartons into delivery vans. Heavy lifting support with water & lunch provided.',
      workplaceAddress: 'Koramangala 8th Block, Bengaluru',
      latitude: 12.9372,
      longitude: 77.6180,
      photos: ['https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=400&fit=crop&q=80'],
      requiredWorkers: 4,
      confirmedWorkers: 0,
      remainingWorkers: 4,
      confirmedWorkerIds: [],
      wagePerWorker: 800,
      workDate: '2026-11-16',
      startTime: '09:00 AM',
      endTime: '06:00 PM',
      status: 'POSTED',
      applicants: [],
      createdAt: '2026-11-12T10:00:00.000Z'
    },
    {
      id: 'job_003',
      employerId: 'usr_rajesh_builder',
      employerName: 'Bengaluru Caterers & Events',
      workCategory: 'Restaurant and catering',
      title: 'Wedding Reception Food Serving Helpers',
      description: 'Serving hot dishes, buffet table restocking, clean attire required. Dinner provided.',
      workplaceAddress: 'Jayanagar 4th T Block, Bengaluru',
      latitude: 12.9248,
      longitude: 77.5872,
      photos: ['https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=400&fit=crop&q=80'],
      requiredWorkers: 6,
      confirmedWorkers: 0,
      remainingWorkers: 6,
      confirmedWorkerIds: [],
      wagePerWorker: 950,
      workDate: '2026-11-17',
      startTime: '04:00 PM',
      endTime: '11:00 PM',
      status: 'POSTED',
      applicants: [],
      createdAt: '2026-11-12T11:00:00.000Z'
    }
  ],
  serviceRequests: [
    {
      id: 'srv_req_001',
      customerId: 'usr_priya_customer',
      customerName: 'Priya Sharma',
      serviceCategory: 'Electrical work',
      title: 'Main MCB Tripping & Switchboard Replacement',
      description: 'Power cuts in living room when geyser turns on. Need urgent inspection and circuit breaker fix.',
      serviceAddress: 'HSR Layout Sector 2, Bengaluru',
      latitude: 12.9121,
      longitude: 77.6446,
      preferredDate: '2026-11-14',
      preferredTime: '10:00 AM',
      status: 'QUOTATION_SUBMITTED', // REQUESTED, PROVIDER_ACCEPTED, QUOTATION_SUBMITTED, CUSTOMER_CONFIRMED, AWAITING_MEETING_VERIFICATION, VERIFIED_SERVICE_STARTED, IN_PROGRESS, COMPLETION_PENDING, COMPLETED, CANCELLED
      confirmedProviderId: null,
      quotations: [
        {
          id: 'quot_001',
          providerId: 'usr_suresh_electrician',
          providerName: 'Suresh Babu',
          visitingCharge: 250,
          estimatedLaborCharge: 500,
          estimatedTotal: 750,
          notes: 'Will inspect MCB tripping cause and replace faulty breaker. Parts cost extra as per receipt.',
          submittedAt: '2026-11-12T14:00:00.000Z',
          status: 'PENDING'
        }
      ],
      createdAt: '2026-11-12T12:00:00.000Z'
    }
  ],
  otpVerifications: [],
  completionRecords: [],
  payments: [
    {
      id: 'tx_001',
      orderId: 'order_test_9876543210',
      paymentId: 'pay_test_1234567890',
      payerUserId: 'usr_rajesh_builder',
      payeeUserId: 'usr_manjunath',
      contextType: 'JOB',
      contextId: 'job_001',
      purpose: 'JOB_PAYMENT',
      amount: 900,
      breakdown: {
        totalAmount: 900,
        platformFee: 45,
        commissionPercent: 5,
        netPayeeAmount: 855
      },
      status: 'PAID',
      method: 'UPI',
      paidAt: '2026-11-10T18:00:00.000Z',
      receiptUrl: '/receipts/tx_001.pdf'
    }
  ],
  messages: [
    {
      id: 'msg_001',
      contextType: 'JOB',
      contextId: 'job_001',
      senderId: 'usr_rajesh_builder',
      senderName: 'Rajesh Kumar',
      receiverId: 'usr_manjunath',
      text: 'Namaskara Manjunath, see you at 8:30 AM tomorrow at Indiranagar Metro pillar 42.',
      timestamp: '2026-11-12T15:00:00.000Z'
    },
    {
      id: 'msg_002',
      contextType: 'JOB',
      contextId: 'job_001',
      senderId: 'usr_manjunath',
      senderName: 'Manjunath Gowda',
      receiverId: 'usr_rajesh_builder',
      text: 'Haudu sir, I will be there on time with safety boots.',
      timestamp: '2026-11-12T15:05:00.000Z'
    }
  ],
  notifications: [
    {
      id: 'notif_001',
      userId: 'usr_manjunath',
      title: 'ಹೊಸ ಕೆಲಸದ ದೃಢೀಕರಣ (Job Confirmed)',
      message: 'Rajesh Infra has confirmed you for the Construction site at Indiranagar.',
      type: 'JOB_CONFIRMED',
      isRead: false,
      createdAt: '2026-11-12T09:30:00.000Z'
    }
  ],
  reviews: [
    {
      id: 'rev_001',
      contextType: 'JOB',
      contextId: 'job_past_001',
      authorUserId: 'usr_rajesh_builder',
      authorName: 'Rajesh Kumar',
      targetUserId: 'usr_manjunath',
      rating: 5,
      reviewText: 'Manjunath is very hardworking, arrived on time, completed brick masonry with zero hassle. Highly reliable worker.',
      createdAt: '2026-11-10T19:00:00.000Z'
    }
  ],
  disputes: [],
  categories: {
    workerJobCategories: [
      { id: 'cat_construction', name_kn: 'ಕಟ್ಟಡ ನಿರ್ಮಾಣ', name_en: 'Construction', icon: 'HardHat' },
      { id: 'cat_packing', name_kn: 'ಪ್ಯಾಕಿಂಗ್ ಮತ್ತು ಲೋಡಿಂಗ್', name_en: 'Packing, loading and unloading', icon: 'PackageCheck' },
      { id: 'cat_cleaning', name_kn: 'ಸ್ವಚ್ಛತೆ ಮತ್ತು ತೊಳೆಯುವುದು', name_en: 'Cleaning and washing', icon: 'Sparkles' },
      { id: 'cat_catering', name_kn: 'ಹೋಟೆಲ್ ಮತ್ತು ಅಡುಗೆ ಕೆಲಸ', name_en: 'Restaurant and catering', icon: 'UtensilsCrossed' },
      { id: 'cat_events', name_kn: 'ಕಾರ್ಯಕ್ರಮಗಳು (ಈವೆಂಟ್)', name_en: 'Events', icon: 'CalendarDays' },
      { id: 'cat_general', name_kn: 'ಸಾಮಾನ್ಯ ದೈನಂದಿನ ಕೆಲಸ', name_en: 'General work', icon: 'Briefcase' },
      { id: 'cat_other', name_kn: 'ಇತರ ಕೆಲಸಗಳು', name_en: 'Other jobs', icon: 'MoreHorizontal' }
    ],
    customerServiceCategories: [
      { id: 'srv_plumbing', name_kn: 'ಪ್ಲಂಬಿಂಗ್ (ನೀರಿನ ಪೈಪ್)', name_en: 'Plumbing', icon: 'Wrench' },
      { id: 'srv_electrical', name_kn: 'ವಿದ್ಯುತ್ ಕೆಲಸ (ಎಲೆಕ್ಟ್ರಿಷಿಯನ್)', name_en: 'Electrical work', icon: 'Zap' },
      { id: 'srv_painting', name_kn: 'ಬಣ್ಣ ಬಳಿಯುವುದು', name_en: 'Painting', icon: 'Paintbrush' },
      { id: 'srv_housecleaning', name_kn: 'ಮನೆ ಸ್ವಚ್ಛತೆ', name_en: 'House cleaning', icon: 'Home' },
      { id: 'srv_assistance', name_kn: 'ಮನೆ ನೆರವು / ಸಹಾಯಕರು', name_en: 'Household assistance', icon: 'HandHelping' },
      { id: 'srv_washing', name_kn: 'ಬಟ್ಟೆ/ವಾಹನ ತೊಳೆಯುವುದು', name_en: 'Washing', icon: 'Droplets' },
      { id: 'srv_maintenance', name_kn: 'ದುರಸ್ತಿ ಮತ್ತು ನಿರ್ವಹಣೆ', name_en: 'Repair and maintenance', icon: 'Settings' },
      { id: 'srv_other', name_kn: 'ಇತರ ಸೇವೆಗಳು', name_en: 'Other local services', icon: 'Grid' }
    ]
  }
};

let data = null;

function loadDatabase() {
  if (data) return data;

  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      data = JSON.parse(raw);
    } else {
      data = JSON.parse(JSON.stringify(initialData));
      saveDatabase();
    }
  } catch (err) {
    console.error('Error loading database file, initializing defaults:', err.message);
    data = JSON.parse(JSON.stringify(initialData));
  }
  return data;
}

function saveDatabase() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving database:', err.message);
  }
}

// Accessors
function getDb() {
  if (!data) loadDatabase();
  return data;
}

module.exports = {
  getDb,
  saveDatabase,
  loadDatabase
};

