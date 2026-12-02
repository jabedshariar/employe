export type AppRole = "super_admin" | "hr" | "manager" | "employee";
export type AccountStatus = "pending" | "active" | "rejected" | "suspended";

export type EmployeeProfile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  department_id: string | null;
  role: AppRole;
  status: AccountStatus;
  created_at: string;
};

export type AttendanceRecord = {
  id: string;
  employee_id: string;
  attendance_date: string;
  check_in: string | null;
  check_out: string | null;
};

export type WorkSchedule = {
  id?: string;
  weekday: number;
  is_working_day: boolean;
  start_time: string | null;
  end_time: string | null;
  grace_period_minutes: number;
};

export type EmployeeHoliday = {
  id: string;
  employee_id: string;
  holiday_date: string;
  reason: string;
};

export type AttendanceReportRow = {
  employee: string;
  email: string;
  department: string;
  date: string;
  day: string;
  checkIn: string;
  checkOut: string;
  hours: string;
  status: string;
  remarks: string;
};

export function companyDate(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatTime(value: string | null, timezone: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

export function formatDate(value: string, timezone = "Asia/Dhaka") {
  const date = new Date(`${value}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDuration(checkIn: string | null, checkOut: string | null) {
  if (!checkIn || !checkOut) return "-";
  const minutes = Math.max(0, Math.floor((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${hours}h ${String(remainder).padStart(2, "0")}m`;
}

function clockMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function timestampMinutes(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

function minutesLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours && remainder) return `${hours}h ${remainder}m`;
  if (hours) return `${hours}h`;
  return `${remainder}m`;
}

export function attendanceRemarks(
  record: AttendanceRecord | undefined,
  schedule: WorkSchedule | undefined,
  timezone: string,
) {
  if (!record?.check_in) return "Absent";
  if (!schedule?.is_working_day || !schedule.start_time || !schedule.end_time) return "Schedule not configured";

  const remarks: string[] = [];
  const checkInMinutes = timestampMinutes(record.check_in, timezone);
  const startMinutes = clockMinutes(schedule.start_time);
  const lateBy = checkInMinutes - (startMinutes + (schedule.grace_period_minutes ?? 0));
  const earlyBy = startMinutes - checkInMinutes;

  if (lateBy > 0) remarks.push(`Late by ${minutesLabel(lateBy)}`);
  else if (earlyBy > 0) remarks.push(`Early arrival by ${minutesLabel(earlyBy)}`);
  else remarks.push("On-time arrival");

  if (!record.check_out) {
    remarks.push("No check-out recorded");
  } else {
    const checkOutMinutes = timestampMinutes(record.check_out, timezone);
    const endMinutes = clockMinutes(schedule.end_time);
    const leftEarlyBy = endMinutes - checkOutMinutes;
    const overtime = checkOutMinutes - endMinutes;
    if (leftEarlyBy > 0) remarks.push(`Left early by ${minutesLabel(leftEarlyBy)}`);
    else if (overtime > 0) remarks.push(`Overtime ${minutesLabel(overtime)}`);
    else remarks.push("On-time departure");
  }

  return remarks.join("; ");
}

export function buildAttendanceReport(args: {
  employees: EmployeeProfile[];
  records: AttendanceRecord[];
  schedules: WorkSchedule[];
  holidays: EmployeeHoliday[];
  departments: { id: string; name: string }[];
  from: string;
  to: string;
  timezone: string;
}): AttendanceReportRow[] {
  const { employees, records, schedules, holidays, departments, from, to, timezone } = args;
  const scheduleMap = new Map<number, WorkSchedule>(schedules.map((item) => [item.weekday, item] as [number, WorkSchedule]));
  const recordMap = new Map<string, AttendanceRecord>(records.map((item) => [`${item.employee_id}:${item.attendance_date}`, item] as [string, AttendanceRecord]));
  const holidayMap = new Map<string, EmployeeHoliday>(holidays.map((item) => [`${item.employee_id}:${item.holiday_date}`, item] as [string, EmployeeHoliday]));
  const departmentMap = new Map<string, string>(departments.map((item) => [item.id, item.name] as [string, string]));
  const rows: AttendanceReportRow[] = [];

  const start = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    const weekday = cursor.getUTCDay();
    const dayName = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(cursor);
    const schedule = scheduleMap.get(weekday);

    for (const employee of employees) {
      const record = recordMap.get(`${employee.id}:${date}`);
      const holiday = holidayMap.get(`${employee.id}:${date}`);
      let status = "Present";
      let remarks = "";

      if (holiday) {
        status = record?.check_in ? "Worked on holiday" : "Holiday";
        remarks = record?.check_in ? `Worked on assigned holiday; ${attendanceRemarks(record, schedule, timezone)}` : (holiday.reason || "HR-assigned holiday");
      } else if (!schedule) {
        status = "Schedule not set";
        remarks = "HR has not configured this weekday";
      } else if (!schedule.is_working_day) {
        status = record?.check_in ? "Worked on weekly holiday" : "Weekly holiday";
        remarks = record?.check_in ? `Worked on weekly holiday; ${formatDuration(record.check_in, record.check_out)}` : "Non-working day";
      } else if (!record?.check_in) {
        status = "Absent";
        remarks = "No check-in recorded";
      } else {
        remarks = attendanceRemarks(record, schedule, timezone);
      }

      rows.push({
        employee: employee.full_name,
        email: employee.email,
        department: employee.department_id ? departmentMap.get(employee.department_id) ?? "Unassigned" : "Unassigned",
        date,
        day: dayName,
        checkIn: formatTime(record?.check_in ?? null, timezone),
        checkOut: formatTime(record?.check_out ?? null, timezone),
        hours: formatDuration(record?.check_in ?? null, record?.check_out ?? null),
        status,
        remarks,
      });
    }
  }

  return rows;
}

export function monthStartDate(timezone: string) {
  const today = companyDate(timezone);
  return `${today.slice(0, 7)}-01`;
}

export function monthEndDate(timezone: string) {
  const today = companyDate(timezone);
  const [year, month] = today.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${today.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

export function todayLabel(timezone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}
