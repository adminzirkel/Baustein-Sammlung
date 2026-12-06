// Einstieg der Supabase Edge Function (Deno). Die Logik steht in handler.ts.
import { createHandler } from './handler.ts';

Deno.serve(createHandler(Deno.env));
