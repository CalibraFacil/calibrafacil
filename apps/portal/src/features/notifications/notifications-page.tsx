import { Notification01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import { NotificationItem } from "./notification-item";
import {
  useMarkAllNotificationsRead,
  useNotificationFeed,
  useUnreadNotificationCount,
} from "./queries";

/**
 * Full-page view of the general notification center — the bell popover's
 * "Ver todas" target. Same feed, roomier layout, cursor-paginated.
 */
export function NotificationsPage() {
  const feed = useNotificationFeed(true);
  const countQuery = useUnreadNotificationCount();
  const markAll = useMarkAllNotificationsRead();
  const unreadCount = countQuery.data ?? 0;
  const items = feed.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <PortalPage size="narrow">
      <PageHeader
        title="Notificações"
        media={<RecordIconTile icon={Notification01Icon} />}
        meta={
          countQuery.data !== undefined
            ? [
                unreadCount > 0
                  ? {
                      id: "unread",
                      tone: "info",
                      label:
                        unreadCount === 1
                          ? "1 não lida"
                          : `${unreadCount} não lidas`,
                    }
                  : { id: "unread", label: "Tudo lido" },
                { id: "window", label: "últimos 90 dias" },
              ]
            : undefined
        }
        description={
          countQuery.data === undefined
            ? "Certificados liberados, solicitações, visitas e avisos de qualidade dos últimos 90 dias."
            : undefined
        }
        actions={
          unreadCount > 0
            ? [
                {
                  label: "Marcar todas como lidas",
                  icon: Tick02Icon,
                  onClick: () => markAll.mutate(),
                  disabled: markAll.isPending,
                },
              ]
            : undefined
        }
      />

      {feed.isError && feed.data ? (
        <RefetchErrorAlert
          onRetry={() => void feed.refetch()}
          retrying={feed.isFetching}
        />
      ) : null}

      {feed.isLoading ? (
        <Panel aria-busy="true" className="flex flex-col gap-4 p-5">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="flex items-start gap-3">
              <Skeleton className="size-8 rounded-lg" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </Panel>
      ) : feed.isError && !feed.data ? (
        <QueryErrorAlert
          title="Não foi possível carregar as notificações"
          onRetry={() => void feed.refetch()}
          retrying={feed.isFetching}
        />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={Notification01Icon}
            title="Nenhuma notificação"
            description="Quando o laboratório liberar um certificado, responder uma solicitação ou marcar uma visita, você é avisado aqui."
          />
        </div>
      ) : (
        <Panel className="overflow-hidden p-0">
          <div className="divide-y">
            {items.map((item) => (
              <NotificationItem key={item.id} notification={item} />
            ))}
          </div>
          {feed.hasNextPage ? (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground"
                loading={feed.isFetchingNextPage}
                onClick={() => void feed.fetchNextPage()}
              >
                Carregar mais
              </Button>
            </div>
          ) : null}
        </Panel>
      )}
    </PortalPage>
  );
}
