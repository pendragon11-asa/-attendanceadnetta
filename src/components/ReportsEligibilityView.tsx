import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  AttendanceBandLabel,
  ReportsAnalyticsResponse,
  SystemSettings,
} from '../types/attendance';

interface ReportsEligibilityViewProps {
  settings: SystemSettings;
}

const BAND_ORDER: Array<{
  label: AttendanceBandLabel;
  range: string;
  barClass: string;
  textClass: string;
}> = [
  { label: 'Excellent', range: '90–100%', barClass: 'bg-[#38BDF8]', textClass: 'text-[#38BDF8]' },
  { label: 'Very good', range: '80–89%', barClass: 'bg-[#60A5FA]', textClass: 'text-[#60A5FA]' },
  { label: 'Satisfactory', range: '70–79%', barClass: 'bg-[#34D399]', textClass: 'text-[#34D399]' },
  { label: 'Low', range: '60–69%', barClass: 'bg-[#F59E0B]', textClass: 'text-[#FBBF24]' },
  { label: 'At risk', range: 'Below 60%', barClass: 'bg-[#EA580C]', textClass: 'text-[#FB923C]' },
];

export const ReportsEligibilityView: React.FC<ReportsEligibilityViewProps> = ({ settings }) => {
  const [data, setData] = useState<ReportsAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'courses' | 'at_risk' | 'examinations'>('courses');
  const [programmeFilter, setProgrammeFilter] = useState<string>('all');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ReportsAnalyticsResponse>('/api/reports/analytics');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load attendance analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const programmes = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.studentStandings.map((s) => s.programme))).sort();
  }, [data]);

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const base =
      viewMode === 'at_risk' ? data.atRiskStudents : data.studentStandings;
    if (programmeFilter === 'all') return base;
    return base.filter((s) => s.programme === programmeFilter);
  }, [data, viewMode, programmeFilter]);

  const exportCsv = (filename: string, header: string, rows: string[]) => {
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 p-8 text-center text-sm text-slate-200">
        Loading course reports, at-risk cohorts, and examination eligibility...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-[#EA580C]/40 p-6 text-sm text-orange-200">
        {error || 'No analytics data available.'}
      </div>
    );
  }

  const totalRanked = Math.max(data.studentStandings.length, 1);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#38BDF8] uppercase">
            Lecturers · Coordinators · Examinations
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            Attendance Action Bands &amp; Examination Eligibility
          </h2>
          <p className="text-xs text-slate-200">
            Auditable attendance standing against the{' '}
            <span className="font-mono-tabular font-bold text-white">
              {settings.examEligibilityThreshold}%
            </span>{' '}
            examination threshold. Students below 60% are flagged as At risk.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAnalytics}
          className="min-h-[42px] px-4 py-2 rounded-lg border border-white/25 bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Report</span>
        </button>
      </div>

      {/* Action Band Distribution Cards */}
      <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#38BDF8]" />
            <span>Attendance Band Breakdown ({data.studentStandings.length} Active Students)</span>
          </h3>
          {data.escalatedCount > 0 && (
            <span className="text-xs font-bold text-[#FB923C] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>{data.escalatedCount} pending 3-attempt manual escalation(s)</span>
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {BAND_ORDER.map((band) => {
            const count = data.bandDistribution[band.label] || 0;
            const sharePct = Math.round((count / totalRanked) * 100);
            const isAtRisk = band.label === 'At risk';
            return (
              <div
                key={band.label}
                className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center gap-3 ${
                  isAtRisk
                    ? 'bg-[#EA580C]/20 text-white border-[#EA580C]/45'
                    : 'bg-white/[0.06] border-white/15 text-white'
                }`}
              >
                <div className="w-28 font-mono-tabular text-xs font-bold shrink-0">
                  {band.range}
                </div>
                <div className="flex-1 h-2.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${band.barClass}`}
                    style={{ width: `${Math.max(sharePct, count > 0 ? 6 : 0)}%` }}
                  />
                </div>
                <div className="w-44 flex items-center justify-between text-xs shrink-0">
                  <span className={`font-bold ${band.textClass}`}>
                    {band.label}
                  </span>
                  <span className="font-mono-tabular text-slate-200">
                    {count} {count === 1 ? 'student' : 'students'} ({sharePct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mode Tabs & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0A0F1A]/35 backdrop-blur-md border border-white/20 rounded-xl">
          {(
            [
              { id: 'courses', label: `Course Reports (${data.courseSummaries.length})`, icon: BookOpen },
              { id: 'at_risk', label: `Coordinators · At Risk <60% (${data.atRiskStudents.length})`, icon: AlertTriangle },
              { id: 'examinations', label: `Examinations Eligibility (${data.studentStandings.length})`, icon: CheckCircle2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === tab.id
                    ? 'bg-[#0056D2]/90 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {viewMode !== 'courses' && (
            <select
              aria-label="Filter report by programme"
              value={programmeFilter}
              onChange={(e) => setProgrammeFilter(e.target.value)}
              className="min-h-[38px] px-3 rounded-lg border border-white/25 text-xs bg-[#0A0F1A]/65 text-white"
            >
              <option value="all" className="bg-[#0A0F1A] text-white">All Programmes</option>
              {programmes.map((p) => (
                <option key={p} value={p} className="bg-[#0A0F1A] text-white">
                  {p}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              if (viewMode === 'courses') {
                exportCsv(
                  'udsm_course_attendance_report.csv',
                  'courseCode,courseTitle,programme,lecturer,sessions,present,late,excused,absent,ratePercent,remark',
                  data.courseSummaries.map(
                    (c) =>
                      `"${c.courseCode}","${c.courseTitle}","${c.programme}","${c.lecturerName}",${c.totalSessions},${c.presentCount},${c.lateCount},${c.excusedCount},${c.absentCount},${c.averageRate},"${c.remark}"`
                  )
                );
              } else {
                exportCsv(
                  viewMode === 'at_risk'
                    ? 'udsm_at_risk_students_below_60.csv'
                    : 'udsm_exam_eligibility_report.csv',
                  'registrationNumber,studentName,programme,attended,totalSessions,percentage,bandRemark,examEligible',
                  filteredStudents.map(
                    (s) =>
                      `"${s.registrationNumber}","${s.studentName}","${s.programme}",${s.attendedCount},${s.totalSessions},${s.percentage},"${s.bandLabel}",${s.examEligible ? 'ELIGIBLE' : 'INELIGIBLE'}`
                  )
                );
              }
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Table Area */}
      {viewMode === 'courses' ? (
        <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/15 bg-white/[0.06] text-xs text-slate-200">
                <th className="py-3 px-4 font-semibold">Course</th>
                <th className="py-3 px-4 font-semibold">Programme &amp; Lecturer</th>
                <th className="py-3 px-4 font-semibold text-right">Present / Late / Excused / Absent</th>
                <th className="py-3 px-4 font-semibold text-right">Attendance Rate</th>
                <th className="py-3 px-4 font-semibold text-right">Band Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {data.courseSummaries.map((c) => (
                <tr key={c.courseId} className="hover:bg-white/[0.06]">
                  <td className="py-3 px-4">
                    <div className="font-mono-tabular font-bold text-[#38BDF8]">{c.courseCode}</div>
                    <div className="text-xs text-slate-200">{c.courseTitle}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium text-white">{c.programme}</div>
                    <div className="text-slate-300">
                      {c.lecturerName} · {c.heldSessions}/{c.totalSessions} sessions held
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-200">
                    {c.presentCount}P · {c.lateCount}L · {c.excusedCount}E · {c.absentCount}A
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-bold text-white">
                    {c.averageRate}%
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-bold">
                    <span
                      className={
                        c.remark === 'At risk' || c.remark === 'Low'
                          ? 'text-[#FB923C]'
                          : c.remark === 'Satisfactory'
                            ? 'text-[#34D399]'
                            : 'text-[#38BDF8]'
                      }
                    >
                      {c.remark}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 overflow-x-auto">
          {filteredStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-200">
              {viewMode === 'at_risk'
                ? 'No students are currently below the 60% At-Risk threshold.'
                : 'No student standings recorded yet.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/15 bg-white/[0.06] text-xs text-slate-200">
                  <th className="py-3 px-4 font-semibold">Reg. Number</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold text-right">Sessions Attended</th>
                  <th className="py-3 px-4 font-semibold text-right">Attendance %</th>
                  <th className="py-3 px-4 font-semibold text-right">Band Remark</th>
                  <th className="py-3 px-4 font-semibold text-right">
                    Exam Eligibility ({data.examEligibilityThreshold}%)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredStudents.map((s) => (
                  <tr key={s.studentKey} className="hover:bg-white/[0.06]">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#38BDF8]">
                      {s.registrationNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{s.studentName}</div>
                      <div className="text-xs text-slate-300">{s.programme}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-200">
                      {s.attendedCount}/{s.totalSessions}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-white">
                      {s.percentage}%
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-bold">
                      <span
                        className={
                          s.bandLabel === 'At risk' || s.bandLabel === 'Low'
                            ? 'text-[#FB923C]'
                            : s.bandLabel === 'Satisfactory'
                              ? 'text-[#34D399]'
                              : 'text-[#38BDF8]'
                        }
                      >
                        {s.bandLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-bold">
                      {s.examEligible ? (
                        <span className="text-[#34D399]">ELIGIBLE</span>
                      ) : (
                        <span className="text-[#FB923C]">BELOW THRESHOLD</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
