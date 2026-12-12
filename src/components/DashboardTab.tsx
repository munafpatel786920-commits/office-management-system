import React from 'react';
import {
  Users,
  UserCheck,
  UserX,
  CheckSquare,
  CalendarDays,
  Receipt,
  ArrowUpRight,
  Clock,
  Sparkles,
  Globe,
  CheckCircle2,
  UserPlus,
  Award,
} from 'lucide-react';
import { Employee, Attendance, Task, LeaveRequest, Department } from '../types';

interface DashboardTabProps {
  employees: Employee[];
  attendance: Attendance[];
  tasks: Task[];
  leaveRequests: LeaveRequest[];
  departments: Department[];
  setCurrentTab: (tab: string) => void;
  companyName: string;
  companyLogo: string;
  selectedCountry: string;
  currencySymbol: string;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  employees,
  attendance,
  tasks,
  leaveRequests,
  departments,
  setCurrentTab,
  companyName,
  companyLogo,
  selectedCountry,
  currencySymbol,
}) => {
  const totalEmployees = employees.length;
  const presentCount = attendance.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const absentCount = attendance.filter((a) => a.status === 'Absent').length;
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;
  const pendingLeaves = leaveRequests.filter((l) => l.status === 'Pending').length;

  const totalPayroll = employees.reduce((acc, emp) => acc + Math.round(emp.salary / 12), 0);

  const stats = [
    {
      title: 'Total Employees',
      value: totalEmployees,
      change: '+12% this month',
      icon: Users,
      iconBg: 'bg-blue-600 text-white',
      barGradient: 'from-blue-600 to-sky-400',
      trendColor: 'text-blue-700',
      hoverBorder: 'hover:border-blue-300',
      tab: 'employees',
    },
    {
      title: 'Present Today',
      value: presentCount,
      change: `${Math.round((presentCount / (totalEmployees || 1)) * 100)}% attendance rate`,
      icon: UserCheck,
      iconBg: 'bg-emerald-600 text-white',
      barGradient: 'from-emerald-600 to-teal-400',
      trendColor: 'text-emerald-700',
      hoverBorder: 'hover:border-emerald-300',
      tab: 'attendance',
    },
    {
      title: 'Absent Today',
      value: absentCount,
      change: 'Requires review',
      icon: UserX,
      iconBg: 'bg-rose-600 text-white',
      barGradient: 'from-rose-600 to-pink-400',
      trendColor: 'text-rose-700',
      hoverBorder: 'hover:border-rose-300',
      tab: 'attendance',
    },
    {
      title: 'Pending Tasks',
      value: pendingTasks,
      change: 'Active projects',
      icon: CheckSquare,
      iconBg: 'bg-violet-600 text-white',
      barGradient: 'from-violet-600 to-indigo-400',
      trendColor: 'text-violet-700',
      hoverBorder: 'hover:border-violet-300',
      tab: 'tasks',
    },
    {
      title: 'Leave Requests',
      value: pendingLeaves,
      change: 'Action needed',
      icon: CalendarDays,
      iconBg: 'bg-amber-500 text-white',
      barGradient: 'from-amber-500 to-orange-400',
      trendColor: 'text-amber-700',
      hoverBorder: 'hover:border-amber-300',
      tab: 'leaves',
    },
    {
      title: 'Monthly Payroll',
      value: `${currencySymbol}${totalPayroll.toLocaleString()}`,
      change: 'Estimated net total',
      icon: Receipt,
      iconBg: 'bg-teal-600 text-white',
      barGradient: 'from-teal-600 to-cyan-400',
      trendColor: 'text-teal-700',
      hoverBorder: 'hover:border-teal-300',
      tab: 'payroll',
    },
  ];

  const completedTasksCount = tasks.filter((t) => t.status === 'Completed').length;
  const inProgressTasksCount = tasks.filter((t) => t.status === 'InProgress').length;
  const todoTasksCount = tasks.filter((t) => t.status === 'Todo').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Executive Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#0B2545] via-[#12427A] to-[#0E6B7B] rounded-2xl p-6 sm:p-8 text-white shadow-lg border border-blue-900/40">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <img
              src={companyLogo}
              alt={companyName}
              className="h-14 w-14 object-contain shrink-0 drop-shadow-md"
            />
            <div>
              <div className="flex items-center gap-2 text-xs text-sky-200 font-semibold mb-1">
                <Globe className="w-3.5 h-3.5 text-amber-300" />
                <span>{selectedCountry}</span>
                <span aria-hidden="true">·</span>
                <span>Office Management System</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-1 [text-wrap:balance]">
                {companyName}
              </h2>
              <p className="text-blue-100 text-xs font-medium">
                Welcome back. Live workforce attendance, active deliverables, and payroll metrics.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => setCurrentTab('ai-assistant')}
              className="flex items-center gap-2 bg-white/15 hover:bg-white/25 border border-white/25 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>AI HR Advisor</span>
            </button>
            <button
              onClick={() => setCurrentTab('employees')}
              className="flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-[#0B2545] px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              <span>Manage Staff</span>
            </button>
          </div>
        </div>
      </div>

      {/* Colour-Coded KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              onClick={() => setCurrentTab(stat.tab)}
              className={`bg-white rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-pointer group overflow-hidden ${stat.hoverBorder}`}
            >
              <div className={`h-1 w-full bg-gradient-to-r ${stat.barGradient}`} />
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-11 h-11 rounded-xl ${stat.iconBg} flex items-center justify-center shadow-xs transition-transform group-hover:scale-105`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-400 group-hover:text-blue-700 flex items-center gap-1 transition-colors">
                    Open <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <h3 className="text-2xl font-black text-[#0B2545] tracking-tight mb-1 tabular-nums">
                  {stat.value}
                </h3>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-600">{stat.title}</span>
                  <span className={`font-bold ${stat.trendColor} tabular-nums`}>{stat.change}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Column Layout: Task Progress, Departments & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Task Progress Card */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-extrabold text-[#0B2545] text-base">Task Status Overview</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Current progress across active company deliverables
                </p>
              </div>
              <button
                onClick={() => setCurrentTab('tasks')}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 cursor-pointer whitespace-nowrap"
              >
                View all tasks →
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                  <span>Completed Tasks</span>
                  <span className="text-emerald-700 font-bold tabular-nums">
                    {completedTasksCount} of {tasks.length}
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-emerald-600 to-teal-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${tasks.length ? (completedTasksCount / tasks.length) * 100 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                  <span>In Progress</span>
                  <span className="text-blue-700 font-bold tabular-nums">
                    {inProgressTasksCount} of {tasks.length}
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-blue-600 to-sky-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${tasks.length ? (inProgressTasksCount / tasks.length) * 100 : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                  <span>To Do (Backlog)</span>
                  <span className="text-amber-700 font-bold tabular-nums">
                    {todoTasksCount} of {tasks.length}
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-amber-500 to-orange-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${tasks.length ? (todoTasksCount / tasks.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Department Distribution */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-extrabold text-[#0B2545] text-base">Department Headcount</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribution of active staff across operational teams
                </p>
              </div>
              <button
                onClick={() => setCurrentTab('departments')}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 cursor-pointer whitespace-nowrap"
              >
                Manage departments →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {departments.map((dept) => (
                <div
                  key={dept.id}
                  onClick={() => setCurrentTab('departments')}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 mb-2">
                    <span className={`w-3 h-3 rounded-sm shrink-0 ${dept.color}`} />
                    <h4 className="font-bold text-slate-900 text-sm truncate">{dept.name}</h4>
                  </div>
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span className="truncate">Lead: {dept.head}</span>
                    <span className="font-bold text-[#0B2545] tabular-nums shrink-0">
                      {dept.headCount} staff
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Recent Activities & Upcoming Schedule */}
        <div className="space-y-6">
          {/* Recent Activity */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
            <h3 className="font-extrabold text-[#0B2545] text-base mb-4">Recent Activity</h3>
            <div className="space-y-4 divide-y divide-slate-100">
              <div className="flex gap-3 items-start pt-1">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">Leave Approved</p>
                  <p className="text-xs text-slate-600">Annual leave approved for Aisha Patel.</p>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">2 hours ago</span>
                </div>
              </div>

              <div className="flex gap-3 items-start pt-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">New Employee Onboarded</p>
                  <p className="text-xs text-slate-600">Jessica Taylor joined Engineering.</p>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">Yesterday</span>
                </div>
              </div>

              <div className="flex gap-3 items-start pt-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">Task Milestone</p>
                  <p className="text-xs text-slate-600">Benefits review completed by Marcus.</p>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">2 days ago</span>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="bg-gradient-to-br from-[#0B2545] via-[#133A6B] to-[#0D4A6B] p-6 rounded-xl text-white shadow-md border border-blue-900/40">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-4.5 h-4.5 text-amber-300" />
              <h3 className="font-extrabold text-white text-base">Upcoming Schedule</h3>
            </div>
            <div className="space-y-3">
              <div className="bg-white/10 p-3.5 rounded-xl border border-white/15">
                <div className="text-[11px] text-sky-300 font-bold tabular-nums">
                  Tomorrow · 10:00 AM
                </div>
                <h4 className="text-xs font-bold text-white mt-1">Q4 Engineering Townhall</h4>
                <p className="text-xs text-slate-300 mt-0.5">Conference Room A &amp; Online</p>
              </div>

              <div className="bg-white/10 p-3.5 rounded-xl border border-white/15">
                <div className="text-[11px] text-amber-300 font-bold tabular-nums">
                  Oct 20 · 02:00 PM
                </div>
                <h4 className="text-xs font-bold text-white mt-1">Executive Budget Review</h4>
                <p className="text-xs text-slate-300 mt-0.5">Boardroom 2</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
