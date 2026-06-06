// A simple local storage manager simulating SQLite behaviour in the browser.

const LOGS_KEY = 'datalake_offline_logs';
const USERS_KEY = 'datalake_enrolled_users';
const AWS_DB_KEY = 'datalake_aws_cloud_db';

// Initial seed data for testing
const DEFAULT_USERS = [
  {
    employeeId: 'EMP1001',
    employeeName: 'Rahul Sharma',
    photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face',
    embedding: null // Will be generated when first compared or matched
  },
  {
    employeeId: 'EMP1002',
    employeeName: 'Ananya Patel',
    photoUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face',
    embedding: null
  },
  {
    employeeId: 'EMP1003',
    employeeName: 'Amit Verma',
    photoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=face',
    embedding: null
  }
];

export function initStorage() {
  if (!localStorage.getItem(USERS_KEY)) {
    localStorage.setItem(USERS_KEY, JSON.stringify(DEFAULT_USERS));
  }
  if (!localStorage.getItem(LOGS_KEY)) {
    localStorage.setItem(LOGS_KEY, JSON.stringify([]));
  }
  if (!localStorage.getItem(AWS_DB_KEY)) {
    localStorage.setItem(AWS_DB_KEY, JSON.stringify([
      {
        id: 1,
        employeeId: 'EMP1001',
        employeeName: 'Rahul Sharma',
        timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
        livenessScore: 0.96,
        faceMatched: true
      }
    ]));
  }
}

export function getEnrolledUsers() {
  initStorage();
  return JSON.parse(localStorage.getItem(USERS_KEY));
}

export function saveEnrolledUser(user) {
  const users = getEnrolledUsers();
  users.push(user);
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
  return users;
}

export function getLocalLogs() {
  initStorage();
  return JSON.parse(localStorage.getItem(LOGS_KEY));
}

export function saveLocalLog(log) {
  const logs = getLocalLogs();
  const newLog = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    syncStatus: 'pending',
    ...log
  };
  logs.push(newLog);
  localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
  return newLog;
}

export function getAwsDbLogs() {
  initStorage();
  return JSON.parse(localStorage.getItem(AWS_DB_KEY));
}

/**
 * Simulates syncing local 'pending' logs to AWS.
 * Once uploaded, local logs are PURGED immediately as requested.
 */
export function syncWithAwsCloud(isOnline) {
  if (!isOnline) return { success: false, message: 'Device is offline.' };
  
  const localLogs = getLocalLogs();
  const pendingLogs = localLogs.filter(log => log.syncStatus === 'pending');
  
  if (pendingLogs.length === 0) {
    return { success: true, message: 'No records to sync.' };
  }

  // 1. Upload to AWS mock database
  const awsDb = getAwsDbLogs();
  const syncedLogs = pendingLogs.map(log => ({
    id: log.id,
    employeeId: log.employeeId,
    employeeName: log.employeeName,
    timestamp: log.timestamp,
    livenessScore: log.livenessScore,
    faceMatched: log.faceMatched
  }));
  
  localStorage.setItem(AWS_DB_KEY, JSON.stringify([...awsDb, ...syncedLogs]));

  // 2. PURGE local log list immediately
  // Keep only logs that are already synced (none should be left if all synced) or keep logs list clean.
  // The requirement says "local data to be purged" so we remove them.
  const remainingLogs = localLogs.filter(log => log.syncStatus !== 'pending');
  localStorage.setItem(LOGS_KEY, JSON.stringify(remainingLogs));

  return {
    success: true,
    message: `Synced and purged ${pendingLogs.length} records.`,
    syncedCount: pendingLogs.length
  };
}

/**
 * Resets all tables to default seed data for demonstration purposes.
 */
export function resetSystemData() {
  localStorage.removeItem(LOGS_KEY);
  localStorage.removeItem(USERS_KEY);
  localStorage.removeItem(AWS_DB_KEY);
  initStorage();
}
