-- Llamadas de WhatsApp: se guarda quién llamó y cuándo, nunca el contenido. Aditiva; no toca filas existentes.
alter table public.oken_acq_events drop constraint if exists oken_acq_events_event_kind_check;
alter table public.oken_acq_events add constraint oken_acq_events_event_kind_check check(event_kind in ('first_contact','ad_referral','call'));
-- Reversión sin perder datos: desplegar la función Edge anterior; la regla ampliada puede quedarse.
