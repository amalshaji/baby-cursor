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
    const [step, setStep] = useState<"list" | "template" | "details">("list");

    useEffect(() => {
        if (!open) return;
        // Reset transient state on open so we never reopen into details post-create
        setStep('list');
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

    // Footer actions depend on step
    const primaryLabel = step === 'list' ? 'Create new' : step === 'template' ? 'Next' : 'Create project';
    const primaryDisabled = step === 'template' ? !selectedTemplate : step === 'details' ? name.trim().length === 0 || isCreating : false;
    const onPrimary = () => {
        if (step === 'list') {
            // Always open template picker from Manage Projects; but do not persist 'details' on reopen
            setStep('template');
            return;
        }
        if (step === 'template') {
            if (!selectedTemplate) return;
            setStep('details');
            return;
        }
        if (step === 'details') {
            void handleCreate();
        }
    };

    const onCancel = () => {
        if (step === 'list') {
            onClose();
        } else {
            // Go back to list and reset transient state
            setStep('list');
            setSelectedTemplate(null);
            setName("");
            setDescription("");
        }
    };

    return (
        <AlertDialog open={open}>
            <AlertDialogContent className="max-w-3xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-lg">
                        {step === 'list' && 'Manage Projects'}
                        {step === 'template' && 'Choose a template'}
                        {step === 'details' && 'Project details'}
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-sm">
                        {step === 'list' && 'Create or switch projects. Files are stored locally in your browser.'}
                        {step === 'template' && 'Pick a starter for your new project.'}
                        {step === 'details' && 'Name and describe your new project.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <div className="grid gap-6">
                    {step === 'list' && (
                        <div>
                            <div className="text-sm font-medium mb-2">Your projects</div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-auto pr-1">
                                {projects.length === 0 && (
                                    <div className="text-sm text-muted-foreground">No projects yet.</div>
                                )}
                                {projects.map((p) => (
                                    <Button
                                        key={p.id}
                                        variant="outline"
                                        className="h-auto items-start justify-start p-3 text-left"
                                        onClick={() => { setProjectId(p.id); onClose(); }}
                                    >
                                        <div className="flex-1 min-w-0">
                                            <div className="font-medium truncate">{p.name}</div>
                                            {p.description && (
                                                <div className="text-sm text-muted-foreground line-clamp-2">{p.description}</div>
                                            )}
                                            <div className="mt-1 text-xs text-muted-foreground">Created {new Date(p.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</div>
                                        </div>
                                    </Button>
                                ))}
                            </div>
                        </div>
                    )}

                    {step === 'template' && (
                        <div>
                            <div className="text-sm font-medium mb-3">Templates</div>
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
                    )}
                    {step === 'details' && (
                        <div className="grid gap-2">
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
                    )}
                </div>

                <AlertDialogFooter>
                    {!disableClose && (
                        <AlertDialogCancel onClick={onCancel}>{step === 'list' ? 'Close' : 'Back'}</AlertDialogCancel>
                    )}
                    <AlertDialogAction disabled={primaryDisabled} onClick={onPrimary}>
                        {isCreating ? 'Creating…' : primaryLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}


