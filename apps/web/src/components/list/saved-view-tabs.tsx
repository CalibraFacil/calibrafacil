import { t } from '@lingui/core/macro'
import { useId, useState, type FormEvent } from 'react'
import { BookmarkPlusIcon, ChevronDownIcon, EllipsisIcon } from 'lucide-react'
import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import { Label } from '@calibra-facil/ui/label'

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
  SAVED_VIEW_NAME_MAX,
  type SavedViewItem,
  type SavedViewScope,
  type SavedViewsControl,
} from './use-saved-views'

export type SavedView<TValue extends string> = {
  value: TValue
  label: string
  count?: number
}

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
  moreViews?: ReadonlyArray<SavedView<TValue>>
  moreLabel?: string
  onMoreOpen?: () => void
  label?: string
  personal?: SavedViewsControl
}) {
  const moreLabel = moreLabelProp ?? t`Mais`
  const label = labelProp ?? t`Visões da lista`
  const activeMore = moreViews.filter((view) => view.value === value)
  const allViews = [...views, ...moreViews]
  const personalViews = personal?.views ?? []
  const activePersonal = personalViews.find(
    (view) => view.id === personal?.activeId,
  )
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
            view={activePersonal}
            onRename={(name) => personal.rename(activePersonal.id, name)}
            onDelete={() => personal.remove(activePersonal.id)}
          />
        ) : personal.dirty ? (
          <SaveViewPopover
            scopes={personal.saveScopes}
            onSave={personal.save}
          />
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
        maxLength={SAVED_VIEW_NAME_MAX}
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

function scopeDescription(scope: SavedViewScope) {
  if (scope === 'lab') return t`Visão do laboratório: todos da equipe a veem.`
  if (scope === 'device') return t`Salva só neste computador.`
  return t`Só você vê, em qualquer computador.`
}

function SaveViewPopover({
  scopes,
  onSave,
}: {
  scopes: ReadonlyArray<SavedViewScope>
  onSave: (name: string, scope: SavedViewScope) => void
}) {
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState<SavedViewScope>(scopes[0] ?? 'personal')
  const scopeLabelId = useId()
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
      <PopoverPopup align="start" className="w-72">
        <div className="flex flex-col gap-1.5">
          <PopoverTitle className="text-sm">{t`Salvar visão`}</PopoverTitle>
          <PopoverDescription className="text-[0.8125rem]">
            {t`Guarda a busca, os filtros e a exibição atuais como uma aba desta lista.`}
          </PopoverDescription>
        </div>
        {scopes.length > 1 ? (
          <div className="flex flex-col gap-2">
            <span id={scopeLabelId} className="sr-only">
              {t`Quem vê a visão`}
            </span>
            <RadioGroup
              aria-labelledby={scopeLabelId}
              value={scope}
              onValueChange={(next) => {
                const match = scopes.find((item) => item === next)
                if (match) setScope(match)
              }}
              className="gap-2"
            >
              {scopes.map((item) => (
                <Label
                  key={item}
                  className="flex items-start gap-2 font-normal"
                >
                  <Radio value={item} className="mt-0.5" />
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">
                      {item === 'lab' ? t`Para o laboratório` : t`Só para mim`}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {scopeDescription(item)}
                    </span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            {scopeDescription(scope)}
          </p>
        )}
        <ViewNameForm
          submitLabel={t`Salvar`}
          onSubmit={(name) => {
            onSave(name, scope)
            setOpen(false)
          }}
        />
      </PopoverPopup>
    </Popover>
  )
}

function ManageViewPopover({
  view,
  onRename,
  onDelete,
}: {
  view: SavedViewItem
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const name = view.name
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
      <PopoverPopup align="start" className="w-72">
        <div className="flex flex-col gap-1.5">
          <PopoverTitle className="text-sm">{t`Visão “${name}”`}</PopoverTitle>
          <PopoverDescription className="text-[0.8125rem]">
            {scopeDescription(view.scope)}
            {view.canManage
              ? null
              : ` ${t`Só quem administra o laboratório a altera.`}`}
          </PopoverDescription>
        </div>
        {view.canManage ? (
          <>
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
          </>
        ) : null}
      </PopoverPopup>
    </Popover>
  )
}
