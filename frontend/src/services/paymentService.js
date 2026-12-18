import {
  doc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  buildChatThreadId,
  createNotification,
  getUserDoc
} from './firestoreService';

// TODO: Connect Razorpay / UPI intent later if needed.

export const PAYMENT_METHODS = [
  'Cash',
  'UPI - PhonePe / GPay',
  'Bank Transfer'
];

export async function markPaymentByEmployer({
  application,
  job = null,
  employerId,
  employerName = 'Employer',
  paymentMethod = 'Cash',
  paymentAmount
}) {
  if (!application) throw new Error('Application is required');
  const appId = String(application.applicationId || application.id || '');
  if (!appId) throw new Error('Application ID is required');

  const stLower = String(application.status || '').toLowerCase();
  if (stLower !== 'completed') {
    throw new Error('First mark work as Completed before payment.');
  }

  const numericAmount = Number(paymentAmount);
  if (!numericAmount || numericAmount <= 0) {
    throw new Error('Please enter a valid payment amount.');
  }

  const nowIso = new Date().toISOString();
  const paidTimeLabel = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const jobPostId = String(application.jobPostId || job?.postId || job?.id || '');
  const resolvedEmpId = String(employerId || application.employerId || job?.employerId || '');
  const resolvedEmpName = employerName || job?.employerName || job?.organisationName || 'Employer';
  const jobTitle = application.jobTitle || job?.title || 'Job';

  const workerDoc = application.workerId ? await getUserDoc(application.workerId).catch(() => null) : null;
  const isKeypadWorker = workerDoc?.hasWhatsApp === false;
  const workerPhone = application.workerPhone || workerDoc?.mobileNumber || workerDoc?.phone || '';

  const nextPaymentStatus = isKeypadWorker
    ? 'payment_confirmed'
    : 'waiting_for_worker_confirmation';

  await updateDoc(doc(db, 'JobApplications', appId), {
    paymentStatus: nextPaymentStatus,
    paymentMethod,
    paymentAmount: numericAmount,
    paidAt: nowIso,
    paidTimeLabel,
    paidByEmployerId: resolvedEmpId,
    paidByEmployerName: resolvedEmpName,
    paymentKeypadAutoConfirmed: isKeypadWorker,
    paymentDisputeReason: '',
    paymentDisputeNote: '',
    ...(isKeypadWorker
      ? {
        paymentConfirmedAt: nowIso,
        paymentConfirmedTimeLabel: paidTimeLabel
      }
      : {}),
    updatedAt: serverTimestamp()
  });

  if (jobPostId) {
    await updateDoc(doc(db, 'JobPosts', jobPostId), {
      status: 'COMPLETED',
      paymentStatus: nextPaymentStatus,
      paidAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
  }

  if (isKeypadWorker) {
    const smsText = `${resolvedEmpName} says he paid ₹${numericAmount}. If you did NOT receive, call us / reply NO to this SMS.`;
    console.log(`SMS_SENT_TO: ${workerPhone || 'worker'}, PAYMENT_SMS: ${smsText}`);
  }

  const tid = buildChatThreadId(jobPostId, resolvedEmpId, application.workerId);
  const notifText = `${resolvedEmpName} says he paid you ₹${numericAmount} by ${paymentMethod} for ${jobTitle}. Did you receive it?`;

  await createNotification({
    toUserId: application.workerId,
    fromUserId: resolvedEmpId,
    senderId: resolvedEmpId,
    type: isKeypadWorker ? 'payment_confirmed' : 'payment_pending_confirmation',
    message: notifText,
    jobId: jobPostId,
    applicationId: appId,
    chatId: tid,
    relatedId: jobPostId
  }).catch(() => {});

  if (resolvedEmpId && !application.employerRated) {
    const wName = application.workerName || 'Worker';
    await createNotification({
      toUserId: resolvedEmpId,
      fromUserId: application.workerId || resolvedEmpId,
      senderId: application.workerId || resolvedEmpId,
      type: 'rate_worker',
      message: `Payment Completed for ${jobTitle} - Please rate ${wName}`,
      jobId: jobPostId,
      applicationId: appId,
      relatedId: jobPostId
    }).catch(() => {});
  }

  if (tid) {
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
      id: msgId,
      threadId: tid,
      senderId: 'system',
      senderName: 'LocalConnect Payment',
      text: `💰 ${notifText}`,
      isSystem: true,
      isPaymentPrompt: !isKeypadWorker,
      paymentAmount: numericAmount,
      paymentMethod,
      applicationId: appId,
      timestamp: nowIso,
      createdAt: serverTimestamp()
    }).catch(() => {});

    await updateDoc(doc(db, 'ChatThreads', tid), {
      lastMessage: `${resolvedEmpName} marked ₹${numericAmount} paid (${paymentMethod})`,
      lastMessageAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
  }

  return {
    success: true,
    paymentStatus: nextPaymentStatus,
    paymentAmount: numericAmount,
    paymentMethod,
    paidTimeLabel,
    isKeypadWorker
  };
}

export async function confirmPaymentByWorker({
  application,
  workerId,
  received,
  disputeReason = '',
  disputeNote = ''
}) {
  if (!application) throw new Error('Application is required');
  const appId = String(application.applicationId || application.id || '');
  if (!appId) throw new Error('Application ID is required');

  const nowIso = new Date().toISOString();
  const timeLabel = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const jobPostId = String(application.jobPostId || '');
  const employerId = String(application.employerId || application.paidByEmployerId || '');
  const amount = Number(application.paymentAmount || 0);
  const tid = buildChatThreadId(jobPostId, employerId, workerId || application.workerId);

  if (received) {
    await updateDoc(doc(db, 'JobApplications', appId), {
      paymentStatus: 'payment_confirmed',
      paymentConfirmedAt: nowIso,
      paymentConfirmedTimeLabel: timeLabel,
      paymentDisputeReason: '',
      paymentDisputeNote: '',
      updatedAt: serverTimestamp()
    });

    const msg = `✓ Worker Confirmed Payment Received (₹${amount})`;
    await createNotification({
      toUserId: employerId,
      fromUserId: workerId || application.workerId,
      senderId: workerId || application.workerId,
      type: 'payment_confirmed',
      message: `${application.workerName || 'Worker'} confirmed receiving ₹${amount} for ${application.jobTitle || 'Job'}.`,
      jobId: jobPostId,
      applicationId: appId,
      chatId: tid,
      relatedId: jobPostId
    }).catch(() => {});

    if (tid) {
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
        id: msgId,
        threadId: tid,
        senderId: 'system',
        senderName: 'LocalConnect Payment',
        text: msg,
        isSystem: true,
        timestamp: nowIso,
        createdAt: serverTimestamp()
      }).catch(() => {});
      await updateDoc(doc(db, 'ChatThreads', tid), {
        lastMessage: msg,
        lastMessageAt: nowIso,
        updatedAt: serverTimestamp()
      }).catch(() => {});
    }

    return { success: true, paymentStatus: 'payment_confirmed', timeLabel };
  }

  // Worker clicked NO -> Dispute
  const reasonText = String(disputeReason || 'Not Paid').trim();
  const noteText = String(disputeNote || '').trim();
  await updateDoc(doc(db, 'JobApplications', appId), {
    paymentStatus: 'payment_disputed',
    paymentDisputeReason: reasonText,
    paymentDisputeNote: noteText,
    paymentDisputedAt: nowIso,
    paymentDisputedTimeLabel: timeLabel,
    updatedAt: serverTimestamp()
  });

  const disputeMsg = `Worker says he did NOT receive payment (₹${amount} - ${reasonText}${noteText ? `: ${noteText}` : ''}). Please check and resolve.`;
  await createNotification({
    toUserId: employerId,
    fromUserId: workerId || application.workerId,
    senderId: workerId || application.workerId,
    type: 'payment_disputed',
    message: disputeMsg,
    jobId: jobPostId,
    applicationId: appId,
    chatId: tid,
    relatedId: jobPostId
  }).catch(() => {});

  if (tid) {
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
      id: msgId,
      threadId: tid,
      senderId: 'system',
      senderName: 'LocalConnect Payment',
      text: `⚠️ ${disputeMsg}`,
      isSystem: true,
      timestamp: nowIso,
      createdAt: serverTimestamp()
    }).catch(() => {});
    await updateDoc(doc(db, 'ChatThreads', tid), {
      lastMessage: `⚠️ Payment Dispute: ${reasonText}`,
      lastMessageAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
  }

  return { success: true, paymentStatus: 'payment_disputed', reason: reasonText };
}
