import { t } from '@lingui/core/macro'
import { useState, type FormEvent } from 'react'
import { BookmarkPlusIcon, ChevronDownIcon, EllipsisIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { ListFilterTabs } from '@calibra-facil/ui/list-frame'
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import {
  Popover,
  PopoverClose,
  PopoverDescription,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'

import {
  PERSONAL_VIEW_NAME_MAX,
  type PersonalViewsControl,
} from './use-personal-views'

/** One saved view of a list: a status (or other URL filter) and its row count. */
export type SavedView<TValue extends string> = {
  value: TValue
  /** Plural, naming the rows ("Devolvidas"), the same word as the views panel. */
  label: string
  /** Rows in the view; unknown while it loads. */
  count?: number
}

/**
 * The saved views of a list as status tabs with counts (spec §1.2, §2.3),
 * URL-synced by the caller. The rarer views sit in a "Mais" menu and join the
 * tabs while one of them is the active view, so exactly one tab is always
 * pressed. A pressed-button group, not a tab list: every view narrows the
 * same list below it.
 *
 * On a phone the row of tabs would scroll and cut a label or its count, so it
 * becomes one menu button naming the active view and its count, listing every
 * view (the "Mais" ones included) with theirs.
 *
 * With `personal` (spec L1), the user's own saved views follow the status
 * tabs, and once the search or filters narrow the list beyond its tab a
 * "Salvar visão" button after them saves the combination as a view. The active saved
 * view gets a "⋯" to rename or delete it.
 */
export function SavedViewTabs<TValue extends string>({
  value,
  onValueChange,
  views,
  moreViews = [],
  moreLabel: moreLabelProp,
  onMoreOpen,
  label: labelProp,
  personal,
}: {
  value: TValue
  onValueChange: (value: TValue) => void
  views: ReadonlyArray<SavedView<TValue>>
  /** Views offered from the "Mais" menu. */
  moreViews?: ReadonlyArray<SavedView<TValue>>
  moreLabel?: string
  /** Called once the menu opens (count the rare views lazily). */
  onMoreOpen?: () => void
  label?: string
  /** The user's saved views of this list (`usePersonalViews`). */
  personal?: PersonalViewsControl
}) {
  const moreLabel = moreLabelProp ?? t`Mais`
  const label = labelProp ?? t`Visões da lista`
  const activeMore = moreViews.filter((view) => view.value === value)
  const allViews = [...views, ...moreViews]
  const personalViews = personal?.views ?? []
  const activePersonal = personalViews.find(
    (view) => view.id === personal?.activeId,
  )
  // A saved view that matches the URL is the one pressed tab; the status
  // tab it also narrows by is not pressed beside it.
  const pressed = activePersonal ? personalValue(activePersonal.id) : value
  const active = activePersonal
    ? { label: activePersonal.name, count: undefined }
    : allViews.find((view) => view.value === value)
  const activeLabel = active?.label ?? ''
  const activeCount = active?.count
  const select = (next: string) => {
    const personalId = personalIdOf(next)
    if (personalId !== null) {
      personal?.apply(personalId)
      return
    }
    const view = allViews.find((item) => item.value === next)
    if (view) onValueChange(view.value)
  }
  return (
    <div className="flex min-w-0 max-w-full items-center gap-1">
      <div className="sm:hidden">
        <Menu>
          <MenuTrigger
            render={
              <Button
                variant="outline"
                aria-label={
                  activeCount !== undefined
                    ? t`${label}: ${activeLabel} (${activeCount})`
                    : t`${label}: ${activeLabel}`
                }
                className="max-w-full justify-between"
              />
            }
          >
            <span className="truncate">{active?.label}</span>
            {active?.count !== undefined ? (
              <span className="text-muted-foreground text-xs tabular-nums">
                {active.count}
              </span>
            ) : null}
            <ChevronDownIcon className="opacity-72" />
          </MenuTrigger>
          <MenuPopup align="start" className="min-w-64">
            <MenuRadioGroup
              value={pressed}
              onValueChange={(next) => {
                if (typeof next === 'string') select(next)
              }}
            >
              {allViews.map((view) => (
                <MenuRadioItem key={view.value} value={view.value}>
                  <span className="flex-1">{view.label}</span>
                  {view.count !== undefined ? (
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {view.count}
                    </span>
                  ) : null}
                </MenuRadioItem>
              ))}
              {personalViews.length > 0 ? <MenuSeparator /> : null}
              {personalViews.map((view) => (
                <MenuRadioItem key={view.id} value={personalValue(view.id)}>
                  <span className="flex-1">{view.name}</span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuPopup>
        </Menu>
      </div>
      <div className="flex min-w-0 max-w-full items-center gap-1 max-sm:hidden">
        <ListFilterTabs<string>
          value={pressed}
          onValueChange={select}
          items={[
            ...views,
            ...activeMore,
            ...personalViews.map((view) => ({
              value: personalValue(view.id),
              label: view.name,
            })),
          ]}
          aria-label={label}
        />
        {moreViews.length > 0 ? (
          <Menu
            onOpenChange={(open) => {
              if (open) onMoreOpen?.()
            }}
          >
            <MenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  // Starts with the visible word (WCAG 2.5.3).
                  aria-label={t`${moreLabel} visões`}
                  className="shrink-0 text-muted-foreground"
                />
              }
            >
              {moreLabel}
              <ChevronDownIcon className="opacity-72" />
            </MenuTrigger>
            <MenuPopup align="start" className="min-w-56">
              <MenuRadioGroup
                value={value}
                onValueChange={(next) => {
                  const view = moreViews.find((item) => item.value === next)
                  if (view) onValueChange(view.value)
                }}
              >
                {moreViews.map((view) => (
                  <MenuRadioItem key={view.value} value={view.value}>
                    <span className="flex-1">{view.label}</span>
                    {view.count !== undefined ? (
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {view.count}
                      </span>
                    ) : null}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuPopup>
          </Menu>
        ) : null}
      </div>
      {personal ? (
        activePersonal ? (
          <ManageViewPopover
            key={activePersonal.id}
            name={activePersonal.name}
            onRename={(name) => personal.rename(activePersonal.id, name)}
            onDelete={() => personal.remove(activePersonal.id)}
          />
        ) : personal.dirty ? (
          <SaveViewPopover onSave={personal.save} />
        ) : null
      ) : null}
    </div>
  )
}

const PERSONAL_PREFIX = 'personal:'

function personalValue(id: string): string {
  return `${PERSONAL_PREFIX}${id}`
}

function personalIdOf(value: string): string | null {
  return value.startsWith(PERSONAL_PREFIX)
    ? value.slice(PERSONAL_PREFIX.length)
    : null
}

/** The name field of the save and rename popovers. */
function ViewNameForm({
  initialName = '',
  submitLabel,
  onSubmit,
}: {
  initialName?: string
  submitLabel: string
  onSubmit: (name: string) => void
}) {
  const [name, setName] = useState(initialName)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) onSubmit(name)
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <Input
        aria-label={t`Nome da visão`}
        placeholder={t`Ex.: Revisões atrasadas`}
        value={name}
        maxLength={PERSONAL_VIEW_NAME_MAX}
        onChange={(event) => setName(event.target.value)}
        size="sm"
      />
      <div className="flex justify-end gap-2">
        <PopoverClose render={<Button variant="ghost" size="sm" />}>
          {t`Cancelar`}
        </PopoverClose>
        <Button type="submit" size="sm" disabled={!name.trim()}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

/**
 * "Salvar visão" (a bookmark icon, named for assistive tech and on hover)
 * after the tabs, shown only once the search or filters narrow the list
 * beyond its tab: a tab alone is already a view, so there is nothing to save
 * and nothing to take room in the toolbar. Saves the current URL
 * filters under a name, for this user in this browser.
 */
function SaveViewPopover({ onSave }: { onSave: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Salvar visão`}
            title={t`Salvar visão`}
            className="shrink-0"
          />
        }
        data-slot="save-view-trigger"
      >
        <BookmarkPlusIcon aria-hidden />
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-70">
        <div className="flex flex-col gap-1.5">
          <PopoverTitle className="text-sm">{t`Salvar visão`}</PopoverTitle>
          <PopoverDescription className="text-[0.8125rem]">
            {t`Guarda a busca e os filtros atuais como uma aba desta lista. Só você vê, neste navegador.`}
          </PopoverDescription>
        </div>
        <ViewNameForm
          submitLabel={t`Salvar`}
          onSubmit={(name) => {
            onSave(name)
            setOpen(false)
          }}
        />
      </PopoverPopup>
    </Popover>
  )
}

/** "⋯" beside the active saved view: rename it or delete it. */
function ManageViewPopover({
  name,
  onRename,
  onDelete,
}: {
  name: string
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Opções da visão “${name}”`}
            className="shrink-0 text-muted-foreground"
          />
        }
        data-slot="manage-view-trigger"
      >
        <EllipsisIcon aria-hidden />
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-70">
        <div className="flex flex-col gap-1.5">
          <PopoverTitle className="text-sm">{t`Visão “${name}”`}</PopoverTitle>
          <PopoverDescription className="text-[0.8125rem]">
            {t`Salva só para você, neste navegador.`}
          </PopoverDescription>
        </div>
        <ViewNameForm
          initialName={name}
          submitLabel={t`Renomear`}
          onSubmit={(next) => {
            onRename(next)
            setOpen(false)
          }}
        />
        <Button
          variant="destructive-outline"
          size="sm"
          onClick={() => {
            onDelete()
            setOpen(false)
          }}
        >
          {t`Excluir visão`}
        </Button>
      </PopoverPopup>
    </Popover>
  )
}
