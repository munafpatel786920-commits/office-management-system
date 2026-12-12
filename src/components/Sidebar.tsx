import React from 'react';
import {
  LayoutDashboard,
  Users,
  Clock,
  CheckSquare,
  CalendarDays,
  Building2,
  Receipt,
  BarChart3,
  Sparkles,
  Settings as SettingsIcon,
  LogOut,
  Megaphone,
  Laptop,
  Award,
  ShieldCheck,
  KeyRound,
  Lock,
} from 'lucide-react';
import { LicenseSession, UserRole } from '../types';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  userRole: UserRole;
  onLogout: () => void;
  companyName: string;
  companyLogo: string;
  licenseSession?: LicenseSession | null;
  onOpenLicenseActivation?: () => void;
}

const DEMO_RESTRICTED_TABS = new Set(['payroll', 'reports', 'ai-assistant']);

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  userRole,
  onLogout,
  companyName,
  companyLogo,
  licenseSession,
  onOpenLicenseActivation,
}) => {
  const isDemo = licenseSession?.mode === 'demo';

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, accent: 'text-sky-400', activeBg: 'from-blue-600 to-sky-500' },
    { id: 'employees', label: 'Employees', icon: Users, accent: 'text-cyan-400', activeBg: 'from-cyan-600 to-blue-600' },
    { id: 'attendance', label: 'Attendance', icon: Clock, accent: 'text-emerald-400', activeBg: 'from-emerald-600 to-teal-500' },
    { id: 'tasks', label: 'Task Management', icon: CheckSquare, accent: 'text-violet-400', activeBg: 'from-violet-600 to-indigo-600' },
    { id: 'leaves', label: 'Leave Requests', icon: CalendarDays, accent: 'text-amber-400', activeBg: 'from-amber-600 to-orange-500' },
    { id: 'departments', label: 'Departments', icon: Building2, accent: 'text-teal-400', activeBg: 'from-teal-600 to-emerald-600' },
    { id: 'payroll', label: 'Salary & Payroll', icon: Receipt, accent: 'text-lime-400', activeBg: 'from-emerald-600 to-green-600' },
    { id: 'announcements', label: 'Announcements', icon: Megaphone, accent: 'text-rose-400', activeBg: 'from-rose-600 to-pink-600' },
    { id: 'assets', label: 'Asset Management', icon: Laptop, accent: 'text-indigo-400', activeBg: 'from-indigo-600 to-blue-600' },
    { id: 'appraisals', label: 'Appraisals & Reviews', icon: Award, accent: 'text-orange-400', activeBg: 'from-orange-500 to-amber-500' },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, accent: 'text-blue-400', activeBg: 'from-blue-600 to-indigo-600' },
    { id: 'ai-assistant', label: 'AI HR Advisor', icon: Sparkles, accent: 'text-amber-300', activeBg: 'from-amber-500 to-orange-600', badge: 'AI' },
    { id: 'customer-account', label: 'License & Billing', icon: ShieldCheck, accent: 'text-yellow-400', activeBg: 'from-amber-600 to-yellow-600' },
    { id: 'settings', label: 'Settings', icon: SettingsIcon, accent: 'text-slate-300', activeBg: 'from-slate-600 to-slate-500' },
  ];

  const filteredMenuItems = menuItems.filter(item => {
    if (userRole === 'Admin' || userRole === 'SuperAdmin') return true;
    if (userRole === 'Manager') {
      return !['payroll', 'settings'].includes(item.id);
    }
    if (userRole === 'Employee') {
      return ['dashboard', 'attendance', 'tasks', 'leaves', 'announcements', 'assets'].includes(item.id);
    }
    return true;
  });

  return (
    <aside className="w-64 bg-gradient-to-b from-[#081D38] via-[#0B2545] to-[#0E2F57] text-slate-200 flex flex-col h-screen sticky top-0 border-r border-slate-800/80 shrink-0 select-none shadow-xl no-print">
      {/* Top Color Spectrum Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-blue-500 via-teal-400 to-amber-400 shrink-0" />

      {/* App Branding with Transparent Logo */}
      <div className="h-16 flex items-center px-5 gap-3 border-b border-white/10 bg-black/15">
        <img
          src={companyLogo}
          alt="Company Logo"
          className="w-9 h-9 object-contain shrink-0 drop-shadow-md"
        />
        <div className="min-w-0 flex-1">
          <h1 className="font-extrabold text-white text-sm truncate tracking-tight">{companyName}</h1>
          <span className="text-[11px] text-amber-300 font-semibold tracking-wide block truncate">
            {isDemo ? 'Global Software · Demo' : licenseSession?.customer?.plan ? `${licenseSession.customer.plan} License` : 'Global Software OMS'}
          </span>
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto custom-scrollbar">
        {filteredMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          const isDemoLocked = isDemo && DEMO_RESTRICTED_TABS.has(item.id);

          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group relative cursor-pointer ${
                isActive
                  ? `bg-gradient-to-r ${item.activeBg} text-white shadow-md shadow-black/25 font-semibold`
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 transition-transform duration-150 group-hover:scale-110 shrink-0 ${isActive ? 'text-white' : item.accent}`} />
              <span className="flex-1 text-left truncate whitespace-nowrap">{item.label}</span>
              {isDemoLocked ? (
                <Lock className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white/90' : 'text-amber-400'}`} />
              ) : item.badge ? (
                <span className="text-[10px] px-1.5 py-0.5 bg-amber-400 text-[#0B2545] font-extrabold rounded">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* License Switch Shortcut + Footer User Info */}
      <div className="p-3 border-t border-white/10 bg-black/20 space-y-2.5">
        {onOpenLicenseActivation && (
          <button
            onClick={onOpenLicenseActivation}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-blue-400/30 bg-blue-500/15 hover:bg-blue-500/25 text-xs font-bold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-300" />
            <span>{isDemo ? 'Activate Full License' : 'License Activation'}</span>
          </button>
        )}

        <div className="flex items-center gap-3 px-1.5 py-1 rounded-xl bg-white/5 border border-white/10">
          <img
            src={companyLogo}
            alt={companyName}
            className="w-8 h-8 object-contain shrink-0 drop-shadow-sm"
          />
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-bold text-white truncate">{userRole === 'SuperAdmin' ? 'Super Admin' : `${userRole} User`}</h4>
            <p className="text-[11px] text-slate-300 truncate">{companyName}</p>
          </div>
          <button
            onClick={onLogout}
            className="text-slate-300 hover:text-rose-300 p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Switch Staff PIN / Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
