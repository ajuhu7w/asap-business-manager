import { createClient } from '@supabase/supabase-js'

// The anon key is safe to ship in the browser: Row Level Security in the database decides what each user may see.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://xprsldwyiangpoeuptdn.supabase.co'
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwcnNsZHd5aWFuZ3BvZXVwdGRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNTIzNTgsImV4cCI6MjExMTkyODM1OH0.HugnEaUXMJ0BVO1C6xsSffBtn_seZmpXg_mk1y-lXpA'

export const DEMO = import.meta.env.VITE_DEMO === '1'
export const supabase = createClient(url, anonKey)
