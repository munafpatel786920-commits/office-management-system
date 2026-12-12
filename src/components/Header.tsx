import React, { useState } from 'react';
import { Search, Bell, CheckCircle2, AlertTriangle, Info, Clock, Plus, CheckSquare } from 'lucide-react';
import { AppNotification, Employee, Task } from '../types';

interface HeaderProps {
  notifications: AppNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  onOpenQuickAdd: () => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  companyName: string;
  companyLogo: string;
  setCurrentTab: (tab: string) => void;
  employees: Employee[];
  tasks: Task[];
  currentTab?: string;
}

const TAB_LABELS: Record<string, string> = {
  dashboard: 'Executive Dashboard',
  employees: 'Employee Directory',
  attendance: 'Attendance & Shifts',
  tasks: 'Task Management',
  leaves: 'Leave Requests',
  departments: 'Departments',
  payroll: 'Salary & Payroll',
  announcements: 'Announcements',
  assets: 'Asset Management',
  appraisals: 'Appraisals & Reviews',
  reports: 'Reports & Analytics',
  'ai-assistant': 'AI HR Advisor',
  'customer-account': 'License & Billing',
  settings: 'System Settings',
};

export const Header: React.FC<HeaderProps> = ({ 
  notifications, 
  setNotifications, 
  onOpenQuickAdd,
  searchTerm,
  setSearchTerm,
  companyName,
  companyLogo,
  setCurrentTab,
  employees,
  tasks,
  currentTab = 'dashboard',
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    if (val.trim().length > 0) {
      setIsSearching(true);
      setCurrentTab('employees');
    } else {
      setIsSearching(false);
    }
  };

  const matchingEmployees = employees.filter(e => 
    searchTerm && (e.name.toLowerCase().includes(searchTerm.toLowerCase()) || e.email.toLowerCase().includes(searchTerm.toLowerCase()) || e.department.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const matchingTasks = tasks.filter(t => 
    searchTerm && (t.title.toLowerCase().includes(searchTerm.toLowerCase()) || t.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs no-print">
      <div className="h-1 w-full bg-gradient-to-r from-[#0B2545] via-blue-600 via-teal-500 to-amber-500" />
      <div className="h-16 px-6 lg:px-8 flex items-center justify-between gap-6">
        {/* Left: Active Module Context + Global Search */}
        <div className="flex items-center gap-6 flex-1 min-w-0">
          <div className="hidden xl:block shrink-0">
            <div className="text-xs font-semibold text-slate-400">Office Management System</div>
            <div className="text-sm font-extrabold text-[#0B2545] whitespace-nowrap">
              {TAB_LABELS[currentTab] || 'Workspace'}
            </div>
          </div>

          <div className="flex items-center gap-3 w-full max-w-md relative">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search employees, tasks, departments..."
                value={searchTerm}
                onChange={handleSearchChange}
                onFocus={() => { if (searchTerm) setIsSearching(true); }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>

            {/* Live Search Suggestions Dropdown */}
            {isSearching && searchTerm.trim().length > 0 && (
              <div className="absolute top-12 left-0 w-full bg-white rounded-xl shadow-2xl border border-slate-200 py-3 z-50 max-h-80 overflow-y-auto">
                <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">Results for "{searchTerm}"</span>
                  <button onClick={() => setIsSearching(false)} className="text-xs text-blue-600 font-semibold hover:text-blue-800 cursor-pointer">Close</button>
                </div>

                <div className="p-2 space-y-1">
                  {matchingEmployees.length === 0 && matchingTasks.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400 italic">No matching records found</div>
                  ) : (
                    <>
                      {matchingEmployees.length > 0 && (
                        <div className="px-2 py-1 text-[11px] font-bold text-blue-700">Employees</div>
                      )}
                      {matchingEmployees.map(emp => (
                        <div 
                          key={emp.id}
                          onClick={() => { setCurrentTab('employees'); setIsSearching(false); }}
                          className="flex items-center gap-3 p-2 hover:bg-blue-50/60 rounded-lg cursor-pointer transition-colors"
                        >
                          <img src={emp.avatar} alt={emp.name} className="w-8 h-8 rounded-full object-cover border border-slate-200" />
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">{emp.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">{emp.designation} · {emp.department}</div>
                          </div>
                        </div>
                      ))}

                      {matchingTasks.length > 0 && (
                        <div className="px-2 py-1 text-[11px] font-bold text-teal-700 mt-2">Tasks</div>
                      )}
                      {matchingTasks.map(tsk => (
                        <div 
                          key={tsk.id}
                          onClick={() => { setCurrentTab('tasks'); setIsSearching(false); }}
                          className="flex items-center gap-3 p-2 hover:bg-teal-50/60 rounded-lg cursor-pointer transition-colors"
                        >
                          <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                            <CheckSquare className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">{tsk.title}</div>
                            <div className="text-[11px] text-slate-500 truncate">{tsk.status} · {tsk.priority}</div>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-3.5 shrink-0">
          {/* Quick Add Button */}
          <button
            onClick={onOpenQuickAdd}
            className="flex items-center gap-2 bg-gradient-to-r from-[#0B2545] via-blue-700 to-blue-600 hover:from-[#133A6B] hover:to-blue-500 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Quick Actions</span>
          </button>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-600 text-white rounded-full text-[11px] font-bold flex items-center justify-center border-2 border-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-3 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 py-3 z-50">
                <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-800 text-sm">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="text-xs font-bold text-blue-700 tabular-nums">
                        · {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button 
                      onClick={markAllAsRead}
                      className="text-xs text-blue-700 hover:text-blue-900 font-semibold cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-sm">No notifications</div>
                  ) : (
                    notifications.map((notif) => (
                      <div 
                        key={notif.id} 
                        className={`p-3.5 hover:bg-slate-50 transition-colors flex gap-3 ${!notif.read ? 'bg-blue-50/40' : ''}`}
                      >
                        <div className="mt-0.5">
                          {notif.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                          {notif.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                          {notif.type === 'alert' && <AlertTriangle className="w-4 h-4 text-rose-600" />}
                          {notif.type === 'info' && <Info className="w-4 h-4 text-blue-600" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-semibold text-slate-800 mb-0.5">{notif.title}</h4>
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{notif.message}</p>
                          <span className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {notif.time}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-2 px-4 border-t border-slate-100 text-center">
                  <button 
                    onClick={() => setShowNotifications(false)}
                    className="text-xs text-slate-500 hover:text-slate-800 font-medium py-1 cursor-pointer"
                  >
                    Close notifications
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Company Profile Strip */}
          <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
            <img
              src={companyLogo}
              alt={companyName}
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="hidden md:block text-left">
              <h4 className="text-xs font-bold text-[#0B2545] leading-tight whitespace-nowrap">Admin Portal</h4>
              <span className="text-[11px] text-slate-500 font-medium truncate max-w-[140px] block">{companyName}</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
