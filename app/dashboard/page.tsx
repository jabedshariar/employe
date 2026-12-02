"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";
import {
  Activity, ArrowRight, CalendarDays, Check,
  ChevronDown, Clock3, Download, FileSpreadsheet, LayoutDashboard, LogOut,
  Menu, Plus, RefreshCw, Settings2, ShieldCheck, UserCheck,
  Users, X, CalendarCheck, BriefcaseBusiness, Search, CircleAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  AppRole, AttendanceRecord, AttendanceReportRow, EmployeeHoliday,
  EmployeeProfile, WorkSchedule, attendanceRemarks, buildAttendanceReport,
  companyDate, formatDate, formatDuration, formatTime, monthEndDate, monthStartDate, todayLabel,
} from "@/lib/attendance";

type Tab = "overview" | "employees" | "attendance" | "schedule" | "holidays";
type Department = { id: string; name: string };
type CompanySettings = { company_name: string; timezone: string };
type PrivateInfo = { employee_id: string; nid_number: string };

const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const roleNames: Record<AppRole, string> = {
  super_admin: "Administrator",
  hr: "Human Resources",
  manager: "Department Manager",
  employee: "Employee",
};

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "V";
}

function statusClass(status: string) {
  if (["active", "Present", "On time"].includes(status)) return "status-pill status-green";
  if (["pending", "Absent", "Schedule not set"].includes(status)) return "status-pill status-amber";
  if (["rejected", "suspended", "Holiday"].includes(status)) return "status-pill status-red";
  return "status-pill status-neutral";
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function DashboardPage() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [configError, setConfigError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [privateInfo, setPrivateInfo] = useState<PrivateInfo[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [holidays, setHolidays] = useState<EmployeeHoliday[]>([]);
  const [settings, setSettings] = useState<CompanySettings>({ company_name: "Vision Trade International", timezone: "Asia/Dhaka" });
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportRows, setReportRows] = useState<AttendanceReportRow[]>([]);
  const [reportGenerated, setReportGenerated] = useState(false);
  const [holidayEmployee, setHolidayEmployee] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayReason, setHolidayReason] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [scheduleDrafts, setScheduleDrafts] = useState<WorkSchedule[]>([]);

  const timezone = settings.timezone || "Asia/Dhaka";
  const today = useMemo(() => companyDate(timezone), [timezone]);
  const canManage = profile?.role === "super_admin" || profile?.role === "hr";
  const isSuperAdmin = profile?.role === "super_admin";
  const canViewTeam = canManage || profile?.role === "manager";
  const activeEmployees = employees.filter((employee) => employee.status === "active");
  const todayRecord = attendance.find((record) => record.employee_id === profile?.id && record.attendance_date === today);
  const scheduleMap = new Map<number, WorkSchedule>(schedules.map((schedule) => [schedule.weekday, schedule] as [number, WorkSchedule]));
  const employeeMap = new Map<string, EmployeeProfile>(employees.map((employee) => [employee.id, employee] as [string, EmployeeProfile]));
  const departmentMap = new Map<string, string>(departments.map((department) => [department.id, department.name] as [string, string]));

  useEffect(() => {
    try {
      const client = createClient();
      setSupabase(client);
      void loadDashboard(client);
    } catch (error) {
      setConfigError(errorText(error));
      setLoading(false);
    }
    // The client is initialized once when the page mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadDashboard(client: SupabaseClient) {
    setLoading(true);
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError || !user) {
      window.location.assign("/login");
      return;
    }

    const { data: myProfile, error: profileError } = await client.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (profileError) {
      setNotice({ kind: "error", text: profileError.message });
      setLoading(false);
      return;
    }
    if (!myProfile) {
      setNotice({ kind: "info", text: "Your profile is being created. Please refresh in a moment or contact HR." });
      setLoading(false);
      return;
    }

    const typedProfile = myProfile as EmployeeProfile;
    setProfile(typedProfile);
    const { data: company } = await client.from("company_settings").select("company_name,timezone").eq("id", true).maybeSingle();
    const nextSettings = (company as CompanySettings | null) ?? { company_name: "Vision Trade International", timezone: "Asia/Dhaka" };
    setSettings(nextSettings);

    const currentDate = companyDate(nextSettings.timezone);
    const monthStart = monthStartDate(nextSettings.timezone);
    const [attendanceResult, scheduleResult, holidayResult, departmentResult] = await Promise.all([
      client.from("attendance_records").select("*").gte("attendance_date", monthStart).lte("attendance_date", currentDate).order("attendance_date", { ascending: false }),
      client.from("work_schedules").select("*").order("weekday"),
      client.from("employee_holidays").select("*").gte("holiday_date", monthStart).lte("holiday_date", monthEndDate(nextSettings.timezone)).order("holiday_date"),
      client.from("departments").select("*").order("name"),
    ]);

    if (attendanceResult.error) setNotice({ kind: "error", text: attendanceResult.error.message });
    setAttendance((attendanceResult.data ?? []) as AttendanceRecord[]);
    const scheduleRows = (scheduleResult.data ?? []) as WorkSchedule[];
    setSchedules(scheduleRows);
    setScheduleDrafts(scheduleRows.map((item) => ({ ...item, start_time: item.start_time?.slice(0, 5) ?? null, end_time: item.end_time?.slice(0, 5) ?? null })));
    setHolidays((holidayResult.data ?? []) as EmployeeHoliday[]);
    setDepartments((departmentResult.data ?? []) as Department[]);

    if (["super_admin", "hr", "manager"].includes(typedProfile.role)) {
      const { data: employeeRows, error: employeeError } = await client.from("profiles").select("*").order("full_name");
      if (employeeError) setNotice({ kind: "error", text: employeeError.message });
      setEmployees((employeeRows ?? []) as EmployeeProfile[]);
      if (typedProfile.role === "super_admin" || typedProfile.role === "hr") {
        const { data: privateRows } = await client.from("employee_private").select("employee_id,nid_number");
        setPrivateInfo((privateRows ?? []) as PrivateInfo[]);
      }
    } else {
      setEmployees([typedProfile]);
      const { data: ownPrivate } = await client.from("employee_private").select("employee_id,nid_number").eq("employee_id", user.id).maybeSingle();
      setPrivateInfo(ownPrivate ? [ownPrivate as PrivateInfo] : []);
    }

    setReportFrom(monthStart);
    setReportTo(currentDate);
    setLoading(false);
  }

  function showNotice(kind: "success" | "error" | "info", text: string) {
    setNotice({ kind, text });
  }

  async function refresh() {
    if (!supabase) return;
    await loadDashboard(supabase);
  }

  async function handleLogout() {
    if (!supabase) return;
    await supabase.auth.signOut();
    window.location.assign("/login");
  }

  async function handlePunch(action: "record_check_in" | "record_check_out") {
    if (!supabase) return;
    setSaving(true);
    setNotice(null);
    const { error } = await supabase.rpc(action);
    if (error) showNotice("error", error.message);
    else showNotice("success", action === "record_check_in" ? "Check-in recorded successfully." : "Check-out recorded successfully.");
    await loadDashboard(supabase);
    setSaving(false);
  }

  async function updateEmployee(employeeId: string, values: Partial<EmployeeProfile>) {
    if (!supabase) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update(values).eq("id", employeeId);
    if (error) showNotice("error", error.message);
    else showNotice("success", "Employee information updated.");
    await loadDashboard(supabase);
    setSaving(false);
  }

  async function saveSchedules(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    const rows = scheduleDrafts.map((item) => ({
      weekday: item.weekday,
      is_working_day: item.is_working_day,
      start_time: item.is_working_day ? item.start_time : null,
      end_time: item.is_working_day ? item.end_time : null,
      grace_period_minutes: Number(item.grace_period_minutes ?? 0),
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("work_schedules").upsert(rows, { onConflict: "weekday" });
    if (error) showNotice("error", error.message);
    else showNotice("success", "Weekly work schedule saved.");
    await loadDashboard(supabase);
    setSaving(false);
  }

  function updateSchedule(weekday: number, field: keyof WorkSchedule, value: string | number | boolean | null) {
    setScheduleDrafts((current) => current.map((item) => {
      if (item.weekday !== weekday) return item;
      if (field === "is_working_day" && value === true) {
        return { ...item, is_working_day: true, start_time: item.start_time ?? "09:00", end_time: item.end_time ?? "17:00" };
      }
      return { ...item, [field]: value };
    }));
  }

  async function addHoliday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !profile) return;
    if (!holidayEmployee || !holidayDate) return showNotice("error", "Select an employee and holiday date.");
    setSaving(true);
    const targetEmployees = holidayEmployee === "all" ? activeEmployees : activeEmployees.filter((employee) => employee.id === holidayEmployee);
    if (targetEmployees.length === 0) {
      setSaving(false);
      return showNotice("error", "There are no active employees to assign this holiday to.");
    }
    const holidayRows = targetEmployees.map((employee) => ({
      employee_id: employee.id,
      holiday_date: holidayDate,
      reason: holidayReason.trim() || "HR-assigned holiday",
      created_by: profile.id,
    }));
    const { error } = await supabase.from("employee_holidays").upsert(holidayRows, { onConflict: "employee_id,holiday_date", ignoreDuplicates: true });
    if (error) showNotice("error", error.message);
    else {
      showNotice("success", holidayEmployee === "all" ? `Holiday assigned to ${targetEmployees.length} active employees.` : "Holiday assigned to the employee.");
      setHolidayReason("");
    }
    await loadDashboard(supabase);
    setSaving(false);
  }

  async function removeHoliday(holidayId: string) {
    if (!supabase || !window.confirm("Remove this assigned holiday?")) return;
    setSaving(true);
    const { error } = await supabase.from("employee_holidays").delete().eq("id", holidayId);
    if (error) showNotice("error", error.message);
    else showNotice("success", "Assigned holiday removed.");
    await loadDashboard(supabase);
    setSaving(false);
  }

  async function addDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !departmentName.trim()) return;
    setSaving(true);
    const { error } = await supabase.from("departments").insert({ name: departmentName.trim() });
    if (error) showNotice("error", error.message);
    else {
      setDepartmentName("");
      showNotice("success", "Department created.");
    }
    await loadDashboard(supabase);
    setSaving(false);
  }

  async function generateReport() {
    if (!supabase || !reportFrom || !reportTo) return;
    if (reportFrom > reportTo) return showNotice("error", "The start date must be before the end date.");
    const span = (new Date(`${reportTo}T12:00:00Z`).getTime() - new Date(`${reportFrom}T12:00:00Z`).getTime()) / 86400000;
    if (span > 31) return showNotice("error", "Please select a date range of 32 days or less.");

    setSaving(true);
    const [recordResult, holidayResult] = await Promise.all([
      supabase.from("attendance_records").select("*").gte("attendance_date", reportFrom).lte("attendance_date", reportTo),
      supabase.from("employee_holidays").select("*").gte("holiday_date", reportFrom).lte("holiday_date", reportTo),
    ]);
    if (recordResult.error || holidayResult.error) {
      showNotice("error", recordResult.error?.message ?? holidayResult.error?.message ?? "Could not load report data.");
      setSaving(false);
      return;
    }

    const reportEmployees = canViewTeam ? activeEmployees : profile ? [profile] : [];
    const rows = buildAttendanceReport({
      employees: reportEmployees,
      records: (recordResult.data ?? []) as AttendanceRecord[],
      schedules,
      holidays: (holidayResult.data ?? []) as EmployeeHoliday[],
      departments,
      from: reportFrom,
      to: reportTo,
      timezone,
    });
    setReportRows(rows);
    setReportGenerated(true);
    showNotice("success", `Report generated: ${rows.length} employee-day records.`);
    setSaving(false);
  }

  async function downloadExcel() {
    if (!reportRows.length) return;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Vision Trade International";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Attendance Report");
    sheet.columns = [
      { header: "Employee", key: "employee", width: 25 },
      { header: "Email", key: "email", width: 30 },
      { header: "Department", key: "department", width: 22 },
      { header: "Date", key: "date", width: 14 },
      { header: "Day", key: "day", width: 16 },
      { header: "Check-in", key: "checkIn", width: 16 },
      { header: "Check-out", key: "checkOut", width: 16 },
      { header: "Working hours", key: "hours", width: 16 },
      { header: "Status", key: "status", width: 20 },
      { header: "Automatic remarks", key: "remarks", width: 42 },
    ];
    sheet.addRows(reportRows);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB91C2B" } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = { from: "A1", to: "J1" };
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `VTI_Attendance_${reportFrom}_to_${reportTo}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const filteredEmployees = employees.filter((employee) => {
    const query = searchTerm.toLowerCase();
    return employee.full_name.toLowerCase().includes(query) || employee.email.toLowerCase().includes(query) || employee.phone.toLowerCase().includes(query);
  }).sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0));

  const pendingCount = employees.filter((employee) => employee.status === "pending").length;
  const presentToday = attendance.filter((record) => record.attendance_date === today && record.check_in).length;
  const lateToday = attendance.filter((record) => {
    if (record.attendance_date !== today || !record.check_in) return false;
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    return attendanceRemarks(record, scheduleMap.get(weekday), timezone).includes("Late by");
  }).length;

  function selectTab(tab: Tab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  if (configError) {
    return <main className="config-screen"><div className="config-card"><Image src="/vti-logo.webp" alt="VTI" width={190} height={85} /><span className="eyebrow">SUPABASE CONFIGURATION REQUIRED</span><h1>Connect your VTI workspace</h1><p>{configError}</p><ol><li>Create a Supabase project.</li><li>Copy <code>.env.example</code> to <code>.env.local</code>.</li><li>Add your project URL and anon/publishable key.</li><li>Restart the development server.</li></ol></div></main>;
  }

  if (loading) return <main className="loading-screen"><div className="loading-card"><span className="loader" /><p>Loading your VTI workspace...</p></div></main>;

  if (!profile) {
    return <main className="loading-screen"><div className="state-card"><Image src="/vti-logo.webp" alt="VTI" width={170} height={76} /><h1>Profile not found</h1><p>Your account profile has not been created yet. Please contact VTI HR or try again shortly.</p><button className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={16} /> Refresh</button><button className="text-button" onClick={() => void handleLogout()}>Sign out</button></div></main>;
  }

  if (profile.status !== "active") {
    const stateTitle = profile.status === "pending" ? "Your account is awaiting approval" : profile.status === "rejected" ? "Registration not approved" : "Account access is suspended";
    const stateText = profile.status === "pending" ? "Your registration has been received. HR/Admin must approve your account before you can access attendance." : profile.status === "rejected" ? "Your registration was not approved. Please contact VTI HR for more information." : "Your account is currently suspended. Please contact VTI HR/Admin.";
    return <main className="loading-screen"><div className="state-card"><Image src="/vti-logo.webp" alt="VTI" width={170} height={76} /><div className="state-icon"><Clock3 size={24} /></div><span className="eyebrow">ACCOUNT STATUS: {profile.status.toUpperCase()}</span><h1>{stateTitle}</h1><p>{stateText}</p><button className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={16} /> Check status</button><button className="text-button" onClick={() => void handleLogout()}>Sign out</button></div></main>;
  }

  const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    ...(canViewTeam ? [{ id: "employees" as Tab, label: "Employees", icon: Users }] : []),
    { id: "attendance", label: canViewTeam ? "Attendance reports" : "My attendance", icon: CalendarCheck },
    ...(canManage ? [{ id: "schedule" as Tab, label: "Work schedule", icon: Clock3 }, { id: "holidays" as Tab, label: "Holiday management", icon: CalendarDays }] : []),
  ];

  return (
    <div className="app-shell">
      {mobileMenuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}
      <aside className={`sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand"><Image src="/vti-logo.webp" alt="Vision Trade International" width={166} height={74} priority /><span className="brand-caption">EMPLOYEE PORTAL</span></div>
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${activeTab === item.id ? "nav-item-active" : ""}`} onClick={() => selectTab(item.id)}><Icon size={18} /><span>{item.label}</span>{item.id === "employees" && pendingCount > 0 && canManage && <span className="nav-count">{pendingCount}</span>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom"><div className="sidebar-help"><ShieldCheck size={18} /><div><strong>Secure workspace</strong><span>Authorized VTI access</span></div></div><button className="nav-item nav-logout" onClick={() => void handleLogout()}><LogOut size={18} /><span>Sign out</span></button></div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu-button icon-button" aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)}><Menu size={21} /></button><div><div className="topbar-company">{settings.company_name}</div><div className="topbar-subtitle">Employee management workspace</div></div></div>
          <div className="topbar-right"><span className="topbar-date">{todayLabel(timezone)}</span><div className="topbar-user"><div className="avatar">{initials(profile.full_name)}</div><div className="topbar-user-copy"><strong>{profile.full_name}</strong><span>{roleNames[profile.role]}</span></div><ChevronDown size={15} className="muted-icon" /></div></div>
        </header>

        <main className="page-content">
          {notice && <div className={`notice-bar notice-${notice.kind}`} role="status"><span>{notice.text}</span><button className="icon-button" onClick={() => setNotice(null)} aria-label="Dismiss notice"><X size={16} /></button></div>}

          {activeTab === "overview" && (
            <>
              <div className="page-heading"><div><span className="eyebrow">{canViewTeam ? "MANAGEMENT OVERVIEW" : "EMPLOYEE WORKSPACE"}</span><h1>Good day, {profile.full_name.split(" ")[0]}</h1><p>{todayLabel(timezone)} <span className="heading-dot">·</span> Here is your attendance and workspace summary.</p></div><button className="button button-secondary button-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16} /> Refresh</button></div>

              {canViewTeam ? (
                <>
                <div className="stats-grid">
                  <StatCard label="Active employees" value={String(activeEmployees.length)} note="Approved accounts" icon={<Users size={19} />} />
                  <StatCard label="Present today" value={String(presentToday)} note="Employees checked in" icon={<UserCheck size={19} />} />
                  <StatCard label="Pending approvals" value={String(pendingCount)} note="Awaiting HR/Admin review" icon={<Clock3 size={19} />} accent={pendingCount > 0 ? "amber" : "default"} />
                  <StatCard label="Late arrivals" value={String(lateToday)} note="Based on configured schedule" icon={<Activity size={19} />} accent={lateToday > 0 ? "red" : "default"} />
                </div>
                <section className="panel manager-punch-panel"><div className="manager-punch-copy"><span className="eyebrow">YOUR ATTENDANCE</span><h2>Today's time clock</h2><p>{todayLabel(timezone)} · {todayRecord?.check_in ? `Checked in at ${formatTime(todayRecord.check_in, timezone)}` : "You have not checked in yet"}</p></div><div className="manager-punch-times"><div><span>Check-in</span><strong>{formatTime(todayRecord?.check_in ?? null, timezone)}</strong></div><div><span>Check-out</span><strong>{formatTime(todayRecord?.check_out ?? null, timezone)}</strong></div><div><span>Working time</span><strong>{formatDuration(todayRecord?.check_in ?? null, todayRecord?.check_out ?? null)}</strong></div></div><div className="manager-punch-actions"><button className="button button-primary" onClick={() => void handlePunch("record_check_in")} disabled={saving || !!todayRecord?.check_in}><ArrowRight size={16} /> {todayRecord?.check_in ? "Checked in" : "Check in"}</button><button className="button button-secondary" onClick={() => void handlePunch("record_check_out")} disabled={saving || !todayRecord?.check_in || !!todayRecord?.check_out}><LogOut size={16} /> {todayRecord?.check_out ? "Checked out" : "Check out"}</button></div></section>
                </>
              ) : (
                <div className="employee-welcome-grid">
                  <section className="panel punch-panel"><div className="panel-heading"><div><span className="eyebrow">TODAY'S ATTENDANCE</span><h2>Time clock</h2></div><span className="live-dot-label"><span className="live-dot" /> Live</span></div><p className="punch-date">{todayLabel(timezone)}</p><div className="punch-time">{todayRecord?.check_in ? formatTime(todayRecord.check_in, timezone) : "--:--"}</div><div className="punch-caption">{todayRecord?.check_in ? "Your recorded check-in time" : "You have not checked in yet"}</div><div className="punch-actions"><button className="button button-primary" onClick={() => void handlePunch("record_check_in")} disabled={saving || !!todayRecord?.check_in}><ArrowRight size={17} /> {todayRecord?.check_in ? "Checked in" : "Check in"}</button><button className="button button-secondary" onClick={() => void handlePunch("record_check_out")} disabled={saving || !todayRecord?.check_in || !!todayRecord?.check_out}><LogOut size={17} /> {todayRecord?.check_out ? "Checked out" : "Check out"}</button></div><div className="punch-record-grid"><div><span>Check-in</span><strong>{formatTime(todayRecord?.check_in ?? null, timezone)}</strong></div><div><span>Check-out</span><strong>{formatTime(todayRecord?.check_out ?? null, timezone)}</strong></div><div><span>Working time</span><strong>{formatDuration(todayRecord?.check_in ?? null, todayRecord?.check_out ?? null)}</strong></div></div></section>
                  <section className="panel employee-summary-panel"><div className="panel-heading"><div><span className="eyebrow">THIS MONTH</span><h2>Your summary</h2></div><CalendarDays size={20} className="muted-icon" /></div><div className="summary-big-number">{attendance.filter((record) => record.check_in).length}</div><p className="muted">Days with a recorded check-in</p><div className="summary-divider" /><div className="summary-line"><span>Assigned holidays</span><strong>{holidays.filter((holiday) => holiday.employee_id === profile.id).length}</strong></div><div className="summary-line"><span>Attendance records</span><strong>{attendance.length}</strong></div><div className="summary-line"><span>Department</span><strong>{profile.department_id ? departmentMap.get(profile.department_id) ?? "Assigned" : "Not assigned"}</strong></div><button className="text-link-button" onClick={() => selectTab("attendance")}>View attendance history <ArrowRight size={15} /></button></section>
                </div>
              )}

              {canViewTeam && <div className="dashboard-lower-grid"><section className="panel"><div className="panel-heading"><div><span className="eyebrow">EMPLOYEE ACTIVITY</span><h2>Recent attendance</h2></div><button className="text-link-button" onClick={() => selectTab("attendance")}>View report <ArrowRight size={15} /></button></div><AttendanceTable records={attendance.slice(0, 7)} employeeMap={employeeMap} schedules={schedules} timezone={timezone} /></section><section className="panel quick-actions-panel"><div className="panel-heading"><div><span className="eyebrow">QUICK ACCESS</span><h2>Management tools</h2></div><Settings2 size={20} className="muted-icon" /></div><button className="quick-action" onClick={() => selectTab("employees")}><span className="quick-action-icon"><Users size={18} /></span><span><strong>Manage employees</strong><small>Review registrations and teams</small></span><ArrowRight size={16} /></button>{canManage && <button className="quick-action" onClick={() => selectTab("schedule")}><span className="quick-action-icon"><Clock3 size={18} /></span><span><strong>Configure schedule</strong><small>Set working days and office hours</small></span><ArrowRight size={16} /></button>}{canManage && <button className="quick-action" onClick={() => selectTab("holidays")}><span className="quick-action-icon"><CalendarDays size={18} /></span><span><strong>Assign holidays</strong><small>Manage employee-specific holidays</small></span><ArrowRight size={16} /></button>}</section></div>}

              {!canViewTeam && <section className="panel recent-panel"><div className="panel-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Attendance history</h2></div><button className="text-link-button" onClick={() => selectTab("attendance")}>View all <ArrowRight size={15} /></button></div><AttendanceTable records={attendance.slice(0, 7)} employeeMap={employeeMap} schedules={schedules} timezone={timezone} /></section>}
            </>
          )}

          {activeTab === "employees" && canViewTeam && (
            <>
              <div className="page-heading"><div><span className="eyebrow">PEOPLE DIRECTORY</span><h1>Employees</h1><p>Review account requests and manage your team.</p></div><button className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={16} /> Refresh list</button></div>
              {canManage && pendingCount > 0 && <div className="alert alert-warm"><CircleAlert size={18} /><span><strong>{pendingCount} registration{pendingCount === 1 ? "" : "s"} awaiting review.</strong> Approve or reject each request after verifying the employee details.</span></div>}
              <section className="panel table-panel"><div className="table-toolbar"><div><h2>Employee directory</h2><p>{employees.length} account{employees.length === 1 ? "" : "s"} visible to your role</p></div><div className="search-box"><Search size={16} /><input placeholder="Search name, email or phone" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div></div><div className="table-scroll"><table><thead><tr><th>Employee</th><th>Contact</th>{canManage && <th>NID</th>}<th>Department</th><th>Role</th><th>Status</th>{canManage && <th>Actions</th>}</tr></thead><tbody>{filteredEmployees.map((employee) => {
                const nid = privateInfo.find((item) => item.employee_id === employee.id)?.nid_number ?? "-";
                return <tr key={employee.id}><td><div className="table-person"><div className="avatar avatar-small">{initials(employee.full_name)}</div><div><strong>{employee.full_name}</strong><small>Joined {formatDate(employee.created_at.slice(0, 10), timezone)}</small></div></div></td><td><strong className="table-primary-text">{employee.email}</strong><small className="table-subtext">{employee.phone}</small></td>{canManage && <td><span className="nid-value">{nid}</span></td>}<td>{canManage ? <select className="table-select" value={employee.department_id ?? ""} onChange={(e) => void updateEmployee(employee.id, { department_id: e.target.value || null })}><option value="">Unassigned</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select> : (employee.department_id ? departmentMap.get(employee.department_id) ?? "Assigned" : "Unassigned")}</td><td>{isSuperAdmin ? <select className="table-select" value={employee.role} onChange={(e) => void updateEmployee(employee.id, { role: e.target.value as AppRole })}><option value="employee">Employee</option><option value="manager">Department Manager</option><option value="hr">HR</option><option value="super_admin">Administrator</option></select> : roleNames[employee.role]}</td><td><span className={statusClass(employee.status)}>{employee.status}</span></td>{canManage && <td><div className="row-actions">{employee.status === "pending" && <><button className="small-action small-action-approve" onClick={() => void updateEmployee(employee.id, { status: "active" })} disabled={saving}><Check size={14} /> Approve</button><button className="small-action small-action-reject" onClick={() => void updateEmployee(employee.id, { status: "rejected" })} disabled={saving}><X size={14} /> Reject</button></>}{employee.status === "active" && <button className="small-action small-action-reject" onClick={() => void updateEmployee(employee.id, { status: "suspended" })} disabled={saving}>Suspend</button>}{employee.status === "suspended" && <button className="small-action small-action-approve" onClick={() => void updateEmployee(employee.id, { status: "active" })} disabled={saving}>Reactivate</button>}</div></td>}</tr>;
              })}{filteredEmployees.length === 0 && <tr><td colSpan={canManage ? 7 : 5} className="empty-cell">No employees match your search.</td></tr>}</tbody></table></div></section>
              {canManage && <section className="panel department-panel"><div className="panel-heading"><div><span className="eyebrow">ORGANIZATION</span><h2>Departments</h2><p className="muted">Create departments, then assign employees and department managers.</p></div></div><form className="inline-form" onSubmit={addDepartment}><input value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} placeholder="New department name" required /><button className="button button-primary" type="submit" disabled={saving}><Plus size={16} /> Add department</button></form><div className="department-chips">{departments.map((department) => <span className="department-chip" key={department.id}><BriefcaseBusiness size={14} /> {department.name}</span>)}{departments.length === 0 && <span className="muted">No departments created yet.</span>}</div></section>}
            </>
          )}

          {activeTab === "attendance" && (
            <>
              <div className="page-heading"><div><span className="eyebrow">TIME & ATTENDANCE</span><h1>{canViewTeam ? "Attendance reports" : "My attendance"}</h1><p>{canViewTeam ? "Review employee attendance and export detailed Excel reports." : "Review your recorded check-in and check-out times."}</p></div><button className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={16} /> Refresh</button></div>
              {canViewTeam && <section className="panel report-panel"><div className="panel-heading"><div><span className="eyebrow">REPORT BUILDER</span><h2>Generate attendance report</h2><p className="muted">Choose a date range of up to 32 days. Remarks are calculated from the configured schedule.</p></div><FileSpreadsheet size={22} className="muted-icon" /></div><div className="report-controls"><div><label className="field-label" htmlFor="reportFrom">From date</label><input id="reportFrom" type="date" value={reportFrom} onChange={(e) => { setReportFrom(e.target.value); setReportGenerated(false); }} /></div><div><label className="field-label" htmlFor="reportTo">To date</label><input id="reportTo" type="date" value={reportTo} onChange={(e) => { setReportTo(e.target.value); setReportGenerated(false); }} /></div><button className="button button-primary report-generate" onClick={() => void generateReport()} disabled={saving}><Activity size={16} /> Generate report</button>{reportGenerated && <button className="button button-secondary" onClick={() => void downloadExcel()} disabled={!reportRows.length}><Download size={16} /> Download Excel</button>}</div>{reportGenerated && <p className="report-result">Report ready: {reportRows.length} employee-day rows. Excel includes absences, assigned holidays, working hours and automatic remarks.</p>}</section>}
              <section className="panel table-panel"><div className="table-toolbar"><div><h2>{canViewTeam ? "Recent team attendance" : "Attendance history"}</h2><p>Current month: {attendance.length} recorded check-in{attendance.length === 1 ? "" : "s"}</p></div></div><AttendanceTable records={attendance} employeeMap={employeeMap} schedules={schedules} timezone={timezone} /></section>
              {reportGenerated && <section className="panel table-panel"><div className="table-toolbar"><div><h2>Generated report preview</h2><p>Showing the first 100 rows of the generated report.</p></div><button className="button button-secondary" onClick={() => void downloadExcel()}><Download size={16} /> Export .xlsx</button></div><div className="table-scroll"><table><thead><tr><th>Employee</th><th>Date</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Status</th><th>Remarks</th></tr></thead><tbody>{reportRows.slice(0, 100).map((row, index) => <tr key={`${row.email}-${row.date}-${index}`}><td><strong>{row.employee}</strong><small className="table-subtext">{row.department}</small></td><td>{formatDate(row.date, timezone)}</td><td>{row.checkIn}</td><td>{row.checkOut}</td><td>{row.hours}</td><td><span className={statusClass(row.status)}>{row.status}</span></td><td className="remark-cell">{row.remarks}</td></tr>)}</tbody></table></div></section>}
            </>
          )}

          {activeTab === "schedule" && canManage && (
            <>
              <div className="page-heading"><div><span className="eyebrow">OFFICE CONFIGURATION</span><h1>Work schedule</h1><p>Set the official working days, office hours and late-arrival grace period.</p></div></div>
              <section className="panel schedule-panel"><div className="panel-heading"><div><h2>Weekly office hours</h2><p className="muted">These settings are used to calculate late arrivals and early departures.</p></div><Clock3 size={22} className="muted-icon" /></div><form onSubmit={saveSchedules}><div className="schedule-list">{weekdayNames.map((day, weekday) => {
                const item = scheduleDrafts.find((schedule) => schedule.weekday === weekday) ?? { weekday, is_working_day: false, start_time: null, end_time: null, grace_period_minutes: 0 };
                return <div className={`schedule-row ${item.is_working_day ? "schedule-row-active" : ""}`} key={weekday}><div className="schedule-day"><label className="switch"><input type="checkbox" checked={item.is_working_day} onChange={(e) => updateSchedule(weekday, "is_working_day", e.target.checked)} /><span /></label><strong>{day}</strong></div><div className="schedule-time-field"><label>Start time</label><input type="time" value={item.start_time ?? "09:00"} disabled={!item.is_working_day} onChange={(e) => updateSchedule(weekday, "start_time", e.target.value)} required={item.is_working_day} /></div><div className="schedule-time-field"><label>End time</label><input type="time" value={item.end_time ?? "17:00"} disabled={!item.is_working_day} onChange={(e) => updateSchedule(weekday, "end_time", e.target.value)} required={item.is_working_day} /></div><div className="schedule-time-field grace-field"><label>Grace (minutes)</label><input type="number" min="0" max="240" value={item.grace_period_minutes ?? 0} disabled={!item.is_working_day} onChange={(e) => updateSchedule(weekday, "grace_period_minutes", Number(e.target.value))} /></div><span className={`day-state ${item.is_working_day ? "day-state-working" : ""}`}>{item.is_working_day ? "Working" : "Off"}</span></div>;
              })}</div><div className="schedule-footer"><p className="muted">Company timezone: <strong>{timezone}</strong>. Attendance dates and times use this timezone.</p><button className="button button-primary" type="submit" disabled={saving}><Check size={16} /> {saving ? "Saving..." : "Save weekly schedule"}</button></div></form></section>
            </>
          )}

          {activeTab === "holidays" && canManage && (
            <>
              <div className="page-heading"><div><span className="eyebrow">TIME OFF MANAGEMENT</span><h1>Holiday management</h1><p>Assign individual holidays to employees. Only HR/Admin can create or remove assignments.</p></div></div>
              <section className="panel holiday-form-panel"><div className="panel-heading"><div><h2>Assign an employee holiday</h2><p className="muted">The selected employee will see this holiday in their workspace.</p></div><Plus size={22} className="muted-icon" /></div><form className="holiday-form" onSubmit={addHoliday}><div><label className="field-label" htmlFor="holidayEmployee">Employee</label><select id="holidayEmployee" value={holidayEmployee} onChange={(e) => setHolidayEmployee(e.target.value)} required><option value="">Select employee</option><option value="all">All active employees</option>{activeEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.full_name}</option>)}</select></div><div><label className="field-label" htmlFor="holidayDate">Holiday date</label><input id="holidayDate" type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} required /></div><div className="holiday-reason-field"><label className="field-label" htmlFor="holidayReason">Reason / note</label><input id="holidayReason" value={holidayReason} onChange={(e) => setHolidayReason(e.target.value)} placeholder="e.g. Personal leave, company holiday" /></div><button className="button button-primary" type="submit" disabled={saving}><Plus size={16} /> Assign holiday</button></form></section>
              <section className="panel table-panel"><div className="table-toolbar"><div><h2>Assigned holidays</h2><p>{holidays.length} holiday assignment{holidays.length === 1 ? "" : "s"} in the current month</p></div></div><div className="table-scroll"><table><thead><tr><th>Employee</th><th>Date</th><th>Reason</th><th>Assigned by</th><th>Action</th></tr></thead><tbody>{holidays.map((holiday) => <tr key={holiday.id}><td><strong>{employeeMap.get(holiday.employee_id)?.full_name ?? "Employee"}</strong></td><td>{formatDate(holiday.holiday_date, timezone)}</td><td>{holiday.reason}</td><td>HR/Admin</td><td><button className="small-action small-action-reject" onClick={() => void removeHoliday(holiday.id)} disabled={saving}><X size={14} /> Remove</button></td></tr>)}{holidays.length === 0 && <tr><td colSpan={5} className="empty-cell">No holidays assigned for this month.</td></tr>}</tbody></table></div></section>
            </>
          )}

          <footer className="page-footer"><span>© {new Date().getFullYear()} Vision Trade International</span><span>VTI Employee Management System</span></footer>
        </main>
      </div>
    </div>
  );
}

function StatCard({ label, value, note, icon, accent = "default" }: { label: string; value: string; note: string; icon: ReactNode; accent?: "default" | "amber" | "red" }) {
  return <section className={`stat-card stat-${accent}`}><div className="stat-card-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong className="stat-value">{value}</strong><small>{note}</small></section>;
}

function AttendanceTable({ records, employeeMap, schedules, timezone }: { records: AttendanceRecord[]; employeeMap: Map<string, EmployeeProfile>; schedules: WorkSchedule[]; timezone: string }) {
  const scheduleMap = new Map<number, WorkSchedule>(schedules.map((schedule) => [schedule.weekday, schedule] as [number, WorkSchedule]));
  return <div className="table-scroll"><table><thead><tr><th>Employee</th><th>Date</th><th>Check-in</th><th>Check-out</th><th>Working hours</th><th>Remarks</th></tr></thead><tbody>{records.map((record) => {
    const employee = employeeMap.get(record.employee_id);
    const weekday = new Date(`${record.attendance_date}T12:00:00Z`).getUTCDay();
    const remarks = attendanceRemarks(record, scheduleMap.get(weekday), timezone);
    return <tr key={record.id}><td><div className="table-person"><div className="avatar avatar-small">{initials(employee?.full_name ?? "VTI")}</div><div><strong>{employee?.full_name ?? "Employee"}</strong><small>{employee?.email ?? ""}</small></div></div></td><td>{formatDate(record.attendance_date, timezone)}</td><td>{formatTime(record.check_in, timezone)}</td><td>{formatTime(record.check_out, timezone)}</td><td>{formatDuration(record.check_in, record.check_out)}</td><td><span className={remarks.includes("Late") || remarks.includes("early") || remarks.includes("No check") ? "remark-warning" : "remark-normal"}>{remarks}</span></td></tr>;
  })}{records.length === 0 && <tr><td colSpan={6} className="empty-cell">No attendance records found for this period.</td></tr>}</tbody></table></div>;
}
