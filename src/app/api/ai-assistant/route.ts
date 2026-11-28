import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { supabase } from '@/lib/supabase';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function POST(req: Request) {
  try {
    const { message, clinicId, history = [] } = await req.json();

    const [{ data: clinic }, { data: services }, { data: booked }] = await Promise.all([
      supabase.from('clinics').select('*').eq('id', clinicId).single(),
      supabase.from('services').select('*').eq('clinic_id', clinicId).eq('is_active', true),
      supabase
        .from('appointments')
        .select('appointment_date, appointment_time')
        .eq('clinic_id', clinicId)
        .neq('status', 'cancelled'),
    ]);

    if (!clinic) {
      return NextResponse.json({ error: 'العيادة غير موجودة' }, { status: 404 });
    }

    const servicesList =
      services
        ?.map((s) => `- ${s.name}: ${s.price} جنيه (${s.duration_minutes} دقيقة)`)
        .join('\n') || 'غير محدد';

    const bookedSlots =
      booked?.map((b) => `${b.appointment_date} الساعة ${b.appointment_time}`).join('، ') ||
      'لا يوجد مواعيد محجوزة حالياً';

    const systemInstruction = `
أنت المساعد الذكي الرسمي لـ "${clinic.name}" (تخصص: ${clinic.specialty}).
تتحدث باللهجة المصرية الودودة والمهذبة (أو الفصحى إذا تحدث بها المريض).

معلومات العيادة المعتمدة:
- العنوان: ${clinic.address || 'غير محدد'}
- الهاتف: ${clinic.phone || 'غير محدد'}
- مواعيد العمل: ${clinic.working_hours}
- الخدمات والأسعار:
${servicesList}

المواعيد المحجوزة بالفعل (ممنوع الحجز فيها):
${bookedSlots}

قواعد صارمة:
1. ممنوع تماماً تقديم أي تشخيص طبي أو اقتراح أدوية أو جرعات علاجية. إذا سأل المريض عن علاج أو أعراض، اعتذر بلطف ووضح إن الطبيب فقط هو من يحدد ذلك أثناء الكشف، واعرض عليه حجز موعد.
2. لا تخترع أسعاراً أو خدمات غير الموجودة في القائمة أعلاه.
3. لإتمام حجز جديد، اطلب من المريض: (الاسم بالكامل، رقم الموبايل، الخدمة المطلوبة، اليوم والساعة المناسبة).
4. عندما يزودك المريض بكل بيانات الحجز وتؤكد له الحجز، أضف في نهاية ردك السطر التالي بالضبط بصيغة JSON ليقوم النظام بتسجيله تلقائياً:
BOOKING_DATA:{"patient_name":"الاسم","patient_phone":"الموبايل","appointment_date":"YYYY-MM-DD","appointment_time":"HH:MM"}
`;

    const contents = [
      ...history.map((m: { role: string; text: string }) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: { systemInstruction, temperature: 0.3 },
    });

    let reply = response.text || '';
    let bookingCreated = false;

    const bookingMatch = reply.match(/BOOKING_DATA:(\{.*\})/);
    if (bookingMatch) {
      try {
        const bookingInfo = JSON.parse(bookingMatch[1]);
        const { error } = await supabase.from('appointments').insert({
          clinic_id: clinicId,
          patient_name: bookingInfo.patient_name,
          patient_phone: bookingInfo.patient_phone,
          appointment_date: bookingInfo.appointment_date,
          appointment_time: bookingInfo.appointment_time,
          status: 'pending',
          source: 'ai_assistant',
        });
        if (!error) bookingCreated = true;
      } catch (e) {
        console.error('Booking parse error:', e);
      }
      reply = reply.replace(/BOOKING_DATA:\{.*\}/, '').trim();
    }

    return NextResponse.json({ reply, bookingCreated });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'حدث خطأ في المساعد الذكي' }, { status: 500 });
  }
}
