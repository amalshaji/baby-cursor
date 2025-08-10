"use client"
import * as React from "react"
import { ChevronRight, File, Folder, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarRail,
} from "@/components/ui/sidebar"

type FolderTreeItem = {
  name: string
  path: string
  type: 'file' | 'folder'
  isExpanded?: boolean
  children?: FolderTreeItem[]
  file?: { id: string; name: string; path: string }
}

function emit(name: string, detail?: Record<string, unknown>) {
  try { window.dispatchEvent(new CustomEvent(name, { detail })) } catch { /* noop */ }
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const [tree, setTree] = React.useState<FolderTreeItem[]>([])
  const [activePath, setActivePath] = React.useState<string | null>(null)
  const [createState, setCreateState] = React.useState<{
    type: 'file' | 'folder' | null
    basePath?: string
  }>({ type: null })
  const [inputValue, setInputValue] = React.useState("")
  const openCreateFolder = React.useCallback((basePath: string) => {
    setCreateState({ type: 'folder', basePath })
  }, [])

  React.useEffect(() => {
    const onTree = (e: Event) => {
      const ce = e as CustomEvent<{ items: FolderTreeItem[] }>
      setTree(ce.detail?.items || [])
    }
    const onActive = (e: Event) => {
      const ce = e as CustomEvent<{ path: string }>
      setActivePath(ce.detail?.path || null)
    }
    window.addEventListener('app:folder-tree', onTree)
    window.addEventListener('app:active-file', onActive)
    return () => {
      window.removeEventListener('app:folder-tree', onTree)
      window.removeEventListener('app:active-file', onActive)
    }
  }, [])

  return (
    <Sidebar {...props}>
      <SidebarContent>
        <SidebarHeader>
          <div className="flex gap-2">
            <AlertDialog open={createState.type !== null}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {createState.type === 'folder' ? 'New folder' : 'New file'}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {createState.type === 'folder' ? 'Create a folder at the chosen location.' : 'Create a file at the chosen location.'}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="mt-2">
                  <input
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={createState.type === 'folder' ? 'folder-name' : 'untitled.js'}
                    className="w-full rounded-md border px-3 py-2 text-sm bg-background"
                  />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => { setCreateState({ type: null }); setInputValue("") }}>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={(e) => {
                    e.preventDefault();
                    const base = createState.basePath && createState.basePath !== '/' ? createState.basePath.replace(/\/$/, '') : ''
                    if (!inputValue.trim()) return
                    if (createState.type === 'file') {
                      emit('app:create-file', { folderPath: base || '/', name: inputValue.trim() })
                    } else if (createState.type === 'folder') {
                      emit('app:create-folder', { folderPath: base ? `${base}/${inputValue.trim()}` : `/${inputValue.trim()}` })
                    }
                    setCreateState({ type: null }); setInputValue("")
                  }}>Create</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button size="sm" onClick={() => setCreateState({ type: 'file', basePath: '/' })}>
              <Plus className="size-4" />
              <span className="text-xs">File</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCreateState({ type: 'folder', basePath: '/' })}>
              <Plus className="size-4" />
              <span className="text-xs">Folder</span>
            </Button>
          </div>
        </SidebarHeader>
        <SidebarGroup>
          <SidebarGroupLabel>Files</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {tree.map((item) => (
                <Tree key={item.path} item={item} activePath={activePath ?? undefined} onNewFolder={openCreateFolder} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}

function Tree({ item, activePath, onNewFolder }: { item: FolderTreeItem, activePath?: string, onNewFolder?: (basePath: string) => void }) {
  if (item.type === 'file') {
    const isActive = activePath === item.path
    return (
      <SidebarMenuItem>
        <SidebarMenuButton isActive={isActive} onClick={() => emit('app:select-file', { path: item.path })}>
          <File />
          {item.name}
        </SidebarMenuButton>
        <SidebarMenuAction
          showOnHover
          aria-label="Delete file"
          title="Delete file"
          onClick={(e) => { e.stopPropagation(); emit('app:delete-file', { path: item.path }) }}
        >
          <Trash2 className="size-4" />
        </SidebarMenuAction>
      </SidebarMenuItem>
    )
  }

  const defaultOpen = item.isExpanded || false
  return (
    <SidebarMenuItem>
      <Collapsible
        className="group/collapsible [&[data-state=open]>button>svg:first-child]:rotate-90"
        defaultOpen={defaultOpen}
      >
        <CollapsibleTrigger asChild>
          <SidebarMenuButton>
            <ChevronRight className="transition-transform" />
            <Folder />
            {item.name}
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <SidebarMenuAction
          showOnHover
          aria-label="Delete folder"
          title="Delete folder"
          onClick={(e) => { e.stopPropagation(); emit('app:delete-folder', { folderPath: item.path }) }}
        >
          <Trash2 className="size-4" />
        </SidebarMenuAction>
        <CollapsibleContent>
          <SidebarMenuSub>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => emit('app:create-file', { folderPath: item.path })}>
                <Plus className="opacity-60" /> New file
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => onNewFolder?.(item.path)}>
                <Plus className="opacity-60" /> New folder
              </SidebarMenuButton>
            </SidebarMenuItem>
            {item.children?.map((child) => (
              <Tree key={child.path} item={child} activePath={activePath} onNewFolder={onNewFolder} />
            ))}
            <SidebarMenuItem>
              <SidebarMenuButton variant="outline" onClick={() => emit('app:delete-folder', { folderPath: item.path })}>
                <Trash2 className="opacity-60" /> Delete folder
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  )
}
