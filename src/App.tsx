import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { LicenseActivationScreen } from './components/LicenseActivationScreen';
import { LicenseExpiredScreen } from './components/LicenseExpiredScreen';
import { CustomerDashboardTab } from './components/CustomerDashboardTab';
import { DashboardTab } from './components/DashboardTab';
import { EmployeesTab } from './components/EmployeesTab';
import { AttendanceTab } from './components/AttendanceTab';
import { TasksTab } from './components/TasksTab';
import { LeavesTab } from './components/LeavesTab';
import { DepartmentsTab } from './components/DepartmentsTab';
import { PayrollTab } from './components/PayrollTab';
import { AnnouncementsTab } from './components/AnnouncementsTab';
import { AssetsTab } from './components/AssetsTab';
import { AppraisalsTab } from './components/AppraisalsTab';
import { ReportsTab } from './components/ReportsTab';
import { AiAssistantTab } from './components/AiAssistantTab';
import { SettingsTab } from './components/SettingsTab';
import { SuperAdminPanel, BuyerAccount } from './components/SuperAdminPanel';
import {
  initialEmployees,
  initialDepartments,
  initialAttendance,
  initialTasks,
  initialLeaveRequests,
  initialPayroll,
  initialNotifications,
  initialAnnouncements,
  initialAssets,
  initialAppraisals,
} from './mockData';
import {
  UserRole,
  Employee,
  Department,
  Attendance,
  Task,
  LeaveRequest,
  Payroll,
  AppNotification,
  Announcement,
  CompanyAsset,
  Appraisal,
  AccessKey,
  LicenseSession,
  CustomerRecord,
} from './types';
import {
  X,
  Users,
  CheckSquare,
  Receipt,
  AlertTriangle,
  ShieldCheck,
  KeyRound,
  Lock,
  Sparkles,
} from 'lucide-react';
import { db, OperationType, handleFirestoreError } from './firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { getDeviceIdentity } from './utils/device';

const LICENSE_SESSION_KEY = 'gs_oms_license_session';

const defaultKeys: AccessKey[] = [
  { id: '1', key: '1234', role: 'Admin', name: 'Master Admin Key', createdAt: '2026-01-01' },
  { id: '2', key: '5678', role: 'Manager', name: 'Operations Manager Key', createdAt: '2026-01-01' },
  { id: '3', key: '9012', role: 'Employee', name: 'Standard Employee Key', createdAt: '2026-01-01' },
];

const defaultBuyers: BuyerAccount[] = [
  { id: '1', email: 'client@workpulse.com', password: 'password123', companyName: 'Acme Global Corp', plan: 'Enterprise Plan', createdAt: '2026-01-15' },
];

type AppView = 'activation' | 'login' | 'workspace' | 'superadmin' | 'expired' | 'loading';

const DEMO_RESTRICTED_TABS = new Set(['payroll', 'reports', 'ai-assistant']);

function loadStoredLicenseSession(): LicenseSession | null {
  try {
    const raw = localStorage.getItem(LICENSE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LicenseSession;
    if (parsed && parsed.mode) return parsed;
  } catch {
    // Ignore storage parse failure
  }
  return null;
}

export default function App() {
  const [licenseSession, setLicenseSession] = useState<LicenseSession | null>(() => loadStoredLicenseSession());
  const [appView, setAppView] = useState<AppView>(() => {
    const stored = loadStoredLicenseSession();
    if (!stored) {
      // Legacy logged-in root session compatibility
      if (localStorage.getItem('workpulse_logged_in') === 'true') {
        return 'workspace';
      }
      return 'activation';
    }
    if (stored.mode === 'demo') return 'workspace';
    if (stored.isExpired || stored.customer?.licenseStatus === 'Expired' || stored.customer?.licenseStatus === 'Deactivated') {
      return 'expired';
    }
    return 'workspace';
  });

  const [currentTab, setCurrentTab] = useState('dashboard');
  const [userRole, setUserRole] = useState<UserRole>(() => {
    return (localStorage.getItem('workpulse_user_role') as UserRole) || 'Admin';
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [dismissedExpiryBanner, setDismissedExpiryBanner] = useState(false);
  const [demoNotice, setDemoNotice] = useState('');

  // Owner secret route listener for Super Admin access via #admin, #superadmin, or ?admin=true
  useEffect(() => {
    const handleAdminRoute = () => {
      const hash = window.location.hash.toLowerCase();
      const search = window.location.search.toLowerCase();
      if (
        hash === '#admin' ||
        hash === '#superadmin' ||
        search.includes('admin=true') ||
        search.includes('superadmin=true')
      ) {
        setAppView('superadmin');
      }
    };
    handleAdminRoute();
    window.addEventListener('hashchange', handleAdminRoute);
    return () => window.removeEventListener('hashchange', handleAdminRoute);
  }, []);

  // Multi-region & Currency state
  const [selectedCountry, setSelectedCountry] = useState(() => {
    return localStorage.getItem('workpulse_country') || 'India';
  });
  const [currencySymbol, setCurrencySymbol] = useState(() => {
    return localStorage.getItem('workpulse_currency') || '₹';
  });

  // Company Name & Logo state
  const [companyName, setCompanyName] = useState(() => {
    const stored = loadStoredLicenseSession();
    if (stored?.customer?.businessName) return stored.customer.businessName;
    return localStorage.getItem('workpulse_comp_name') || 'Global Software Office';
  });
  const [companyLogo, setCompanyLogo] = useState(() => {
    return localStorage.getItem('workpulse_comp_logo') || '/assets/aistudio/global_software_icon_transparent.png';
  });

  useEffect(() => {
    localStorage.setItem('workpulse_country', selectedCountry);
    localStorage.setItem('workpulse_currency', currencySymbol);
  }, [selectedCountry, currencySymbol]);

  const persistLicenseSession = useCallback((next: LicenseSession | null) => {
    setLicenseSession(next);
    if (next) {
      localStorage.setItem(LICENSE_SESSION_KEY, JSON.stringify(next));
      if (next.customer?.businessName) {
        setCompanyName(next.customer.businessName);
        localStorage.setItem('workpulse_comp_name', next.customer.businessName);
      }
    } else {
      localStorage.removeItem(LICENSE_SESSION_KEY);
    }
  }, []);

  // Periodic server-side license verification for licensed & network modes
  const verifyLicenseWithServer = useCallback(async (sessionToVerify: LicenseSession | null) => {
    if (!sessionToVerify || sessionToVerify.mode === 'demo' || !sessionToVerify.customerId || !sessionToVerify.licenseKey) {
      return;
    }
    try {
      const device = getDeviceIdentity();
      const baseUrl = sessionToVerify.mode === 'network' && sessionToVerify.networkServerUrl
        ? sessionToVerify.networkServerUrl.replace(/\/+$/, '')
        : '';
      const res = await fetch(`${baseUrl}/api/license/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: sessionToVerify.customerId,
          licenseKey: sessionToVerify.licenseKey,
          deviceId: device.deviceId,
        }),
      });
      if (res.status === 404) {
        persistLicenseSession(null);
        setAppView('activation');
        return;
      }
      const data = await res.json();
      if (data.customer) {
        const remDays = typeof data.remainingDays === 'number' ? data.remainingDays : null;
        const computedExpired =
          Boolean(data.isExpired) ||
          data.customer.licenseStatus === 'Expired' ||
          data.customer.licenseStatus === 'Deactivated' ||
          (remDays !== null && remDays < 0);
        const computedAlertLevel: LicenseSession['expiryAlertLevel'] = computedExpired
          ? 'expired'
          : data.expiryAlertLevel ||
            (remDays === null
              ? 'none'
              : remDays === 0
              ? 'today'
              : remDays === 1
              ? '1d'
              : remDays <= 3
              ? '3d'
              : remDays <= 7
              ? '7d'
              : 'none');
        const updatedSession: LicenseSession = {
          ...sessionToVerify,
          customer: data.customer,
          remainingDays: data.remainingDays,
          isExpired: computedExpired,
          expiryAlertLevel: computedAlertLevel,
          verifiedAt: new Date().toISOString(),
        };
        persistLicenseSession(updatedSession);
        if (!data.valid || computedExpired) {
          setAppView((prev) => (prev === 'superadmin' || prev === 'activation' ? prev : 'expired'));
        }
      }
    } catch {
      // Keep cached session if offline
    }
  }, [persistLicenseSession]);

  useEffect(() => {
    if (licenseSession && licenseSession.mode !== 'demo') {
      verifyLicenseWithServer(licenseSession);
      const timer = setInterval(() => {
        verifyLicenseWithServer(licenseSession);
      }, 5 * 60 * 1000);
      const onFocus = () => verifyLicenseWithServer(licenseSession);
      window.addEventListener('focus', onFocus);
      return () => {
        clearInterval(timer);
        window.removeEventListener('focus', onFocus);
      };
    }
  }, [licenseSession?.customerId, licenseSession?.licenseKey, licenseSession?.mode, verifyLicenseWithServer]);

  // Role tab guard
  useEffect(() => {
    localStorage.setItem('workpulse_user_role', userRole);
    if (userRole === 'Employee') {
      const allowed = ['dashboard', 'attendance', 'tasks', 'leaves', 'announcements', 'assets'];
      if (!allowed.includes(currentTab)) {
        setCurrentTab('dashboard');
      }
    } else if (userRole === 'Manager') {
      const restricted = ['payroll', 'settings'];
      if (restricted.includes(currentTab)) {
        setCurrentTab('dashboard');
      }
    }
  }, [userRole, currentTab]);

  // Workspace data state
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);
  const [departments] = useState<Department[]>(initialDepartments);
  const [attendance, setAttendance] = useState<Attendance[]>(initialAttendance);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests);
  const [payroll, setPayroll] = useState<Payroll[]>(initialPayroll);
  const [announcements, setAnnouncements] = useState<Announcement[]>(initialAnnouncements);
  const [assets, setAssets] = useState<CompanyAsset[]>(initialAssets);
  const [appraisals, setAppraisals] = useState<Appraisal[]>(initialAppraisals);
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);
  const [buyerAccounts, setBuyerAccounts] = useState<BuyerAccount[]>(defaultBuyers);
  const [accessKeys, setAccessKeys] = useState<AccessKey[]>(defaultKeys);

  const isDemoMode = licenseSession?.mode === 'demo';
  const activeCustomerId =
    licenseSession && licenseSession.mode !== 'demo' && licenseSession.customerId
      ? licenseSession.customerId
      : null;

  // Helper to resolve Firestore collection path (customer-isolated or legacy root)
  const resolveCollection = useCallback(
    (colName: string) => {
      if (activeCustomerId) {
        return collection(db, 'customers', activeCustomerId, colName);
      }
      return collection(db, colName);
    },
    [activeCustomerId]
  );

  const resolveDoc = useCallback(
    (colName: string, docId: string) => {
      if (activeCustomerId) {
        return doc(db, 'customers', activeCustomerId, colName, docId);
      }
      return doc(db, colName, docId);
    },
    [activeCustomerId]
  );

  // Sync office data with Firestore (isolated per customerId for licensed users, preserved root for legacy, sandboxed in Demo Mode)
  useEffect(() => {
    // Always keep buyerAccounts & accessKeys available from root for legacy/PIN login
    const unsubBuyers = onSnapshot(
      collection(db, 'buyerAccounts'),
      (snap) => {
        if (!snap.empty) {
          setBuyerAccounts(snap.docs.map((d) => d.data() as BuyerAccount));
        } else {
          defaultBuyers.forEach((item) => {
            setDoc(doc(db, 'buyerAccounts', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `buyerAccounts/${item.id}`)
            );
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'buyerAccounts')
    );

    if (isDemoMode) {
      // Demo Mode uses safe local sandbox data so customer records in Firebase are never altered
      setEmployees(initialEmployees);
      setAttendance(initialAttendance);
      setTasks(initialTasks);
      setLeaveRequests(initialLeaveRequests);
      setPayroll(initialPayroll);
      setAnnouncements(initialAnnouncements);
      setAssets(initialAssets);
      setAppraisals(initialAppraisals);
      setNotifications([
        {
          id: 'demo-welcome',
          title: 'Demo Mode Active',
          message: 'You are evaluating Global Software Office Management System in Demo Mode. Selected premium modules are restricted.',
          time: 'Just now',
          type: 'info',
          read: false,
        },
        ...initialNotifications,
      ]);
      setAccessKeys(defaultKeys);

      return () => {
        unsubBuyers();
      };
    }

    const prefix = activeCustomerId ? `customers/${activeCustomerId}/` : '';

    const unsubEmp = onSnapshot(
      resolveCollection('employees'),
      (snap) => {
        if (!snap.empty) {
          setEmployees(snap.docs.map((d) => d.data() as Employee));
        } else if (!activeCustomerId) {
          initialEmployees.forEach((item) => {
            setDoc(resolveDoc('employees', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}employees/${item.id}`)
            );
          });
        } else {
          setEmployees([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}employees`)
    );

    const unsubAtt = onSnapshot(
      resolveCollection('attendance'),
      (snap) => {
        if (!snap.empty) {
          setAttendance(snap.docs.map((d) => d.data() as Attendance));
        } else if (!activeCustomerId) {
          initialAttendance.forEach((item) => {
            setDoc(resolveDoc('attendance', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}attendance/${item.id}`)
            );
          });
        } else {
          setAttendance([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}attendance`)
    );

    const unsubTask = onSnapshot(
      resolveCollection('tasks'),
      (snap) => {
        if (!snap.empty) {
          setTasks(snap.docs.map((d) => d.data() as Task));
        } else if (!activeCustomerId) {
          initialTasks.forEach((item) => {
            setDoc(resolveDoc('tasks', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}tasks/${item.id}`)
            );
          });
        } else {
          setTasks([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}tasks`)
    );

    const unsubLeave = onSnapshot(
      resolveCollection('leaveRequests'),
      (snap) => {
        if (!snap.empty) {
          setLeaveRequests(snap.docs.map((d) => d.data() as LeaveRequest));
        } else if (!activeCustomerId) {
          initialLeaveRequests.forEach((item) => {
            setDoc(resolveDoc('leaveRequests', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}leaveRequests/${item.id}`)
            );
          });
        } else {
          setLeaveRequests([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}leaveRequests`)
    );

    const unsubPay = onSnapshot(
      resolveCollection('payroll'),
      (snap) => {
        if (!snap.empty) {
          setPayroll(snap.docs.map((d) => d.data() as Payroll));
        } else if (!activeCustomerId) {
          initialPayroll.forEach((item) => {
            setDoc(resolveDoc('payroll', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}payroll/${item.id}`)
            );
          });
        } else {
          setPayroll([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}payroll`)
    );

    const unsubAnn = onSnapshot(
      resolveCollection('announcements'),
      (snap) => {
        if (!snap.empty) {
          setAnnouncements(snap.docs.map((d) => d.data() as Announcement));
        } else if (!activeCustomerId) {
          initialAnnouncements.forEach((item) => {
            setDoc(resolveDoc('announcements', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}announcements/${item.id}`)
            );
          });
        } else {
          setAnnouncements([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}announcements`)
    );

    const unsubAst = onSnapshot(
      resolveCollection('assets'),
      (snap) => {
        if (!snap.empty) {
          setAssets(snap.docs.map((d) => d.data() as CompanyAsset));
        } else if (!activeCustomerId) {
          initialAssets.forEach((item) => {
            setDoc(resolveDoc('assets', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}assets/${item.id}`)
            );
          });
        } else {
          setAssets([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}assets`)
    );

    const unsubApp = onSnapshot(
      resolveCollection('appraisals'),
      (snap) => {
        if (!snap.empty) {
          setAppraisals(snap.docs.map((d) => d.data() as Appraisal));
        } else if (!activeCustomerId) {
          initialAppraisals.forEach((item) => {
            setDoc(resolveDoc('appraisals', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}appraisals/${item.id}`)
            );
          });
        } else {
          setAppraisals([]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}appraisals`)
    );

    const unsubNotif = onSnapshot(
      resolveCollection('notifications'),
      (snap) => {
        if (!snap.empty) {
          setNotifications(snap.docs.map((d) => d.data() as AppNotification));
        } else if (!activeCustomerId) {
          initialNotifications.forEach((item) => {
            setDoc(resolveDoc('notifications', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}notifications/${item.id}`)
            );
          });
        } else {
          const welcome: AppNotification = {
            id: `welcome-${activeCustomerId}`,
            title: 'Commercial License Activated',
            message: 'Your isolated Office Management workspace is synced with Google Firebase.',
            time: 'Today',
            type: 'success',
            read: false,
          };
          setDoc(resolveDoc('notifications', welcome.id), welcome).catch((err) =>
            handleFirestoreError(err, OperationType.CREATE, `${prefix}notifications/${welcome.id}`)
          );
          setNotifications([welcome]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}notifications`)
    );

    const unsubKeys = onSnapshot(
      resolveCollection('accessKeys'),
      (snap) => {
        if (!snap.empty) {
          setAccessKeys(snap.docs.map((d) => d.data() as AccessKey));
        } else {
          defaultKeys.forEach((item) => {
            setDoc(resolveDoc('accessKeys', item.id), item).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `${prefix}accessKeys/${item.id}`)
            );
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${prefix}accessKeys`)
    );

    return () => {
      unsubEmp();
      unsubAtt();
      unsubTask();
      unsubLeave();
      unsubPay();
      unsubAnn();
      unsubAst();
      unsubApp();
      unsubNotif();
      unsubBuyers();
      unsubKeys();
    };
  }, [activeCustomerId, isDemoMode, resolveCollection, resolveDoc]);

  // Inject license expiry notification alerts (7d, 3d, 1d, today) once per milestone
  const injectedAlertRef = useRef<string | null>(null);
  useEffect(() => {
    if (!licenseSession || licenseSession.mode === 'demo' || !licenseSession.customer) return;
    const level = licenseSession.expiryAlertLevel;
    if (!level || level === 'none' || level === 'expired') return;
    const marker = `${licenseSession.customer.customerId}-${level}`;
    if (injectedAlertRef.current === marker) return;
    injectedAlertRef.current = marker;
    setDismissedExpiryBanner(false);

    const notifId = `lic-expiry-${marker}`;
    const alreadyExists = notifications.some((n) => n.id === notifId);
    if (!alreadyExists && activeCustomerId) {
      const daysText =
        level === 'today'
          ? 'Your license expires today!'
          : level === '1d'
          ? 'Your license expires in 1 day.'
          : level === '3d'
          ? 'Your license expires in 3 days.'
          : 'Your license expires in 7 days.';
      const alertNotif: AppNotification = {
        id: notifId,
        title: 'License Expiry Reminder',
        message: `${daysText} Renew from License & Billing to prevent service interruption.`,
        time: 'License Alert',
        type: level === 'today' || level === '1d' ? 'alert' : 'warning',
        read: false,
      };
      setNotifications((prev) => [alertNotif, ...prev]);
      setDoc(resolveDoc('notifications', notifId), alertNotif).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `customers/${activeCustomerId}/notifications/${notifId}`)
      );
    }
  }, [licenseSession, notifications, activeCustomerId, resolveDoc]);

  // Sync collection updates AND deletions to Firestore (skipped in Demo Mode)
  const syncCollectionUpdate = <T extends { id: string }>(
    colName: string,
    prevItems: T[],
    nextItems: T[]
  ) => {
    if (isDemoMode) return;
    const prefix = activeCustomerId ? `customers/${activeCustomerId}/` : '';
    const nextIds = new Set(nextItems.map((i) => i.id));
    prevItems.forEach((oldItem) => {
      if (!nextIds.has(oldItem.id)) {
        deleteDoc(resolveDoc(colName, oldItem.id)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `${prefix}${colName}/${oldItem.id}`)
        );
      }
    });
    nextItems.forEach((item) => {
      setDoc(resolveDoc(colName, item.id), item).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `${prefix}${colName}/${item.id}`)
      );
    });
  };

  const updateEmployees = (newEmployees: Employee[] | ((prev: Employee[]) => Employee[])) => {
    const updated = typeof newEmployees === 'function' ? newEmployees(employees) : newEmployees;
    if (isDemoMode && updated.length > 10) {
      setDemoNotice('Demo Mode allows up to 10 sample employees. Activate a commercial license for unlimited staff.');
      return;
    }
    setEmployees(updated);
    syncCollectionUpdate('employees', employees, updated);
  };

  const updateAttendance = (newAtt: Attendance[] | ((prev: Attendance[]) => Attendance[])) => {
    const updated = typeof newAtt === 'function' ? newAtt(attendance) : newAtt;
    setAttendance(updated);
    syncCollectionUpdate('attendance', attendance, updated);
  };

  const updateTasks = (newTasks: Task[] | ((prev: Task[]) => Task[])) => {
    const updated = typeof newTasks === 'function' ? newTasks(tasks) : newTasks;
    setTasks(updated);
    syncCollectionUpdate('tasks', tasks, updated);
  };

  const updateLeaveRequests = (newLeaves: LeaveRequest[] | ((prev: LeaveRequest[]) => LeaveRequest[])) => {
    const updated = typeof newLeaves === 'function' ? newLeaves(leaveRequests) : newLeaves;
    setLeaveRequests(updated);
    syncCollectionUpdate('leaveRequests', leaveRequests, updated);
  };

  const updatePayroll = (newPay: Payroll[] | ((prev: Payroll[]) => Payroll[])) => {
    const updated = typeof newPay === 'function' ? newPay(payroll) : newPay;
    setPayroll(updated);
    syncCollectionUpdate('payroll', payroll, updated);
  };

  const updateAnnouncements = (newAnn: Announcement[] | ((prev: Announcement[]) => Announcement[])) => {
    const updated = typeof newAnn === 'function' ? newAnn(announcements) : newAnn;
    setAnnouncements(updated);
    syncCollectionUpdate('announcements', announcements, updated);
  };

  const updateAssets = (newAst: CompanyAsset[] | ((prev: CompanyAsset[]) => CompanyAsset[])) => {
    const updated = typeof newAst === 'function' ? newAst(assets) : newAst;
    setAssets(updated);
    syncCollectionUpdate('assets', assets, updated);
  };

  const updateAppraisals = (newApp: Appraisal[] | ((prev: Appraisal[]) => Appraisal[])) => {
    const updated = typeof newApp === 'function' ? newApp(appraisals) : newApp;
    setAppraisals(updated);
    syncCollectionUpdate('appraisals', appraisals, updated);
  };

  const updateNotifications = (newNotif: AppNotification[] | ((prev: AppNotification[]) => AppNotification[])) => {
    const updated = typeof newNotif === 'function' ? newNotif(notifications) : newNotif;
    setNotifications(updated);
    syncCollectionUpdate('notifications', notifications, updated);
  };

  const handleResetData = () => {
    if (isDemoMode) {
      setEmployees(initialEmployees);
      setAttendance(initialAttendance);
      setTasks(initialTasks);
      setLeaveRequests(initialLeaveRequests);
      setPayroll(initialPayroll);
      setAnnouncements(initialAnnouncements);
      setAssets(initialAssets);
      setAppraisals(initialAppraisals);
      setDemoNotice('Demo Mode sandbox reset to sample defaults.');
      return;
    }
    if (confirm('Reset current workspace records to default sample templates?')) {
      initialEmployees.forEach((i) => setDoc(resolveDoc('employees', i.id), i));
      initialAttendance.forEach((i) => setDoc(resolveDoc('attendance', i.id), i));
      initialTasks.forEach((i) => setDoc(resolveDoc('tasks', i.id), i));
      initialLeaveRequests.forEach((i) => setDoc(resolveDoc('leaveRequests', i.id), i));
      initialPayroll.forEach((i) => setDoc(resolveDoc('payroll', i.id), i));
      initialAnnouncements.forEach((i) => setDoc(resolveDoc('announcements', i.id), i));
      initialAssets.forEach((i) => setDoc(resolveDoc('assets', i.id), i));
      initialAppraisals.forEach((i) => setDoc(resolveDoc('appraisals', i.id), i));
      initialNotifications.forEach((i) => setDoc(resolveDoc('notifications', i.id), i));
    }
  };

  // Activation & Auth Handlers with Loading Screen Transition
  const triggerLoadingAndNavigate = (target: AppView) => {
    setAppView('loading');
    setTimeout(() => {
      setAppView(target);
    }, 1400);
  };

  const handleActivateDemo = () => {
    const dev = getDeviceIdentity();
    const demoSession: LicenseSession = {
      mode: 'demo',
      deviceId: dev.deviceId,
      deviceName: dev.deviceName,
      remainingDays: null,
      isExpired: false,
      expiryAlertLevel: 'none',
      verifiedAt: new Date().toISOString(),
    };
    persistLicenseSession(demoSession);
    setCompanyName('Global Software (Demo Company)');
    setUserRole('Admin');
    setCurrentTab('dashboard');
    triggerLoadingAndNavigate('workspace');
  };

  const handleActivateLicensed = (session: LicenseSession) => {
    persistLicenseSession(session);
    if (session.customer?.businessName) {
      setCompanyName(session.customer.businessName);
    }
    setUserRole('Admin');
    localStorage.setItem('workpulse_logged_in', 'true');
    setCurrentTab('dashboard');
    if (session.isExpired || session.customer?.licenseStatus === 'Expired' || session.customer?.licenseStatus === 'Deactivated') {
      triggerLoadingAndNavigate('expired');
    } else {
      triggerLoadingAndNavigate('workspace');
    }
  };

  const handleStaffLogin = (role: UserRole, _keyUsed: string) => {
    setUserRole(role);
    localStorage.setItem('workpulse_logged_in', 'true');
    localStorage.setItem('workpulse_user_role', role);
    triggerLoadingAndNavigate('workspace');
  };

  const handleLogoutToStaffLogin = () => {
    localStorage.removeItem('workpulse_logged_in');
    setAppView('login');
  };

  const handleUpdateCustomer = (updatedCustomer: CustomerRecord) => {
    if (!licenseSession) return;
    const nextSession: LicenseSession = {
      ...licenseSession,
      customer: updatedCustomer,
      verifiedAt: new Date().toISOString(),
    };
    persistLicenseSession(nextSession);
    verifyLicenseWithServer(nextSession);
  };

  const handleLicenseRestored = (updatedCustomer: CustomerRecord) => {
    const dev = getDeviceIdentity();
    const nextSession: LicenseSession = {
      mode: licenseSession?.mode === 'network' ? 'network' : 'licensed',
      customerId: updatedCustomer.customerId,
      licenseKey: updatedCustomer.licenseKey,
      deviceId: licenseSession?.deviceId || dev.deviceId,
      deviceName: licenseSession?.deviceName || dev.deviceName,
      customer: updatedCustomer,
      isExpired: false,
      expiryAlertLevel: 'none',
      networkServerUrl: licenseSession?.networkServerUrl,
      verifiedAt: new Date().toISOString(),
    };
    persistLicenseSession(nextSession);
    verifyLicenseWithServer(nextSession);
    triggerLoadingAndNavigate('workspace');
  };

  // Top-level Views
  if (appView === 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#071931] via-[#0B2545] to-[#0D4A6B] flex flex-col items-center justify-center p-6 text-white select-none">
        <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-teal-400 to-amber-400" />
          <div className="p-8 flex flex-col items-center text-center space-y-6">
            <img
              src="/assets/aistudio/global_software_icon_transparent.png"
              alt="Global Software Logo"
              className="h-16 w-16 object-contain drop-shadow-lg"
            />
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold tracking-widest uppercase text-amber-300">
                Global Software
              </div>
              <h2 className="text-xl font-black tracking-tight text-white">
                Office Management System
              </h2>
              <p className="text-xs text-blue-100/90 font-medium">
                Initializing Global Software Enterprise Suite &amp; Secure Workspace...
              </p>
            </div>
            <div className="w-full bg-slate-900/70 rounded-full h-2 overflow-hidden border border-white/10">
              <div className="bg-gradient-to-r from-sky-400 via-teal-400 to-amber-400 h-full w-2/3 rounded-full animate-loading-sweep" />
            </div>
            <div className="text-xs text-sky-200 font-semibold tracking-wide">
              Loading Modules &amp; Synchronizing Data
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (appView === 'activation') {
    return (
      <LicenseActivationScreen
        onActivateDemo={handleActivateDemo}
        onActivateLicensed={handleActivateLicensed}
        onOpenStaffLogin={() => setAppView('login')}
        onOpenSuperAdmin={() => setAppView('superadmin')}
      />
    );
  }

  if (appView === 'superadmin') {
    return (
      <SuperAdminPanel
        onLogout={() => setAppView('activation')}
        onResetData={handleResetData}
        buyerAccounts={buyerAccounts}
        setBuyerAccounts={setBuyerAccounts}
      />
    );
  }

  if (appView === 'expired' && licenseSession?.customer) {
    return (
      <LicenseExpiredScreen
        customer={licenseSession.customer}
        onLicenseRestored={handleLicenseRestored}
        onSwitchToDemo={handleActivateDemo}
        onBackToActivation={() => setAppView('activation')}
      />
    );
  }

  if (appView === 'login') {
    return (
      <LoginScreen
        onLogin={handleStaffLogin}
        onBackToActivation={() => setAppView('activation')}
        companyName={companyName}
        companyLogo={companyLogo}
        buyerAccounts={buyerAccounts}
        accessKeys={accessKeys}
      />
    );
  }

  const isTabDemoRestricted = isDemoMode && DEMO_RESTRICTED_TABS.has(currentTab);
  const expiryLevel = licenseSession?.expiryAlertLevel;
  const showExpiryWarning =
    !isDemoMode &&
    !dismissedExpiryBanner &&
    expiryLevel &&
    ['7d', '3d', '1d', 'today'].includes(expiryLevel);

  return (
    <div className="flex h-screen bg-[#F1F5F9] font-sans text-slate-900 antialiased overflow-hidden">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        userRole={userRole}
        onLogout={handleLogoutToStaffLogin}
        companyName={companyName}
        companyLogo={companyLogo}
        licenseSession={licenseSession}
        onOpenLicenseActivation={() => setAppView('activation')}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          notifications={notifications}
          setNotifications={updateNotifications}
          onOpenQuickAdd={() => setIsQuickAddOpen(true)}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          companyName={companyName}
          companyLogo={companyLogo}
          setCurrentTab={setCurrentTab}
          employees={employees}
          tasks={tasks}
          currentTab={currentTab}
        />

        <main className="flex-1 overflow-y-auto p-6 lg:p-8 custom-scrollbar space-y-5">
          {/* DEMO MODE Banner */}
          {isDemoMode && (
            <div className="bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print shadow-xs">
              <div className="flex items-start sm:items-center gap-3">
                <span className="px-2.5 py-1 rounded-md bg-gradient-to-r from-amber-600 to-orange-600 text-white text-[11px] font-extrabold tracking-wide shrink-0">
                  Demo Mode
                </span>
                <p className="text-xs font-medium text-amber-950">
                  Global Software Evaluation Mode — Salary &amp; Payroll, Reports &amp; Analytics, AI HR Advisor, and bulk cloud sync are restricted.
                </p>
              </div>
              <button
                onClick={() => setAppView('activation')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-[#0B2545] to-blue-700 hover:from-[#133A6B] hover:to-blue-600 text-white text-xs font-bold rounded-lg shrink-0 cursor-pointer shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Activate License</span>
              </button>
            </div>
          )}

          {/* Demo Limit Toast Notice */}
          {demoNotice && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-blue-900 no-print">
              <span>{demoNotice}</span>
              <button onClick={() => setDemoNotice('')} className="text-blue-600 hover:text-blue-900 font-bold cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {/* License Expiry Warning Banner (7 days, 3 days, 1 day, Expiry Day) */}
          {showExpiryWarning && licenseSession?.customer && (
            <div
              className={`rounded-xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print ${
                expiryLevel === 'today' || expiryLevel === '1d'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <div className="text-xs">
                  <strong className="font-bold">
                    {expiryLevel === 'today'
                      ? 'License Expires Today!'
                      : `License Expiring Soon (${licenseSession.remainingDays} day${licenseSession.remainingDays === 1 ? '' : 's'} left)`}
                  </strong>{' '}
                  <span className="opacity-90">
                    Plan: {licenseSession.customer.plan} · Expiry Date:{' '}
                    <span className="font-mono tabular-nums">{licenseSession.customer.expiryDate?.slice(0, 10)}</span>. Renew now to avoid disruption.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setCurrentTab('customer-account')}
                  className="px-3 py-1.5 bg-[#0B2545] hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Renew Now
                </button>
                <button
                  onClick={() => setDismissedExpiryBanner(true)}
                  className="px-2 py-1.5 text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Active Session & License Status Strip */}
          <div
            className={`px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-medium no-print ${
              userRole === 'Admin'
                ? 'bg-gradient-to-r from-blue-50 via-sky-50 to-teal-50 border-blue-200 text-[#0B2545]'
                : userRole === 'Manager'
                ? 'bg-gradient-to-r from-indigo-50 to-sky-50 border-indigo-200 text-indigo-950'
                : 'bg-gradient-to-r from-teal-50 to-emerald-50 border-teal-200 text-teal-950'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-blue-700" />
              <span>
                Role: <strong>{userRole}</strong>
                {activeCustomerId ? (
                  <>
                    {' '}· Customer ID: <span className="font-mono font-semibold">{activeCustomerId}</span> · Isolated Cloud Workspace
                  </>
                ) : isDemoMode ? (
                  ' · Local Evaluation Sandbox'
                ) : (
                  ' · Cloud Synced Workspace'
                )}
              </span>
            </div>
            {licenseSession?.customer && (
              <button
                onClick={() => setCurrentTab('customer-account')}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 underline hover:no-underline cursor-pointer tabular-nums"
              >
                {licenseSession.customer.plan} Plan ·{' '}
                {licenseSession.customer.plan === 'Lifetime'
                  ? 'No Expiry'
                  : `${licenseSession.remainingDays ?? '—'} days left`}
              </button>
            )}
          </div>

          {/* Demo Restricted Gate */}
          {isTabDemoRestricted ? (
            <div className="max-w-xl mx-auto mt-10 bg-white border border-slate-200 rounded-xl overflow-hidden text-center shadow-md">
              <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />
              <div className="p-8 space-y-5">
                <div className="w-14 h-14 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-700 tracking-wide">
                    Demo Mode Restriction
                  </div>
                  <h2 className="text-xl font-black text-[#0B2545]">
                    Commercial License Required
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    <strong>
                      {currentTab === 'payroll'
                        ? 'Salary & Payroll Processing'
                        : currentTab === 'reports'
                        ? 'Reports & Analytics'
                        : 'AI HR Advisor'}
                    </strong>{' '}
                    is disabled in Demo Mode. Activate a Monthly, Yearly, or Lifetime Global Software license to unlock all enterprise modules with dedicated cloud isolation.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setAppView('activation')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#0B2545] to-blue-700 hover:from-[#133A6B] hover:to-blue-600 text-white text-xs font-bold rounded-lg cursor-pointer shadow-sm"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Activate / Register License</span>
                  </button>
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {currentTab === 'dashboard' && (
                <DashboardTab
                  employees={employees}
                  attendance={attendance}
                  tasks={tasks}
                  leaveRequests={leaveRequests}
                  departments={departments}
                  setCurrentTab={setCurrentTab}
                  companyName={companyName}
                  companyLogo={companyLogo}
                  selectedCountry={selectedCountry}
                  currencySymbol={currencySymbol}
                />
              )}

              {currentTab === 'employees' && (
                <EmployeesTab
                  employees={employees}
                  setEmployees={updateEmployees}
                  departments={departments}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  userRole={userRole}
                />
              )}

              {currentTab === 'attendance' && (
                <AttendanceTab
                  attendance={attendance}
                  setAttendance={updateAttendance}
                  employees={employees}
                />
              )}

              {currentTab === 'tasks' && (
                <TasksTab
                  tasks={tasks}
                  setTasks={updateTasks}
                  employees={employees}
                />
              )}

              {currentTab === 'leaves' && (
                <LeavesTab
                  leaveRequests={leaveRequests}
                  setLeaveRequests={updateLeaveRequests}
                  employees={employees}
                />
              )}

              {currentTab === 'departments' && (
                <DepartmentsTab
                  departments={departments}
                  employees={employees}
                />
              )}

              {currentTab === 'payroll' && (
                <PayrollTab
                  payroll={payroll}
                  setPayroll={updatePayroll}
                  employees={employees}
                  currencySymbol={currencySymbol}
                  companyName={companyName}
                  companyLogo={companyLogo}
                />
              )}

              {currentTab === 'announcements' && (
                <AnnouncementsTab
                  announcements={announcements}
                  setAnnouncements={updateAnnouncements}
                />
              )}

              {currentTab === 'assets' && (
                <AssetsTab
                  assets={assets}
                  setAssets={updateAssets}
                  employees={employees}
                />
              )}

              {currentTab === 'appraisals' && (
                <AppraisalsTab
                  appraisals={appraisals}
                  setAppraisals={updateAppraisals}
                  employees={employees}
                />
              )}

              {currentTab === 'reports' && (
                <ReportsTab
                  employees={employees}
                  attendance={attendance}
                  tasks={tasks}
                  leaveRequests={leaveRequests}
                  payroll={payroll}
                  departments={departments}
                  assets={assets}
                  appraisals={appraisals}
                  currencySymbol={currencySymbol}
                  companyName={companyName}
                  companyLogo={companyLogo}
                />
              )}

              {currentTab === 'ai-assistant' && (
                <AiAssistantTab
                  employees={employees}
                  departments={departments}
                  tasks={tasks}
                  attendance={attendance}
                />
              )}

              {currentTab === 'customer-account' && (
                licenseSession?.customer ? (
                  <CustomerDashboardTab
                    licenseSession={licenseSession}
                    onUpdateCustomer={handleUpdateCustomer}
                    onSwitchLicenseScreen={() => setAppView('activation')}
                  />
                ) : (
                  <div className="max-w-xl mx-auto mt-10 bg-white border border-slate-200 rounded-xl overflow-hidden text-center shadow-sm">
                    <div className="h-1.5 w-full bg-gradient-to-r from-[#0B2545] via-blue-600 to-teal-500" />
                    <div className="p-8 space-y-4">
                      <Sparkles className="w-8 h-8 text-blue-600 mx-auto" />
                      <h2 className="text-xl font-black text-[#0B2545]">
                        {isDemoMode ? 'Demo Evaluation Session' : 'Legacy Client Workspace'}
                      </h2>
                      <p className="text-sm text-slate-600">
                        Activate a Global Software commercial license key to view customer subscription details, authorized devices, official payment receipts, and online renewals.
                      </p>
                      <button
                        onClick={() => setAppView('activation')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#0B2545] to-blue-700 hover:from-[#133A6B] hover:to-blue-600 text-white text-xs font-bold rounded-lg cursor-pointer shadow-sm"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>Open License Activation Screen</span>
                      </button>
                    </div>
                  </div>
                )
              )}

              {currentTab === 'settings' && (
                <SettingsTab
                  userRole={userRole}
                  setUserRole={setUserRole}
                  onResetData={handleResetData}
                  selectedCountry={selectedCountry}
                  setSelectedCountry={setSelectedCountry}
                  currencySymbol={currencySymbol}
                  setCurrencySymbol={setCurrencySymbol}
                  companyName={companyName}
                  setCompanyName={setCompanyName}
                  companyLogo={companyLogo}
                  setCompanyLogo={setCompanyLogo}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Quick Action Modal */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 bg-[#0B2545]/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 no-print">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#0B2545] via-blue-600 via-teal-500 to-amber-500" />
            <div className="p-6">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                <h3 className="font-extrabold text-[#0B2545] text-lg">Quick Actions</h3>
                <button onClick={() => setIsQuickAddOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => { setIsQuickAddOpen(false); setCurrentTab('employees'); }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-700 font-bold text-xs transition-all border border-slate-200 hover:border-blue-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                  <span>Add New Employee</span>
                </button>

                <button
                  onClick={() => { setIsQuickAddOpen(false); setCurrentTab('tasks'); }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-violet-50 text-slate-800 hover:text-violet-700 font-bold text-xs transition-all border border-slate-200 hover:border-violet-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-violet-600 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <span>Assign New Task</span>
                </button>

                <button
                  onClick={() => { setIsQuickAddOpen(false); setCurrentTab('announcements'); }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-800 hover:text-emerald-700 font-bold text-xs transition-all border border-slate-200 hover:border-emerald-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                  <span>Post Announcement</span>
                </button>

                <button
                  onClick={() => { setIsQuickAddOpen(false); setCurrentTab('payroll'); }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-teal-50 text-slate-800 hover:text-teal-700 font-bold text-xs transition-all border border-slate-200 hover:border-teal-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <span>Run Monthly Payroll</span>
                </button>

                <button
                  onClick={() => { setIsQuickAddOpen(false); setCurrentTab('customer-account'); }}
                  className="w-full flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-amber-50 text-slate-800 hover:text-amber-800 font-bold text-xs transition-all border border-slate-200 hover:border-amber-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span>View License &amp; Billing</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
