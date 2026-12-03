'use server';

import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { checkRateLimit } from '@/lib/rateLimit';
import { logSecurityEvent } from '@/lib/security';

// Anti brute force (audit 01/12/2026) : 5 tentatives par IP sur 15 minutes glissantes,
// en plus des limites intégrées de Supabase Auth. Chaque dépassement est journalisé.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_TRIES = 5;

export async function signIn(formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() ?? h.get('x-real-ip') ?? 'unknown';
  let allowed = true;
  try {
    allowed = (await checkRateLimit(`login:${ip}`, LOGIN_WINDOW_MS, LOGIN_MAX_TRIES)).allowed;
  } catch { /* Redis indisponible : on laisse passer, Supabase garde ses propres limites */ }
  if (!allowed) {
    await logSecurityEvent({
      ip, userAgent: (h.get('user-agent') ?? '').slice(0, 300), endpoint: '/login', method: 'POST',
      threatLevel: 'high', threatType: 'Brute Force Login', actionTaken: 'Connexion refusée (5 essais / 15 min dépassés)',
      blocked: true, details: { email: email?.slice(0, 100) },
    });
    redirect('/login?error=rate');
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect('/login?error=1');
  }

  redirect('/dashboard');
}
