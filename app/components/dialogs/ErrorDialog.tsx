"use client";
import React from "react";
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

export type ErrorState = {
    open: boolean;
    title: string;
    description: string;
    command: string;
    output: string;
} | null;

export default function ErrorDialog({ state, onClose, onFix }: { state: ErrorState; onClose: () => void; onFix: (command: string, output: string) => void }) {
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            e.preventDefault();
            if (state?.output) {
                onFix(state.command, state.output);
            }
        } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
        }
    };

    return (
        <AlertDialog open={!!state?.open}>
            <AlertDialogContent onKeyDown={handleKeyDown}>
                <AlertDialogHeader>
                    <AlertDialogTitle>{state?.title}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {state?.description}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-4">
                    <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">Command:</p>
                        <code className="text-xs bg-gray-100 dark:bg-gray-800 p-2 rounded block font-mono whitespace-pre-wrap break-all overflow-x-hidden w-full">
                            {state?.command}
                        </code>
                    </div>
                    {state?.output && (
                        <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">Output:</p>
                            <pre className="text-xs bg-gray-100 dark:bg-gray-800 p-2 rounded max-h-40 overflow-y-auto overflow-x-hidden font-mono whitespace-pre-wrap break-all w-full">
                                {typeof state.output === 'object' ? JSON.stringify(state.output, null, 2) : String(state.output)}
                            </pre>
                        </div>
                    )}
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={onClose}>Close</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={() => {
                            if (state?.output) {
                                onFix(state.command, state.output);
                            }
                        }}
                    >
                        Fix in Baby Cursor
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}


