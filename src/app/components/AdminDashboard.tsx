import React, { useState } from 'react';
import {
  Users,
  User,
  GraduationCap,
  BookOpen,
  Link as LinkIcon,
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  ChevronRight,
  FileText,
  Plus,
  MessageSquare,
  ClipboardCheck,
  UserCheck,
  UserX,
  UserPlus,
  FolderOpen,
  CheckSquare,
  Calendar,
  Droplet,
  Settings,
  Database,
  Download,
  Bell,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ProfileAvatar } from './ProfileAvatar';
import { AdminProfilePage } from './AdminProfilePage';
import { AddNoticeModal, NoticeFormData } from './AddNoticeModal';
import { AdminPermissionManagement } from './AdminPermissionManagement';
import { AdminNoticeManagement, AdminNotice } from './AdminNoticeManagement';
import { AdminComplaintsManagement } from './AdminComplaintsManagement';
import { TotalStudentsPage } from './TotalStudentsPage';
import { TotalFacultyPage } from './TotalFacultyPage';
import { DailyAttendanceReport } from './DailyAttendanceReport';
import { AttendanceCategoryView } from './AttendanceCategoryView';
import { PerformanceCategoryView } from './PerformanceCategoryView';
import { RegisterStudentModal, StudentRegistrationData } from './RegisterStudentModal';
import { RegisterFacultyModal, FacultyRegistrationData } from './RegisterFacultyModal';
import { AdminMaterialsManagement } from './AdminMaterialsManagement';
import { AdminViewEditAttendance } from './AdminViewEditAttendance';
import { AdminAttendanceSystem } from './AdminAttendanceSystem';
import { AdminTimetableManagement } from './AdminTimetableManagement';
import { AdminFacultyTimetablePage } from './AdminFacultyTimetablePage';
import { permissionsData, PermissionRequest } from '../data/permissions';
import {
  noticesAPI,
  studentsAPI,
  facultyAPI,
  permissionsAPI,
  complaintsAPI,
  attendanceAPI,
  linksAPI,
  quotesAPI,
  timetableAPI,
  subjectsAPI,
  bloodbankAPI,
  adminNotificationsAPI,
} from '../api';
import { AdminLinksManagement } from './AdminLinksManagement';
import { AdminBloodBank } from './AdminBloodBank';
import { AdminFacultyAttendance } from './AdminFacultyAttendance';
import { AdminAcademicsManagement } from './AdminAcademicsManagement';
import { QuoteManagementPage } from './QuoteManagementPage';
import { HolidayAttendanceCalendar } from './HolidayAttendanceCalendar';
import { appStorage } from './';
import { formatHeaderDate } from '../utils/headerDateTime';
import { runAutomaticSemesterPromotion } from '../utils/semesterPromotion';
import { COURSES } from '../../constants/departments';
import adminProfilePic from '../../adminprofilepic.jpg';

interface AdminDashboardProps {
  onLogout: () => void;
}

type MenuSection = 'dashboard' | 'user-management' | 'academics' | 'links' | 'blood-bank' | 'quote' | 'settings';

type BackupDatasetMap = Record<string, any[]>;
type AdminNotificationItem = {
  id: number;
  actor_user_id: number;
  actor_username: string;
  actor_name: string;
  action_method: string;
  action_path: string;
  action_label: string;
  is_read: boolean;
  created_at: string;
};
type DownloadPeriodOption = {
  label: string;
  months: number;
};

const DOWNLOAD_PERIOD_OPTIONS: DownloadPeriodOption[] = [
  { label: 'Last Month', months: 1 },
  { label: 'Last 3 Months', months: 3 },
  { label: 'Last 6 Months', months: 6 },
  { label: 'Last 12 Months', months: 12 },
];
const PRIMARY_ADMIN_USERNAME = 'admin';
const SECOND_ADMIN_USERNAME = 'admin2';

const buildAcademicYearOptions = () => {
  const currentYear = new Date().getFullYear();
  return Array.from({ length: 6 }, (_, index) => {
    const startYear = currentYear - 2 + index;
    return `${startYear}-${startYear + 1}`;
  });
};

const ACADEMIC_YEAR_OPTIONS = buildAcademicYearOptions();

const formatDownloadTimestamp = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
};

const normalizeCellValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '-';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const downloadFile = (filename: string, content: BlobPart, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const buildPdfColumns = (records: any[], preferredKeys: string[]) => {
  const availableKeys = preferredKeys.filter((key) => records.some((record) => record && record[key] !== undefined && record[key] !== null && record[key] !== ''));
  if (availableKeys.length > 0) return availableKeys.slice(0, 6);

  const fallbackKeys = Array.from(
    new Set(
      records.flatMap((record) =>
        record && typeof record === 'object' ? Object.keys(record) : [],
      ),
    ),
  );
  return fallbackKeys.slice(0, 6);
};

const formatPdfDate = (value: unknown) => {
  const parsed = parseRecordDate(value);
  if (!parsed) return normalizeCellValue(value);
  return parsed.toLocaleDateString('en-CA');
};

const formatAttendanceDisplayDate = (value: unknown) => {
  const parsed = parseRecordDate(value);
  if (!parsed) return normalizeCellValue(value);
  return parsed.toLocaleDateString('en-GB');
};

const formatAttendanceDay = (value: unknown) => {
  const parsed = parseRecordDate(value);
  if (!parsed) return '-';
  return parsed.toLocaleDateString('en-US', { weekday: 'long' });
};

const parseRecordDate = (value: unknown): Date | null => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;

  const parsed = new Date(String(value));
  if (!Number.isNaN(parsed.getTime())) return parsed;

  return null;
};

const filterRecordsByMonths = (records: any[], months: number, dateKeys: string[]) => {
  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - months);

  return records.filter((record) => {
    const matchedDate = dateKeys
      .map((key) => parseRecordDate(record?.[key]))
      .find((value) => value !== null);

    if (!matchedDate) return true;
    return matchedDate >= cutoffDate;
  });
};

const getAdminActorMeta = (username: string) => {
  const normalized = username.trim().toLowerCase();
  if (normalized === SECOND_ADMIN_USERNAME) {
    return {
      label: 'Second Admin',
      dotClassName: 'bg-yellow-400',
      chipClassName: 'bg-yellow-100 text-yellow-800',
    };
  }
  return {
    label: 'Admin',
    dotClassName: 'bg-green-400',
    chipClassName: 'bg-green-100 text-green-800',
  };
};

const buildReadableActionFromPath = (method: string, path: string, fallbackLabel: string) => {
  const cleanPath = String(path || '').replace('/api/', '');
  const segments = cleanPath.split('/').filter(Boolean);
  const root = segments[0] || '';
  const idSegment = segments.find((segment) => /^\d+$/.test(segment));
  const withId = (label: string) => (idSegment ? `${label} (ID: ${idSegment})` : label);
  const upperMethod = String(method || '').toUpperCase();

  if (root === 'complaints' && segments[2] === 'status' && upperMethod === 'PUT') return withId('Updated complaint status');
  if (root === 'complaints' && segments[2] === 'reply' && upperMethod === 'POST') return withId('Added complaint reply');
  if (root === 'permissions' && segments[2] === 'review' && upperMethod === 'PUT') return withId('Reviewed permission request');
  if (root === 'students' && upperMethod === 'PUT') return withId('Updated student profile');
  if (root === 'students' && upperMethod === 'POST') return 'Registered a student';
  if (root === 'students' && upperMethod === 'DELETE') return withId('Deleted student profile');
  if (root === 'faculty' && upperMethod === 'PUT') return withId('Updated faculty profile');
  if (root === 'faculty' && upperMethod === 'POST') return 'Registered a faculty member';
  if (root === 'faculty' && upperMethod === 'DELETE') return withId('Deleted faculty profile');
  if (root === 'attendance' && segments[1] === 'bulk' && upperMethod === 'POST') return 'Bulk updated attendance';
  if (root === 'attendance' && upperMethod === 'PUT') return withId('Updated attendance record');
  if (root === 'notices' && upperMethod === 'POST') return 'Created notice';
  if (root === 'notices' && upperMethod === 'PUT') return withId('Updated notice');
  if (root === 'notices' && upperMethod === 'DELETE') return withId('Deleted notice');
  if (root === 'timetable' && segments[1] === 'slot' && upperMethod === 'POST') return 'Created timetable slot';
  if (root === 'timetable' && segments[1] === 'slot' && upperMethod === 'PUT') return withId('Updated timetable slot');
  if (root === 'timetable' && segments[1] === 'slot' && upperMethod === 'DELETE') return withId('Deleted timetable slot');

  return fallbackLabel || `${upperMethod} ${path}`;
};

export function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [showSidebar, setShowSidebar] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [notificationComplaintId, setNotificationComplaintId] = useState<number | null>(null);
  const [liveHeaderTime, setLiveHeaderTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  );
  const [activeSection, setActiveSection] = useState<MenuSection>('dashboard');
  const [chartPeriod, setChartPeriod] = useState<'week' | 'month' | 'semester'>('week');
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState<string>('all');
  const [showProfile, setShowProfile] = useState(false);
  const [showAddNoticeModal, setShowAddNoticeModal] = useState(false);
  const [showPermissionManagement, setShowPermissionManagement] = useState(false);
  const [showNoticeManagement, setShowNoticeManagement] = useState(false);
  const [showComplaintsManagement, setShowComplaintsManagement] = useState(false);
  const [showTotalStudentsPage, setShowTotalStudentsPage] = useState(false);
  const [showTotalFacultyPage, setShowTotalFacultyPage] = useState(false);
  const [showAttendanceReport, setShowAttendanceReport] = useState(false);
  const [showAttendanceCategoryView, setShowAttendanceCategoryView] = useState(false);
  const [selectedAttendanceCategory, setSelectedAttendanceCategory] = useState<'excellent' | 'good' | 'average' | 'below-average'>('excellent');
  const [showPerformanceCategoryView, setShowPerformanceCategoryView] = useState(false);
  const [selectedPerformanceCategory, setSelectedPerformanceCategory] = useState<'excellent' | 'good' | 'average' | 'below-average' | null>(null);
  const [showRegisterStudentModal, setShowRegisterStudentModal] = useState(false);
  const [showRegisterFacultyModal, setShowRegisterFacultyModal] = useState(false);
  const [showMaterialsManagement, setShowMaterialsManagement] = useState(false);
  const [showViewEditAttendance, setShowViewEditAttendance] = useState(false);
  const [showTakeAttendance, setShowTakeAttendance] = useState(false);
  const [showTimetableManagement, setShowTimetableManagement] = useState(false);
  const [showAdminFacultyTimetable, setShowAdminFacultyTimetable] = useState(false);
  const [showLinksManagement, setShowLinksManagement] = useState(false);
  const [showBloodBank, setShowBloodBank] = useState(false);
  const [showFacultyAttendance, setShowFacultyAttendance] = useState(false);
  const [showAcademicsManagement, setShowAcademicsManagement] = useState(false);
  const [showQuoteManagement, setShowQuoteManagement] = useState(false);
  const [showHolidayCalendar, setShowHolidayCalendar] = useState(false);
  const [isBackingUpData, setIsBackingUpData] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [showDownloadOptions, setShowDownloadOptions] = useState(false);
  const [selectedArchiveCourse, setSelectedArchiveCourse] = useState<string>(COURSES[0]);
  const [selectedArchiveAcademicYear, setSelectedArchiveAcademicYear] = useState<string>(ACADEMIC_YEAR_OPTIONS[0]);
  const [isArchivingSemesterData, setIsArchivingSemesterData] = useState(false);
  const [isExportingArchiveExcel, setIsExportingArchiveExcel] = useState(false);
  const [totalStudents, setTotalStudents] = useState(0);
  const [totalFaculty, setTotalFaculty] = useState(0);
  const [permissions, setPermissions] = useState<PermissionRequest[]>([]);
  const [notices, setNotices] = useState<AdminNotice[]>([]);
 const [complaints, setComplaints] = useState<any[]>([]);

// 🔥 remember seen state even after logout / refresh
const [complaintsSeen, setComplaintsSeen] = useState(
  () => appStorage.getItem('complaintsSeen') === 'true'
);

const [attendanceRefreshTrigger, setAttendanceRefreshTrigger] = useState(0);
  const [overallAttendance, setOverallAttendance] = useState(0);
  const [departmentData, setDepartmentData] = useState<Array<{ department: string; attendance: number }>>([]);
  const [attendanceDistribution, setAttendanceDistribution] = useState({
    excellent: 0,
    good: 0,
    average: 0,
    belowAverage: 0,
    total: 0
  });

  React.useEffect(() => {
    const updateLiveHeaderTime = () => {
      setLiveHeaderTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    };

    updateLiveHeaderTime();
    const intervalId = window.setInterval(updateLiveHeaderTime, 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Load backend counts and permission state on mount.
  React.useEffect(() => {
    const loadCounts = async () => {
      try {
        const [students, faculty] = await Promise.all([
          studentsAPI.getAll(),
          facultyAPI.getAll(),
        ]);
        setTotalStudents((students || []).length);
        setTotalFaculty((faculty || []).length);
      } catch (error) {
        console.error('Failed to load user counts from backend:', error);
      }
    };

    void loadCounts();
    loadPermissions();
    loadNotices();

    // Listen for real-time permission updates
    const handlePermissionsUpdate = () => {
      console.log('📋 Admin: Permissions updated - reloading');
      loadPermissions();
    };

    window.addEventListener('permissionsUpdated', handlePermissionsUpdate);
    window.addEventListener('storage', (e) => {
      if (e.key === 'permission_requests') {
        handlePermissionsUpdate();
      }
    });

    return () => {
      window.removeEventListener('permissionsUpdated', handlePermissionsUpdate);
    };
  }, []);

  // Load complaints from backend and keep them fresh.
  React.useEffect(() => {
    loadComplaints();

    // Listen for real-time complaint updates
    const handleComplaintsUpdate = () => {
      console.log('💬 Admin: Complaints updated - reloading');
      loadComplaints();
    };

    // Set up polling to refresh complaints every 2 seconds
    const interval = setInterval(loadComplaints, 2000);

    window.addEventListener('complaintUpdated', handleComplaintsUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener('complaintUpdated', handleComplaintsUpdate);
    };
  }, []);

  React.useEffect(() => {
    void loadAdminNotifications();
    const interval = setInterval(() => {
      void loadAdminNotifications();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  React.useEffect(() => {
    const runPromotion = async () => {
      try {
        const result = await runAutomaticSemesterPromotion();
        if (result.promotedCount > 0) {
          console.log(`Auto-promoted ${result.promotedCount} student(s) to next semester.`);
          window.dispatchEvent(new Event('studentsUpdated'));
        }
      } catch (error) {
        console.error('Automatic semester promotion failed:', error);
      }
    };

    void runPromotion();

    const intervalId = window.setInterval(() => {
      void runPromotion();
    }, 60 * 60 * 1000);

    const handleFocus = () => {
      void runPromotion();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Listen for attendance updates and refresh backend analytics.
  React.useEffect(() => {
    const handleAttendanceUpdate = () => {
      console.log('📊 Admin: Attendance updated - refreshing department stats');
      setAttendanceRefreshTrigger(prev => prev + 1);
    };

    window.addEventListener('attendanceUpdated', handleAttendanceUpdate);

    return () => {
      window.removeEventListener('attendanceUpdated', handleAttendanceUpdate);
    };
  }, []);

  React.useEffect(() => {
    const handleNoticesUpdate = () => {
      loadNotices();
    };

    window.addEventListener('notices_updated', handleNoticesUpdate);
    return () => {
      window.removeEventListener('notices_updated', handleNoticesUpdate);
    };
  }, []);

// Show red dot whenever there are unresolved complaints from DB.
React.useEffect(() => {
  const hasUnread = complaints.some((c) => c.status === 'pending' || c.status === 'in-review');

  if (hasUnread) {
    setComplaintsSeen(false);
    appStorage.setItem('complaintsSeen', 'false');
  }
}, [complaints]);


  // Load dashboard attendance analytics from backend (overall, categories, department chart).
  React.useEffect(() => {
    const loadAttendanceAnalytics = async () => {
      try {
        const analytics = await attendanceAPI.analytics(chartPeriod, selectedSemesterFilter);
        setOverallAttendance(Number(analytics?.overall_percentage || 0));
        setDepartmentData(
          Array.isArray(analytics?.department_attendance) ? analytics.department_attendance : [],
        );
        setAttendanceDistribution({
          excellent: Number(analytics?.category_counts?.excellent || 0),
          good: Number(analytics?.category_counts?.good || 0),
          average: Number(analytics?.category_counts?.average || 0),
          belowAverage: Number(analytics?.category_counts?.belowAverage || 0),
          total: Number(analytics?.category_counts?.total || 0),
        });
      } catch (error) {
        console.error('Failed to load attendance analytics from backend:', error);
        setOverallAttendance(0);
        setDepartmentData([]);
        setAttendanceDistribution({
          excellent: 0,
          good: 0,
          average: 0,
          belowAverage: 0,
          total: 0,
        });
      }
    };

    void loadAttendanceAnalytics();
  }, [attendanceRefreshTrigger, chartPeriod, selectedSemesterFilter]);

  const loadPermissions = async () => {
    try {
      const rows = await permissionsAPI.getAll();
      const parseAttachments = (raw: any) => {
        if (!raw) return [];
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'string') {
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        }
        return [];
      };
      setPermissions((rows || []).map((p: any) => ({
        id: String(p.id),
        studentName: p.student_name || 'Student',
        rollNumber: p.roll_number || '',
        semester: String(p.semester || ''),
        section: String(p.section || ''),
        studentEmail: p.student_email || '',
        department: p.department || '',
        course: p.course || '',
        type: 'permission',
        typeLabel: 'Permission',
        date: String(p.from_date || ''),
        time: '',
        reason: p.reason || '',
        status: p.status || 'pending',
        submittedDate: String(p.created_at || ''),
        remark: p.remark || '',
        attachments: parseAttachments(p.attachments),
      })));
    } catch (error) {
      console.error('Failed to load permissions from backend:', error);
      setPermissions([]);
    }
  };

  const loadComplaints = async () => {
    try {
      const rows = await complaintsAPI.getAll();
      setComplaints(rows || []);
    } catch (error) {
      console.error('Failed to load complaints from backend:', error);
      setComplaints([]);
    }
  };

  const loadAdminNotifications = async () => {
    try {
      const payload = await adminNotificationsAPI.getAll(200);
      setNotifications(Array.isArray(payload?.items) ? payload.items : []);
      setUnreadNotificationCount(Number(payload?.unread_count || 0));
    } catch (error) {
      console.error('Failed to load admin notifications:', error);
      setNotifications([]);
      setUnreadNotificationCount(0);
    }
  };

  const normalizeAudience = (raw: unknown): 'students' | 'faculty' | 'all' => {
    const value = String(raw || '').trim().toLowerCase();
    if (value === 'students' || value === 'student') return 'students';
    if (value === 'faculty' || value === 'lecturer' || value === 'staff' || value === 'teacher' || value === 'teachers') {
      return 'faculty';
    }
    return 'all';
  };

  const loadNotices = async () => {
    try {
      const rows = await noticesAPI.getAll();
      const mapped = (rows || []).map((notice: any) => ({
        id: Number(notice.id),
        title: notice.title || '',
        description: notice.description || '',
        date: notice.date || (notice.created_at ? new Date(notice.created_at).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        }) : ''),
        time: notice.time || (notice.created_at ? new Date(notice.created_at).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }) : ''),
        targetAudience: normalizeAudience(notice.targetAudience ?? notice.audience),
        semesters: Array.isArray(notice.semesters) ? notice.semesters : [],
        sections: Array.isArray(notice.sections) ? notice.sections : [],
        color: notice.color || 'bg-blue-50 border-blue-200',
      }));
      setNotices(mapped);
    } catch (error) {
      console.error('Failed to load notices from backend:', error);
      setNotices([]);
    }
  };

  const getCurrentAdmin = () => {
    const currentUser = appStorage.getItem('current_user');
    if (currentUser) {
      try {
        return JSON.parse(currentUser);
      } catch (error) {
        console.error('Error loading current admin:', error);
      }
    }
    return null;
  };

  const currentAdmin = getCurrentAdmin();
  const adminName = currentAdmin?.name || 'Admin';
  const adminProfileImage = currentAdmin?.avatar_url || currentAdmin?.profile_picture || adminProfilePic;
  const adminUsername = String(currentAdmin?.userId || currentAdmin?.username || PRIMARY_ADMIN_USERNAME);
  const adminActorMeta = getAdminActorMeta(adminUsername);
  const showNotificationBell = adminUsername.trim().toLowerCase() === PRIMARY_ADMIN_USERNAME;

  const handleMarkNotificationRead = async (notificationId: number) => {
    try {
      await adminNotificationsAPI.markRead(notificationId);
      await loadAdminNotifications();
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await adminNotificationsAPI.markAllRead();
      await loadAdminNotifications();
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  const resetAdminViews = () => {
    setShowProfile(false);
    setShowPermissionManagement(false);
    setShowNoticeManagement(false);
    setShowComplaintsManagement(false);
    setShowTotalStudentsPage(false);
    setShowTotalFacultyPage(false);
    setShowAttendanceReport(false);
    setShowAttendanceCategoryView(false);
    setShowPerformanceCategoryView(false);
    setShowMaterialsManagement(false);
    setShowViewEditAttendance(false);
    setShowTakeAttendance(false);
    setShowTimetableManagement(false);
    setShowAdminFacultyTimetable(false);
    setShowLinksManagement(false);
    setShowBloodBank(false);
    setShowFacultyAttendance(false);
    setShowAcademicsManagement(false);
    setShowQuoteManagement(false);
    setShowHolidayCalendar(false);
    setNotificationComplaintId(null);
  };

  const openNotificationActivity = async (item: AdminNotificationItem) => {
    const cleanPath = String(item.action_path || '').replace('/api/', '');
    const segments = cleanPath.split('/').filter(Boolean);
    const root = segments[0] || '';

    resetAdminViews();
    setShowNotifications(false);

    if (!item.is_read) {
      try {
        await adminNotificationsAPI.markRead(item.id);
      } catch (error) {
        console.error('Failed to mark notification as read:', error);
      }
    }
    void loadAdminNotifications();

    if (root === 'complaints') {
      const complaintIdSegment = segments.find((segment) => /^\d+$/.test(segment));
      setNotificationComplaintId(complaintIdSegment ? Number(complaintIdSegment) : null);
      setActiveSection('dashboard');
      setShowComplaintsManagement(true);
      return;
    }
    if (root === 'permissions') {
      setActiveSection('dashboard');
      setShowPermissionManagement(true);
      return;
    }
    if (root === 'students') {
      setActiveSection('user-management');
      setShowTotalStudentsPage(true);
      return;
    }
    if (root === 'faculty') {
      setActiveSection('user-management');
      setShowTotalFacultyPage(true);
      return;
    }
    if (root === 'notices') {
      setActiveSection('dashboard');
      setShowNoticeManagement(true);
      return;
    }
    if (root === 'materials') {
      setActiveSection('user-management');
      setShowMaterialsManagement(true);
      return;
    }
    if (root === 'links') {
      setActiveSection('links');
      setShowLinksManagement(true);
      return;
    }
    if (root === 'quotes') {
      setActiveSection('quote');
      setShowQuoteManagement(true);
      return;
    }
    if (root === 'bloodbank') {
      setActiveSection('blood-bank');
      setShowBloodBank(true);
      return;
    }
    if (root === 'attendance') {
      setActiveSection('dashboard');
      setShowViewEditAttendance(true);
      return;
    }
    if (root === 'timetable') {
      setActiveSection('user-management');
      setShowTimetableManagement(true);
      return;
    }
    if (root === 'subjects' || root === 'holidays' || root === 'period-blocks' || root === 'faculty-status') {
      setActiveSection('academics');
      setShowAcademicsManagement(true);
      return;
    }
    if (root === 'auth') {
      setShowProfile(true);
      return;
    }

    setActiveSection('dashboard');
  };

  // Calculate pending permissions count
  const pendingPermissions = permissions.filter((p) => p.status === 'pending').length;
  
  // 🔥 Calculate pending complaints count (for badge display)
  const pendingComplaintsCount = complaints.filter((c) => c.status === 'pending').length;
  
  // 🔥 Calculate complaints that need attention (pending OR in-review) for notification dot
  const complaintsNeedingAttention = complaints.filter((c) => c.status === 'pending' || c.status === 'in-review').length;
  
  // Calculate total complaints count (all statuses)
  const totalComplaintsCount = complaints.length;

  // Stats Data - recalculated when backend analytics changes
  const stats = React.useMemo(() => ({
    totalStudents: totalStudents,
    totalStaff: totalFaculty,
    activeStaff: totalFaculty,
    inactiveStaff: 0,
    attendance: overallAttendance,
    activeNotices: notices.length,
  }), [totalStudents, totalFaculty, notices.length, overallAttendance]);

  // If on permission management page
  if (showPermissionManagement) {
    return (
      <AdminPermissionManagement
        onBack={() => setShowPermissionManagement(false)}
        permissions={permissions}
        onApprove={(id, remark) => {
          const updatedPermissions = permissions.map((p) =>
            p.id === id ? { ...p, status: 'approved' as const, remark } : p
          );
          setPermissions(updatedPermissions);
          permissionsAPI.update(id, { status: 'approved' }).catch((error) => {
            console.error('Failed to update permission in backend:', error);
          });
        }}
        onReject={(id, remark) => {
          const updatedPermissions = permissions.map((p) =>
            p.id === id ? { ...p, status: 'rejected' as const, remark } : p
          );
          setPermissions(updatedPermissions);
          permissionsAPI.update(id, { status: 'rejected' }).catch((error) => {
            console.error('Failed to update permission in backend:', error);
          });
        }}
      />
    );
  }

  // If on notice management page
  if (showNoticeManagement) {
    return (
      <AdminNoticeManagement
        onBack={() => setShowNoticeManagement(false)}
        notices={notices}
        onDelete={(id) => {
          setNotices(notices.filter((n) => n.id !== id));
        }}
      />
    );
  }

  // If on complaints management page
  if (showComplaintsManagement) {
    return (
      <AdminComplaintsManagement
        onBack={() => {
          setShowComplaintsManagement(false);
          setNotificationComplaintId(null);
        }}
        initialComplaintDbId={notificationComplaintId ?? undefined}
      />
    );
  }

  // If on total students page
  if (showTotalStudentsPage) {
    return <TotalStudentsPage onBack={() => setShowTotalStudentsPage(false)} />;
  }

  // If on total faculty page
  if (showTotalFacultyPage) {
    return <TotalFacultyPage onBack={() => setShowTotalFacultyPage(false)} />;
  }

  // If on attendance report page
  if (showAttendanceReport) {
    return <DailyAttendanceReport onBack={() => setShowAttendanceReport(false)} />;
  }

  // If on attendance category view page
  if (showAttendanceCategoryView) {
    return <AttendanceCategoryView onBack={() => setShowAttendanceCategoryView(false)} category={selectedAttendanceCategory} />;
  }

  // If on performance category view page
  if (showPerformanceCategoryView) {
    return (
      <PerformanceCategoryView
        onBack={() => setShowPerformanceCategoryView(false)}
        category={selectedPerformanceCategory}
        period={chartPeriod}
        semesterFilter={selectedSemesterFilter}
      />
    );
  }

  // If on materials management page
  if (showMaterialsManagement) {
    return <AdminMaterialsManagement onBack={() => setShowMaterialsManagement(false)} />;
  }

  // If on view/edit attendance page
  if (showViewEditAttendance) {
    return <AdminViewEditAttendance onBack={() => setShowViewEditAttendance(false)} />;
  }

  // If on take attendance page
  if (showTakeAttendance) {
    return <AdminAttendanceSystem onBack={() => setShowTakeAttendance(false)} initialMode="mark" />;
  }

  // If on timetable management page
  if (showTimetableManagement) {
    return <AdminTimetableManagement onBack={() => setShowTimetableManagement(false)} />;
  }

  // If on admin faculty timetable page
  if (showAdminFacultyTimetable) {
    return <AdminFacultyTimetablePage onBack={() => setShowAdminFacultyTimetable(false)} />;
  }

  // If on links management page
  if (showLinksManagement) {
    return <AdminLinksManagement onBack={() => setShowLinksManagement(false)} />;
  }

  // If on blood bank management page
  if (showBloodBank) {
    return <AdminBloodBank onBack={() => setShowBloodBank(false)} />;
  }

  // If on quote management page
  if (showQuoteManagement) {
    return <QuoteManagementPage onBack={() => setShowQuoteManagement(false)} />;
  }

  // If on faculty attendance management page
  if (showFacultyAttendance) {
    return <AdminFacultyAttendance onBack={() => setShowFacultyAttendance(false)} />;
  }

  // If on academics management page
  if (showAcademicsManagement) {
    return <AdminAcademicsManagement onBack={() => setShowAcademicsManagement(false)} />;
  }

  // If on holiday calendar page
  if (showHolidayCalendar) {
    return <HolidayAttendanceCalendar onBack={() => setShowHolidayCalendar(false)} />;
  }

  // If on profile page, show AdminProfilePage component
  if (showProfile) {
    return <AdminProfilePage onBack={() => setShowProfile(false)} onLogout={onLogout} />;
  }

  const handleAddNotice = async (noticeData: NoticeFormData) => {
    // Create new notice with current date, time and unique ID
    const now = new Date();
    const newNotice: AdminNotice = {
      id: Date.now(), // Simple unique ID based on timestamp
      title: noticeData.title,
      description: noticeData.description,
      date: now.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      }),
      time: now.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      }),
      targetAudience: noticeData.targetAudience,
      semesters: noticeData.semesters,
      sections: noticeData.sections,
      color: noticeData.color,
    };

    // Add to notices array
    setNotices([newNotice, ...notices]);
    
    // 🔥 SEND TO BACKEND API
    try {
      await noticesAPI.create({
        title: noticeData.title,
        description: noticeData.description,
        audience: noticeData.targetAudience,
      });
      console.log('Notice sent to backend successfully');
      
      // 🔥 DISPATCH EVENT TO NOTIFY STUDENT & FACULTY PORTALS TO REFRESH
      window.dispatchEvent(new CustomEvent('notices_updated'));
      console.log('📢 Dispatched notices_updated event');
      loadNotices();
    } catch (error) {
      console.error('Failed to send notice to backend:', error);
      // Notice is still saved locally, so user can still see it
    }
  };

  const syncStudentsFromBackend = async () => {
    const backendStudents = await studentsAPI.getAll();
    setTotalStudents((backendStudents || []).length);
    window.dispatchEvent(new CustomEvent('studentRegistered'));
  };

  const syncFacultyFromBackend = async () => {
    const backendFaculty = await facultyAPI.getAll();
    setTotalFaculty((backendFaculty || []).length);
    window.dispatchEvent(new CustomEvent('facultyRegistered'));
  };

  const handleRegisterStudent = async (studentData: StudentRegistrationData) => {
    try {
      await studentsAPI.create(studentData);
      await syncStudentsFromBackend();
      alert(`Student ${studentData.name} has been successfully registered!\nLogin ID: ${studentData.userId}`);
    } catch (error: any) {
      alert('Failed to register student: ' + (error.message || 'Unknown error'));
      throw error;
    }
  };

  const handleRegisterFaculty = async (facultyData: FacultyRegistrationData) => {
    try {
      await facultyAPI.create(facultyData);
      await syncFacultyFromBackend();
      alert(`Faculty ${facultyData.name} has been successfully registered!\nLogin ID: ${facultyData.userId}`);
    } catch (error: any) {
      alert('Failed to register faculty: ' + (error.message || 'Unknown error'));
      throw error;
    }
  };

  // Attendance distribution data with actual counts
  const performanceData = [
    { name: 'Excellent', value: attendanceDistribution.excellent, color: '#22C55E' },
    { name: 'Good', value: attendanceDistribution.good, color: '#3B82F6' },
    { name: 'Average', value: attendanceDistribution.average, color: '#F59E0B' },
    { name: 'Below Average', value: attendanceDistribution.belowAverage, color: '#EF4444' },
  ];



  const handleMenuClick = (section: MenuSection) => {
    setActiveSection(section);
    setShowSidebar(false);
  };

  const handleLogout = () => {
    setShowSidebar(false);
    onLogout();
  };

  const fetchBackupData = async (): Promise<BackupDatasetMap> => {
    const [
      students,
      faculty,
      notices,
      permissions,
      complaints,
      attendance,
      links,
      quotes,
      timetable,
      subjects,
      bloodbank,
    ] = await Promise.all([
      studentsAPI.getAll(),
      facultyAPI.getAll(),
      noticesAPI.getAll(),
      permissionsAPI.getAll(),
      complaintsAPI.getAll(),
      attendanceAPI.getAll(),
      linksAPI.getAll(),
      quotesAPI.getAll(),
      timetableAPI.getAll(),
      subjectsAPI.getAll(),
      bloodbankAPI.getAll(),
    ]);

    return {
      students: Array.isArray(students) ? students : [],
      faculty: Array.isArray(faculty) ? faculty : [],
      notices: Array.isArray(notices) ? notices : [],
      permissions: Array.isArray(permissions) ? permissions : [],
      complaints: Array.isArray(complaints) ? complaints : [],
      attendance: Array.isArray(attendance) ? attendance : [],
      links: Array.isArray(links) ? links : [],
      quotes: Array.isArray(quotes) ? quotes : [],
      timetable: Array.isArray(timetable) ? timetable : [],
      subjects: Array.isArray(subjects) ? subjects : [],
      bloodbank: Array.isArray(bloodbank) ? bloodbank : [],
    };
  };

  const handleBackupData = async () => {
    setIsBackingUpData(true);
    try {
      const datasets = await fetchBackupData();
      const payload = {
        generatedAt: new Date().toISOString(),
        generatedBy: adminName,
        source: 'Admin Portal Settings Backup',
        counts: Object.fromEntries(
          Object.entries(datasets).map(([key, rows]) => [key, rows.length]),
        ),
        data: datasets,
      };

      downloadFile(
        `admin-backup-${formatDownloadTimestamp()}.json`,
        JSON.stringify(payload, null, 2),
        'application/json',
      );
    } catch (error) {
      console.error('Failed to backup admin data:', error);
      alert('Failed to back up data. Please try again.');
    } finally {
      setIsBackingUpData(false);
    }
  };

  const handleDownloadPdf = async (period: DownloadPeriodOption) => {
    setIsDownloadingPdf(true);
    setShowDownloadOptions(false);
    try {
      const datasets = await fetchBackupData();
      const filteredDatasets: BackupDatasetMap = {
        students: filterRecordsByMonths(datasets.students, period.months, ['created_at']),
        faculty: filterRecordsByMonths(datasets.faculty, period.months, ['created_at']),
        notices: filterRecordsByMonths(datasets.notices, period.months, ['created_at', 'date']),
        permissions: filterRecordsByMonths(datasets.permissions, period.months, ['created_at', 'submittedDate', 'from_date']),
        complaints: filterRecordsByMonths(datasets.complaints, period.months, ['created_at', 'date']),
        attendance: filterRecordsByMonths(datasets.attendance, period.months, ['date', 'created_at']),
        links: filterRecordsByMonths(datasets.links, period.months, ['created_at']),
        quotes: filterRecordsByMonths(datasets.quotes, period.months, ['created_at']),
        timetable: filterRecordsByMonths(datasets.timetable, period.months, ['created_at']),
        subjects: filterRecordsByMonths(datasets.subjects, period.months, ['created_at']),
        bloodbank: filterRecordsByMonths(datasets.bloodbank, period.months, ['created_at']),
      };
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const generatedAt = new Date();
      const timestamp = formatDownloadTimestamp();

      doc.setFontSize(18);
      doc.text('Admin Portal Data Report', 40, 44);
      doc.setFontSize(10);
      doc.text(`Generated by: ${adminName}`, 40, 64);
      doc.text(`Generated at: ${generatedAt.toLocaleString()}`, 40, 80);
      doc.text(`Period: ${period.label}`, 40, 96);

      autoTable(doc, {
        startY: 116,
        head: [['Dataset', 'Records']],
        body: Object.entries(filteredDatasets).map(([name, rows]) => [name, String(rows.length)]),
        theme: 'grid',
        headStyles: { fillColor: [22, 163, 74] },
      });

      const preferredColumns: Record<string, string[]> = {
        students: ['full_name', 'name', 'username', 'roll_number', 'department', 'semester', 'section'],
        faculty: ['full_name', 'name', 'employee_id', 'department', 'designation', 'email'],
        notices: ['title', 'description', 'audience', 'date', 'time', 'created_at'],
        permissions: ['student_name', 'roll_number', 'from_date', 'status', 'reason', 'created_at'],
        complaints: ['student_name', 'title', 'subject', 'status', 'message', 'created_at'],
        attendance: ['student_roll_number', 'date', 'period_number', 'subject', 'status', 'marked_by'],
        links: ['title', 'url', 'category', 'description', 'created_at'],
        quotes: ['quote', 'text', 'author', 'created_at'],
        timetable: ['day_of_week', 'period_number', 'subject', 'faculty_name', 'semester', 'section'],
        subjects: ['subject_name', 'name', 'code', 'semester', 'department'],
        bloodbank: ['name', 'blood_group', 'contact', 'is_available'],
      };

      for (const [datasetName, rows] of Object.entries(filteredDatasets)) {
        const records = Array.isArray(rows) ? rows : [];
        if (records.length === 0) continue;

        const columns = buildPdfColumns(records, preferredColumns[datasetName] || []);
        if (columns.length === 0) continue;

        doc.addPage();
        doc.setFontSize(15);
        doc.text(`${datasetName.toUpperCase()} DATA`, 40, 44);
        doc.setFontSize(10);
        doc.text(`Total records: ${records.length}`, 40, 62);

        autoTable(doc, {
          startY: 80,
          head: [columns.map((column) => column.replace(/_/g, ' ').toUpperCase())],
          body: records.map((record) => columns.map((column) => normalizeCellValue(record?.[column]))),
          theme: 'striped',
          styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
          headStyles: { fillColor: [5, 150, 105] },
          margin: { left: 24, right: 24 },
        });
      }

      doc.save(`admin-data-report-${period.months}m-${timestamp}.pdf`);
    } catch (error) {
      console.error('Failed to generate admin PDF report:', error);
      alert('Failed to download PDF data report. Please try again.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSemesterArchive = async () => {
    setIsArchivingSemesterData(true);
    try {
      const [studentRows, attendanceRows, attendanceHistoryRows, timetableRows] = await Promise.all([
        studentsAPI.getAll({ course: selectedArchiveCourse, academicYear: selectedArchiveAcademicYear }),
        attendanceAPI.getAll(),
        attendanceAPI
          .getHistory({ course: selectedArchiveCourse, academicYear: selectedArchiveAcademicYear })
          .catch((error) => {
            console.warn('Attendance history endpoint unavailable, continuing without change history:', error);
            return [];
          }),
        timetableAPI.getAll().catch((error) => {
          console.warn('Timetable endpoint unavailable, continuing without class schedule details:', error);
          return [];
        }),
      ]);

      const students = Array.isArray(studentRows) ? studentRows : [];
      const attendance = Array.isArray(attendanceRows) ? attendanceRows : [];
      const attendanceHistory = Array.isArray(attendanceHistoryRows) ? attendanceHistoryRows : [];
      const timetable = Array.isArray(timetableRows) ? timetableRows : [];

      const validRollNumbers = new Set(
        students.flatMap((student: any) => [student.roll_number, student.register_number].filter(Boolean)),
      );

      const filteredAttendance = attendance.filter((row: any) =>
        validRollNumbers.has(row.student_roll_number),
      );

      const studentSnapshots = students.map((student: any) => {
        const studentRollKeys = new Set([student.roll_number, student.register_number].filter(Boolean));
        const studentAttendance = filteredAttendance.filter((row: any) => studentRollKeys.has(row.student_roll_number));
        const studentHistory = attendanceHistory.filter((row: any) => studentRollKeys.has(row.student_roll_number));
        const classScheduleDetails = timetable
          .filter((slot: any) =>
            String(slot.course || '').trim().toLowerCase() === String(student.course || student.department || '').trim().toLowerCase() &&
            String(slot.semester || '').trim() === String(student.semester || '').trim() &&
            String(slot.section || '').trim().toLowerCase() === String(student.section || '').trim().toLowerCase(),
          )
          .sort((a: any, b: any) => {
            const dayCompare = String(a.day_of_week || '').localeCompare(String(b.day_of_week || ''));
            if (dayCompare !== 0) return dayCompare;
            return Number(a.period_number || 0) - Number(b.period_number || 0);
          })
          .map((slot: any) => ({
            day: normalizeCellValue(slot.day_of_week),
            period: normalizeCellValue(slot.period_number),
            subject: normalizeCellValue(slot.subject),
            time: normalizeCellValue(slot.time),
            faculty: normalizeCellValue(slot.faculty_name),
          }));
        const classScheduleMap = new Map<string, { subject: string; time: string; faculty: string }>();
        classScheduleDetails.forEach((slot: any) => {
          classScheduleMap.set(`${slot.day}-${slot.period}`, {
            subject: slot.subject,
            time: slot.time,
            faculty: slot.faculty,
          });
        });
        const totalClasses = studentAttendance.length;
        const presentClasses = studentAttendance.filter((row: any) => row.status === 'present').length;
        const absentClasses = studentAttendance.filter((row: any) => row.status === 'absent').length;
        const maxDetectedPeriod = studentAttendance.reduce((maxValue: number, row: any) => {
          const periodValue = Number(row.period_number || 0);
          return Number.isFinite(periodValue) ? Math.max(maxValue, periodValue) : maxValue;
        }, 0);
        const periodCount = Math.max(4, maxDetectedPeriod || 0);

        const monthlyAttendanceMap = new Map<string, {
          monthLabel: string;
          monthDate: Date;
          rows: Map<string, {
            rowDate: Date;
            displayDate: string;
            dayName: string;
            periodStatuses: string[];
            absentPeriods: number[];
          }>;
        }>();

        studentAttendance.forEach((row: any) => {
          const parsedDate = parseRecordDate(row.date);
          if (!parsedDate) return;

          const monthKey = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}`;
          const monthEntry = monthlyAttendanceMap.get(monthKey) || {
            monthLabel: parsedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            monthDate: new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1),
            rows: new Map(),
          };

          const dateKey = formatPdfDate(parsedDate);
          const rowEntry = monthEntry.rows.get(dateKey) || {
            rowDate: parsedDate,
            displayDate: formatAttendanceDisplayDate(parsedDate),
            dayName: formatAttendanceDay(parsedDate),
            periodStatuses: Array.from({ length: periodCount }, () => ''),
            absentPeriods: [],
          };

          if (rowEntry.periodStatuses.length < periodCount) {
            rowEntry.periodStatuses = [
              ...rowEntry.periodStatuses,
              ...Array.from({ length: periodCount - rowEntry.periodStatuses.length }, () => ''),
            ];
          }

          const periodIndex = Math.max(0, Number(row.period_number || 1) - 1);
          if (periodIndex < rowEntry.periodStatuses.length) {
            const statusValue = String(row.status || '').toLowerCase() === 'present' ? 'P' : String(row.status || '').toLowerCase() === 'absent' ? 'A' : normalizeCellValue(row.status);
            rowEntry.periodStatuses[periodIndex] = statusValue;
            if (statusValue === 'A' && !rowEntry.absentPeriods.includes(periodIndex + 1)) {
              rowEntry.absentPeriods.push(periodIndex + 1);
            }
          }

          monthEntry.rows.set(dateKey, rowEntry);
          monthlyAttendanceMap.set(monthKey, monthEntry);
        });

        const monthlyAttendanceSections = Array.from(monthlyAttendanceMap.values())
          .sort((a, b) => a.monthDate.getTime() - b.monthDate.getTime())
          .map((monthEntry) => ({
            monthLabel: monthEntry.monthLabel,
            rows: Array.from(monthEntry.rows.values())
              .sort((a, b) => a.rowDate.getTime() - b.rowDate.getTime())
              .map((rowEntry) => ({
                ...rowEntry,
                periodCells: Array.from({ length: periodCount }, (_, idx) => {
                  const periodNumber = idx + 1;
                  const scheduleInfo = classScheduleMap.get(`${rowEntry.dayName}-${periodNumber}`);
                  const statusValue = rowEntry.periodStatuses[idx] || '-';
                  if (!scheduleInfo) {
                    return `${statusValue}`;
                  }
                  return [
                    statusValue,
                    scheduleInfo.subject,
                    scheduleInfo.time !== '-' ? scheduleInfo.time : '',
                    scheduleInfo.faculty !== '-' ? scheduleInfo.faculty : '',
                  ]
                    .filter(Boolean)
                    .join('\n');
                }),
                remarks:
                  rowEntry.absentPeriods.length === 0
                    ? ''
                    : rowEntry.absentPeriods.length === 1
                      ? `Absent in Period ${rowEntry.absentPeriods[0]}`
                      : `Absent in Periods ${rowEntry.absentPeriods.join(', ')}`,
              })),
          }));

        return {
          student,
          attendanceSummary: {
            totalClasses,
            presentClasses,
            absentClasses,
            attendancePercentage: totalClasses > 0 ? Number(((presentClasses / totalClasses) * 100).toFixed(2)) : 0,
          },
          attendanceRecords: studentAttendance,
          monthlyAttendanceSections,
          periodCount,
          attendanceChangeHistory: studentHistory,
        };
      });

      const archivePayload = {
        generatedAt: new Date().toISOString(),
        generatedBy: adminName,
        source: 'Admin Portal Semester Student Archive',
        filters: {
          course: selectedArchiveCourse,
          academicYear: selectedArchiveAcademicYear,
        },
        totals: {
          students: students.length,
          attendanceRecords: filteredAttendance.length,
          attendanceHistoryRecords: attendanceHistory.length,
        },
        note: 'Attendance change history includes before/after values for edits recorded from this update onward.',
        students: studentSnapshots,
      };

      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const timestamp = formatDownloadTimestamp();

      doc.setFontSize(18);
      doc.text('Semester Student Archive', 40, 42);
      doc.setFontSize(10);
      doc.text(`Generated by: ${adminName}`, 40, 60);
      doc.text(`Generated at: ${new Date().toLocaleString()}`, 40, 74);
      doc.text(`Course: ${selectedArchiveCourse}`, 40, 88);
      doc.text(`Academic Year: ${selectedArchiveAcademicYear}`, 170, 88);
      doc.text(`Students: ${archivePayload.totals.students}`, 300, 88);
      doc.text(`Attendance Rows: ${archivePayload.totals.attendanceRecords}`, 420, 88);

      autoTable(doc, {
        startY: 106,
        head: [['Student Name', 'Roll Number', 'Section', 'Present', 'Absent', 'Attendance %', 'History Changes']],
        body: studentSnapshots.map((entry: any) => [
          normalizeCellValue(entry.student.full_name || entry.student.name),
          normalizeCellValue(entry.student.roll_number || entry.student.register_number),
          normalizeCellValue(entry.student.section),
          String(entry.attendanceSummary.presentClasses),
          String(entry.attendanceSummary.absentClasses),
          `${entry.attendanceSummary.attendancePercentage}%`,
          String((entry.attendanceChangeHistory || []).length),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [217, 119, 6] },
        styles: { fontSize: 9, cellPadding: 5 },
        margin: { left: 24, right: 24 },
      });

      studentSnapshots.forEach((entry: any) => {
        doc.addPage();
        doc.setFontSize(16);
        doc.text(
          `${normalizeCellValue(entry.student.full_name || entry.student.name)} - Academic Year Archive`,
          40,
          42,
        );
        doc.setFontSize(10);
        doc.text(
          `Roll No: ${normalizeCellValue(entry.student.roll_number || entry.student.register_number)} | Course: ${selectedArchiveCourse} | Academic Year: ${selectedArchiveAcademicYear} | Section: ${normalizeCellValue(entry.student.section)}`,
          40,
          60,
        );

        autoTable(doc, {
          startY: 78,
          head: [['Metric', 'Value']],
          body: [
            ['Student Name', normalizeCellValue(entry.student.full_name || entry.student.name)],
            ['Email', normalizeCellValue(entry.student.email)],
            ['Phone', normalizeCellValue(entry.student.phone)],
            ['Department', normalizeCellValue(entry.student.department || entry.student.course)],
            ['Present Classes', String(entry.attendanceSummary.presentClasses)],
            ['Absent Classes', String(entry.attendanceSummary.absentClasses)],
            ['Attendance Percentage', `${entry.attendanceSummary.attendancePercentage}%`],
          ],
          theme: 'striped',
          headStyles: { fillColor: [234, 88, 12] },
          styles: { fontSize: 9, cellPadding: 5 },
          tableWidth: 'auto',
          margin: { left: 24, right: 24 },
        });

        let currentY = (((doc as any).lastAutoTable?.finalY) || 78) + 22;

        doc.setFontSize(13);
        doc.text('Attendance Record With Class Details', 24, currentY);
        currentY += 10;

        const periodHeaders = Array.from({ length: entry.periodCount }, (_, idx) => `Period ${idx + 1}`);

        if (entry.monthlyAttendanceSections.length === 0) {
          autoTable(doc, {
            startY: currentY + 8,
            head: [['Date', 'Day', ...periodHeaders, 'Remarks']],
            body: [['-', '-', ...periodHeaders.map(() => '-'), 'No attendance records']],
            theme: 'grid',
            headStyles: { fillColor: [37, 99, 235] },
            styles: { fontSize: 8, cellPadding: 4 },
            margin: { left: 24, right: 24 },
          });
          currentY = (((doc as any).lastAutoTable?.finalY) || currentY) + 18;
        } else {
          entry.monthlyAttendanceSections.forEach((section: any, sectionIndex: number) => {
            if (currentY > 700) {
              doc.addPage();
              currentY = 40;
            }

            doc.setFontSize(12);
            doc.text(section.monthLabel, 24, currentY + 12);

            autoTable(doc, {
              startY: currentY + 20,
              head: [['Date', 'Day', ...periodHeaders, 'Remarks']],
              body: section.rows.map((row: any) => [
                row.displayDate,
                row.dayName,
                ...Array.from({ length: entry.periodCount }, (_, idx) => row.periodCells[idx] || '-'),
                row.remarks,
              ]),
              theme: 'grid',
              headStyles: { fillColor: [37, 99, 235] },
              styles: { fontSize: 7, cellPadding: 4, valign: 'middle' },
              columnStyles: {
                0: { halign: 'left', cellWidth: 60 },
                1: { halign: 'left', cellWidth: 70 },
                ...Object.fromEntries(
                  Array.from({ length: entry.periodCount }, (_, idx) => [
                    idx + 2,
                    { halign: 'center', cellWidth: 90 },
                  ]),
                ),
                [entry.periodCount + 2]: { halign: 'left', cellWidth: 140 },
              },
              margin: { left: 24, right: 24 },
            });

            currentY = (((doc as any).lastAutoTable?.finalY) || (currentY + 20)) + 18;
          });
        }

        autoTable(doc, {
          startY: currentY,
          head: [['Changed At', 'Date', 'Period', 'Before Status', 'After Status', 'Before Subject', 'After Subject']],
          body:
            entry.attendanceChangeHistory.length > 0
              ? entry.attendanceChangeHistory.map((row: any) => [
                  normalizeCellValue(row.changed_at),
                  normalizeCellValue(row.attendance_date),
                  normalizeCellValue(row.period_number),
                  normalizeCellValue(row.previous_status),
                  normalizeCellValue(row.new_status),
                  normalizeCellValue(row.previous_subject),
                  normalizeCellValue(row.new_subject),
                ])
              : [['-', '-', '-', '-', '-', 'No recorded changes', '-']],
          theme: 'striped',
          headStyles: { fillColor: [59, 130, 246] },
          styles: { fontSize: 8, cellPadding: 4 },
          margin: { left: 24, right: 24 },
        });
      });

      doc.save(
        `academic-year-archive-${selectedArchiveCourse}-${selectedArchiveAcademicYear}-${timestamp}.pdf`,
      );
    } catch (error) {
      console.error('Failed to archive semester student data:', error);
      alert('Failed to archive semester student data. Please try again.');
    } finally {
      setIsArchivingSemesterData(false);
    }
  };

  const handleArchiveExcelExport = async () => {
    setIsExportingArchiveExcel(true);
    try {
      const [studentRows, attendanceRows, attendanceHistoryRows, timetableRows] = await Promise.all([
        studentsAPI.getAll({ course: selectedArchiveCourse, academicYear: selectedArchiveAcademicYear }),
        attendanceAPI.getAll(),
        attendanceAPI
          .getHistory({ course: selectedArchiveCourse, academicYear: selectedArchiveAcademicYear })
          .catch((error) => {
            console.warn('Attendance history endpoint unavailable, continuing without change history:', error);
            return [];
          }),
        timetableAPI.getAll().catch((error) => {
          console.warn('Timetable endpoint unavailable, continuing without class schedule details:', error);
          return [];
        }),
      ]);

      const students = Array.isArray(studentRows) ? studentRows : [];
      const attendance = Array.isArray(attendanceRows) ? attendanceRows : [];
      const attendanceHistory = Array.isArray(attendanceHistoryRows) ? attendanceHistoryRows : [];
      const timetable = Array.isArray(timetableRows) ? timetableRows : [];

      const validRollNumbers = new Set(
        students.flatMap((student: any) => [student.roll_number, student.register_number].filter(Boolean)),
      );

      const filteredAttendance = attendance.filter((row: any) =>
        validRollNumbers.has(row.student_roll_number),
      );

      const workbook = XLSX.utils.book_new();

      const summaryRows = students.map((student: any) => {
        const studentRollKeys = new Set([student.roll_number, student.register_number].filter(Boolean));
        const studentAttendance = filteredAttendance.filter((row: any) => studentRollKeys.has(row.student_roll_number));
        const presentClasses = studentAttendance.filter((row: any) => row.status === 'present').length;
        const absentClasses = studentAttendance.filter((row: any) => row.status === 'absent').length;
        return {
          'Student Name': normalizeCellValue(student.full_name || student.name),
          'Roll Number': normalizeCellValue(student.roll_number || student.register_number),
          'Section': normalizeCellValue(student.section),
          'Academic Year': selectedArchiveAcademicYear,
          'Present Classes': presentClasses,
          'Absent Classes': absentClasses,
          'Attendance %': studentAttendance.length > 0 ? Number(((presentClasses / studentAttendance.length) * 100).toFixed(2)) : 0,
        };
      });

      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

      students.forEach((student: any, index: number) => {
        const studentRollKeys = new Set([student.roll_number, student.register_number].filter(Boolean));
        const studentAttendance = filteredAttendance.filter((row: any) => studentRollKeys.has(row.student_roll_number));
        const studentHistory = attendanceHistory.filter((row: any) => studentRollKeys.has(row.student_roll_number));
        const classScheduleDetails = timetable
          .filter((slot: any) =>
            String(slot.course || '').trim().toLowerCase() === String(student.course || student.department || '').trim().toLowerCase() &&
            String(slot.semester || '').trim() === String(student.semester || '').trim() &&
            String(slot.section || '').trim().toLowerCase() === String(student.section || '').trim().toLowerCase(),
          )
          .map((slot: any) => ({
            day: normalizeCellValue(slot.day_of_week),
            period: String(slot.period_number || ''),
            subject: normalizeCellValue(slot.subject),
            time: normalizeCellValue(slot.time),
            faculty: normalizeCellValue(slot.faculty_name),
          }));

        const classScheduleMap = new Map<string, { subject: string; time: string; faculty: string }>();
        classScheduleDetails.forEach((slot: any) => {
          classScheduleMap.set(`${slot.day}-${slot.period}`, {
            subject: slot.subject,
            time: slot.time,
            faculty: slot.faculty,
          });
        });

        const periodCount = Math.max(
          4,
          studentAttendance.reduce((maxValue: number, row: any) => {
            const periodValue = Number(row.period_number || 0);
            return Number.isFinite(periodValue) ? Math.max(maxValue, periodValue) : maxValue;
          }, 0),
        );

        const monthlyAttendanceMap = new Map<string, any[]>();

        studentAttendance.forEach((row: any) => {
          const parsedDate = parseRecordDate(row.date);
          if (!parsedDate) return;
          const monthLabel = parsedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
          const dateKey = formatPdfDate(parsedDate);
          const monthRows = monthlyAttendanceMap.get(monthLabel) || [];
          let existingRow = monthRows.find((entry) => entry.dateKey === dateKey);
          if (!existingRow) {
            existingRow = {
              dateKey,
              Date: formatAttendanceDisplayDate(parsedDate),
              Day: formatAttendanceDay(parsedDate),
              periodStatuses: Array.from({ length: periodCount }, () => '-'),
              absentPeriods: [] as number[],
            };
            monthRows.push(existingRow);
            monthlyAttendanceMap.set(monthLabel, monthRows);
          }
          const periodIndex = Math.max(0, Number(row.period_number || 1) - 1);
          const statusValue = String(row.status || '').toLowerCase() === 'present' ? 'P' : String(row.status || '').toLowerCase() === 'absent' ? 'A' : normalizeCellValue(row.status);
          existingRow.periodStatuses[periodIndex] = statusValue;
          if (statusValue === 'A' && !existingRow.absentPeriods.includes(periodIndex + 1)) {
            existingRow.absentPeriods.push(periodIndex + 1);
          }
        });

        const sheetRows: Array<Record<string, string | number>> = [
          {
            'Student Name': normalizeCellValue(student.full_name || student.name),
            'Roll Number': normalizeCellValue(student.roll_number || student.register_number),
            'Course': selectedArchiveCourse,
            'Academic Year': selectedArchiveAcademicYear,
            'Section': normalizeCellValue(student.section),
          },
          {},
        ];

        Array.from(monthlyAttendanceMap.entries()).forEach(([monthLabel, monthRows]) => {
          sheetRows.push({ Month: monthLabel });
          monthRows
            .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
            .forEach((row) => {
              const excelRow: Record<string, string | number> = {
                Date: row.Date,
                Day: row.Day,
              };
              Array.from({ length: periodCount }, (_, idx) => {
                const periodNumber = idx + 1;
                const scheduleInfo = classScheduleMap.get(`${row.Day}-${periodNumber}`);
                excelRow[`Period ${periodNumber}`] = [
                  row.periodStatuses[idx] || '-',
                  scheduleInfo?.subject || '',
                  scheduleInfo?.time && scheduleInfo.time !== '-' ? scheduleInfo.time : '',
                  scheduleInfo?.faculty && scheduleInfo.faculty !== '-' ? scheduleInfo.faculty : '',
                ]
                  .filter(Boolean)
                  .join(' | ');
              });
              excelRow.Remarks =
                row.absentPeriods.length === 0
                  ? ''
                  : row.absentPeriods.length === 1
                    ? `Absent in Period ${row.absentPeriods[0]}`
                    : `Absent in Periods ${row.absentPeriods.join(', ')}`;
              sheetRows.push(excelRow);
            });
          sheetRows.push({});
        });

        if (studentHistory.length > 0) {
          sheetRows.push({ Month: 'Attendance Change History' });
          studentHistory.forEach((row: any) => {
            sheetRows.push({
              Date: normalizeCellValue(row.attendance_date),
              Day: '',
              'Period 1': `Changed At: ${normalizeCellValue(row.changed_at)}`,
              'Period 2': `Period: ${normalizeCellValue(row.period_number)}`,
              'Period 3': `Before: ${normalizeCellValue(row.previous_status)} | ${normalizeCellValue(row.previous_subject)}`,
              'Period 4': `After: ${normalizeCellValue(row.new_status)} | ${normalizeCellValue(row.new_subject)}`,
              Remarks: '',
            });
          });
        }

        const sheetName = `${index + 1}_${String(student.full_name || student.name || 'Student')}`
          .replace(/[\\\/\?\*\[\]:]/g, '')
          .slice(0, 31);
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.json_to_sheet(sheetRows, { skipHeader: false }),
          sheetName || `Student_${index + 1}`,
        );
      });

      XLSX.writeFile(
        workbook,
        `academic-year-archive-${selectedArchiveCourse}-${selectedArchiveAcademicYear}-${formatDownloadTimestamp()}.xlsx`,
      );
    } catch (error) {
      console.error('Failed to export archive Excel sheet:', error);
      alert('Failed to export archive Excel sheet. Please try again.');
    } finally {
      setIsExportingArchiveExcel(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 font-['Poppins',sans-serif]">
      {/* Header - Green Theme */}
      <div className="bg-gradient-to-r from-green-600 to-emerald-600 shadow-lg sticky top-0 z-10">
        <div className="px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Left Side - Hamburger Menu & Greeting */}
            <div className="flex items-center gap-4">
              {/* Hamburger Menu */}
              <button 
                onClick={() => setShowSidebar(true)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors active:scale-95"
                aria-label="Menu"
              >
                <Menu className="w-6 h-6 text-white" />
              </button>

              {/* Greeting */}
              <div>
                <h1 className="text-white text-xl sm:text-2xl">
                  <span className="font-normal">Hello, </span>
                  <span className="font-bold">{adminName}</span>
                </h1>
                <div className="mt-1 flex items-center gap-2">
                  <p className="text-sm text-green-100">Welcome to Admin Portal</p>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${adminActorMeta.chipClassName}`}>
                    <span className={`h-2 w-2 rounded-full ${adminActorMeta.dotClassName}`} />
                    {adminActorMeta.label}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Side - Date/Time & Profile Picture */}
            <div className="flex items-center gap-3">
              {/* Custom Date & Time */}
              {(() => {
                const customDate = appStorage.getItem('customHeaderDate');
                if (customDate) {
                  const formattedDate = formatHeaderDate(customDate);
                  if (!formattedDate) return null;
                  return (
                    <div className="hidden sm:block text-right mr-2">
                      <p className="text-white text-sm font-medium">{formattedDate}</p>
                      <p className="text-green-100 text-xs">{liveHeaderTime}</p>
                    </div>
                  );
                }
                return null;
              })()}
              {showNotificationBell && (
                <div className="relative">
                  <button
                    onClick={() => setShowNotifications((prev) => !prev)}
                    className="relative h-10 w-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                    aria-label="Notifications"
                  >
                    <Bell className="h-5 w-5 text-white" />
                    {unreadNotificationCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] leading-[18px] text-center">
                        {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-[360px] max-h-[440px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl z-30">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                        <p className="text-sm font-semibold text-gray-900">Second Admin Activity</p>
                        <button
                          onClick={() => void handleMarkAllNotificationsRead()}
                          className="text-xs text-green-600 hover:text-green-700"
                        >
                          Mark all read
                        </button>
                      </div>
                      <div className="max-h-[380px] overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="px-4 py-6 text-sm text-gray-500 text-center">No activity from second admin yet.</p>
                        ) : (
                        notifications.map((item) => {
                          const readableAction = buildReadableActionFromPath(
                            item.action_method,
                            item.action_path,
                            item.action_label,
                          );
                          return (
                            <div
                              key={item.id}
                              className={`w-full px-4 py-3 text-left border-b border-gray-100 hover:bg-gray-50 transition-colors ${
                                item.is_read ? 'bg-white' : 'bg-green-50/40'
                              }`}
                            >
                              <button
                                onClick={() => void openNotificationActivity(item)}
                                className="w-full text-left"
                              >
                                <div className="flex items-center gap-2">
                                  <span className={`h-2 w-2 rounded-full ${getAdminActorMeta(item.actor_username || '').dotClassName}`} />
                                  <p className="text-sm text-gray-900">
                                    <span className="font-medium">{item.actor_name}</span> {readableAction}
                                  </p>
                                </div>
                                <p className="mt-1 text-[11px] text-gray-500">{new Date(item.created_at).toLocaleString()}</p>
                              </button>
                            </div>
                          );
                        })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <ProfileAvatar
                userName={adminName}
                profileImage={adminProfileImage}
                onClick={() => setShowProfile(true)}
                themeColor="green"
                className="border-white"
              />
            </div>
          </div>
       </div>
        {/* Red bottom border */}
        <div className="h-1 bg-emerald-700"></div>
      </div>

      {/* Sidebar Menu */}
      {showSidebar && (
        <>
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setShowSidebar(false)}
          />
          
          {/* Sidebar */}
          <div className="fixed top-0 left-0 h-full w-80 bg-white shadow-2xl z-50 transform transition-transform">
            <div className="flex flex-col h-full">
              {/* Sidebar Header */}
              <div className="bg-gradient-to-r from-green-600 to-emerald-600 px-6 py-6 flex items-center justify-between">
                <div>
                  <h2 className="text-white text-xl">Admin Portal</h2>
                  <p className="text-green-100 text-sm">Management System</p>
                </div>
                <button
                  onClick={() => setShowSidebar(false)}
                  className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                >
                  <X className="w-6 h-6 text-white" />
                </button>
              </div>

              {/* Menu Items */}
              <div className="flex-1 overflow-y-auto py-4">
                <nav className="space-y-2 px-4">
                  {/* Dashboard */}
                  <button
                    onClick={() => handleMenuClick('dashboard')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'dashboard'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'dashboard'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <LayoutDashboard className={`w-5 h-5 ${
                          activeSection === 'dashboard' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Dashboard</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'dashboard' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  {/* User Management */}
                  <button
                    onClick={() => handleMenuClick('user-management')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'user-management'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'user-management'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <Users className={`w-5 h-5 ${
                          activeSection === 'user-management' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Management</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'user-management' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  {/* Academics */}
                  <button
                    onClick={() => handleMenuClick('academics')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'academics'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'academics'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <BookOpen className={`w-5 h-5 ${
                          activeSection === 'academics' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Academics</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'academics' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  {/* Links */}
                  <button
                    onClick={() => handleMenuClick('links')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'links'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'links'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <LinkIcon className={`w-5 h-5 ${
                          activeSection === 'links' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Links</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'links' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  {/* Blood Bank */}
                  <button
                    onClick={() => handleMenuClick('blood-bank')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'blood-bank'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'blood-bank'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <Droplet className={`w-5 h-5 ${
                          activeSection === 'blood-bank' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Blood Bank</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'blood-bank' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  {/* Quote */}
                  <button
                    onClick={() => handleMenuClick('quote')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'quote'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'quote'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <FileText className={`w-5 h-5 ${
                          activeSection === 'quote' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Quote</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'quote' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>

                  <button
                    onClick={() => handleMenuClick('settings')}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl transition-all group ${
                      activeSection === 'settings'
                        ? 'bg-green-50 text-green-700'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        activeSection === 'settings'
                          ? 'bg-green-100'
                          : 'bg-gray-100 group-hover:bg-gray-200'
                      }`}>
                        <Settings className={`w-5 h-5 ${
                          activeSection === 'settings' ? 'text-green-700' : 'text-gray-600'
                        }`} />
                      </div>
                      <span className="font-medium">Settings</span>
                    </div>
                    <ChevronRight className={`w-5 h-5 ${
                      activeSection === 'settings' ? 'text-green-700' : 'text-gray-400'
                    }`} />
                  </button>
                </nav>
              </div>

              {/* Logout Button at Bottom */}
              <div className="p-4 border-t border-gray-200">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-all active:scale-95"
                >
                  <div className="p-2 bg-red-100 rounded-lg">
                    <LogOut className="w-5 h-5 text-red-600" />
                  </div>
                  <span className="font-medium">Logout</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Main Content */}
      <div className="px-4 py-6 max-w-7xl mx-auto min-w-0">
        {/* Content Based on Selected Section */}
        <div className="bg-white rounded-3xl shadow-lg p-8 min-w-0">
          {activeSection === 'dashboard' && (
            <div className="min-w-0">
              {/* Permission Button - Top Right */}
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-gray-900">Dashboard</h2>
                <div className="flex items-center gap-3 flex-wrap">
                  {/* Holiday Button */}
                  <button 
                    onClick={() => setShowHolidayCalendar(true)}
                    className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95"
                  >
                    <Calendar className="w-5 h-5" />
                    <span>Holiday</span>
                  </button>

                  {/* Permissions Button */}
                  <button 
                    onClick={() => setShowPermissionManagement(true)}
                    className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95 relative"
                  >
                    {/* Red Dot Indicator */}
                    {pendingPermissions > 0 && (
                      <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white animate-pulse" />
                    )}
                    <FileText className="w-5 h-5" />
                    <span>Permissions</span>
                    <div className="bg-white text-blue-600 px-2.5 py-0.5 rounded-full text-sm min-w-[28px] text-center">
                      {pendingPermissions}
                    </div>
                  </button>

                 {/* Complaints Button */}
<button
  onClick={() => {
    setComplaintsSeen(true); // hide dot immediately after opening
    appStorage.setItem('complaintsSeen', 'true'); // 🔥 persist
    setShowComplaintsManagement(true);
  }}
  className="flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-700 text-white px-5 py-2.5 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-95 relative group"
  title={`${pendingComplaintsCount} pending`}
>

  {/* 🔴 SMART RED DOT */}
  {pendingComplaintsCount > 0 && (

    <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white animate-pulse" />
  )}

  <MessageSquare className="w-5 h-5" />
  <span>Complaints</span>

  {/* count badge */}
  <div className="flex items-center gap-1.5">
    <div className="bg-white text-red-600 px-2.5 py-0.5 rounded-full text-sm min-w-[28px] text-center font-semibold">
      {pendingComplaintsCount}
    </div>
  </div>
</button>


                </div>
              </div>
              
              {/* Dashboard Stats Cards - Horizontal Layout with Grouped Padding */}
              <div className="flex flex-wrap gap-6">
                {/* Left Group: Total Students & Attendance */}
                <div className="flex-1 min-w-[280px] grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Total Students Card */}
                  <button
                    onClick={() => setShowTotalStudentsPage(true)}
                    className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-6 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98 text-left w-full"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-blue-600 rounded-xl p-3">
                        <Users className="w-8 h-8 text-white" />
                      </div>
                    </div>
                    <h3 className="text-gray-900 text-3xl mb-1">{stats.totalStudents}</h3>
                    <p className="text-gray-600">Total Students</p>
                  </button>

                  {/* Attendance Card */}
                  <button
                    onClick={() => setShowAttendanceReport(true)}
                         className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-2xl p-6 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98 text-left w-full"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-orange-600 rounded-xl p-3">
                        <LayoutDashboard className="w-8 h-8 text-white" />
                      </div>
                    </div>
                    <h3 className="text-gray-900 text-3xl mb-1">{stats.attendance}%</h3>
                    <p className="text-gray-600"> Overall Attendance</p>
                  </button>
                </div>

                {/* Right Group: Total Staff & Active Notices */}
                <div className="flex-1 min-w-[280px] grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Total Staff Card */}
                  <button
                    onClick={() => setShowTotalFacultyPage(true)}
                    className="bg-gradient-to-br from-green-50 to-green-100 rounded-2xl p-6 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98 text-left w-full"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-green-600 rounded-xl p-3">
                        <GraduationCap className="w-8 h-8 text-white" />
                      </div>
                    </div>
                    <h3 className="text-gray-900 text-3xl mb-1">{stats.totalStaff}</h3>
                    <p className="text-gray-600 mb-3">Total Staff</p>
                    
                    {/* Active and Inactive Count */}
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex items-center gap-1 bg-green-200 px-3 py-1 rounded-lg">
                        <UserCheck className="w-4 h-4 text-green-700" />
                        <span className="text-green-700 text-sm">{stats.activeStaff}</span>
                      </div>
                      <div className="flex items-center gap-1 bg-gray-200 px-3 py-1 rounded-lg">
                        <UserX className="w-4 h-4 text-gray-700" />
                        <span className="text-gray-700 text-sm">{stats.inactiveStaff}</span>
                      </div>
                    </div>
                  </button>

                  {/* Active Notices Card */}
                  <div 
                    onClick={() => setShowNoticeManagement(true)}
                    className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl p-6 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-purple-600 rounded-xl p-3">
                        <BookOpen className="w-8 h-8 text-white" />
                      </div>
                      <button 
                        className="bg-purple-600 hover:bg-purple-700 text-white p-2 rounded-lg transition-all active:scale-95"
                        title="Add Notice"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowAddNoticeModal(true);
                        }}
                      >
                        <Plus className="w-5 h-5" />
                      </button>
                    </div>
                    <h3 className="text-gray-900 text-3xl mb-1">{notices.length}</h3>
                    <p className="text-gray-600">Active Notices</p>
                  </div>
                </div>
              </div>

              {/* Department-wise Attendance Chart */}
              <div className="mt-8 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-4">
                  <h3 className="text-gray-900 text-xl">Department-wise Attendance</h3>
                  
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Semester Filter Dropdown */}
                    <select
                      value={selectedSemesterFilter}
                      onChange={(e) => setSelectedSemesterFilter(e.target.value)}
                      className="px-4 py-2 border-2 border-gray-200 rounded-lg text-sm bg-white hover:border-green-400 focus:outline-none focus:border-green-500 transition-all cursor-pointer"
                    >
                      <option value="all">All Semesters</option>
                      <option value="1">Semester 1</option>
                      <option value="2">Semester 2</option>
                      <option value="3">Semester 3</option>
                      <option value="4">Semester 4</option>
                      <option value="5">Semester 5</option>
                      <option value="6">Semester 6</option>
                    </select>

                    {/* Period Buttons */}
                    <button
                      onClick={() => setChartPeriod('week')}
                      className={`px-4 py-2 rounded-lg text-sm transition-all ${
                        chartPeriod === 'week' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Week
                    </button>
                    <button
                      onClick={() => setChartPeriod('month')}
                      className={`px-4 py-2 rounded-lg text-sm transition-all ${
                        chartPeriod === 'month' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Month
                    </button>
                    <button
                      onClick={() => setChartPeriod('semester')}
                      className={`px-4 py-2 rounded-lg text-sm transition-all ${
                        chartPeriod === 'semester' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Semester
                    </button>
                  </div>
                </div>
                <div className="h-80 min-h-[320px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minHeight={320} key={`bar-chart-${chartPeriod}-${selectedSemesterFilter}`}>
                    <BarChart
                      data={departmentData}
                      margin={{
                        top: 20,
                        right: 30,
                        left: 20,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis 
                        dataKey="department"
                        tick={{ fontSize: 12 }}
                        stroke="#6B7280"
                      />
                      <YAxis 
                        tick={{ fontSize: 12 }}
                        stroke="#6B7280"
                        domain={[0, 100]}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#fff', 
                          border: '1px solid #E5E7EB',
                          borderRadius: '8px',
                          fontSize: '12px'
                        }}
                      />
                      <Bar 
                        dataKey="attendance" 
                        fill="#10B981"
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Attendance Distribution Pie Chart */}
              <div className="mt-8 min-w-0">
                <h3 className="text-gray-900 text-xl mb-4">Attendance Distribution</h3>
                {attendanceDistribution.total === 0 ? (
                  <div className="bg-gray-50 rounded-xl p-8 text-center">
                    <div className="text-gray-400 mb-2">
                      <Users className="w-16 h-16 mx-auto" />
                    </div>
                    <p className="text-gray-600">No attendance data available yet</p>
                    <p className="text-sm text-gray-500 mt-1">Start taking attendance to see the distribution</p>
                  </div>
                ) : (
                  <div className="flex flex-col md:flex-row items-center gap-6 min-w-0">
                    {/* Pie Chart */}
                    <div className="h-80 min-h-[320px] w-full md:w-1/2 min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minHeight={320} key={`pie-chart-${attendanceDistribution.total}`}>
                        <PieChart>
                        <Pie
                          data={performanceData}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, value, percent }) => value > 0 ? `${name}: ${value} (${(percent * 100).toFixed(0)}%)` : ''}
                          outerRadius={100}
                          fill="#8884d8"
                          dataKey="value"
                          onClick={(data: any) => {
                            if (data && data.name) {
                              const categoryMap: { [key: string]: 'excellent' | 'good' | 'average' | 'below-average' } = {
                                'Excellent': 'excellent',
                                'Good': 'good',
                                'Average': 'average',
                                'Below Average': 'below-average'
                              };
                              const category = categoryMap[data.name];
                              if (category) {
                                setSelectedPerformanceCategory(category);
                                setShowPerformanceCategoryView(true);
                              }
                            }
                          }}
                          cursor="pointer"
                        >
                          {performanceData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} style={{ cursor: 'pointer' }} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#fff', 
                            border: '1px solid #E5E7EB',
                            borderRadius: '8px',
                            fontSize: '12px'
                          }}
                          formatter={(value: any, name: any) => {
                            const percentage = attendanceDistribution.total > 0 
                              ? ((value / attendanceDistribution.total) * 100).toFixed(1)
                              : '0';
                            return [`${value} students (${percentage}%)`, name];
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Legend */}
                  <div className="flex flex-col gap-3 w-full md:w-1/2">
                    <button
                      onClick={() => {
                        setSelectedPerformanceCategory('excellent');
                        setShowPerformanceCategoryView(true);
                      }}
                      className="flex items-center justify-between p-3 bg-gray-50 hover:bg-green-50 rounded-lg transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-green-200"
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: '#22C55E' }}
                        ></div>
                        <span className="text-sm text-gray-700">Excellent (≥90%)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{attendanceDistribution.excellent} students</span>
                        <span className="text-xs text-gray-500">
                          ({attendanceDistribution.total > 0 ? Math.round((attendanceDistribution.excellent / attendanceDistribution.total) * 100) : 0}%)
                        </span>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPerformanceCategory('good');
                        setShowPerformanceCategoryView(true);
                      }}
                      className="flex items-center justify-between p-3 bg-gray-50 hover:bg-blue-50 rounded-lg transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-blue-200"
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: '#3B82F6' }}
                        ></div>
                        <span className="text-sm text-gray-700">Good (75-89%)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{attendanceDistribution.good} students</span>
                        <span className="text-xs text-gray-500">
                          ({attendanceDistribution.total > 0 ? Math.round((attendanceDistribution.good / attendanceDistribution.total) * 100) : 0}%)
                        </span>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPerformanceCategory('average');
                        setShowPerformanceCategoryView(true);
                      }}
                      className="flex items-center justify-between p-3 bg-gray-50 hover:bg-yellow-50 rounded-lg transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-yellow-200"
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: '#F59E0B' }}
                        ></div>
                        <span className="text-sm text-gray-700">Average (60-74%)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{attendanceDistribution.average} students</span>
                        <span className="text-xs text-gray-500">
                          ({attendanceDistribution.total > 0 ? Math.round((attendanceDistribution.average / attendanceDistribution.total) * 100) : 0}%)
                        </span>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPerformanceCategory('below-average');
                        setShowPerformanceCategoryView(true);
                      }}
                      className="flex items-center justify-between p-3 bg-gray-50 hover:bg-red-50 rounded-lg transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-red-200"
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: '#EF4444' }}
                        ></div>
                        <span className="text-sm text-gray-700">Below Average (&lt;60%)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{attendanceDistribution.belowAverage} students</span>
                        <span className="text-xs text-gray-500">
                          ({attendanceDistribution.total > 0 ? Math.round((attendanceDistribution.belowAverage / attendanceDistribution.total) * 100) : 0}%)
                        </span>
                      </div>
                    </button>
                  </div>
                </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'user-management' && (
            <div>
              <h2 className="text-gray-900 mb-6">Student Management</h2>
              <p className="text-gray-600 mb-8">Access quick actions to manage students effectively</p>
              
              {/* Quick Action Buttons - 6 in a row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
                {/* Register Button */}
                <button
                  onClick={() => setShowRegisterStudentModal(true)}
                  className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-blue-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      <UserPlus className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-gray-900 mb-1">Register</h3>
                    <p className="text-gray-600 text-xs">Register new students</p>
                  </div>
                </button>

                {/* All Students */}
                <button
                  onClick={() => setShowTotalStudentsPage(true)}
                  className="bg-gradient-to-br from-cyan-50 to-cyan-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-cyan-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-cyan-600 to-cyan-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      <Users className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-gray-900 mb-1">All Students</h3>
                    <p className="text-gray-600 text-xs">View student list</p>
                  </div>
                </button>

                {/* Attendance Report */}
                <button
                  onClick={() => setShowAttendanceReport(true)}
                  className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-orange-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-orange-600 to-orange-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      <ClipboardCheck className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-gray-900 mb-1">Attendance</h3>
                    <p className="text-gray-600 text-xs">View reports</p>
                  </div>
                </button>

                {/* Materials Button */}
                <button
                  onClick={() => setShowMaterialsManagement(true)}
                  className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-purple-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-purple-600 to-purple-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      {/* Materials SVG - Same as Student Portal */}
                      <svg width="40" height="40" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                        {/* Bottom book - Green */}
                        <rect x="16" y="32" width="24" height="8" rx="1" fill="white" stroke="white" strokeWidth="1.5" opacity="0.9"/>
                        <rect x="16" y="32" width="4" height="8" fill="white" opacity="0.7"/>
                        <line x1="21" y1="34" x2="36" y2="34" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                        <line x1="21" y1="36.5" x2="34" y2="36.5" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                        
                        {/* Middle book - Orange */}
                        <rect x="18" y="23" width="24" height="8" rx="1" fill="white" stroke="white" strokeWidth="1.5" opacity="0.9"/>
                        <rect x="18" y="23" width="4" height="8" fill="white" opacity="0.7"/>
                        <line x1="23" y1="25" x2="38" y2="25" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                        <line x1="23" y1="27.5" x2="36" y2="27.5" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                        
                        {/* Top book - Blue */}
                        <rect x="14" y="14" width="24" height="8" rx="1" fill="white" stroke="white" strokeWidth="1.5" opacity="0.9"/>
                        <rect x="14" y="14" width="4" height="8" fill="white" opacity="0.7"/>
                        <line x1="19" y1="16" x2="34" y2="16" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                        <line x1="19" y1="18.5" x2="32" y2="18.5" stroke="white" strokeWidth="0.6" opacity="0.5"/>
                      </svg>
                    </div>
                    <h3 className="text-gray-900 mb-1">Materials</h3>
                    <p className="text-gray-600 text-xs">Manage materials</p>
                  </div>
                </button>

                {/* Take Attendance Button */}
                <button
                  onClick={() => setShowTakeAttendance(true)}
                  className="bg-gradient-to-br from-green-50 to-green-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-green-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-green-600 to-emerald-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      <CheckSquare className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-gray-900 mb-1">Take Attendance</h3>
                    <p className="text-gray-600 text-xs">Mark attendance</p>
                  </div>
                </button>

                {/* Timetable Button */}
                <button
                  onClick={() => setShowTimetableManagement(true)}
                  className="bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-indigo-300"
                >
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                      {/* Timetable SVG - Same as Student Portal */}
                      <svg width="40" height="40" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                        {/* Calendar top bar */}
                        <rect x="10" y="12" width="36" height="8" rx="2" fill="white" stroke="white" strokeWidth="2"/>
                        {/* Calendar main body */}
                        <rect x="10" y="18" width="36" height="26" rx="2" fill="white" stroke="white" strokeWidth="2"/>
                        {/* Top hooks */}
                        <circle cx="18" cy="18.5" r="2" fill="white"/>
                        <circle cx="28" cy="18.5" r="2" fill="white"/>
                        <circle cx="38" cy="18.5" r="2" fill="white"/>
                        {/* Grid lines */}
                        <line x1="11" y1="28" x2="45" y2="28" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                        <line x1="11" y1="34" x2="45" y2="34" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                        <line x1="11" y1="40" x2="45" y2="40" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                        <line x1="20" y1="23" x2="20" y2="44" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                        <line x1="28" y1="23" x2="28" y2="44" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                        <line x1="36" y1="23" x2="36" y2="44" stroke="rgba(79, 70, 229, 0.5)" strokeWidth="1.5"/>
                      </svg>
                    </div>
                    <h3 className="text-gray-900 mb-1">Timetable</h3>
                    <p className="text-gray-600 text-xs">Manage schedules</p>
                  </div>
                </button>
              </div>

              {/* Faculty Management Section */}
              <div className="mb-6">
                <h3 className="text-gray-900 mb-4">Faculty Management</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Register Faculty */}
                  <button
                    onClick={() => setShowRegisterFacultyModal(true)}
                    className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-emerald-300"
                  >
                    <div className="flex flex-col items-center text-center">
                      <div className="w-16 h-16 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                        <UserPlus className="w-8 h-8 text-white" />
                      </div>
                      <h3 className="text-gray-900 mb-1">Register</h3>
                      <p className="text-gray-600 text-xs">Register new faculty</p>
                    </div>
                  </button>

                  {/* View All Faculty */}
                  <button
                    onClick={() => setShowTotalFacultyPage(true)}
                    className="bg-gradient-to-br from-teal-50 to-teal-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-teal-300"
                  >
                    <div className="flex flex-col items-center text-center">
                      <div className="w-16 h-16 bg-gradient-to-br from-teal-600 to-teal-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                        <GraduationCap className="w-8 h-8 text-white" />
                      </div>
                      <h3 className="text-gray-900 mb-1">All Faculty</h3>
                      <p className="text-gray-600 text-xs">View faculty list</p>
                    </div>
                  </button>

                  {/* Faculty Timetable */}
                  <button
                    onClick={() => setShowAdminFacultyTimetable(true)}
                    className="bg-gradient-to-br from-green-50 to-emerald-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-green-300"
                  >
                    <div className="flex flex-col items-center text-center">
                      <div className="w-16 h-16 bg-gradient-to-br from-green-600 to-emerald-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                        <Calendar className="w-8 h-8 text-white" />
                      </div>
                      <h3 className="text-gray-900 mb-1">Timetable</h3>
                      <p className="text-gray-600 text-xs">Faculty schedule</p>
                    </div>
                  </button>

                  {/* Faculty Attendance */}
                  <button
                    onClick={() => setShowFacultyAttendance(true)}
                    className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 border-2 border-transparent hover:border-blue-300"
                  >
                    <div className="flex flex-col items-center text-center">
                      <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl flex items-center justify-center mb-3 shadow-lg">
                        <CheckSquare className="w-8 h-8 text-white" />
                      </div>
                      <h3 className="text-gray-900 mb-1">Attendance</h3>
                      <p className="text-gray-600 text-xs">Mark attendance</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Additional Info */}
              <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-2xl p-6 border-l-4 border-green-500">
                <h4 className="text-gray-900 mb-2">Quick Tips</h4>
                <ul className="list-disc list-inside text-gray-700 space-y-1 text-sm">
                  <li>Use Register to add new students and automatically update the total student count</li>
                  <li>Materials section allows you to manage all study materials uploaded by lecturers</li>
                  <li>Take Attendance feature enables marking attendance for any department, section, and semester</li>
                  <li>Timetable management helps in organizing and viewing the schedule for all departments</li>
                  <li>View detailed student performance analytics and attendance reports</li>
                </ul>
              </div>
            </div>
          )}

          {activeSection === 'academics' && (
            <div>
              <h2 className="text-gray-900 mb-4">Academics</h2>
              <p className="text-gray-600">Academic management tools will appear here.</p>
              
              {/* Button to open academics management */}
              <button
                onClick={() => setShowAcademicsManagement(true)}
                className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white px-6 py-4 rounded-xl shadow-md transition-all hover:from-green-700 hover:to-emerald-700 active:scale-95 flex items-center justify-center gap-2"
              >
                <BookOpen className="w-6 h-6" />
                <span className="font-medium text-lg">Manage Academics</span>
              </button>
            </div>
          )}

          {activeSection === 'links' && (
            <div>
              <h2 className="text-gray-900 mb-4">Links</h2>
              <p className="text-gray-600 mb-6">Manage important links for students and faculty.</p>
              
              {/* Button to open links management */}
              <button
                onClick={() => setShowLinksManagement(true)}
                className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white px-6 py-4 rounded-xl shadow-md transition-all hover:from-green-700 hover:to-emerald-700 active:scale-95 flex items-center justify-center gap-2"
              >
                <LinkIcon className="w-6 h-6" />
                <span className="font-medium text-lg">Manage Links</span>
              </button>
            </div>
          )}

          {activeSection === 'blood-bank' && (
            <div>
              <h2 className="text-gray-900 mb-4">Blood Bank</h2>
              <p className="text-gray-600 mb-6">Manage blood donation records and requests.</p>
              
              {/* Button to open blood bank management */}
              <button
                onClick={() => setShowBloodBank(true)}
                className="w-full bg-gradient-to-r from-red-600 to-red-700 text-white px-6 py-4 rounded-xl shadow-md transition-all hover:from-red-700 hover:to-red-800 active:scale-95 flex items-center justify-center gap-2"
              >
                <FolderOpen className="w-6 h-6" />
                <span className="font-medium text-lg">Manage Blood Bank</span>
              </button>
            </div>
          )}

          {activeSection === 'quote' && (
            <div>
              <h2 className="text-gray-900 mb-4">Quote Management</h2>
              <p className="text-gray-600 mb-6">Add and manage daily motivational quotes for students.</p>
              
              {/* Button to open quote management */}
              <button
                onClick={() => setShowQuoteManagement(true)}
                className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white px-6 py-4 rounded-xl shadow-md transition-all hover:from-green-700 hover:to-emerald-700 active:scale-95 flex items-center justify-center gap-2"
              >
                <FileText className="w-6 h-6" />
                <span className="font-medium text-lg">Manage Quotes</span>
              </button>
            </div>
          )}

          {activeSection === 'settings' && (
            <div>
              <h2 className="text-gray-900 mb-4">Settings</h2>
              <p className="text-gray-600 mb-6">Create an admin backup file, export the current portal data into a PDF report, or archive student records semester-wise.</p>

              <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
                <div className="flex min-h-[260px] flex-col rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 p-6 text-white shadow-lg">
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/12">
                    <Database className="h-7 w-7" />
                  </div>
                  <div className="mb-6">
                    <h3 className="text-xl font-semibold">Backup Data</h3>
                    <p className="mt-2 text-sm text-slate-200">
                      Download a full JSON backup of the admin portal datasets for safe storage and recovery.
                    </p>
                  </div>
                  <div className="mt-auto">
                    <button
                  onClick={() => void handleBackupData()}
                  disabled={isBackingUpData || isDownloadingPdf || isArchivingSemesterData}
                      className="w-full rounded-2xl bg-white px-5 py-3.5 text-base font-semibold text-slate-900 shadow-sm transition-all hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isBackingUpData ? 'Preparing Backup...' : 'Download Backup'}
                    </button>
                  </div>
                </div>

                <div className="relative flex min-h-[260px] flex-col rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 p-6 text-white shadow-lg">
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/14">
                    <Download className="h-7 w-7" />
                  </div>
                  <div className="mb-6">
                    <h3 className="text-xl font-semibold">Download Data PDF</h3>
                    <p className="mt-2 text-sm text-emerald-50">
                      Export a PDF report for a selected recent time range with dataset counts and record tables.
                    </p>
                  </div>
                  <div className="mt-auto">
                    <button
                      onClick={() => setShowDownloadOptions((prev) => !prev)}
                      disabled={isDownloadingPdf || isBackingUpData || isArchivingSemesterData}
                      className="w-full rounded-2xl bg-white px-5 py-3.5 text-base font-semibold text-emerald-700 shadow-sm transition-all hover:bg-emerald-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isDownloadingPdf ? 'Generating PDF...' : 'Choose Download Period'}
                    </button>
                  </div>

                  {showDownloadOptions && !isDownloadingPdf && (
                    <div className="absolute inset-x-6 top-[calc(100%-6px)] z-20 rounded-2xl border border-emerald-100 bg-white p-2 shadow-2xl">
                      {DOWNLOAD_PERIOD_OPTIONS.map((option) => (
                        <button
                          key={option.months}
                          onClick={() => void handleDownloadPdf(option)}
                          className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-gray-700 transition-colors hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <span className="font-medium">{option.label}</span>
                          <span className="text-sm text-gray-500">{option.months}M</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex min-h-[260px] flex-col rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-6 shadow-lg">
                  <div className="mb-4">
                    <h3 className="text-xl font-semibold text-gray-900">Semester Student Archive</h3>
                    <p className="mt-2 text-sm text-gray-600">
                      Save the selected course and academic year with student profile data, attendance records, and recorded before/after attendance changes.
                    </p>
                  </div>

                  <div className="grid gap-3">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">Course</label>
                      <select
                        value={selectedArchiveCourse}
                        onChange={(e) => setSelectedArchiveCourse(e.target.value)}
                        className="w-full rounded-xl border border-amber-200 bg-white px-4 py-3 text-gray-700 outline-none transition-colors focus:border-amber-400"
                      >
                        {COURSES.map((course) => (
                          <option key={course} value={course}>
                            {course}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">Academic Year</label>
                      <select
                        value={selectedArchiveAcademicYear}
                        onChange={(e) => setSelectedArchiveAcademicYear(e.target.value)}
                        className="w-full rounded-xl border border-amber-200 bg-white px-4 py-3 text-gray-700 outline-none transition-colors focus:border-amber-400"
                      >
                        {ACADEMIC_YEAR_OPTIONS.map((academicYear) => (
                          <option key={academicYear} value={academicYear}>
                            {academicYear}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <p className="mt-4 text-xs text-amber-800">
                    If attendance history is not available yet, the archive will still download with current attendance data.
                  </p>

                  <div className="mt-auto pt-5">
                    <button
                      onClick={() => void handleSemesterArchive()}
                      disabled={isArchivingSemesterData || isBackingUpData || isDownloadingPdf}
                      className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition-all hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isArchivingSemesterData ? 'Preparing Archive PDF...' : 'Download Archive PDF'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Notice Modal */}
      {showAddNoticeModal && (
        <AddNoticeModal
          onClose={() => setShowAddNoticeModal(false)}
          onSubmit={handleAddNotice}
        />
      )}

      {/* Register Student Modal */}
      {showRegisterStudentModal && (
        <RegisterStudentModal
          onClose={() => setShowRegisterStudentModal(false)}
          onSubmit={handleRegisterStudent}
        />
      )}

      {/* Register Faculty Modal */}
      {showRegisterFacultyModal && (
        <RegisterFacultyModal
          onClose={() => setShowRegisterFacultyModal(false)}
          onSubmit={handleRegisterFaculty}
        />
      )}
    </div>
  );
}





