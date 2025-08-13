"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useProjects } from "@/app/hooks/useProjects";
import { scratchTemplateFiles, reactTemplateFiles, vueTemplateFiles, svelteTemplateFiles } from "@/app/lib/project-templates";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ReactLogo } from "@/app/components/icons/ReactLogo";
// import { NextLogo } from "@/app/components/icons/NextLogo";
import { FilePlus2 } from "lucide-react";
import { SvelteLogo } from "@/app/components/icons/SvelteLogo";
import { VueLogo } from "@/app/components/icons/VueLogo";
// import { Separator } from "@/components/ui/separator";
import type { ProjectRecord } from "@/app/lib/projects-db";
// no routing hooks needed; parent controls whether dialog can be closed

type ProjectsDialogProps = {
    open: boolean;
    onClose: () => void;
    disableClose?: boolean; // when true, hide Cancel/Back and prevent closing without selecting/creating
};

export default function ProjectsDialog({ open, onClose, disableClose = false }: ProjectsDialogProps) {
    const { listAllProjects, createNewProject, setProjectId } = useProjects();
    const [projects, setProjects] = useState<ProjectRecord[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState<"scratch" | "react" | "vue" | "svelte" | "next" | null>(null);
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [activeTab, setActiveTab] = useState<"manage" | "create">("manage");

    useEffect(() => {
        if (!open) return;
        // Reset transient state on open
        setActiveTab('manage');
        setSelectedTemplate(null);
        setName("");
        setDescription("");
        setIsCreating(false);
        (async () => {
            const list = await listAllProjects();
            setProjects(list);
        })();
    }, [open, listAllProjects]);

    const templates = useMemo(() => ([
        { key: "scratch" as const, label: "Scratch", enabled: true as const, icon: <FilePlus2 className="size-10" /> },
        { key: "react" as const, label: "React", enabled: true as const, icon: <ReactLogo className="size-10" /> },
        { key: "vue" as const, label: "Vue", enabled: true as const, icon: <VueLogo className="size-10" /> },
        { key: "svelte" as const, label: "Svelte", enabled: true as const, icon: <SvelteLogo className="size-10" />, },
    ]), []);

    const handleCreate = async () => {
        if (!selectedTemplate || name.trim().length === 0) return;
        setIsCreating(true);
        try {
            let files;
            if (selectedTemplate === "react") {
                files = reactTemplateFiles;
            } else if (selectedTemplate === "vue") {
                files = vueTemplateFiles;
            } else if (selectedTemplate === "svelte") {
                files = svelteTemplateFiles;
            } else {
                files = scratchTemplateFiles;
            }
            await createNewProject(name.trim(), description.trim() || undefined, files);
            onClose();
        } finally {
            setIsCreating(false);
        }
    };

    // Footer actions depend on active tab
    const primaryLabel = activeTab === 'manage' ? null : 'Create project';
    const primaryDisabled = activeTab === 'create' ? (!selectedTemplate || name.trim().length === 0 || isCreating) : false;
    const onPrimary = () => {
        if (activeTab === 'create') {
            void handleCreate();
        }
    };

    const onCancel = () => {
        onClose();
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && activeTab === "create") {
            e.preventDefault();
            if (!primaryDisabled) {
                void handleCreate();
            }
        } else if (e.key === "Escape") {
            e.preventDefault();
            if (!disableClose) {
                onClose();
            }
        }
    };

    return (
        <AlertDialog open={open}>
            <AlertDialogContent className="max-w-4xl" onKeyDown={handleKeyDown}>
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-lg">Projects</AlertDialogTitle>
                    <AlertDialogDescription className="text-sm">
                        Manage your existing projects or create new ones. Files are stored locally in your browser.
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "manage" | "create")}>
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="manage">Manage</TabsTrigger>
                        <TabsTrigger value="create">Create</TabsTrigger>
                    </TabsList>

                    <TabsContent value="manage" className="mt-6">
                        <div>
                            <div className="text-sm font-medium mb-4">
                                Your projects {projects.length > 0 && `(${projects.length})`}
                            </div>
                            <div className="max-h-80 overflow-auto pr-2">
                                {projects.length === 0 && (
                                    <div className="text-sm text-muted-foreground text-center py-8 px-4 bg-muted/50 rounded-lg border border-dashed">
                                        No projects yet. Switch to the Create tab to get started!
                                    </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {projects.map((p) => (
                                        <Button
                                            key={p.id}
                                            variant="outline"
                                            className="h-auto items-start justify-start p-4 text-left hover:shadow-sm transition-shadow"
                                            onClick={() => { setProjectId(p.id); onClose(); }}
                                        >
                                            <div className="flex-1 min-w-0 space-y-1">
                                                <div className="font-medium truncate text-base">{p.name}</div>
                                                {p.description && (
                                                    <div className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">{p.description}</div>
                                                )}
                                                <div className="text-xs text-muted-foreground mt-2">
                                                    Created {new Date(p.createdAt).toLocaleDateString(undefined, {
                                                        year: 'numeric',
                                                        month: 'short',
                                                        day: 'numeric'
                                                    })}
                                                </div>
                                            </div>
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="create" className="mt-6">
                        <div className="space-y-6">
                            <div>
                                <div className="text-sm font-medium mb-4">Choose a template</div>
                                <div className="flex flex-wrap justify-center items-center gap-3">
                                    {templates.map((t) => {
                                        const isSelected = selectedTemplate === t.key;

                                        const ButtonEl = (
                                            <Button
                                                key={t.key}
                                                variant="outline"
                                                className={`h-24 w-24 rounded-md p-0 flex flex-col items-center justify-center gap-2 ${isSelected ? 'ring-2 ring-blue-500' : ''} ${!t.enabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                onClick={() => t.enabled && setSelectedTemplate(t.key)}
                                                aria-disabled={!t.enabled}
                                            >
                                                {t.icon}
                                                <div className="text-sm font-medium text-center">{t.label}</div>
                                            </Button>
                                        );

                                        const content = t.enabled ? `${t.label}` : `${t.label} — coming soon`;

                                        return (
                                            <Tooltip key={t.key}>
                                                <TooltipTrigger asChild>{ButtonEl}</TooltipTrigger>
                                                <TooltipContent>{content}</TooltipContent>
                                            </Tooltip>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className="text-sm font-medium mb-3">Project details</div>
                                <div className="grid gap-3">
                                    <Input
                                        placeholder="Project name"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                    />
                                    <Input
                                        placeholder="Description (optional)"
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                    </TabsContent>
                </Tabs>

                <AlertDialogFooter>
                    {!disableClose && (
                        <AlertDialogCancel onClick={onCancel}>Close</AlertDialogCancel>
                    )}
                    {primaryLabel && (
                        <AlertDialogAction disabled={primaryDisabled} onClick={onPrimary}>
                            {isCreating ? 'Creating…' : primaryLabel}
                        </AlertDialogAction>
                    )}
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}


