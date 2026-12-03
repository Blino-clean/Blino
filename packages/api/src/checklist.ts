import { supabase } from './supabase';
import type { ChecklistItem, ChecklistTemplate, ServiceType } from '@blino/types';

export async function getChecklistTemplate(serviceType: ServiceType): Promise<ChecklistTemplate | null> {
  const { data, error } = await supabase
    .from('checklist_templates')
    .select('*')
    .eq('service_type', serviceType)
    .single();
  if (error) return null;
  return data as ChecklistTemplate;
}

export async function saveChecklist(bookingId: string, cleanerProfileId: string, items: ChecklistItem[]) {
  const { error } = await supabase
    .from('booking_checklists')
    .upsert({
      booking_id: bookingId,
      cleaner_id: cleanerProfileId,
      items,
      completed_at: new Date().toISOString(),
    });
  if (error) throw error;
}

export async function submitSurvey(params: {
  bookingId: string;
  cleanerProfileId: string;
  conditionOnArrival: number;
  durationActual: number;
  clientPresent: boolean;
  issuesFound?: string;
  extraWorkDone?: string;
  notes?: string;
}) {
  const { error: surveyError } = await supabase.from('post_job_surveys').insert({
    booking_id: params.bookingId,
    cleaner_id: params.cleanerProfileId,
    condition_on_arrival: params.conditionOnArrival,
    duration_actual: params.durationActual,
    client_present: params.clientPresent,
    issues_found: params.issuesFound,
    extra_work_done: params.extraWorkDone,
    notes: params.notes,
  });
  if (surveyError) throw surveyError;

  const { error: statusError } = await supabase
    .from('bookings')
    .update({ status: 'completed', actual_hours: params.durationActual })
    .eq('id', params.bookingId);
  if (statusError) throw statusError;
}
