// Supabase do Guia Cash, onde os leads são gravados (tabela leads_simuladores, criada por _dev/leads.sql).
// A chave anon é pública por natureza: quem protege os dados é a RLS, que só permite inserir.
// NUNCA coloque aqui a service_role. URL vazia = modo de teste (nada é enviado).
export const SUPABASE_URL = 'https://wtnqinxukkilcndeyjkl.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind0bnFpbnh1a2tpbGNuZGV5amtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcwMzI4MzEsImV4cCI6MjA5MjYwODgzMX0.pDAxhpvwy0hqEnV2yD1-KUDfrAQ4DAsehUUhP6iAewc';
