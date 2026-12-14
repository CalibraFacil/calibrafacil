'use client'

import {
  Dispatch,
  ReactNode,
  SetStateAction,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { useLocation } from '@tanstack/react-router'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'

import { searchShortcut } from '@/app/shell/shortcuts'
type CommandAction = {
  id: string
  label: string
  icon?: ReactNode
  onSelect: () => void
  keywords?: Array<string>
}

export type ContextActionsConfig = {
  routePattern: RegExp
  actions: Array<CommandAction>
}

type CommandPaletteContextType = {
  open: boolean
  setOpen: (open: boolean) => void
  searchValue: string
  setSearchValue: Dispatch<SetStateAction<string>>
  contextActions: Array<CommandAction>
  registerContextActions: (config: ContextActionsConfig) => () => void
  pages: Array<string>
  setPages: Dispatch<SetStateAction<Array<string>>>
  activePage: string
  shortcutsOpen: boolean
  setShortcutsOpen: (open: boolean) => void
}

const CommandPaletteContext = createContext<CommandPaletteContextType | null>(
  null,
)

export function useOptionalCommandPalette() {
  return useContext(CommandPaletteContext)
}

export function useCommandPalette() {
  const context = useContext(CommandPaletteContext)
  if (!context) {
    throw new Error(
      'useCommandPalette must be used within a CommandPaletteProvider',
    )
  }
  return context
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpenState] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const [pages, setPages] = useState<Array<string>>(['root'])
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [contextActionsRegistry, setContextActionsRegistry] = useState<
    Array<ContextActionsConfig>
  >([])
  const location = useLocation()
  const activePage = pages[pages.length - 1] ?? 'root'

  const pathname = location.pathname
  const contextActions = useMemo(() => {
    for (const config of contextActionsRegistry) {
      if (config.routePattern.test(pathname)) {
        return config.actions
      }
    }
    return []
  }, [pathname, contextActionsRegistry])

  const registerContextActions = useCallback((config: ContextActionsConfig) => {
    setContextActionsRegistry((prev) => [...prev, config])
    return () => {
      setContextActionsRegistry((prev) => prev.filter((c) => c !== config))
    }
  }, [])

  const setOpen = useCallback<Dispatch<SetStateAction<boolean>>>((value) => {
    setOpenState((prev) => {
      const next = typeof value === 'function' ? value(prev) : value
      if (!next) {
        setPages(['root'])
        setSearchValue('')
      }
      return next
    })
  }, [])

  const searchShortcuts = [
    searchShortcut(() => {
      if (isOtherModalOpen()) return false
      setOpen((previous) => !previous)
    }),
  ]

  const contextValue = useMemo(
    () => ({
      open,
      setOpen,
      searchValue,
      setSearchValue,
      contextActions,
      registerContextActions,
      pages,
      setPages,
      activePage,
      shortcutsOpen,
      setShortcutsOpen,
    }),
    [
      shortcutsOpen,
      open,
      setOpen,
      searchValue,
      setSearchValue,
      contextActions,
      registerContextActions,
      pages,
      setPages,
      activePage,
    ],
  )

  return (
    <CommandPaletteContext.Provider value={contextValue}>
      <KeyboardShortcuts shortcuts={searchShortcuts} />
      {children}
    </CommandPaletteContext.Provider>
  )
}

function isOtherModalOpen(): boolean {
  return (
    document.querySelector(
      '[data-slot="dialog-popup"],[data-slot="alert-dialog-popup"],[data-slot="sheet-popup"],[data-slot="menu-popup"],[data-slot="select-popup"],[data-slot="combobox-popup"]',
    ) !== null
  )
}
