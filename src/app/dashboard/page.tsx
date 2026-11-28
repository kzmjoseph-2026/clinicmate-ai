'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Calendar,
  Plus,
  CheckCircle2,
  XCircle,
  LogOut,
  Stethoscope,
  DollarSign,
  Bot,
} from 'lucide-react';

interface Appointment {
  id: string;
  patient_name: string;
  patient_phone: string;
  appointment_date: string;
  appointment_time: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  source: 'reception' | 'ai_assistant' | 'web_link';
}

interface Service {
  id: string;
  name: string;
  price: number;
  duration_minutes: number;
  is_active: boolean;
}

export default function DashboardPage() {
  const router = useRouter();
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [clinicName, setClinicName] = useState<string>('العيادة');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [appointmentTime, setAppointmentTime] = useState('18:00');
  const [savingBooking, setSavingBooking] = useState(false);

  const [serviceName, setServiceName] = useState('');
  const [servicePrice, setServicePrice] = useState('');

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push('/');
      return;
    }

    const { data: profile } = await supabase
      .from('staff_profiles')
      .select('clinic_id')
      .eq('id', user.id)
      .single();

    if (!profile?.clinic_id) {
      setLoading(false);
      return;
    }

    setClinicId(profile.clinic_id);

    const [{ data: clinic }, { data: appts }, { data: srvs }] = await Promise.all([
      supabase.from('clinics').select('name').eq('id', profile.clinic_id).single(),
      supabase
        .from('appointments')
        .select('*')
        .eq('clinic_id', profile.clinic_id)
        .order('appointment_date', { ascending: true })
        .order('appointment_time', { ascending: true }),
      supabase
        .from('services')
        .select('*')
        .eq('clinic_id', profile.clinic_id)
        .order('created_at', { ascending: false }),
    ]);

    if (clinic) setClinicName(clinic.name);
    if (appts) setAppointments(appts);
    if (srvs) setServices(srvs);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleAddAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId || !patientName.trim() || !patientPhone.trim()) return;
    setSavingBooking(true);

    const { error } = await supabase.from('appointments').insert({
      clinic_id: clinicId,
      patient_name: patientName.trim(),
      patient_phone: patientPhone.trim(),
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      status: 'confirmed',
      source: 'reception',
    });

    if (!error) {
      setPatientName('');
      setPatientPhone('');
      await loadDashboardData();
    }
    setSavingBooking(false);
  };

  const handleStatusChange = async (id: string, status: Appointment['status']) => {
    await supabase.from('appointments').update({ status }).eq('id', id);
    await loadDashboardData();
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId || !serviceName.trim() || !servicePrice) return;

    await supabase.from('services').insert({
      clinic_id: clinicId,
      name: serviceName.trim(),
      price: Number(servicePrice),
      duration_minutes: 20,
      is_active: true,
    });

    setServiceName('');
    setServicePrice('');
    await loadDashboardData();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-600 text-sm">
        جاري تحميل بيانات العيادة...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900">{clinicName}</h1>
            <p className="text-xs text-slate-500">ClinicMate AI — لوحة إدارة العيادة</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-sm text-slate-600 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج</span>
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 mb-1">إجمالي المواعيد المسجلة</div>
            <div className="text-2xl font-bold text-slate-900">{appointments.length}</div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 mb-1">حجوزات المساعد الذكي AI</div>
            <div className="text-2xl font-bold text-teal-600">
              {appointments.filter((a) => a.source === 'ai_assistant').length}
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 mb-1">الخدمات النشطة</div>
            <div className="text-2xl font-bold text-slate-900">{services.length}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Calendar className="w-5 h-5 text-teal-600" />
              <h2>جدول المواعيد والحجوزات</h2>
            </div>

            <form
              onSubmit={handleAddAppointment}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
            >
              <input
                type="text"
                required
                placeholder="اسم المريض"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="text"
                required
                placeholder="رقم الموبايل"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="date"
                required
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="time"
                required
                value={appointmentTime}
                onChange={(e) => setAppointmentTime(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                disabled={savingBooking}
                className="bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-lg px-3 py-2 flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة</span>
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="border-b border-slate-200 text-slate-500 text-xs">
                  <tr>
                    <th className="py-2.5">المريض</th>
                    <th className="py-2.5">الموعد</th>
                    <th className="py-2.5">المصدر</th>
                    <th className="py-2.5">الحالة</th>
                    <th className="py-2.5">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appointments.map((appt) => (
                    <tr key={appt.id}>
                      <td className="py-3">
                        <div className="font-medium text-slate-900">{appt.patient_name}</div>
                        <div className="text-xs text-slate-500">{appt.patient_phone}</div>
                      </td>
                      <td className="py-3 text-slate-700">
                        {appt.appointment_date} — {appt.appointment_time}
                      </td>
                      <td className="py-3">
                        {appt.source === 'ai_assistant' ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-teal-50 text-teal-700 px-2 py-1 rounded-full">
                            <Bot className="w-3 h-3" /> AI
                          </span>
                        ) : (
                          <span className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded-full">
                            استقبال
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        <span
                          className={`text-xs px-2 py-1 rounded-full font-medium ${
                            appt.status === 'confirmed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : appt.status === 'cancelled'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {appt.status}
                        </span>
                      </td>
                      <td className="py-3 flex items-center gap-2">
                        <button
                          onClick={() => handleStatusChange(appt.id, 'confirmed')}
                          title="تأكيد"
                          className="text-emerald-600 hover:bg-emerald-50 p-1 rounded"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleStatusChange(appt.id, 'cancelled')}
                          title="إلغاء"
                          className="text-red-600 hover:bg-red-50 p-1 rounded"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {appointments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        لا توجد مواعيد مسجلة بعد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <DollarSign className="w-5 h-5 text-teal-600" />
              <h2>الخدمات والأسعار</h2>
            </div>

            <form onSubmit={handleAddService} className="space-y-2">
              <input
                type="text"
                required
                placeholder="اسم الخدمة (مثال: كشف متابعة)"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  placeholder="السعر (جنيه)"
                  value={servicePrice}
                  onChange={(e) => setServicePrice(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <button
                  type="submit"
                  className="bg-slate-900 hover:bg-slate-800 text-white text-sm px-4 py-2 rounded-lg shrink-0"
                >
                  حفظ
                </button>
              </div>
            </form>

            <ul className="divide-y divide-slate-100">
              {services.map((srv) => (
                <li key={srv.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="text-slate-800 font-medium">{srv.name}</span>
                  <span className="text-teal-700 font-bold">{srv.price} ج.م</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
