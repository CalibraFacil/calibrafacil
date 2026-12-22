import { useReducer, useRef, useState, type SetStateAction } from 'react'

import { pageHeaderFocusTarget } from '@/shared/page-header-focus'

export type JobDialogKind = 'approve' | 'reject' | 'cancel' | 'assign'

export type JobDialogState =
  | { kind: 'closed' }
  | {
      kind: 'approve'
      envJustification: string
      scopeViolationBlocked: boolean
      outsideScopeConfirmed: boolean
      doubtsConfirmed: boolean
    }
  | { kind: 'reject'; reason: string }
  | { kind: 'cancel'; reason: string }
  | { kind: 'assign'; technicianId: string }

export type JobDialogTextField =
  | 'envJustification'
  | 'rejectReason'
  | 'cancelReason'
  | 'technicianId'

export type JobDialogAction =
  | { type: 'open'; dialog: JobDialogKind }
  | { type: 'close' }
  | { type: 'set_text'; field: JobDialogTextField; value: string }
  | { type: 'scope_blocked'; blocked: boolean }
  | { type: 'scope_confirmed'; confirmed: boolean }
  | { type: 'doubts_confirmed'; confirmed: boolean }

export const CLOSED_JOB_DIALOG: JobDialogState = { kind: 'closed' }

function freshDialog(kind: JobDialogKind): JobDialogState {
  switch (kind) {
    case 'approve':
      return {
        kind,
        envJustification: '',
        scopeViolationBlocked: false,
        outsideScopeConfirmed: false,
        doubtsConfirmed: false,
      }
    case 'reject':
      return { kind, reason: '' }
    case 'cancel':
      return { kind, reason: '' }
    case 'assign':
      return { kind, technicianId: '' }
  }
}

export function jobDialogReducer(
  state: JobDialogState,
  action: JobDialogAction,
): JobDialogState {
  switch (action.type) {
    case 'open':
      return state.kind === action.dialog ? state : freshDialog(action.dialog)
    case 'close':
      return CLOSED_JOB_DIALOG
    case 'scope_blocked':
      return state.kind === 'approve'
        ? {
            ...state,
            scopeViolationBlocked: action.blocked,
            outsideScopeConfirmed: action.blocked
              ? state.outsideScopeConfirmed
              : false,
          }
        : state
    case 'scope_confirmed':
      return state.kind === 'approve'
        ? { ...state, outsideScopeConfirmed: action.confirmed }
        : state
    case 'doubts_confirmed':
      return state.kind === 'approve'
        ? { ...state, doubtsConfirmed: action.confirmed }
        : state
    case 'set_text': {
      const { field, value } = action
      if (state.kind === 'approve' && field === 'envJustification') {
        return { ...state, envJustification: value }
      }
      if (state.kind === 'reject' && field === 'rejectReason') {
        return { ...state, reason: value }
      }
      if (state.kind === 'cancel' && field === 'cancelReason') {
        return { ...state, reason: value }
      }
      if (state.kind === 'assign' && field === 'technicianId') {
        return { ...state, technicianId: value }
      }
      return state
    }
  }
}

function isUpdater<T extends string | boolean>(
  value: SetStateAction<T>,
): value is (previous: T) => T {
  return typeof value === 'function'
}

function resolve<T extends string | boolean>(
  value: SetStateAction<T>,
  current: T,
): T {
  return isUpdater(value) ? value(current) : value
}

export function useJobDialogs() {
  const [state, dispatch] = useReducer(jobDialogReducer, CLOSED_JOB_DIALOG)
  const [lastOpen, setLastOpen] = useState<JobDialogState>(state)
  if (state.kind !== 'closed' && state !== lastOpen) setLastOpen(state)
  const shown = state.kind === 'closed' ? lastOpen : state
  const returnTarget = useRef<Element | null>(null)
  const finalFocus = (): HTMLElement | true => {
    const target = returnTarget.current
    return target instanceof HTMLElement && target.isConnected
      ? target
      : pageHeaderFocusTarget()
  }

  const openSetter =
    (dialog: JobDialogKind) => (value: SetStateAction<boolean>) => {
      const open = resolve(value, state.kind === dialog)
      if (open && state.kind === 'closed') {
        returnTarget.current = document.activeElement
      }
      dispatch(open ? { type: 'open', dialog } : { type: 'close' })
    }
  const textSetter =
    (field: JobDialogTextField, current: string) =>
    (value: SetStateAction<string>) => {
      dispatch({ type: 'set_text', field, value: resolve(value, current) })
    }

  const envJustification =
    shown.kind === 'approve' ? shown.envJustification : ''
  const scopeViolationBlocked =
    shown.kind === 'approve' && shown.scopeViolationBlocked
  const outsideScopeConfirmed =
    shown.kind === 'approve' && shown.outsideScopeConfirmed
  const doubtsConfirmed = shown.kind === 'approve' && shown.doubtsConfirmed
  const rejectReason = shown.kind === 'reject' ? shown.reason : ''
  const cancelReason = shown.kind === 'cancel' ? shown.reason : ''
  const selectedTechnician = shown.kind === 'assign' ? shown.technicianId : ''

  return {
    state,
    dispatch,
    finalFocus,
    approveDialogOpen: state.kind === 'approve',
    setApproveDialogOpen: openSetter('approve'),
    rejectDialogOpen: state.kind === 'reject',
    setRejectDialogOpen: openSetter('reject'),
    cancelDialogOpen: state.kind === 'cancel',
    setCancelDialogOpen: openSetter('cancel'),
    assignDialogOpen: state.kind === 'assign',
    setAssignDialogOpen: openSetter('assign'),
    envJustification,
    setEnvJustification: textSetter('envJustification', envJustification),
    scopeViolationBlocked,
    setScopeViolationBlocked: (value: SetStateAction<boolean>) =>
      dispatch({
        type: 'scope_blocked',
        blocked: resolve(value, scopeViolationBlocked),
      }),
    outsideScopeConfirmed,
    setOutsideScopeConfirmed: (value: SetStateAction<boolean>) =>
      dispatch({
        type: 'scope_confirmed',
        confirmed: resolve(value, outsideScopeConfirmed),
      }),
    doubtsConfirmed,
    setDoubtsConfirmed: (value: SetStateAction<boolean>) =>
      dispatch({
        type: 'doubts_confirmed',
        confirmed: resolve(value, doubtsConfirmed),
      }),
    rejectReason,
    setRejectReason: textSetter('rejectReason', rejectReason),
    cancelReason,
    setCancelReason: textSetter('cancelReason', cancelReason),
    selectedTechnician,
    setSelectedTechnician: textSetter('technicianId', selectedTechnician),
  }
}
