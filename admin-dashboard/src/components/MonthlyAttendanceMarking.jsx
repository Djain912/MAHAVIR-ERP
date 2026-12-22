import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  getMonthlyMarking, previewMonthlyMarking, saveMonthlyMarking, getMonthlyAttendanceProfile,
  addMonthlyAttendanceRemark, deleteMonthlyAttendanceRemark
} from '../services/attendanceService';
import { requestActionPassword } from '../utils/actionPassword';

const statuses = ['Present', 'Absent', 'Half-Day', 'Holiday'];
const todayMonth = () => {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit'
  }).formatToParts(new Date());
  return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}`;
};
const keyFor = row => `${row.employeeId}:${row.shift}`;
const errorText = (error, fallback) => error.response?.data?.error || error.response?.data?.message || fallback;
const formatMoney = amount => amount == null ? null : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
const daysAdded = (row, counts) => statuses.reduce((sum, status) => sum + Number(counts[status]) - row.counts[status], 0);
const primary = 'rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50';
const secondary = 'rounded border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50';

export default function MonthlyAttendanceMarking() {
  const [month, setMonth] = useState(todayMonth);
  const [roster, setRoster] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setDrafts({});
    setPreview(null);
    setRoster(null);
    setError('');
    if (!month) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getMonthlyMarking(month, controller.signal)
      .then(result => { if (!controller.signal.aborted) setRoster(result); })
      .catch(error => {
        if (!controller.signal.aborted) setError(errorText(error, 'Could not load monthly attendance.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [month, reload]);

  const [selectedId, setSelectedId] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [remark, setRemark] = useState('');
  const [remarkBusy, setRemarkBusy] = useState(false);
  const rows = roster?.rows || [];
  const employeeRows = rows.filter(row => row.employeeId === selectedId);
  const selected = employeeRows[0];
  const employee = profile?.employee;
  const employeeList = rows.filter(row => row.shift === 'Shift-1');

  useEffect(() => {
    setProfile(null);
    setProfileError('');
    setRemark('');
    if (!selectedId || !month) return;
    const controller = new AbortController();
    getMonthlyAttendanceProfile(month, selectedId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setProfile(data); })
      .catch(error => {
        if (!controller.signal.aborted) setProfileError(errorText(error, 'Could not load employee profile.'));
      });
    return () => controller.abort();
  }, [month, selectedId, reload]);

  const closeProfile = () => {
    if (entries.length && !window.confirm('Close the profile and discard unsaved counts?')) return;
    setSelectedId(null);
    setDrafts({});
    setError('');
  };

  const saveRemark = async event => {
    event.preventDefault();
    if (!remark.trim()) return;
    setRemarkBusy(true);
    setProfileError('');
    try {
      const added = await addMonthlyAttendanceRemark(month, selectedId, remark);
      setProfile(previous => ({ ...previous, remarks: [added, ...previous.remarks] }));
      setRemark('');
    } catch (error) {
      setProfileError(errorText(error, 'Could not save this remark.'));
    } finally {
      setRemarkBusy(false);
    }
  };

  const removeRemark = async id => {
    if (!window.confirm('Delete this attendance remark?')) return;
    setRemarkBusy(true);
    setProfileError('');
    try {
      await deleteMonthlyAttendanceRemark(month, selectedId, id);
      setProfile(previous => ({ ...previous, remarks: previous.remarks.filter(note => note._id !== id) }));
    } catch (error) {
      setProfileError(errorText(error, 'Could not delete this remark.'));
    } finally {
      setRemarkBusy(false);
    }
  };
  const entries = employeeRows.flatMap(row => {
    const draft = drafts[keyFor(row)];
    if (!draft || statuses.every(status => Number(draft[status]) === row.counts[status])) return [];
    const counts = Object.fromEntries(statuses.map(status => [status, Number(draft[status])]));
    return [{ employeeId: row.employeeId, shift: row.shift, counts }];
  });
  const invalid = employeeRows.some(row => {
    const counts = drafts[keyFor(row)];
    return counts && (statuses.some(status => !Number.isInteger(Number(counts[status])) ||
      Number(counts[status]) < row.counts[status]) || daysAdded(row, counts) > row.remaining);
  });
  const previewGroups = useMemo(() => {
    const groups = new Map();
    for (const row of preview?.additions || []) {
      const key = keyFor(row);
      if (!groups.has(key)) groups.set(key, { ...row, dates: {} });
      const group = groups.get(key);
      (group.dates[row.status] ||= []).push(Number(row.date.slice(-2)));
    }
    return [...groups.values()];
  }, [preview]);

  const setCount = (row, status, value) => {
    const key = keyFor(row);
    setDrafts(previous => ({ ...previous, [key]: { ...(previous[key] || row.counts), [status]: value } }));
    setError('');
  };

  const review = async () => {
    setBusy(true);
    setError('');
    try {
      setPreview(await previewMonthlyMarking(month, entries));
    } catch (error) {
      setError(errorText(error, 'Could not prepare monthly attendance.'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const password = requestActionPassword('save monthly attendance');
    if (password === null) return;
    setBusy(true);
    setError('');
    try {
      const result = await saveMonthlyMarking(month, entries, preview.token, password);
      toast.success(`Added ${result.added} attendance entries.`);
      setPreview(null);
      setDrafts({});
      setReload(value => value + 1);
    } catch (error) {
      setPreview(null);
      setError(errorText(error, 'Could not save monthly attendance.'));
    } finally {
      setBusy(false);
    }
  };

  const moveMonth = event => {
    if (entries.length && !window.confirm('Switch months and discard the unsaved attendance counts?')) return;
    setSelectedId(null);
    setMonth(event.target.value);
  };

  return (
    <section className="space-y-3" aria-label="Monthly attendance marking">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded border border-slate-200 bg-slate-50 p-3">
        <label className="text-xs font-semibold text-slate-700">
          Attendance month
          <input type="month" value={month} onChange={moveMonth} disabled={busy || Boolean(preview)}
            className="ml-2 rounded border border-slate-300 bg-white px-2 py-1.5" />
        </label>
        <div className="flex gap-2">
          <button type="button" className={secondary} onClick={() => {
            if (!entries.length || window.confirm('Reload and discard the unsaved attendance counts?')) setReload(value => value + 1);
          }} disabled={busy || loading || Boolean(preview) || !month}>Refresh</button>
        </div>
      </div>
      <p className="text-xs text-slate-600">
        Select an employee to enter attendance or manage remarks.
        {roster && <> <strong>{roster.days}-day monthly basis</strong>.</>}
      </p>
      {error && !selected && <p role="alert" className="rounded bg-red-50 p-2 text-xs text-red-800">{error}</p>}
      {loading && <p role="status" className="p-4 text-xs text-slate-600">Loading attendance…</p>}
      {!loading && roster && (
        <div className="overflow-x-auto rounded border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs text-slate-700">
              <tr><th className="px-3 py-2">Employee</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Shifts</th><th className="px-3 py-2">Attendance</th></tr>
            </thead>
            <tbody>
              {employeeList.map(row => (
                <tr key={row.employeeId} className="border-t border-slate-200 even:bg-slate-50">
                  <th scope="row" className="px-3 py-2">
                    <button className="font-semibold text-blue-700 hover:underline" onClick={() => setSelectedId(row.employeeId)}>{row.name}</button>
                  </th>
                  <td className="px-3 py-2">{row.employeeType}</td>
                  <td className="px-3 py-2">{row.twoShifts ? '2' : '1'}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{row.salaryLocked ? 'Salary slip exists' : row.recordedDays ? 'Attendance recorded' : 'Unmarked'}</td>
                </tr>
              ))}
              {!employeeList.length && <tr><td colSpan={4} className="p-4 text-slate-600">No active employees.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal={!preview} aria-labelledby="attendance-profile-title"
            className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-4">
              <div>
                <h2 id="attendance-profile-title" className="font-bold text-slate-900">{selected.name}</h2>
                <p className="mt-1 text-xs text-slate-600">{selected.employeeType} · {month} · {roster.days}-day basis</p>
              </div>
              <button type="button" className={secondary} onClick={closeProfile} disabled={busy || remarkBusy || Boolean(preview)}>Close profile</button>
            </div>
            <div className="space-y-4 overflow-auto p-4">
              {employee && (
                <dl className="grid grid-cols-2 gap-3 rounded bg-slate-50 p-3 text-xs sm:grid-cols-3">
                  {Object.entries({
                    Status: employee.active ? 'Active' : 'Inactive',
                    Phone: employee.phone,
                    Role: employee.role || employee.employeeType,
                    'MGR / Route': employee.mgr,
                    Address: employee.address,
                    Joined: employee.joiningDate && new Date(employee.joiningDate).toLocaleDateString('en-IN'),
                    'Monthly salary': employee.salaryType === 'monthly' && formatMoney(employee.monthlySalary),
                    'Rate per day': formatMoney(employee.dailyRate),
                    'Commission per unit': employee.employeeType === 'Driver' && formatMoney(employee.commissionPerUnit),
                    'Sunday schedule': employee.employeeType === 'Loader' && (employee.sundayWorking === false ? 'Off' : 'Working')
                  }).filter(([, value]) => value !== false && value != null && value !== '').map(([label, value]) => (
                    <div key={label}><dt className="text-slate-500">{label}</dt><dd className="font-semibold text-slate-800">{value}</dd></div>
                  ))}
                </dl>
              )}
              {selected.salaryLocked && <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">A saved salary slip protects this month’s attendance counts. You can still add or delete remarks.</p>}
              {error && <p role="alert" className="rounded bg-red-50 p-2 text-xs text-red-800">{error}</p>}
              {invalid && <p role="alert" className="text-xs text-red-700">Keep the recorded counts and use only the available days shown for each shift.</p>}
              {employeeRows.map(row => {
                const counts = drafts[keyFor(row)] || row.counts;
                const left = row.remaining - daysAdded(row, counts);
                const locked = row.salaryLocked || !row.remaining || busy || Boolean(preview);
                return (
                  <fieldset key={row.shift} className="rounded border border-slate-200 p-3">
                    <legend className="px-1 text-sm font-semibold">{row.shift}</legend>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {statuses.map(status => {
                        const label = `${row.name} ${row.shift} ${status}`;
                        return (
                          <label key={status} className="text-xs font-semibold text-slate-700">
                            {status}
                            <input type="number" aria-label={label} value={counts[status]} min={row.counts[status]} max={roster.days}
                              step={1} disabled={locked} onChange={event => setCount(row, status, event.target.value)}
                              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 disabled:bg-slate-100" />
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-slate-600">Recorded days {row.recordedDays} · Leave {row.leave} · {left < 0 ? `${-left} too many` : `${left} available`}</p>
                  </fieldset>
                );
              })}
              <section aria-label="Attendance remarks" className="border-t border-slate-200 pt-3">
                <h3 className="text-sm font-bold">Attendance remarks</h3>
                {profileError && <p role="alert" className="mt-2 text-xs text-red-700">{profileError}</p>}
                {!profile && !profileError && <p role="status" className="mt-2 text-xs text-slate-600">Loading profile…</p>}
                {profile && (
                  <>
                    <form className="mt-2 flex flex-col items-start gap-2" onSubmit={saveRemark}>
                      <textarea aria-label="New attendance remark" placeholder="Write a remark for this employee and month"
                        value={remark} onChange={event => setRemark(event.target.value)} maxLength={1000} rows={2}
                        className="w-full rounded border border-slate-300 p-2 text-sm" />
                      <button type="submit" className={secondary} disabled={remarkBusy || !remark.trim()}>Add remark</button>
                    </form>
                    <ul className="mt-2 divide-y divide-slate-200">
                      {profile.remarks.map(note => (
                        <li key={note._id} className="flex justify-between gap-3 py-2 text-sm">
                          <div className="min-w-0 whitespace-pre-wrap break-words">
                            {note.text}
                            <div className="text-xs text-slate-500">{new Date(note.createdAt).toLocaleDateString('en-IN')}</div>
                          </div>
                          <button type="button" className="self-start text-xs font-semibold text-red-700 hover:underline"
                            onClick={() => removeRemark(note._id)} disabled={remarkBusy}>Delete remark</button>
                        </li>
                      ))}
                    </ul>
                    {!profile.remarks.length && <p className="mt-2 text-xs text-slate-500">No remarks for this month.</p>}
                  </>
                )}
              </section>
              {profile?.attendance?.length > 0 && (
                <details className="border-t border-slate-200 pt-3 text-xs">
                  <summary className="cursor-pointer font-semibold">Recorded attendance and daily remarks</summary>
                  <table className="mt-2 w-full text-left">
                    <thead><tr><th className="p-1">Date</th><th>Shift</th><th>Status</th><th>Remark</th></tr></thead>
                    <tbody>{profile.attendance.map(record => (
                      <tr key={record._id} className="border-t border-slate-200">
                        <td className="p-1">{record.date.slice(0, 10)}</td><td>{record.shift}</td><td>{record.status}</td><td>{record.remarks || '—'}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </details>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
              <button type="button" className={primary} onClick={review}
                disabled={busy || remarkBusy || loading || !entries.length || invalid || Boolean(preview)}>{busy && !preview ? 'Preparing…' : 'Review dates'}</button>
            </div>
          </div>
        </div>
      )}
      {preview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="monthly-preview-title"
            className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-lg bg-white shadow-xl">
            <div className="border-b border-slate-200 p-4">
              <h2 id="monthly-preview-title" className="text-sm font-bold">Review new attendance dates</h2>
              <p className="mt-1 text-xs text-slate-600">
                {preview.additions.length} new entries for {month}. Dates are assigned from unmarked days.
                Check both shifts before saving because payroll combines them by date.
              </p>
            </div>
            <div className="overflow-auto p-4">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100">
                  <tr><th className="p-2">Employee / Shift</th>{statuses.map(status => <th className="p-2" key={status}>{status}</th>)}</tr>
                </thead>
                <tbody>
                  {previewGroups.map(group => (
                    <tr key={keyFor(group)} className="border-b border-slate-200">
                      <th scope="row" className="p-2">{group.name} · {group.shift}</th>
                      {statuses.map(status => <td className="p-2" key={status}>{group.dates[status]?.join(', ') || '—'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
              <button className={secondary} disabled={busy} onClick={() => setPreview(null)}>Back to counts</button>
              <button className={primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save monthly attendance'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
