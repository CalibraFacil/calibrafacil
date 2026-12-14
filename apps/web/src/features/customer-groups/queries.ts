import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'

import type { PortalManageableMemberRole } from '@calibra-facil/auth/access'
import { calibraApi } from '@/utils/api'
import { operation } from '@calibra-facil/client-runtime'
import { useAvailability } from '@/runtime/use-operation-availability'
import { ensureRouteQueries } from '@/lib/route-data'
import type {
  CreateCustomerGroupInput,
  CustomerGroupDetailData,
  CustomerGroupsListData,
} from '@calibra-facil/client-runtime'
import { customerGroupKeys } from '@/features/customer-groups/keys'
import { customerKeys } from '@/features/customers/keys'

function customerGroupsListQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: customerGroupKeys.list(organizationId),
    queryFn: (): Promise<CustomerGroupsListData> =>
      calibraApi.customerGroups.list(),
  })
}

const CUSTOMER_GROUPS_OPERATIONS = [
  operation('customerGroups', 'list'),
] as const

export function useCustomerGroupsList(
  activeOrganizationId: string | null,
  enabled = true,
) {
  const available = useAvailability(CUSTOMER_GROUPS_OPERATIONS)
  const query = useQuery({
    ...customerGroupsListQueryOptions(activeOrganizationId ?? 'no-org'),
    enabled: Boolean(activeOrganizationId) && enabled && available,
  })

  return { query, available }
}

function customerGroupDetailQueryOptions(groupId: string) {
  return queryOptions({
    queryKey: customerGroupKeys.detail(groupId),
    queryFn: (): Promise<CustomerGroupDetailData> =>
      calibraApi.customerGroups.get({ params: { id: groupId } }),
  })
}

export async function loadCustomerGroupDetailData(
  queryClient: QueryClient,
  groupId: string,
) {
  await ensureRouteQueries(queryClient, [
    customerGroupDetailQueryOptions(groupId),
  ])
}

export function useCustomerGroupDetailData(groupId: string) {
  return useQuery(customerGroupDetailQueryOptions(groupId))
}

function customerGroupMembersQueryOptions(groupId: string) {
  return queryOptions({
    queryKey: customerGroupKeys.members(groupId),
    queryFn: () =>
      calibraApi.customerGroups.listMembers({ params: { id: groupId } }),
  })
}

function customerGroupInvitationsQueryOptions(groupId: string) {
  return queryOptions({
    queryKey: customerGroupKeys.invitations(groupId),
    queryFn: () =>
      calibraApi.customerGroups.listInvitations({ params: { id: groupId } }),
  })
}

export async function loadCustomerGroupGestorData(
  queryClient: QueryClient,
  groupId: string,
) {
  await ensureRouteQueries(queryClient, [
    customerGroupDetailQueryOptions(groupId),
    customerGroupMembersQueryOptions(groupId),
    customerGroupInvitationsQueryOptions(groupId),
  ])
}

export function useCustomerGroupMembersData(groupId: string) {
  return useQuery(customerGroupMembersQueryOptions(groupId))
}

export function useCustomerGroupInvitationsData(groupId: string) {
  return useQuery(customerGroupInvitationsQueryOptions(groupId))
}

export function useCreateCustomerGroupMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateCustomerGroupInput) =>
      calibraApi.customerGroups.create({ body: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerGroupKeys.all })
    },
  })
}

function invalidateGroupAndCustomerCaches(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: customerGroupKeys.details })
  void queryClient.invalidateQueries({ queryKey: customerGroupKeys.all })
  void queryClient.invalidateQueries({ queryKey: customerKeys.details })
  void queryClient.invalidateQueries({ queryKey: customerKeys.all })
}

export function useAssignBranchMutation(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (customerId: number) =>
      calibraApi.customerGroups.addBranch({
        params: { id: groupId },
        body: { customerId },
      }),
    onSuccess: () => invalidateGroupAndCustomerCaches(queryClient),
  })
}

export function useRemoveBranchMutation(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (customerId: number) =>
      calibraApi.customerGroups.removeBranch({
        params: { id: groupId, customerId },
      }),
    onSuccess: () => invalidateGroupAndCustomerCaches(queryClient),
  })
}

export function useInviteGroupManagerMutation(
  groupId: string,
  role: PortalManageableMemberRole,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (email: string) =>
      calibraApi.customerGroups.createInvitation({
        params: { id: groupId },
        body: { email, role },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: customerGroupKeys.invitations(groupId),
      })
    },
  })
}

export function useResendGroupInvitationMutation(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) =>
      calibraApi.customerGroups.resendInvitation({
        params: { id: groupId, invId: invitationId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: customerGroupKeys.invitations(groupId),
      })
    },
  })
}

export function useCancelGroupInvitationMutation(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) =>
      calibraApi.customerGroups.cancelInvitation({
        params: { id: groupId, invId: invitationId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: customerGroupKeys.invitations(groupId),
      })
    },
  })
}

export function useRemoveGroupMemberMutation(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memberId: string) =>
      calibraApi.customerGroups.removeMember({
        params: { id: groupId, memberId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: customerGroupKeys.members(groupId),
      })
    },
  })
}

export function loadCustomerGroupRef(id: string) {
  return calibraApi.customerGroups.get({ params: { id } })
}
