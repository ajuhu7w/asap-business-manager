/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** set to "1" to run with sample data and no login */
  readonly VITE_DEMO?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }
