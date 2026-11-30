import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import {
  MaterialClient,
  type MaterialAuthLike,
  type MaterialClientLike,
  type MaterialRpcLike,
  type MaterialStorageLike,
  type MaterialTableLike,
} from './materialClient'

interface MaterialsContextValue {
  client: MaterialClientLike
}

const MaterialsContext = createContext<MaterialsContextValue | null>(null)

function defaultClient(): MaterialClient {
  // The real client satisfies these narrow surfaces, but checking it structurally exceeds
  // TypeScript's instantiation depth (TS2589), so it crosses the boundary untyped.
  const client: unknown = supabase
  const storage: unknown = supabase.storage
  return new MaterialClient(
    client as MaterialTableLike,
    storage as MaterialStorageLike,
    client as MaterialRpcLike,
    client as MaterialAuthLike,
  )
}

interface MaterialsProviderProps {
  children: ReactNode
  client?: MaterialClientLike
}

export function MaterialsProvider({ children, client }: MaterialsProviderProps) {
  const value = useMemo(() => ({ client: client ?? defaultClient() }), [client])
  return <MaterialsContext.Provider value={value}>{children}</MaterialsContext.Provider>
}

export function useMaterialsClient(): MaterialClientLike {
  const context = useContext(MaterialsContext)
  if (!context) {
    throw new Error('useMaterialsClient must be used within MaterialsProvider')
  }
  return context.client
}
